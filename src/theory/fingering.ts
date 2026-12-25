import { STANDARD_TUNING, STRING_COUNT, type FretShape } from './tunings';

/** Fretting-hand finger: 1 index, 2 middle, 3 ring, 4 little. */
export type FingerNumber = 1 | 2 | 3 | 4;

export interface FingerPlacement {
  readonly finger: FingerNumber;
  /** String under the fingertip: 1 (high E) .. 6 (low E), i.e. FretShape index + 1. */
  readonly string: number;
  readonly fret: number;
  /**
   * Last string the finger covers. Equal to `string` for a fingertip; lower for a barre, where the
   * finger lies flat from its tip on `string` across every string down to this one.
   */
  readonly barreToString: number;
}

/** How the fretting hand stops a chord shape: at most one placement per finger, ordered by finger. */
export interface Fingering {
  readonly placements: readonly FingerPlacement[];
  /** Strings that ring open in the shape, which no finger may touch: bit `string - 1` is set for each. */
  readonly openStrings: number;
  /**
   * What to hold instead where a hand cannot manage this fingering on its instrument: a guitar
   * shape on a bass, for instance, comes down to its root. Null where there is nothing simpler.
   */
  readonly simpler: Fingering | null;
}

/** Nothing is fretted: every sounding string is open. */
export const OPEN_FINGERING: Fingering = { placements: [], openStrings: 0, simpler: null };

const FINGER_COUNT = 4;
/**
 * Frets a finger may be above the one it would have with one finger per fret from the lowest
 * fretted fret: what a hand does without thinking, and what it can still be asked to do before a
 * note is given up.
 */
const EASY_STRETCH_FRETS = 1;
const WIDE_STRETCH_FRETS = 2;
/** Frets are encoded as base-26 digits (muted -1 .. fret 24), which keeps a shape's key inside 31 bits. */
const KEY_RADIX = 26;
const BASS_STRING_COUNT = 4;
/** Open strings of a four-string bass as pitch classes, on its E and A strings. */
const BASS_E_PITCH_CLASS = 4;
const BASS_A_PITCH_CLASS = 9;
/** Every pitch class lies within the first seven frets of either the E or the A string. */
const BASS_HIGHEST_ROOT_FRET = 7;

function shapeKey(frets: FretShape): number {
  let key = 0;
  for (let s = 0; s < STRING_COUNT; s++) key = key * KEY_RADIX + frets[s] + 1;
  return key;
}

/** Bit mask of the strings a shape leaves ringing open (see Fingering.openStrings). */
function openStringsOf(frets: FretShape): number {
  let mask = 0;
  for (let s = 0; s < STRING_COUNT; s++) {
    if (frets[s] === 0) mask |= 1 << s;
  }
  return mask;
}

function tip(finger: FingerNumber, string: number, fret: number): FingerPlacement {
  return { finger, string, fret, barreToString: string };
}

function barre(finger: FingerNumber, fromString: number, toString: number, fret: number): FingerPlacement {
  return { finger, string: fromString, fret, barreToString: toString };
}

/** Index on the root, ring and little finger on the fifth and octave two frets above it. */
function powerChord(rootString: number, rootFret: number): FingerPlacement[] {
  return [tip(1, rootString, rootFret), tip(3, rootString - 1, rootFret + 2), tip(4, rootString - 2, rootFret + 2)];
}

/** Textbook fingerings of the shapes the game plays. Anything else goes through the general rule. */
const STANDARD_FINGERINGS: ReadonlyArray<readonly [FretShape, readonly FingerPlacement[]]> = [
  [[0, 0, 1, 2, 2, 0], [tip(1, 3, 1), tip(2, 5, 2), tip(3, 4, 2)]], // E
  [[0, 0, 0, 2, 2, 0], [tip(2, 5, 2), tip(3, 4, 2)]], // Em
  [[0, 2, 2, 2, 0, -1], [tip(1, 4, 2), tip(2, 3, 2), tip(3, 2, 2)]], // A
  [[0, 1, 2, 2, 0, -1], [tip(1, 2, 1), tip(2, 4, 2), tip(3, 3, 2)]], // Am
  [[2, 3, 2, 0, -1, -1], [tip(1, 3, 2), tip(2, 1, 2), tip(3, 2, 3)]], // D
  [[1, 3, 2, 0, -1, -1], [tip(1, 1, 1), tip(2, 3, 2), tip(3, 2, 3)]], // Dm
  [[3, 0, 0, 0, 2, 3], [tip(1, 5, 2), tip(2, 6, 3), tip(3, 1, 3)]], // G
  [[0, 1, 0, 2, 3, -1], [tip(1, 2, 1), tip(2, 4, 2), tip(3, 5, 3)]], // C
  [[1, 1, 2, 3, 3, 1], [barre(1, 6, 1, 1), tip(2, 3, 2), tip(3, 5, 3), tip(4, 4, 3)]], // F
  [[2, 0, 2, 1, 2, -1], [tip(1, 4, 1), tip(2, 5, 2), tip(3, 3, 2), tip(4, 1, 2)]], // B7
  // Power chords on an open root keep the index and middle finger on the two fretted notes.
  [[-1, -1, -1, 2, 2, 0], [tip(1, 5, 2), tip(2, 4, 2)]], // E5
  [[-1, -1, 2, 2, 0, -1], [tip(1, 4, 2), tip(2, 3, 2)]], // A5
  [[-1, -1, -1, 3, 3, 1], powerChord(6, 1)], // F5
  [[-1, -1, -1, 4, 4, 2], powerChord(6, 2)], // F#5
  [[-1, -1, -1, 5, 5, 3], powerChord(6, 3)], // G5
  [[-1, -1, 4, 4, 2, -1], powerChord(5, 2)], // B5
  [[-1, -1, 5, 5, 3, -1], powerChord(5, 3)], // C5
  [[-1, -1, 7, 7, 5, -1], powerChord(5, 5)], // D5
  [[-1, -1, 9, 9, 7, -1], powerChord(5, 7)], // E5 (High)
  [[-1, -1, 12, 12, 10, -1], powerChord(5, 10)], // G5 (High)
];

