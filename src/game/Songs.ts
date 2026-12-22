import type { PresetKey } from '../audio/AmpPresets';
import type { FretShape } from '../theory/tunings';

export type LaneIndex = 0 | 1 | 2 | 3;
export const LANE_COUNT = 4;

/** Per-note progress while a song is playing; kept outside the (immutable) chart. */
export const NOTE_PENDING = 0;
export const NOTE_HIT = 1;
export const NOTE_MISSED = 2;

export interface RhythmNote {
  timeSec: number;
  lane: LaneIndex;
  label: string;
  frets: FretShape;
  isStar: boolean;
}

export interface BackingStep {
  timeSec: number;
  kick: boolean;
  snare: boolean;
  hat: boolean;
  openHat: boolean;
  crash: boolean;
  /** Undefined on steps where the bass rests. */
  bassMidi?: number;
  bassDur: number;
  isDownbeat: boolean;
}

export interface ConcertSong {
  id: string;
  title: string;
  subtitle: string;
  difficulty: string;
  bpm: number;
  preset: PresetKey;
  durationSec: number;
  /** Sorted by timeSec. */
  notes: readonly RhythmNote[];
  /** Sorted by timeSec. */
  backing: readonly BackingStep[];
}

interface ProgressionBar {
  label: string;
  bassMidi: number;
  frets: FretShape;
  pattern: ReadonlyArray<{ eighthOffset: number; lane: LaneIndex; isStar?: boolean }>;
}

const MIN_LEAD_IN_SEC = 2.0;
const OUTRO_SEC = 2.2;

function buildSong(
  id: string,
  title: string,
  subtitle: string,
  difficulty: string,
  bpm: number,
  preset: PresetKey,
  bars: readonly ProgressionBar[],
  repeatCount: number
): ConcertSong {
  const beatSec = 60 / bpm;
  const eighthSec = beatSec / 2;
  // Runway before the first note: long enough for the highway to scroll in and for a full
  // four-beat count-in, even at slow tempos.
  const leadInSec = Math.max(MIN_LEAD_IN_SEC, 4 * beatSec + 0.2);

  const notes: RhythmNote[] = [];
  const backing: BackingStep[] = [];

  // Count-in hi-hats during the lead-in runway
  for (let i = 0; i < 4; i++) {
    backing.push({
      timeSec: leadInSec - (4 - i) * beatSec,
      kick: false,
      snare: false,
      hat: true,
      openHat: false,
      crash: false,
      bassDur: 0,
      isDownbeat: i === 0,
    });
  }

  let currentTime = leadInSec;
  for (let rep = 0; rep < repeatCount; rep++) {
    for (let barIdx = 0; barIdx < bars.length; barIdx++) {
      const bar = bars[barIdx];
      const isSectionStart = barIdx === 0;

      // 8 eighth-notes per 4/4 bar
      for (let e = 0; e < 8; e++) {
        const t = currentTime + e * eighthSec;
        const kick = e === 0 || e === 3 || e === 4;
        const snare = e === 2 || e === 6;
        const openHat = e === 7;
        const hat = !openHat;
        const crash = isSectionStart && e === 0;
        const playBass = e === 0 || e === 2 || e === 4 || e === 6;

        backing.push({
          timeSec: t,
          kick,
          snare,
          hat,
          openHat,
          crash,
          bassMidi: playBass ? bar.bassMidi : undefined,
          bassDur: eighthSec * 1.6,
          isDownbeat: e % 2 === 0,
        });
      }

      for (const hit of bar.pattern) {
        notes.push({
          timeSec: currentTime + hit.eighthOffset * eighthSec,
          lane: hit.lane,
          label: bar.label,
          frets: bar.frets,
          isStar: hit.isStar === true,
        });
      }

      currentTime += 8 * eighthSec;
    }
  }

  notes.sort((a, b) => a.timeSec - b.timeSec);

  return {
    id,
    title,
    subtitle,
    difficulty,
    bpm,
    preset,
    durationSec: currentTime + OUTRO_SEC,
    notes,
    backing,
  };
}

