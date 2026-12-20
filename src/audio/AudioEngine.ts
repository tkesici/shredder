import { TUNINGS, type TuningKey } from '../theory/tunings';
import { AMP_PRESETS, type AmpParams, type PresetKey } from './AmpPresets';
import { EffectsRack } from './EffectsRack';

interface ActiveVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export type StrumDirection = 'down' | 'up';

export interface AudioEngineCallbacks {
  onReady?: () => void;
  onVisualPluck?: (stringIdx: number, fret: number, midiNote: number) => void;
}

/**
 * Real-time Karplus-Strong plucked string synthesizer routed through EffectsRack.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private effectsRack: EffectsRack | null = null;
  public isReady = false;

  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly activeVoices: Array<ActiveVoice | null> = [null, null, null, null, null, null];

  private tuning: TuningKey = 'standard';
  private palmMute = false;
  private pitchOffset = 0;
  private ampParams: AmpParams = {
    gain: AMP_PRESETS.crunch.gain,
    tone: AMP_PRESETS.crunch.tone,
    reverb: AMP_PRESETS.crunch.reverb,
    delayTime: AMP_PRESETS.crunch.delayTime,
    delayMix: AMP_PRESETS.crunch.delayMix,
    master: 82,
    isAcoustic: AMP_PRESETS.crunch.acoustic,
    midScoop: AMP_PRESETS.crunch.midScoop,
  };

  private callbacks: AudioEngineCallbacks = {};

  public setCallbacks(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public setTuning(tuning: TuningKey): void {
    this.tuning = tuning;
  }

  public setPitchOffset(semitones: number): void {
    this.pitchOffset = Math.round(semitones);
  }

  public setPalmMute(palmMute: boolean): void {
    this.palmMute = palmMute;
  }

  public applyPreset(presetKey: PresetKey): void {
    const p = AMP_PRESETS[presetKey];
    this.ampParams = {
      ...this.ampParams,
      gain: p.gain,
      tone: p.tone,
      reverb: p.reverb,
      delayTime: p.delayTime,
      delayMix: p.delayMix,
      isAcoustic: p.acoustic,
      midScoop: p.midScoop,
    };
    if (this.isReady && this.effectsRack) {
      this.effectsRack.updateParams(this.ampParams);
    }
  }

  public updateAmpParams(params: Partial<AmpParams>): void {
    this.ampParams = { ...this.ampParams, ...params };
    if (this.isReady && this.effectsRack) {
      this.effectsRack.updateParams(this.ampParams);
    }
  }

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.effectsRack = new EffectsRack(this.ctx);
      this.isReady = true;
      this.effectsRack.updateParams(this.ampParams);
      this.callbacks.onReady?.();
    } catch (err) {
      console.error('Web Audio initialization error:', err);
    }
  }

  private getPluckedBuffer(midiNote: number, palmMute: boolean, isAcoustic: boolean): AudioBuffer {
    if (!this.ctx) {
      throw new Error('AudioContext not initialized');
    }

    const cacheKey = `${midiNote}_${palmMute ? 1 : 0}_${isAcoustic ? 1 : 0}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const sampleRate = this.ctx.sampleRate;
    const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
    const duration = palmMute ? 0.38 : isAcoustic ? 1.85 : 2.0;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);

    const N = Math.max(2, Math.round(sampleRate / freq));
    const ring = new Float32Array(N);

    let prevNoise = 0;
    const brightness = palmMute ? 0.25 : isAcoustic ? 0.55 : 0.72;
    for (let i = 0; i < N; i++) {
      const white = Math.random() * 2 - 1;
      prevNoise = prevNoise * (1 - brightness) + white * brightness;
      ring[i] = prevNoise;
    }

    const baseDecay = palmMute ? 0.968 : isAcoustic ? 0.9945 : 0.9968;
    const pitchComp = Math.min(0.0025, (freq / 1200) * 0.002);
    const decay = Math.min(0.9985, baseDecay + pitchComp);

    let ptr = 0;
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const current = ring[ptr];
      let nextIdx = ptr + 1;
      if (nextIdx === N) nextIdx = 0;
      const next = ring[nextIdx];
      let avg = (current + next) * 0.5 * decay;
      if (palmMute) {
        avg = avg * 0.72 + lastOut * 0.28;
      }
      ring[ptr] = avg;
      lastOut = avg;
      output[i] = current;
      ptr = nextIdx;
    }

    const fadeSamples = Math.min(length, Math.floor(sampleRate * 0.04));
    for (let i = 0; i < fadeSamples; i++) {
      output[length - 1 - i] *= i / fadeSamples;
    }

    if (this.bufferCache.size > 260) {
      const firstKey = this.bufferCache.keys().next().value;
      if (firstKey !== undefined) {
        this.bufferCache.delete(firstKey);
      }
    }
    this.bufferCache.set(cacheKey, buffer);
    return buffer;
  }

  public pluckString(
    stringIdx: number,
    fret: number,
    velocity = 0.88,
    scheduleTime: number | null = null,
    customPalmMute: boolean | null = null
  ): void {
    this.init();
    if (!this.isReady || !this.ctx || !this.effectsRack || fret < 0) return;

    const now = scheduleTime !== null ? scheduleTime : this.ctx.currentTime;
    const midiNote = TUNINGS[this.tuning][stringIdx] + fret + this.pitchOffset;
    const pm = customPalmMute !== null ? customPalmMute : this.palmMute;
    const buffer = this.getPluckedBuffer(midiNote, pm, this.ampParams.isAcoustic);

    const prevVoice = this.activeVoices[stringIdx];
    if (prevVoice) {
      try {
        prevVoice.gain.gain.cancelScheduledValues(now);
        prevVoice.gain.gain.setValueAtTime(prevVoice.gain.gain.value, now);
        prevVoice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.015);
        prevVoice.src.stop(now + 0.02);
      } catch {
        // Ignore already-stopped source nodes
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const vGain = this.ctx.createGain();
    vGain.gain.setValueAtTime(velocity * (pm ? 1.12 : 0.95), now);

    src.connect(vGain);
    vGain.connect(this.effectsRack.inputBus);
    src.start(now);

    this.activeVoices[stringIdx] = { src, gain: vGain };

    const delayMs = Math.max(0, (now - this.ctx.currentTime) * 1000);
    if (delayMs < 5) {
      this.callbacks.onVisualPluck?.(stringIdx, fret, midiNote);
    } else {
      setTimeout(() => {
        this.callbacks.onVisualPluck?.(stringIdx, fret, midiNote);
      }, delayMs);
    }
  }

  public strum(fretted: readonly number[], direction: StrumDirection = 'down', velocityScale = 1): void {
    this.init();
    if (!this.isReady || !this.ctx) return;

    const now = this.ctx.currentTime;
    const order = direction === 'down' ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
    const staggerSec = direction === 'down' ? 0.018 : 0.014;
    let offset = 0;

    for (const sIdx of order) {
      const fret = fretted[sIdx];
      if (fret >= 0) {
        const vel = Math.max(0.55, (direction === 'down' ? 0.9 - offset * 0.03 : 0.84 - offset * 0.02) * velocityScale);
        this.pluckString(sIdx, fret, vel, now + offset * staggerSec);
        offset++;
      }
    }
  }

  /**
   * Short damped scratch when a player misses a rhythm note.
   */
  public playMissScratch(): void {
    this.init();
    if (!this.isReady || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private prewarmStarted = false;

  /**
   * Asynchronously synthesizes common open & chord MIDI buffers across idle slices
   * so first strums never spike frame time.
   */
  public prewarmCommonNotes(): void {
    this.init();
    if (!this.isReady || !this.ctx || this.prewarmStarted) return;
    this.prewarmStarted = true;

    const baseTuning = TUNINGS[this.tuning];
    const commonFrets = [0, 1, 2, 3, 4, 5, 7];
    const queue: number[] = [];
    const seen = new Set<number>();
    for (const openMidi of baseTuning) {
      for (const f of commonFrets) {
        const note = openMidi + f + this.pitchOffset;
        if (!seen.has(note)) {
          seen.add(note);
          queue.push(note);
        }
      }
    }

    const isAcoustic = this.ampParams.isAcoustic;
    let idx = 0;
    const step = (): void => {
      if (!this.ctx || idx >= queue.length) return;
      const end = Math.min(queue.length, idx + 2);
      while (idx < end) {
        this.getPluckedBuffer(queue[idx], false, isAcoustic);
        idx++;
      }
      if (idx < queue.length) {
        setTimeout(step, 14);
      }
    };
    setTimeout(step, 16);
  }
}