/**
 * One finger per fret counted from the lowest fretted fret; notes sharing a fret take consecutive
 * fingers from the bass side. Where that would run out of fingers, the notes still to come keep
 * the last fingers and the ones before them are taken by lower fingers, each stretching up by at
 * most `maxStretch` frets. With `barreLowest` the index lies across every string stopped at the
 * lowest fret. Returns null when the shape needs a fifth finger or a wider stretch.
 */
function assignFingers(
  frets: FretShape,
  lowestFret: number,
  highestFret: number,
  barreLowest: boolean,
  maxStretch: number
): FingerPlacement[] | null {
  const placements: FingerPlacement[] = [];
  let nextFinger = 1;
  if (barreLowest) {
    let bassMost = -1;
    let trebleMost = -1;
    for (let s = 0; s < STRING_COUNT; s++) {
      if (frets[s] !== lowestFret) continue;
      if (trebleMost < 0) trebleMost = s;
      bassMost = s;
    }
    placements.push(barre(1, bassMost + 1, trebleMost + 1, lowestFret));
    nextFinger = 2;
  }

  const firstFret = barreLowest ? lowestFret + 1 : lowestFret;
  let remaining = 0;
  for (const fret of frets) {
    if (fret >= firstFret) remaining++;
  }
  for (let fret = firstFret; fret <= highestFret; fret++) {
    for (let s = STRING_COUNT - 1; s >= 0; s--) {
      if (frets[s] !== fret) continue;
      const perFret = fret - lowestFret + 1;
      const finger = Math.max(nextFinger, Math.min(perFret, FINGER_COUNT - remaining + 1));
      if (finger > FINGER_COUNT || perFret - finger > maxStretch) return null;
      placements.push(tip(finger as FingerNumber, s + 1, fret));
      nextFinger = finger + 1;
      remaining--;
    }
  }
  return placements;
}

/**
 * Last resort for shapes no hand can play as written: every group of notes in one fret is flattened
 * under a single finger, fingers keep to one per fret as far as four of them reach, and whatever is
 * still left over after the little finger stays unfretted.
 */
function assignCompressed(frets: FretShape, lowestFret: number, highestFret: number): FingerPlacement[] {
  const placements: FingerPlacement[] = [];
  let nextFinger = 1;
  for (let fret = lowestFret; fret <= highestFret && nextFinger <= FINGER_COUNT; fret++) {
    let bassMost = -1;
    let trebleMost = -1;
    for (let s = 0; s < STRING_COUNT; s++) {
      if (frets[s] !== fret) continue;
      if (trebleMost < 0) trebleMost = s;
      bassMost = s;
    }
    if (bassMost < 0) continue;
    const finger = Math.min(FINGER_COUNT, Math.max(nextFinger, fret - lowestFret + 1));
    placements.push(barre(finger as FingerNumber, bassMost + 1, trebleMost + 1, fret));
    nextFinger = finger + 1;
  }
  return placements;
}

