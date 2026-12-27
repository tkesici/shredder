import { midiToFrequency, STANDARD_TUNING, STRING_COUNT, type FretShape } from '../theory/tunings';
import { AMP_PRESETS, type AmpParams, type PresetKey } from './AmpPresets';
import { EffectsRack } from './EffectsRack';

export type StrumDirection = 'down' | 'up';

interface StringVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

const MAX_CACHED_BUFFERS = 96;
const VOICE_STEAL_FADE_SEC = 0.015;
const STRUM_ORDER_DOWN = [5, 4, 3, 2, 1, 0] as const;
const STRUM_ORDER_UP = [0, 1, 2, 3, 4, 5] as const;
const PREWARM_FRETS = [0, 1, 2, 3, 4, 5, 7] as const;
const PREWARM_SLICE_MS = 14;

function presetToAmpParams(key: PresetKey, master: number): AmpParams {
  const p = AMP_PRESETS[key];
  return {
    gain: p.gain,
    tone: p.tone,
    reverb: p.reverb,
    delayTime: p.delayTime,
    delayMix: p.delayMix,
    master,
    isAcoustic: p.acoustic,
    midScoop: p.midScoop,
  };
}

/**
 * Owns the AudioContext and the master output chain, and plays the guitar: Karplus-Strong
 * plucked-string buffers (one voice per string) routed through the EffectsRack.
 *
 * Signal flow: string voices -> EffectsRack -> master bus -> limiter -> destination.
 * Other sound sources (band, crowd) join at the master bus so the whole mix shares one limiter.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private effectsRack: EffectsRack | null = null;
  private masterBus: GainNode | null = null;

  private readonly bufferCache = new Map<number, AudioBuffer>();
  private readonly stringVoices: Array<StringVoice | null> = new Array<StringVoice | null>(STRING_COUNT).fill(null);

  private palmMute = false;
  private pitchOffset = 0;
  private ampParams: AmpParams = presetToAmpParams('crunch', 82);
  private heldSuspended = false;
  /** Set once the AudioContext could not be created: this browser will not get one by asking again. */
  private unavailable = false;
  private prewarmStarted = false;

  public get isReady(): boolean {
    return this.ctx !== null;
  }

  /** True once creating the AudioContext has failed: the game runs without sound. */
  public get isUnavailable(): boolean {
    return this.unavailable;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  /** Shared pre-limiter mix bus; null until the context has been unlocked by `init()`. */
  public getMasterBus(): AudioNode | null {
    return this.masterBus;
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public setPitchOffset(semitones: number): void {
    this.pitchOffset = Math.round(semitones);
  }

  public setPalmMute(palmMute: boolean): void {
    this.palmMute = palmMute;
  }

  public applyPreset(presetKey: PresetKey): void {
    this.ampParams = presetToAmpParams(presetKey, this.ampParams.master);
    this.effectsRack?.updateParams(this.ampParams);
  }

  /**
   * Creates the AudioContext on first use and resumes it afterwards. Browsers only allow this
   * from a user gesture, so every input-driven entry point calls it.
   */
  public init(): void {
    if (this.ctx) {
      if (!this.heldSuspended && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
        void this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    if (this.unavailable) return;

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioContextClass({ latencyHint: 'interactive' });

      const masterBus = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 2;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      masterBus.connect(limiter);
      limiter.connect(ctx.destination);

      this.effectsRack = new EffectsRack(ctx, masterBus);
      this.effectsRack.updateParams(this.ampParams);
      this.masterBus = masterBus;
      this.ctx = ctx;
      // A request can be overtaken by the opposite one while it is still pending: whatever state
      // the context settles in, it is brought back to the one asked for last.
      ctx.onstatechange = () => {
        if (this.heldSuspended ? ctx.state === 'running' : ctx.state === 'suspended') this.applyHold();
      };
    } catch (err) {
      this.unavailable = true;
      console.error('Web Audio initialization error:', err);
    }
  }

  /**
   * Freezes the audio clock (and everything already scheduled on it) until `resume()`.
   * Used while the tab is hidden so songs pause instead of running on unseen.
   */
  public suspend(): void {
    this.heldSuspended = true;
    this.applyHold();
  }

  public resume(): void {
    this.heldSuspended = false;
    this.applyHold();
  }

  /**
   * Asks the context for the held or running state whatever `state` says now: `state` lags behind
   * a request that is still pending, and asking for the state the context is in already is harmless.
   */
  private applyHold(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    if (this.heldSuspended) void ctx.suspend().catch(() => undefined);
    else void ctx.resume().catch(() => undefined);
  }

  public pluckString(stringIdx: number, fret: number, velocity = 0.88, when?: number): void {
    this.init();
    const ctx = this.ctx;
    if (!ctx || !this.effectsRack || fret < 0 || stringIdx < 0 || stringIdx >= STRING_COUNT) return;

    const startTime = when ?? ctx.currentTime;
    const midiNote = STANDARD_TUNING[stringIdx] + fret + this.pitchOffset;
    const palmMute = this.palmMute;

    const previous = this.stringVoices[stringIdx];
    if (previous) {
      // A string can only sound one note: fade the old one out quickly instead of cutting it.
      const g = previous.gain.gain;
      g.cancelScheduledValues(startTime);
      g.setValueAtTime(g.value, startTime);
      g.linearRampToValueAtTime(0.0001, startTime + VOICE_STEAL_FADE_SEC);
      previous.src.stop(startTime + VOICE_STEAL_FADE_SEC + 0.005);
    }

    const src = ctx.createBufferSource();
    src.buffer = this.getPluckedBuffer(ctx, midiNote, palmMute, this.ampParams.isAcoustic);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(velocity * (palmMute ? 1.12 : 0.95), startTime);
    src.connect(gain);
    gain.connect(this.effectsRack.inputBus);

    const voice: StringVoice = { src, gain };
    this.stringVoices[stringIdx] = voice;
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      if (this.stringVoices[stringIdx] === voice) this.stringVoices[stringIdx] = null;
    };
    src.start(startTime);
  }

  public strum(frets: FretShape, direction: StrumDirection = 'down', velocityScale = 1): void {
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const down = direction === 'down';
    const order = down ? STRUM_ORDER_DOWN : STRUM_ORDER_UP;
    const staggerSec = down ? 0.018 : 0.014;
    let played = 0;

    for (const stringIdx of order) {
      const fret = frets[stringIdx];
      if (fret < 0) continue;
      const base = down ? 0.9 - played * 0.03 : 0.84 - played * 0.02;
      this.pluckString(stringIdx, fret, Math.max(0.55, base * velocityScale), now + played * staggerSec);
      played++;
    }
  }

  /** Short damped scratch when the player hits a lane with no note on it. */
  public playMissScratch(): void {
    this.init();
    const ctx = this.ctx;
    if (!ctx || !this.masterBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterBus);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * Synthesizes the buffers of the most common notes in small timer slices so the first
   * strums after entering the stage do not have to generate them inside an input handler.
   */
  public prewarmCommonNotes(): void {
    this.init();
    const ctx = this.ctx;
    if (!ctx || this.prewarmStarted) return;
    this.prewarmStarted = true;

    const isAcoustic = this.ampParams.isAcoustic;
    const queue: number[] = [];
    for (const openMidi of STANDARD_TUNING) {
      for (const fret of PREWARM_FRETS) {
        const note = openMidi + fret + this.pitchOffset;
        if (!queue.includes(note)) queue.push(note);
      }
    }

    let next = 0;
    const step = (): void => {
      this.getPluckedBuffer(ctx, queue[next], false, isAcoustic);
      next++;
      if (next < queue.length) setTimeout(step, PREWARM_SLICE_MS);
    };
    setTimeout(step, PREWARM_SLICE_MS);
  }

  private getPluckedBuffer(ctx: AudioContext, midiNote: number, palmMute: boolean, isAcoustic: boolean): AudioBuffer {
    const cacheKey = midiNote * 4 + (palmMute ? 2 : 0) + (isAcoustic ? 1 : 0);
    const cached = this.bufferCache.get(cacheKey);
    if (cached) {
      // Re-insert so the Map's insertion order doubles as least-recently-used order.
      this.bufferCache.delete(cacheKey);
      this.bufferCache.set(cacheKey, cached);
      return cached;
    }

    const durationSec = palmMute ? 0.38 : isAcoustic ? 1.85 : 2.0;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    synthesizePluck(buffer.getChannelData(0), ctx.sampleRate, midiToFrequency(midiNote), palmMute, isAcoustic);

    if (this.bufferCache.size >= MAX_CACHED_BUFFERS) {
      const oldestKey = this.bufferCache.keys().next().value;
      if (oldestKey !== undefined) this.bufferCache.delete(oldestKey);
    }
    this.bufferCache.set(cacheKey, buffer);
    return buffer;
  }
}

/**
 * Karplus-Strong plucked string rendered into `output`.
 *
 * The loop is: delay line (N samples) -> two-point average of the oldest sample and the one after
 * it (the string's damping; shortens the loop by 0.5 samples) -> first-order allpass (fractional
 * delay). The allpass supplies the non-integer part of the period; without it the pitch snaps to
 * sampleRate / (N - 0.5) and high notes play audibly out of tune.
 */
export function synthesizePluck(
  output: Float32Array,
  sampleRate: number,
  freq: number,
  palmMute: boolean,
  isAcoustic: boolean
): void {
  const length = output.length;
  const period = sampleRate / freq;
  // Keep the allpass delay within [0.2, 1.2) samples, where its phase response is well behaved.
  const delayLen = Math.max(2, Math.floor(period + 0.3));
  const allpassDelay = Math.max(0.2, period + 0.5 - delayLen);
  const allpassCoef = (1 - allpassDelay) / (1 + allpassDelay);

  const ring = new Float32Array(delayLen);
  const brightness = palmMute ? 0.25 : isAcoustic ? 0.55 : 0.72;
  let noise = 0;
  for (let i = 0; i < delayLen; i++) {
    noise = noise * (1 - brightness) + (Math.random() * 2 - 1) * brightness;
    ring[i] = noise;
  }

  const baseDecay = palmMute ? 0.968 : isAcoustic ? 0.9945 : 0.9968;
  const decay = Math.min(0.9985, baseDecay + Math.min(0.0025, (freq / 1200) * 0.002));

  let ptr = 0;
  let damped = 0;
  let allpassIn = 0;
  let allpassOut = 0;
  for (let i = 0; i < length; i++) {
    const current = ring[ptr];
    const nextPtr = ptr + 1 === delayLen ? 0 : ptr + 1;
    let avg = (current + ring[nextPtr]) * 0.5 * decay;
    if (palmMute) avg = avg * 0.72 + damped * 0.28;
    damped = avg;

    allpassOut = allpassCoef * (avg - allpassOut) + allpassIn;
    allpassIn = avg;
    ring[ptr] = allpassOut;

    output[i] = current;
    ptr = nextPtr;
  }

  const fadeSamples = Math.min(length, Math.floor(sampleRate * 0.04));
  for (let i = 0; i < fadeSamples; i++) {
    output[length - 1 - i] *= i / fadeSamples;
  }
}