export function createConcertSongs(): ConcertSong[] {
  // 1. Midnight Echoes — Classic Stadium Rock (108 BPM)
  const song1 = buildSong(
    'midnight-echoes',
    'Midnight Echoes',
    'Stadium Rock • Em - C - G - D',
    'Easy',
    108,
    'crunch',
    [
      {
        label: 'Em',
        bassMidi: 40, // E2
        frets: [0, 0, 0, 2, 2, 0],
        pattern: [
          { eighthOffset: 0, lane: 0 },
          { eighthOffset: 2, lane: 0 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 6, lane: 2 },
        ],
      },
      {
        label: 'C',
        bassMidi: 36, // C2
        frets: [0, 1, 0, 2, 3, -1],
        pattern: [
          { eighthOffset: 0, lane: 1 },
          { eighthOffset: 2, lane: 2 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 6, lane: 3, isStar: true },
        ],
      },
      {
        label: 'G',
        bassMidi: 43, // G2
        frets: [3, 0, 0, 0, 2, 3],
        pattern: [
          { eighthOffset: 0, lane: 2 },
          { eighthOffset: 2, lane: 2 },
          { eighthOffset: 4, lane: 3 },
          { eighthOffset: 6, lane: 1 },
        ],
      },
      {
        label: 'D',
        bassMidi: 38, // D2
        frets: [2, 3, 2, 0, -1, -1],
        pattern: [
          { eighthOffset: 0, lane: 3 },
          { eighthOffset: 2, lane: 2 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 6, lane: 0, isStar: true },
        ],
      },
    ],
    6
  );

  // 2. Iron Horizon — Energetic Hard Rock / Lead (122 BPM)
  const song2 = buildSong(
    'iron-horizon',
    'Iron Horizon',
    'Hard Rock • Am - G - F - E',
    'Medium',
    122,
    'lead',
    [
      {
        label: 'Am',
        bassMidi: 45, // A2
        frets: [0, 1, 2, 2, 0, -1],
        pattern: [
          { eighthOffset: 0, lane: 0 },
          { eighthOffset: 2, lane: 1 },
          { eighthOffset: 3, lane: 2 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 6, lane: 3 },
        ],
      },
      {
        label: 'G',
        bassMidi: 43,
        frets: [3, 0, 0, 0, 2, 3],
        pattern: [
          { eighthOffset: 0, lane: 2 },
          { eighthOffset: 2, lane: 1 },
          { eighthOffset: 4, lane: 2 },
          { eighthOffset: 6, lane: 3, isStar: true },
          { eighthOffset: 7, lane: 2 },
        ],
      },
      {
        label: 'F',
        bassMidi: 41,
        frets: [1, 1, 2, 3, 3, 1],
        pattern: [
          { eighthOffset: 0, lane: 1 },
          { eighthOffset: 2, lane: 0 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 5, lane: 2 },
          { eighthOffset: 6, lane: 3 },
        ],
      },
      {
        label: 'E',
        bassMidi: 40,
        frets: [0, 0, 1, 2, 2, 0],
        pattern: [
          { eighthOffset: 0, lane: 3, isStar: true },
          { eighthOffset: 2, lane: 2 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 6, lane: 0 },
          { eighthOffset: 7, lane: 1 },
        ],
      },
    ],
    6
  );

  // 3. Voltage Overload — Fast High-Gain Metal (136 BPM)
  const song3 = buildSong(
    'voltage-overload',
    'Voltage Overload',
    'High-Gain Metal • E5 - G5 - A5 - B5',
    'Hard',
    136,
    'metal',
    [
      {
        label: 'E5',
        bassMidi: 40,
        frets: [-1, -1, -1, 2, 2, 0],
        pattern: [
          { eighthOffset: 0, lane: 0 },
          { eighthOffset: 1, lane: 0 },
          { eighthOffset: 2, lane: 1 },
          { eighthOffset: 4, lane: 0 },
          { eighthOffset: 5, lane: 2 },
          { eighthOffset: 6, lane: 3 },
        ],
      },
      {
        label: 'G5',
        bassMidi: 43,
        frets: [-1, -1, -1, 5, 5, 3],
        pattern: [
          { eighthOffset: 0, lane: 1 },
          { eighthOffset: 2, lane: 2 },
          { eighthOffset: 3, lane: 3 },
          { eighthOffset: 4, lane: 2 },
          { eighthOffset: 6, lane: 1, isStar: true },
        ],
      },
      {
        label: 'A5',
        bassMidi: 45,
        frets: [-1, -1, 2, 2, 0, -1],
        pattern: [
          { eighthOffset: 0, lane: 2 },
          { eighthOffset: 1, lane: 2 },
          { eighthOffset: 2, lane: 3 },
          { eighthOffset: 4, lane: 1 },
          { eighthOffset: 6, lane: 0 },
          { eighthOffset: 7, lane: 1 },
        ],
      },
      {
        label: 'B5',
        bassMidi: 47,
        frets: [-1, -1, 4, 4, 2, -1],
        pattern: [
          { eighthOffset: 0, lane: 3, isStar: true },
          { eighthOffset: 2, lane: 2 },
          { eighthOffset: 3, lane: 1 },
          { eighthOffset: 4, lane: 3 },
          { eighthOffset: 6, lane: 2 },
        ],
      },
    ],
    6
  );

  return [song1, song2, song3];
}
