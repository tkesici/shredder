import { midiToFrequency } from '../theory/tunings';
import type { AudioEngine } from './AudioEngine';

interface Buses {
  ctx: AudioContext;
  band: GainNode;
  crowd: GainNode;
  noise: AudioBuffer;
}

const NOISE_SECONDS = 2.5;
const SILENCE = 0.001;

/**
 * Synthesizes the backing drums, bass and crowd reactions on the AudioEngine's AudioContext, so
 * everything can be scheduled sample-accurately against the same clock as the guitar.
 * Every `when` parameter is an AudioContext time; omitted means "now".
 */
export class BandAndCrowdAudio {
  private readonly audio: AudioEngine;
  private buses: Buses | null = null;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  /** `level` scales the hit, for ghost notes and softer styles. */
  public playKick(when?: number, level = 1): void {
    const b = this.getBuses();
    if (!b) return;
    const t = when ?? b.ctx.currentTime;

    const osc = b.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const gain = this.decayGain(b.ctx, 0.85 * level, t, 0.28);

    osc.connect(gain);
    gain.connect(b.band);
    playOnce(osc, t, 0.3, gain);
  }

  public playSnare(when?: number, level = 1): void {
    const b = this.getBuses();
    if (!b) return;
    const t = when ?? b.ctx.currentTime;

    this.playNoiseBurst(b, b.band, 'bandpass', 1850, 0.9, 0.55 * level, t, 0.18);

    const body = b.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(185, t);
    body.frequency.exponentialRampToValueAtTime(95, t + 0.09);
    const bodyGain = this.decayGain(b.ctx, 0.45 * level, t, 0.12);
    body.connect(bodyGain);
    bodyGain.connect(b.band);
    playOnce(body, t, 0.14, bodyGain);
  }

  public playHiHat(open = false, when?: number, level = 1): void {
    const b = this.getBuses();
    if (!b) return;
    const t = when ?? b.ctx.currentTime;
    this.playNoiseBurst(b, b.band, 'highpass', 6800, 1, (open ? 0.22 : 0.15) * level, t, open ? 0.24 : 0.065);
  }

  public playCrash(when?: number): void {
    const b = this.getBuses();
    if (!b) return;
    const t = when ?? b.ctx.currentTime;
    this.playNoiseBurst(b, b.band, 'highpass', 4200, 1, 0.28, t, 0.9);
  }

  public playBassNote(midiNote: number, durationSec = 0.35, when?: number): void {
    const b = this.getBuses();
    if (!b) return;
    const t = when ?? b.ctx.currentTime;
    const freq = midiToFrequency(midiNote);
    const end = t + durationSec;

    const saw = b.ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, t);
    const sub = b.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, t);

    const lowpass = b.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(480, t);
    lowpass.frequency.exponentialRampToValueAtTime(190, end);

    const gain = b.ctx.createGain();
    gain.gain.setValueAtTime(SILENCE, t);
    gain.gain.linearRampToValueAtTime(0.42, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(SILENCE, end);

    saw.connect(lowpass);
    sub.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(b.band);

    playOnce(saw, t, durationSec + 0.02, lowpass, gain);
    playOnce(sub, t, durationSec + 0.02);
  }

  /** Crowd roar plus applause shimmer, scaled by intensity (0.2..1). */
  public playCrowdCheer(intensity = 0.7): void {
    const b = this.getBuses();
    if (!b) return;
    const t = b.ctx.currentTime;
    const level = Math.max(0.2, Math.min(1, intensity));

    this.playNoiseSwell(b, 650 + level * 450, 1.4, 0.32 * level, t, 0.18, 1.45);
    this.playNoiseSwell(b, 2400, 0.8, 0.18 * level, t, 0.12, 1.25);
  }

  private getBuses(): Buses | null {
    if (this.buses) return this.buses;
    const ctx = this.audio.getContext();
    const master = this.audio.getMasterBus();
    if (!ctx || !master) return null;

    const band = ctx.createGain();
    band.gain.value = 0.62;
    band.connect(master);
    const crowd = ctx.createGain();
    crowd.gain.value = 0.55;
    crowd.connect(master);

    const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.buses = { ctx, band, crowd, noise };
    return this.buses;
  }

  private decayGain(ctx: AudioContext, peak: number, t: number, decaySec: number): GainNode {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, t);
    gain.gain.exponentialRampToValueAtTime(SILENCE, t + decaySec);
    return gain;
  }

  /** Filtered white-noise hit with an instant attack and exponential decay (snare, cymbals). */
  private playNoiseBurst(
    b: Buses,
    destination: AudioNode,
    filterType: BiquadFilterType,
    filterFreq: number,
    q: number,
    peak: number,
    t: number,
    decaySec: number
  ): void {
    const filter = b.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = this.decayGain(b.ctx, peak, t, decaySec);
    this.playNoise(b, destination, filter, gain, t, decaySec + 0.02);
  }

  /** Band-passed noise that swells in and fades out (crowd reactions). */
  private playNoiseSwell(b: Buses, freq: number, q: number, peak: number, t: number, attackSec: number, decaySec: number): void {
    const filter = b.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = b.ctx.createGain();
    gain.gain.setValueAtTime(SILENCE, t);
    gain.gain.linearRampToValueAtTime(peak, t + attackSec);
    gain.gain.exponentialRampToValueAtTime(SILENCE, t + decaySec);
    this.playNoise(b, b.crowd, filter, gain, t, decaySec + 0.05);
  }

  private playNoise(b: Buses, destination: AudioNode, filter: BiquadFilterNode, gain: GainNode, t: number, durationSec: number): void {
    const src = b.ctx.createBufferSource();
    src.buffer = b.noise;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    // A random read position keeps repeated hits from sounding like the identical sample.
    const offset = Math.random() * Math.max(0, NOISE_SECONDS - durationSec);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(t, offset, durationSec);
  }
}

/** Starts a one-shot source and disconnects it and its downstream chain once it has ended. */
function playOnce(src: OscillatorNode, t: number, durationSec: number, ...chain: AudioNode[]): void {
  src.onended = () => {
    src.disconnect();
    for (const node of chain) node.disconnect();
  };
  src.start(t);
  src.stop(t + durationSec);
}
