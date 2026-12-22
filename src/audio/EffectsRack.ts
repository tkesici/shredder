import type { AmpParams } from './AmpPresets';

const CURVE_SAMPLES = 1024;
const PARAM_SMOOTHING_SEC = 0.02;
const REVERB_BUILD_DELAY_MS = 400;

/**
 * Web Audio guitar amplifier and FX chain: drive, EQ, cabinet filter, delay, reverb and a
 * guitar-bus compressor. The processed signal is delivered to the `output` node it is given.
 */
export class EffectsRack {
  public readonly inputBus: GainNode;

  private readonly ctx: AudioContext;
  private readonly preDrive: GainNode;
  private readonly shaper: WaveShaperNode;
  private readonly cabLowpass: BiquadFilterNode;
  private readonly midEQ: BiquadFilterNode;
  private readonly toneFilter: BiquadFilterNode;
  private readonly delayNode: DelayNode;
  private readonly delayMix: GainNode;
  private readonly reverbMix: GainNode;
  private readonly masterGain: GainNode;

  private readonly curveCache = new Map<number, Float32Array<ArrayBuffer>>();
  private activeDrive = -1;

  constructor(ctx: AudioContext, output: AudioNode) {
    this.ctx = ctx;

    this.inputBus = ctx.createGain();
    this.preDrive = ctx.createGain();

    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = '4x';

    this.midEQ = ctx.createBiquadFilter();
    this.midEQ.type = 'peaking';
    this.midEQ.frequency.value = 820;
    this.midEQ.Q.value = 1.1;
    this.midEQ.gain.value = 0;

    this.cabLowpass = ctx.createBiquadFilter();
    this.cabLowpass.type = 'lowpass';
    this.cabLowpass.frequency.value = 4600;
    this.cabLowpass.Q.value = 0.7;

    this.toneFilter = ctx.createBiquadFilter();
    this.toneFilter.type = 'lowpass';
    this.toneFilter.frequency.value = 5200;

    this.delayNode = ctx.createDelay(1.5);
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.32;
    this.delayMix = ctx.createGain();
    this.delayMix.gain.value = 0.1;

    const convolver = ctx.createConvolver();
    // Synthesizing and installing the impulse costs tens of milliseconds. The rack is created
    // inside the click that enters the stage, so that work waits until the click has been handled;
    // the reverb send simply stays silent until then.
    setTimeout(() => {
      convolver.buffer = createArenaReverbImpulse(ctx, 2.3, 2.2);
    }, REVERB_BUILD_DELAY_MS);
    this.reverbMix = ctx.createGain();
    this.reverbMix.gain.value = 0.25;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.9;

    this.masterGain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;

    this.inputBus.connect(this.preDrive);
    this.preDrive.connect(this.shaper);
    this.shaper.connect(this.midEQ);
    this.midEQ.connect(this.cabLowpass);
    this.cabLowpass.connect(this.toneFilter);

    this.toneFilter.connect(dryGain);
    dryGain.connect(this.masterGain);

    this.toneFilter.connect(this.delayNode);
    this.delayNode.connect(delayFeedback);
    delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayMix);
    this.delayMix.connect(this.masterGain);

    this.toneFilter.connect(convolver);
    convolver.connect(this.reverbMix);
    this.reverbMix.connect(this.masterGain);

    this.masterGain.connect(compressor);
    compressor.connect(output);
  }

  public updateParams(params: AmpParams): void {
    const now = this.ctx.currentTime;
    const drive = params.isAcoustic ? 0 : params.gain;

    // Swapping the shaper curve is audible, so only do it when the drive amount really changes.
    if (drive !== this.activeDrive) {
      this.activeDrive = drive;
      this.shaper.curve = drive <= 1 ? null : this.getDistortionCurve(drive);
    }

    const pre = 1 + (drive / 100) * 3.2;
    this.preDrive.gain.setTargetAtTime(pre, now, PARAM_SMOOTHING_SEC);

    const cabFreq = params.isAcoustic ? 9500 : drive > 40 ? 3700 : 5800;
    this.cabLowpass.frequency.setTargetAtTime(cabFreq, now, PARAM_SMOOTHING_SEC);
    this.midEQ.gain.setTargetAtTime(params.midScoop, now, PARAM_SMOOTHING_SEC);

    const toneFreq = 1200 + (params.tone / 100) * 8800;
    this.toneFilter.frequency.setTargetAtTime(toneFreq, now, PARAM_SMOOTHING_SEC);

    this.delayNode.delayTime.setTargetAtTime(params.delayTime / 1000, now, 0.03);
    this.delayMix.gain.setTargetAtTime((params.delayMix / 100) * 0.65, now, PARAM_SMOOTHING_SEC);
    this.reverbMix.gain.setTargetAtTime((params.reverb / 100) * 0.78, now, PARAM_SMOOTHING_SEC);

    const masterVol = (params.master / 100) * 0.85;
    this.masterGain.gain.setTargetAtTime(masterVol, now, PARAM_SMOOTHING_SEC);
  }

  private getDistortionCurve(drive: number): Float32Array<ArrayBuffer> {
    const cached = this.curveCache.get(drive);
    if (cached) return cached;

    const curve = new Float32Array(new ArrayBuffer(CURVE_SAMPLES * 4));
    const slope = 1 + drive * 0.308;
    for (let i = 0; i < CURVE_SAMPLES; i++) {
      // Symmetric around zero (first sample -1, last sample +1) so the shaper adds no DC offset.
      const x = (i * 2) / (CURVE_SAMPLES - 1) - 1;
      curve[i] = Math.tanh(x * slope);
    }
    this.curveCache.set(drive, curve);
    return curve;
  }
}

/** Exponentially decaying, low-passed stereo noise burst used as the arena reverb tail. */
function createArenaReverbImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const envelope = Math.pow(1 - i / length, decay);
      lp = lp * 0.65 + (Math.random() * 2 - 1) * envelope * 0.35;
      data[i] = lp;
    }
  }
  return impulse;
}
