export type PresetKey = 'clean' | 'acoustic' | 'crunch' | 'metal' | 'lead';

export interface AmpPreset {
  label: string;
  color: string;
  gain: number;
  tone: number;
  reverb: number;
  delayTime: number;
  delayMix: number;
  acoustic: boolean;
  midScoop: number;
}

export interface AmpParams {
  gain: number;
  tone: number;
  reverb: number;
  delayTime: number;
  delayMix: number;
  master: number;
  isAcoustic: boolean;
  midScoop: number;
}

export const AMP_PRESETS: Record<PresetKey, AmpPreset> = {
  clean: {
    label: 'Clean',
    color: '#38bdf8',
    gain: 14,
    tone: 74,
    reverb: 28,
    delayTime: 320,
    delayMix: 12,
    acoustic: false,
    midScoop: 0,
  },
  acoustic: {
    label: 'Acoustic',
    color: '#f59e0b',
    gain: 0,
    tone: 82,
    reverb: 34,
    delayTime: 260,
    delayMix: 4,
    acoustic: true,
    midScoop: 2,
  },
  crunch: {
    label: 'Crunch',
    color: '#fb923c',
    gain: 56,
    tone: 64,
    reverb: 22,
    delayTime: 280,
    delayMix: 14,
    acoustic: false,
    midScoop: -2,
  },
  metal: {
    label: 'Metal',
    color: '#ef4444',
    gain: 92,
    tone: 60,
    reverb: 16,
    delayTime: 240,
    delayMix: 8,
    acoustic: false,
    midScoop: -8,
  },
  lead: {
    label: 'Solo Lead',
    color: '#c084fc',
    gain: 84,
    tone: 70,
    reverb: 40,
    delayTime: 360,
    delayMix: 28,
    acoustic: false,
    midScoop: 4,
  },
};
