export const STRING_COUNT = 6;

/** Six fret numbers ordered String 1 (high E) to String 6 (low E); -1 marks a muted string. */
export type FretShape = readonly [number, number, number, number, number, number];

/** Standard tuning as MIDI notes, ordered String 1 (E4) to String 6 (E2). */
export const STANDARD_TUNING: FretShape = [64, 59, 55, 50, 45, 40];

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}
