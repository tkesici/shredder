export type TuningKey = 'standard' | 'dropD' | 'ebStandard';

/**
 * Tunings ordered from String 1 (High E) to String 6 (Low E)
 * MIDI note numbers: E4=64, B3=59, G3=55, D3=50, A2=45, E2=40
 */
export const TUNINGS: Record<TuningKey, readonly [number, number, number, number, number, number]> = {
  standard: [64, 59, 55, 50, 45, 40],
  dropD: [64, 59, 55, 50, 45, 38],
  ebStandard: [63, 58, 54, 49, 44, 39],
};

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function midiToNoteName(midi: number): string {
  const name = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}