function deriveFingering(frets: FretShape): Fingering {
  let lowestFret = Infinity;
  let highestFret = 0;
  for (const fret of frets) {
    if (fret <= 0) continue;
    lowestFret = Math.min(lowestFret, fret);
    highestFret = Math.max(highestFret, fret);
  }
  if (highestFret === 0) return OPEN_FINGERING;

  let stoppedAtLowest = 0;
  let bassMost = -1;
  for (let s = 0; s < STRING_COUNT; s++) {
    if (frets[s] !== lowestFret) continue;
    stoppedAtLowest++;
    bassMost = s;
  }
  // A barring index comes over the treble edge of the neck and lies on every string from the first
  // to the bass-most one it stops, so an open string anywhere under it would be silenced.
  let openUnderBarre = false;
  for (let s = 0; s <= bassMost; s++) openUnderBarre ||= frets[s] === 0;

  // A barre where the lowest fret takes one, else a finger per note; a wide stretch before a barre
  // that silences an open string, and that before notes are flattened together or dropped.
  const canBarre = stoppedAtLowest >= 2;
  const placements =
    (canBarre && !openUnderBarre ? assignFingers(frets, lowestFret, highestFret, true, EASY_STRETCH_FRETS) : null) ??
    assignFingers(frets, lowestFret, highestFret, false, EASY_STRETCH_FRETS) ??
    (canBarre && !openUnderBarre ? assignFingers(frets, lowestFret, highestFret, true, WIDE_STRETCH_FRETS) : null) ??
    assignFingers(frets, lowestFret, highestFret, false, WIDE_STRETCH_FRETS) ??
    (canBarre ? assignFingers(frets, lowestFret, highestFret, true, WIDE_STRETCH_FRETS) : null) ??
    assignCompressed(frets, lowestFret, highestFret);
  return { placements, openStrings: openStringsOf(frets), simpler: null };
}

const guitarFingerings = new Map<number, Fingering>(
  STANDARD_FINGERINGS.map(([frets, placements]) => [shapeKey(frets), { placements, openStrings: openStringsOf(frets), simpler: null }])
);
const bassFingerings = new Map<number, Fingering>();
const bassNoteFingerings = new Map<number, Fingering>();

/**
 * Fretting-hand fingering of a chord shape on a six-string guitar. Equal shapes return the same
 * object, so callers can cache on its identity.
 */
export function fingeringFor(frets: FretShape): Fingering {
  const key = shapeKey(frets);
  let fingering = guitarFingerings.get(key);
  if (!fingering) {
    fingering = deriveFingering(frets);
    guitarFingerings.set(key, fingering);
  }
  return fingering;
}

/** Lowest fret on a bass E or A string that sounds the pitch class of `midi` without using an open string. */
function bassRootPlacement(midi: number): FingerPlacement {
  const pitchClass = ((midi % 12) + 12) % 12;
  const onE = (pitchClass - BASS_E_PITCH_CLASS + 12) % 12;
  const onA = (pitchClass - BASS_A_PITCH_CLASS + 12) % 12;
  const playable = (fret: number): boolean => fret >= 1 && fret <= BASS_HIGHEST_ROOT_FRET;
  const useA = playable(onA) && (!playable(onE) || onA < onE);
  return tip(1, useA ? 5 : 6, useA ? onA : onE);
}

/**
 * Fingering of a guitar chord shape on a four-string bass, whose strings are guitar strings 6 to 3
 * an octave down: the part of the guitar fingering that lies on those strings (string numbers stay
 * in six-string numbering). A shape that leaves nothing there gets its root on the E or A string.
 */
export function bassFingeringFor(frets: FretShape): Fingering {
  const key = shapeKey(frets);
  let fingering = bassFingerings.get(key);
  if (fingering) return fingering;

  const highestBassString = STRING_COUNT - BASS_STRING_COUNT + 1;
  const onGuitar = fingeringFor(frets).placements;
  const placements: FingerPlacement[] = [];
  for (const placement of onGuitar) {
    if (placement.string < highestBassString) continue;
    placements.push({ ...placement, barreToString: Math.max(placement.barreToString, highestBassString) });
  }
  // The chord's root is its lowest sounding string.
  let rootString = STRING_COUNT - 1;
  while (rootString > 0 && frets[rootString] < 0) rootString--;
  const root = bassNoteFingering(STANDARD_TUNING[rootString] + frets[rootString]);
  if (onGuitar.length === 0) fingering = OPEN_FINGERING;
  else if (placements.length === 0) fingering = root;
  else {
    // The open strings a bass has: those of the guitar's four lowest.
    const openStrings = openStringsOf(frets) & (((1 << BASS_STRING_COUNT) - 1) << (STRING_COUNT - BASS_STRING_COUNT));
    // A bass string is much longer than a guitar's, so a shape that leaves several fingers down
    // may be out of a hand's reach. The root alone, which is what a bassist plays under the chord
    // anyway, is there to fall back on; a root that rings open needs no finger at all.
    const rootAlone = frets[rootString] === 0 ? OPEN_FINGERING : root;
    fingering = { placements, openStrings, simpler: placements.length > 1 ? rootAlone : null };
  }
  bassFingerings.set(key, fingering);
  return fingering;
}

/** Number of pitch classes, and so of different fingerings bassNoteFingering can return. */
export const BASS_NOTE_COUNT = 12;

/** One finger stopping a single bass note (any octave of `midi`) low on the E or A string. */
export function bassNoteFingering(midi: number): Fingering {
  const pitchClass = ((midi % 12) + 12) % 12;
  let fingering = bassNoteFingerings.get(pitchClass);
  if (!fingering) {
    fingering = { placements: [bassRootPlacement(midi)], openStrings: 0, simpler: null };
    bassNoteFingerings.set(pitchClass, fingering);
  }
  return fingering;
}
