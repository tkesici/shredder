import type { AudioEngine } from './AudioEngine';

/**
 * Synthesizes live concert drums, electric bass, crowd roar/applause, and pyrotechnic hits
 * directly on the shared AudioEngine AudioContext for zero-drift synchronization.
 */
export class BandAndCrowdAudio {
  private readonly audio: AudioEngine;
  private noiseBuffer: AudioBuffer | null = null;
  private bandBus: GainNode | null = null;
  private crowdBus: GainNode | null = null;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  private ensureBuses(): AudioContext | null {
    const ctx = this.audio.getContext();
    if (!ctx) return null;

    if (!this.bandBus) {
      this.bandBus = ctx.createGain();
      this.bandBus.gain.value = 0.62;
      this.bandBus.connect(ctx.destination);
    }
    if (!this.crowdBus) {
      this.crowdBus = ctx.createGain();
      this.crowdBus.gain.value = 0.55;
      this.crowdBus.connect(ctx.destination);
    }
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 2.5);
      this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  public playKick(when?: number): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.bandBus) return;
    const t = when ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);

    gain.gain.setValueAtTime(0.85, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(gain);
    gain.connect(this.bandBus);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playSnare(when?: number): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.bandBus || !this.noiseBuffer) return;
    const t = when ?? ctx.currentTime;

    // Noise snap
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, t);
    filter.Q.value = 0.9;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.55, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.bandBus);
    noise.start(t);
    noise.stop(t + 0.2);

    // Body thump
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.09);
    oGain.gain.setValueAtTime(0.45, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(oGain);
    oGain.connect(this.bandBus);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playHiHat(open = false, when?: number): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.bandBus || !this.noiseBuffer) return;
    const t = when ?? ctx.currentTime;
    const dur = open ? 0.24 : 0.065;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(open ? 0.22 : 0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.bandBus);
    noise.start(t);
    noise.stop(t + dur + 0.02);
  }

  public playCrash(when?: number): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.bandBus || !this.noiseBuffer) return;
    const t = when ?? ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.setValueAtTime(4200, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.bandBus);
    noise.start(t);
    noise.stop(t + 0.95);
  }

  public playBassNote(midiNote: number, durationSec = 0.35, when?: number): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.bandBus) return;
    const t = when ?? ctx.currentTime;
    const freq = 440 * Math.pow(2, (midiNote - 69) / 12);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, t);
    lp.frequency.exponentialRampToValueAtTime(190, t + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.42, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(gain);
    gain.connect(this.bandBus);

    osc.start(t);
    sub.start(t);
    osc.stop(t + durationSec + 0.02);
    sub.stop(t + durationSec + 0.02);
  }

  /**
   * Crowd cheer & applause burst scaled by intensity (0.2..1.0).
   */
  public playCrowdCheer(intensity = 0.7): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.crowdBus || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1.0, intensity));

    // Formant-like stadium roar
    const roar = ctx.createBufferSource();
    roar.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650 + clamped * 450, t);
    bp.Q.value = 1.4;

    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.001, t);
    rGain.gain.linearRampToValueAtTime(0.32 * clamped, t + 0.18);
    rGain.gain.exponentialRampToValueAtTime(0.001, t + 1.45);

    roar.connect(bp);
    bp.connect(rGain);
    rGain.connect(this.crowdBus);
    roar.start(t);
    roar.stop(t + 1.5);

    // High applause shimmer
    const clap = ctx.createBufferSource();
    clap.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, t);
    hp.Q.value = 0.8;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, t);
    cGain.gain.linearRampToValueAtTime(0.18 * clamped, t + 0.12);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 1.25);

    clap.connect(hp);
    hp.connect(cGain);
    cGain.connect(this.crowdBus);
    clap.start(t);
    clap.stop(t + 1.3);
  }

  /**
   * Stage pyrotechnic whoosh/boom on Star Jump or major combo milestone.
   */
  public playPyroBoom(): void {
    const ctx = this.ensureBuses();
    if (!ctx || !this.crowdBus || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.45);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    noise.connect(lp);
    lp.connect(gain);
    gain.connect(this.crowdBus);
    noise.start(t);
    noise.stop(t + 0.52);
  }
}
