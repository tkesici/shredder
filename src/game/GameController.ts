import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import type { AudioEngine, StrumDirection } from '../audio/AudioEngine';
import type { BandAndCrowdAudio } from '../audio/BandAndCrowdAudio';
import { CHORD_BANKS, type ChordBankKey, type ChordDefinition } from '../theory/chords';
import { midiToNoteName, STANDARD_TUNING, STRING_COUNT } from '../theory/tunings';
import type { LaneKeyLabels, RhythmHighway } from '../ui/RhythmHighway';
import { GUITAR_CATALOG, type GuitarId, type VenueId } from './AssetLoader';
import {
  createConcertSongs,
  LANE_COUNT,
  NOTE_HIT,
  NOTE_MISSED,
  NOTE_PENDING,
  type BackingStep,
  type ConcertSong,
  type LaneIndex,
} from './Songs';
import { CAMERA_MODE_LABELS, type CameraMode, type StageScene } from './StageScene';

export type GameMode = 'freeplay' | 'rhythm';
export type MoveScheme = 'arrows' | 'wasd';

/** Everything the HUD shows. Emitted at most once per frame, and only after something changed. */
export interface HudSnapshot {
  mode: GameMode;
  moveScheme: MoveScheme;
  preset: PresetKey;
  guitarId: GuitarId;
  venueId: VenueId;
  chordBank: ChordBankKey;
  backingBandOn: boolean;
  bandStyle: BandStyle;
  /** How fast a held string key repeats, in beats per minute of sixteenth notes. */
  tremoloBpm: number;
  lastReadout: string;
  /** The chord that Space strums (the last one picked), named as in its bank. */
  activeChordName: string;
  /** Counts strums, so the HUD can show each one even when the chord stays the same. */
  strumCount: number;
  score: number;
  combo: number;
  selectedSongId: string;
  rhythmPlaying: boolean;
  songProgressPct: number;
  cameraMode: CameraMode;
}

export interface SongFinishStats {
  songTitle: string;
  score: number;
  maxCombo: number;
  accuracyPct: number;
  hypePct: number;
  stars: number;
}

export interface GameControllerCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onSongFinished: (stats: SongFinishStats) => void;
  onToast: (msg: string) => void;
  onToggleMinimalHud?: () => void;
  onToggleRigDrawer?: () => void;
  /** Opens the settings drawer, which pauses a running song, unless a dialog is open already. */
  onPauseSong?: () => void;
}

/** Lane keys per control scheme, as physical key codes so they survive any keyboard layout. */
const LANE_CODES: Record<MoveScheme, readonly string[]> = {
  arrows: ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
  wasd: ['KeyJ', 'KeyK', 'KeyL', 'KeyU'],
};
export const LANE_KEY_LABELS: Record<MoveScheme, LaneKeyLabels> = {
  arrows: ['A', 'S', 'D', 'F'],
  wasd: ['J', 'K', 'L', 'U'],
};
const MOVE_CODES: Record<MoveScheme, { left: string; right: string; forward: string; back: string }> = {
  arrows: { left: 'ArrowLeft', right: 'ArrowRight', forward: 'ArrowUp', back: 'ArrowDown' },
  wasd: { left: 'KeyA', right: 'KeyD', forward: 'KeyW', back: 'KeyS' },
};
/** Keys whose browser default (scrolling, activating the focused element) must not fire in-game. */
const DEFAULT_PREVENTED_CODES: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Space',
  'Enter',
]);

const PERFECT_WINDOW_SEC = 0.09;
const GOOD_WINDOW_SEC = 0.175;
const SONG_START_DELAY_SEC = 0.08;
/**
 * How far ahead of the audio clock backing hits are scheduled. Frames longer than this make the
 * band stumble, so it is generous enough to ride out slow frames and short hitches.
 */
const SCHEDULE_AHEAD_SEC = 0.2;
/** Backing hits that are already this late (after a long stall) are dropped, not played in a burst. */
const MAX_LATE_SEC = 0.12;
export type BandStyle = 'rock' | 'metal' | 'acoustic';

/** A one-bar freeplay groove in sixteenth notes: 'x' plays on that step. */
interface Groove {
  bpm: number;
  kick: string;
  snare: string;
  hat: string;
  openHat: string;
  bass: string;
  bassSec: number;
  /** A crash on the first beat of every this many bars, 0 for none. */
  crashEveryBars: number;
  /** Overall loudness of the kit, and of kicks that fall off the beat. */
  level: number;
  offbeatKickLevel: number;
}

const GROOVES: Record<BandStyle, Groove> = {
  rock: {
    bpm: 118,
    kick: 'x.....x.x.....x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x...',
    openHat: '..............x.',
    bass: 'x.x.x.x.x.x.x.x.',
    bassSec: 0.22,
    crashEveryBars: 4,
    level: 1,
    offbeatKickLevel: 0.85,
  },
  metal: {
    bpm: 152,
    kick: 'xxxxxxxxxxxxxxxx',
    snare: '....x.......x...',
    hat: '................',
    openHat: 'x...x...x...x...',
    bass: 'x.x.x.x.x.x.x.x.',
    bassSec: 0.14,
    crashEveryBars: 2,
    level: 1,
    offbeatKickLevel: 0.6,
  },
  acoustic: {
    bpm: 92,
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    openHat: '................',
    bass: 'x.......x.x.....',
    bassSec: 0.5,
    crashEveryBars: 0,
    level: 0.5,
    offbeatKickLevel: 0.8,
  },
};
const GROOVE_STEPS = 16;
export const TREMOLO_BPM_MIN = 60;
export const TREMOLO_BPM_MAX = 240;
const TREMOLO_BPM_DEFAULT = 140;
/** A held string repeats only after this long, so that a normal tap never plays twice. */
const TREMOLO_MIN_HOLD_SEC = 0.2;
/** Space strums alternate down and up while they come this close together. */
const ALTERNATE_STRUM_SEC = 0.32;
const STORAGE_BAND_STYLE = 'shredder.bandStyle';
const STORAGE_TREMOLO_BPM = 'shredder.tremoloBpm';

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing: the choice lasts until the page closes
  }
}

function storedBandStyle(): BandStyle {
  const v = readStored(STORAGE_BAND_STYLE);
  return v === 'metal' || v === 'acoustic' ? v : 'rock';
}

function clampTremoloBpm(bpm: number): number {
  return Number.isFinite(bpm) ? Math.round(Math.min(TREMOLO_BPM_MAX, Math.max(TREMOLO_BPM_MIN, bpm))) : TREMOLO_BPM_DEFAULT;
}
const HYPE_FLOOR_FREEPLAY = 0.24;
const HYPE_FLOOR_RHYTHM = 0.08;
const NEAR_CROWD_BONUS = 1.25;
const CHEER_COMBO_INTERVAL = 12;
const CHEER_COOLDOWN_MS = 2600;
const PROGRESS_HUD_INTERVAL_SEC = 0.1;
const MAX_FRAME_DT_SEC = 0.05;
const BEAT_QUEUE_SIZE = 16;
const BASS_QUEUE_SIZE = 16;
/** Minimum accuracy (%) for 5, 4, 3 and 2 stars. */
const AUDIO_UNAVAILABLE_NOTICE = 'Audio is unavailable in this browser';
const STAR_THRESHOLDS = [92, 80, 65, 45] as const;

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable;
}

function isActivatableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'BUTTON' || target.tagName === 'A');
}

/** 1-9 for the digit row and the numpad, 0 for any other key. */
function digitFromCode(code: string): number {
  if (code.length === 6 && code.startsWith('Digit')) return code.charCodeAt(5) - 48;
  if (code.length === 7 && code.startsWith('Numpad')) {
    const n = code.charCodeAt(6) - 48;
    return n >= 1 && n <= 9 ? n : 0;
  }
  return 0;
}

/**
 * Game rules and input: freeplay, rhythm mode, backing groove, scoring and crowd hype.
 * Translates keyboard/UI actions into calls on AudioEngine, BandAndCrowdAudio, StageScene and
 * RhythmHighway, and reports state to the HUD through callbacks.
 *
 * Timing: everything musical runs on the AudioContext clock. The frame loop only looks a short
 * way ahead and schedules; it never accumulates frame deltas into musical time.
 */
export class GameController {
  public readonly songs: readonly ConcertSong[] = createConcertSongs();

  private readonly audio: AudioEngine;
  private readonly bandAudio: BandAndCrowdAudio;
  private readonly stage: StageScene;
  private readonly highway: RhythmHighway;
  private readonly callbacks: GameControllerCallbacks;

  private mode: GameMode = 'freeplay';
  private moveScheme: MoveScheme = 'wasd';
  private preset: PresetKey = 'clean';
  private guitarId: GuitarId = 'strat';
  /** Semitones the current guitar sounds away from standard tuning (an octave down on the bass). */
  private pitchOffset = 0;
  private venueId: VenueId = 'hall';
  private chordBank: ChordBankKey = 'open';
  private backingBandOn = true;
  private bandStyle: BandStyle = storedBandStyle();
  private grooveBar = 0;
  private tremoloBpm = clampTremoloBpm(Number(readStored(STORAGE_TREMOLO_BPM) ?? TREMOLO_BPM_DEFAULT));
  /** String keys being held, by physical key: the string and when it sounds again. */
  private readonly heldStrings = new Map<string, { stringIdx: number; nextSec: number }>();
  private lastSpaceStrumSec = -1;
  private lastStrumUp = true;

  private activeChord: ChordDefinition = CHORD_BANKS.open[1];
  private lastReadout = this.activeChord.name;
  private strumCount = 0;

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private hype = 0.3;
  private hitsCount = 0;
  private missesCount = 0;
  private nearCrowd = false;
  private lastCheerMs = 0;

  // Rhythm mode
  private song: ConcertSong = this.songs[0];
  private noteStates = new Uint8Array(this.song.notes.length);
  /** Index of the first note that can still be hit; everything before it is resolved. */
  private noteCursor = 0;
  private nextBackingIdx = 0;
  private rhythmPlaying = false;
  private songStartAudioTime = 0;
  private songElapsed = 0;

  // Freeplay backing groove (eighth-note steps of a one-bar pattern)
  private nextGrooveTime = 0;
  private grooveStep = 0;
  private grooveRootMidi = STANDARD_TUNING[5];

  // Stage beat pulses are scheduled with the audio and fired when their time arrives
  private readonly beatTimes = new Float64Array(BEAT_QUEUE_SIZE);
  private readonly beatDownbeats = new Uint8Array(BEAT_QUEUE_SIZE);
  private beatHead = 0;
  private beatCount = 0;

  // Bass notes are queued the same way, so the bassist frets each one as it sounds
  private readonly bassTimes = new Float64Array(BASS_QUEUE_SIZE);
  private readonly bassNotes = new Uint8Array(BASS_QUEUE_SIZE);
  private bassHead = 0;
  private bassCount = 0;

  private readonly pressedCodes = new Set<string>();
  /** Lane each physical key is currently holding down. */
  private readonly heldLanes = new Map<string, LaneIndex>();
  private playInputEnabled = true;

  private running = false;
  private audioUnavailableNoticed = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private hudDirty = false;
  private progressHudTimer = 0;

  constructor(
    audio: AudioEngine,
    bandAudio: BandAndCrowdAudio,
    stage: StageScene,
    highway: RhythmHighway,
    callbacks: GameControllerCallbacks
  ) {
    this.audio = audio;
    this.bandAudio = bandAudio;
    this.stage = stage;
    this.highway = highway;
    this.callbacks = callbacks;

    this.audio.applyPreset(this.preset);
  }

  /** Starts the frame loop and input handling. Safe to call more than once. */
  public start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.onFrame);
    this.flushHud();
  }

  public dispose(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.releaseAllInput();
  }

  public setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.resetSongProgress();
    this.resetScore();
    this.highway.releaseAllLanes();
    if (mode === 'rhythm') {
      this.setPreset(this.song.preset);
    } else {
      this.restartGroove();
    }
    this.markHudDirty();
  }

  public toggleMode(): void {
    this.setMode(this.mode === 'freeplay' ? 'rhythm' : 'freeplay');
  }

  /**
   * Gates the keys that play or move (strum, chords, strings, lanes, jump, walking), e.g. while
   * a dialog covers the stage. Shortcuts such as Esc, camera or palm mute keep working.
   */
  public setPlayInputEnabled(enabled: boolean): void {
    if (this.playInputEnabled === enabled) return;
    this.playInputEnabled = enabled;
    if (!enabled) this.releaseAllInput();
    this.syncAudioHold();
  }

  public toggleMoveScheme(): void {
    this.moveScheme = this.moveScheme === 'arrows' ? 'wasd' : 'arrows';
    this.releaseAllInput();
    this.callbacks.onToast(`Controls: ${this.moveScheme === 'arrows' ? 'Arrow Keys' : 'WASD Movement'}`);
    this.markHudDirty();
  }

  public toggleChordBank(): void {
    this.chordBank = this.chordBank === 'open' ? 'power' : 'open';
    this.activeChord = CHORD_BANKS[this.chordBank][0];
    this.lastReadout = this.activeChord.name;
    this.callbacks.onToast(this.chordBank === 'open' ? 'Open Chords Selected' : 'Rock Power Chords Selected');
    this.markHudDirty();
  }

  /** The backing band's style, or off. */
  public setBand(style: BandStyle | 'off'): void {
    const on = style !== 'off';
    if (on && style !== this.bandStyle) {
      this.bandStyle = style;
      writeStored(STORAGE_BAND_STYLE, style);
      this.restartGroove();
    }
    if (on !== this.backingBandOn) {
      this.backingBandOn = on;
      if (on) this.restartGroove();
    }
    this.markHudDirty();
  }

  public setTremoloBpm(bpm: number): void {
    const next = clampTremoloBpm(bpm);
    if (next === this.tremoloBpm) return;
    this.tremoloBpm = next;
    writeStored(STORAGE_TREMOLO_BPM, String(next));
    this.markHudDirty();
  }

  public toggleBackingBand(): void {
    this.backingBandOn = !this.backingBandOn;
    if (this.backingBandOn) this.restartGroove();
    const styleName = this.bandStyle[0].toUpperCase() + this.bandStyle.slice(1);
    this.callbacks.onToast(this.backingBandOn ? `Backing band: ${styleName}` : 'Backing band: Off');
    this.markHudDirty();
  }

  public applyPreset(preset: PresetKey, notify = true): void {
    this.setPreset(preset);
    if (notify) this.callbacks.onToast(AMP_PRESETS[preset].label);
  }

  public cycleCamera(): void {
    const mode = this.stage.cycleCameraMode();
    this.callbacks.onToast(`Camera: ${CAMERA_MODE_LABELS[mode]}`);
    this.markHudDirty();
  }

  public setCameraMode(mode: CameraMode): void {
    this.stage.setCameraMode(mode);
    this.markHudDirty();
  }

  public setGuitarId(id: GuitarId): void {
    this.guitarId = id;
    this.pitchOffset = GUITAR_CATALOG.find((g) => g.id === id)?.pitchOffset ?? 0;
    this.audio.setPitchOffset(this.pitchOffset);
    this.markHudDirty();
  }

  public setVenueId(id: VenueId): void {
    this.venueId = id;
    this.markHudDirty();
  }

  public triggerZoneChange(nearCrowd: boolean): void {
    this.nearCrowd = nearCrowd;
  }

  public selectSong(songId: string): void {
    const song = this.songs.find((s) => s.id === songId);
    if (!song) return;
    this.song = song;
    this.noteStates = new Uint8Array(song.notes.length);
    this.resetSongProgress();
    this.setPreset(song.preset);
    this.markHudDirty();
  }

  public startOrRestartSong(): void {
    const alreadyNoticed = this.audioUnavailableNoticed;
    this.initAudio();
    if (!this.audio.isReady) {
      // initAudio has just told the player if this is the first time audio turned out impossible
      if (alreadyNoticed || !this.audio.isUnavailable) this.callbacks.onToast(AUDIO_UNAVAILABLE_NOTICE);
      return;
    }
    this.mode = 'rhythm';
    this.setPreset(this.song.preset);
    this.resetSongProgress();
    this.resetScore();
    this.hype = Math.max(0.35, this.hype);

    this.songStartAudioTime = this.audio.getCurrentTime() + SONG_START_DELAY_SEC;
    this.songElapsed = -SONG_START_DELAY_SEC;
    this.rhythmPlaying = true;
    // Started from behind a dialog (Replay, or Play reached with the keyboard), the song waits for it to close
    this.syncAudioHold();
    this.markHudDirty();
  }

  public stopSong(): void {
    this.resetSongProgress();
    this.markHudDirty();
  }

  private selectAndStrumChord(chord: ChordDefinition, direction: StrumDirection = 'down'): void {
    this.activeChord = chord;
    this.lastReadout = chord.name;
    this.strumCount++;

    this.audio.strum(chord.frets, direction);
    this.stage.triggerGuitarHit(direction, chord.frets);

    // The backing bass follows the lowest sounding string of the last chord
    for (let s = STRING_COUNT - 1; s >= 0; s--) {
      if (chord.frets[s] >= 0) {
        this.grooveRootMidi = STANDARD_TUNING[s] + chord.frets[s];
        break;
      }
    }

    if (this.mode === 'freeplay') this.rewardFreeplayHit(16, 0.032);
    this.markHudDirty();
  }

  private pluckSingleString(stringIdx: number, when?: number): void {
    const fret = Math.max(0, this.activeChord.frets[stringIdx]);
    this.audio.pluckString(stringIdx, fret, 0.88, when);
    this.lastReadout = `${midiToNoteName(STANDARD_TUNING[stringIdx] + fret + this.pitchOffset)} · ${this.activeChord.name}`;
    this.stage.triggerGuitarHit('down', this.activeChord.frets, stringIdx);

    if (this.mode === 'freeplay') this.rewardFreeplayHit(8, 0.018);
    this.markHudDirty();
  }

  private triggerRockShowJump(): void {
    if (!this.stage.triggerRockJump(this.activeChord.frets)) return;
    this.audio.strum(this.activeChord.frets, 'down', 1.1);
    this.hype = Math.min(1, this.hype + 0.05);
  }

  public hitRhythmLane(lane: LaneIndex): void {
    this.initAudio();
    this.highway.triggerLaneFlash(lane);

    if (this.mode !== 'rhythm' || !this.rhythmPlaying) {
      // No song running: the lanes simply play the first four chords of the bank
      this.selectAndStrumChord(CHORD_BANKS[this.chordBank][lane]);
      return;
    }

    // Judge against the audio clock at the moment of the key press, not the last frame's
    // snapshot, so accuracy does not depend on the frame rate.
    const elapsed = this.audio.getCurrentTime() - this.songStartAudioTime;

    // Earliest pending note on this lane inside the GOOD window. Not the closest one: with two
    // notes on a lane closer together than the window, a late press on the first would otherwise
    // take the second, leaving the first to be missed and the press meant for the second to be wrong.
    const notes = this.song.notes;
    let candidate = -1;
    let bestDiff = Infinity;
    for (let i = this.noteCursor; i < notes.length; i++) {
      const offset = notes[i].timeSec - elapsed;
      if (offset > GOOD_WINDOW_SEC) break;
      if (this.noteStates[i] !== NOTE_PENDING || notes[i].lane !== lane) continue;
      const diff = Math.abs(offset);
      if (diff <= GOOD_WINDOW_SEC) {
        bestDiff = diff;
        candidate = i;
        break;
      }
    }

    if (candidate === -1) {
      this.registerMiss('WRONG NOTE', 0.025);
      this.audio.playMissScratch();
      return;
    }

    const note = notes[candidate];
    this.noteStates[candidate] = NOTE_HIT;
    const isPerfect = bestDiff <= PERFECT_WINDOW_SEC;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.hitsCount++;

    this.lastReadout = note.label;
    this.audio.strum(note.frets, 'down', isPerfect ? 1.05 : 0.88);
    this.stage.triggerGuitarHit('down', note.frets);

    const comboMultiplier = Math.min(4, 1 + Math.floor(this.combo / 8));
    const points = ((isPerfect ? 150 : 90) + (note.isStar ? 100 : 0)) * comboMultiplier;
    this.score += points;

    const hypeGain = (isPerfect ? 0.045 : 0.026) * (this.nearCrowd ? NEAR_CROWD_BONUS : 1);
    this.hype = Math.min(1, this.hype + hypeGain);

    if (note.isStar || this.combo % CHEER_COMBO_INTERVAL === 0) this.triggerMilestoneCheer();

    this.highway.showFeedback(`${isPerfect ? 'PERFECT' : 'GOOD'} +${points}`, isPerfect ? '#fbbf24' : '#e4e4e7');
    this.markHudDirty();
  }

  // --- Frame loop -------------------------------------------------------------------------

  private readonly onFrame = (nowMs: number): void => {
    const dt = Math.min(MAX_FRAME_DT_SEC, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.update(dt);
    this.rafId = requestAnimationFrame(this.onFrame);
  };

  private update(dt: number): void {
    this.applyMovement();
    const audioNow = this.audio.getCurrentTime();

    if (this.mode === 'rhythm') {
      if (this.rhythmPlaying) {
        this.advanceSong(audioNow);
        this.progressHudTimer += dt;
        if (this.progressHudTimer >= PROGRESS_HUD_INTERVAL_SEC) {
          this.progressHudTimer = 0;
          this.hudDirty = true;
        }
      }
      this.highway.render(dt, this.songElapsed, this.song.notes, this.noteStates, LANE_KEY_LABELS[this.moveScheme]);
    } else {
      if (this.backingBandOn && this.audio.isReady) this.scheduleGroove(audioNow);
      if (this.heldStrings.size > 0) this.repeatHeldStrings(audioNow);
      this.hype = Math.max(HYPE_FLOOR_FREEPLAY, this.hype - dt * 0.012);
    }

    this.fireDueBeats(audioNow);
    this.fireDueBassNotes(audioNow);
    this.stage.setHype(this.hype);
    if (this.hudDirty) this.flushHud();
  }

  private advanceSong(audioNow: number): void {
    const song = this.song;
    this.songElapsed = audioNow - this.songStartAudioTime;

    const horizon = this.songElapsed + SCHEDULE_AHEAD_SEC;
    while (this.nextBackingIdx < song.backing.length && song.backing[this.nextBackingIdx].timeSec <= horizon) {
      const step = song.backing[this.nextBackingIdx++];
      if (step.timeSec >= this.songElapsed - MAX_LATE_SEC) {
        this.playBackingStep(step, this.songStartAudioTime + step.timeSec);
      }
    }

    while (
      this.noteCursor < song.notes.length &&
      this.songElapsed - song.notes[this.noteCursor].timeSec > GOOD_WINDOW_SEC
    ) {
      if (this.noteStates[this.noteCursor] === NOTE_PENDING) {
        this.noteStates[this.noteCursor] = NOTE_MISSED;
        this.registerMiss('MISSED', 0.03);
      }
      this.noteCursor++;
    }

    if (this.songElapsed >= song.durationSec) this.finishSong();
  }

  private playBackingStep(step: BackingStep, when: number): void {
    // Switched off, the band stays silent and still in a song as it does in freeplay
    if (!this.backingBandOn) return;
    if (step.kick) this.bandAudio.playKick(when);
    if (step.snare) this.bandAudio.playSnare(when);
    if (step.hat) this.bandAudio.playHiHat(false, when);
    if (step.openHat) this.bandAudio.playHiHat(true, when);
    if (step.crash) this.bandAudio.playCrash(when);
    if (step.bassMidi !== undefined) {
      this.bandAudio.playBassNote(step.bassMidi, step.bassDur, when);
      this.queueBassNote(when, step.bassMidi);
    }
    if (step.kick || step.snare) this.queueBeat(when, step.isDownbeat);
  }

  private scheduleGroove(audioNow: number): void {
    // After a stall or a paused tab, pick the groove up from "now" instead of replaying the gap
    if (this.nextGrooveTime < audioNow) this.nextGrooveTime = audioNow + 0.03;

    while (this.nextGrooveTime < audioNow + SCHEDULE_AHEAD_SEC) {
      const when = this.nextGrooveTime;
      const step = this.grooveStep;
      const g = GROOVES[this.bandStyle];
      const kick = g.kick[step] === 'x';
      const snare = g.snare[step] === 'x';

      if (kick) this.bandAudio.playKick(when, g.level * (step % 4 === 0 ? 1 : g.offbeatKickLevel));
      if (snare) this.bandAudio.playSnare(when, g.level);
      if (g.hat[step] === 'x') this.bandAudio.playHiHat(false, when, g.level * (step % 4 === 0 ? 1 : 0.75));
      if (g.openHat[step] === 'x') this.bandAudio.playHiHat(true, when, g.level);
      if (step === 0 && g.crashEveryBars > 0 && this.grooveBar % g.crashEveryBars === 0) this.bandAudio.playCrash(when);
      if (g.bass[step] === 'x') {
        this.bandAudio.playBassNote(this.grooveRootMidi, g.bassSec, when);
        this.queueBassNote(when, this.grooveRootMidi);
      }
      // The stage pulses on the beat, not on every sixteenth of a metal double kick
      if (step % 4 === 0 && (kick || snare)) this.queueBeat(when, step === 0);

      this.grooveStep = (step + 1) % GROOVE_STEPS;
      if (this.grooveStep === 0) this.grooveBar++;
      this.nextGrooveTime += 60 / g.bpm / 4;
    }
  }

  private restartGroove(): void {
    this.grooveStep = 0;
    this.grooveBar = 0;
    this.nextGrooveTime = 0;
  }

  private queueBeat(audioTime: number, isDownbeat: boolean): void {
    if (this.beatCount === BEAT_QUEUE_SIZE) {
      this.beatHead = (this.beatHead + 1) % BEAT_QUEUE_SIZE;
      this.beatCount--;
    }
    const tail = (this.beatHead + this.beatCount) % BEAT_QUEUE_SIZE;
    this.beatTimes[tail] = audioTime;
    this.beatDownbeats[tail] = isDownbeat ? 1 : 0;
    this.beatCount++;
  }

  private fireDueBeats(audioNow: number): void {
    while (this.beatCount > 0 && this.beatTimes[this.beatHead] <= audioNow) {
      this.stage.triggerBeat(this.beatDownbeats[this.beatHead] === 1);
      this.beatHead = (this.beatHead + 1) % BEAT_QUEUE_SIZE;
      this.beatCount--;
    }
  }

  private queueBassNote(audioTime: number, midi: number): void {
    if (this.bassCount === BASS_QUEUE_SIZE) {
      this.bassHead = (this.bassHead + 1) % BASS_QUEUE_SIZE;
      this.bassCount--;
    }
    const tail = (this.bassHead + this.bassCount) % BASS_QUEUE_SIZE;
    this.bassTimes[tail] = audioTime;
    this.bassNotes[tail] = midi;
    this.bassCount++;
  }

  private fireDueBassNotes(audioNow: number): void {
    while (this.bassCount > 0 && this.bassTimes[this.bassHead] <= audioNow) {
      this.stage.triggerBassNote(this.bassNotes[this.bassHead]);
      this.bassHead = (this.bassHead + 1) % BASS_QUEUE_SIZE;
      this.bassCount--;
    }
  }

  // --- Scoring ----------------------------------------------------------------------------

  private rewardFreeplayHit(basePoints: number, hypeGain: number): void {
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const crowdBonus = this.nearCrowd ? NEAR_CROWD_BONUS : 1;
    this.score += Math.round(basePoints * crowdBonus);
    this.hype = Math.min(1, this.hype + hypeGain * crowdBonus);
    if (this.combo % CHEER_COMBO_INTERVAL === 0) this.triggerMilestoneCheer();
  }

  private registerMiss(feedback: string, hypePenalty: number): void {
    this.combo = 0;
    this.missesCount++;
    this.hype = Math.max(HYPE_FLOOR_RHYTHM, this.hype - hypePenalty);
    this.highway.showFeedback(feedback, '#ef4444');
    this.markHudDirty();
  }

  private triggerMilestoneCheer(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastCheerMs < CHEER_COOLDOWN_MS) return;
    this.lastCheerMs = nowMs;
    this.bandAudio.playCrowdCheer(Math.max(0.55, this.hype));
  }

  private finishSong(): void {
    this.rhythmPlaying = false;
    this.songElapsed = this.song.durationSec;
    this.beatCount = 0;
    this.bassCount = 0;
    this.bandAudio.playCrowdCheer(0.95);

    const judged = this.hitsCount + this.missesCount;
    const accuracyPct = judged === 0 ? 0 : Math.round((this.hitsCount / judged) * 100);
    const tier = STAR_THRESHOLDS.findIndex((min) => accuracyPct >= min);

    this.callbacks.onSongFinished({
      songTitle: this.song.title,
      score: this.score,
      maxCombo: this.maxCombo,
      accuracyPct,
      hypePct: Math.round(this.hype * 100),
      stars: tier === -1 ? 1 : 5 - tier,
    });
    this.markHudDirty();
  }

  private resetSongProgress(): void {
    this.rhythmPlaying = false;
    this.songElapsed = 0;
    this.noteStates.fill(NOTE_PENDING);
    this.noteCursor = 0;
    this.nextBackingIdx = 0;
    this.beatCount = 0;
    this.bassCount = 0;
    this.progressHudTimer = 0;
    this.syncAudioHold();
  }

  private resetScore(): void {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hitsCount = 0;
    this.missesCount = 0;
  }

  private setPreset(preset: PresetKey): void {
    if (this.preset !== preset) this.markHudDirty();
    this.preset = preset;
    this.audio.applyPreset(preset);
  }

  // --- Input ------------------------------------------------------------------------------

  private applyMovement(): void {
    const keys = MOVE_CODES[this.moveScheme];
    const pressed = this.pressedCodes;
    const x = (pressed.has(keys.right) ? 1 : 0) - (pressed.has(keys.left) ? 1 : 0);
    const y = (pressed.has(keys.forward) ? 1 : 0) - (pressed.has(keys.back) ? 1 : 0);
    this.stage.setMoveInput(x, y, pressed.has('ShiftLeft') || pressed.has('ShiftRight'));
  }

  /**
   * Held string keys pick again as sixteenth notes at the tremolo tempo, scheduled on the audio
   * clock a little ahead so that the picking stays even through uneven frames.
   */
  private repeatHeldStrings(audioNow: number): void {
    if (!this.playInputEnabled) return;
    const interval = 60 / this.tremoloBpm / 4;
    this.audio.setPalmMute(this.pressedCodes.has('ShiftLeft') || this.pressedCodes.has('ShiftRight'));
    for (const held of this.heldStrings.values()) {
      // After a stall, carry on from now rather than catching up in a burst
      if (held.nextSec < audioNow - MAX_LATE_SEC) held.nextSec = audioNow;
      while (held.nextSec < audioNow + SCHEDULE_AHEAD_SEC) {
        this.pluckSingleString(held.stringIdx, held.nextSec);
        held.nextSec += interval;
      }
    }
  }

  private releaseAllInput(): void {
    this.heldStrings.clear();
    this.pressedCodes.clear();
    this.heldLanes.clear();
    this.highway.releaseAllLanes();
    this.stage.setMoveInput(0, 0, false);
  }

  /**
   * Letters are matched by what is typed, so the on-screen key labels hold on every layout. Movement
   * stays on its physical cluster, and a key without a plain Latin letter (Turkish dotless i, Cyrillic)
   * falls back to its position.
   */
  private commandCode(e: KeyboardEvent): string {
    const keys = MOVE_CODES[this.moveScheme];
    const isMovement = e.code === keys.left || e.code === keys.right || e.code === keys.forward || e.code === keys.back;
    return !isMovement && /^[a-z]$/i.test(e.key) ? `Key${e.key.toUpperCase()}` : e.code;
  }

  private laneFromCode(code: string): LaneIndex | -1 {
    const byKey = LANE_CODES[this.moveScheme].indexOf(code);
    if (byKey !== -1) return byKey as LaneIndex;
    const digit = digitFromCode(code);
    return digit >= 1 && digit <= LANE_COUNT ? ((digit - 1) as LaneIndex) : -1;
  }

  /** Starts or resumes audio from a player gesture; the first time it turns out impossible, the player is told. */
  private initAudio(): void {
    this.audio.init();
    if (this.audio.isUnavailable && !this.audioUnavailableNoticed) {
      this.audioUnavailableNoticed = true;
      this.callbacks.onToast(AUDIO_UNAVAILABLE_NOTICE);
    }
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isTextEntryTarget(e.target)) return;
    const code = this.commandCode(e);
    // A keyboard-focused button or link keeps its native Space/Enter activation
    if ((code === 'Space' || code === 'Enter') && isActivatableTarget(e.target)) return;
    if (DEFAULT_PREVENTED_CODES.has(code)) e.preventDefault();
    if (e.repeat) return;

    if (this.handleShortcut(code) || !this.playInputEnabled) return;

    this.pressedCodes.add(e.code);
    this.initAudio();
    // Shift held while striking damps the strings with the picking hand
    this.audio.setPalmMute(e.shiftKey);

    if (code === 'Enter') {
      this.triggerRockShowJump();
    } else if (code === 'Space') {
      const nowSec = performance.now() / 1000;
      const up = nowSec - this.lastSpaceStrumSec < ALTERNATE_STRUM_SEC ? !this.lastStrumUp : false;
      this.lastSpaceStrumSec = nowSec;
      this.lastStrumUp = up;
      this.selectAndStrumChord(this.activeChord, up ? 'up' : 'down');
    } else if (this.mode === 'rhythm') {
      const lane = this.laneFromCode(code);
      if (lane !== -1) {
        this.highway.setLaneHeld(lane, true);
        this.heldLanes.set(e.code, lane);
        this.hitRhythmLane(lane);
      }
    } else {
      this.handleFreeplayKey(code, e.code);
    }
  };

  /** Shortcuts that work in every mode, including while a dialog is open. */
  private handleShortcut(code: string): boolean {
    switch (code) {
      case 'KeyV':
      case 'KeyC':
        this.cycleCamera();
        return true;
      case 'KeyH':
        this.callbacks.onToggleMinimalHud?.();
        return true;
      case 'Escape':
        // While the pointer is locked the browser uses Esc to release it
        if (!document.pointerLockElement) this.callbacks.onToggleRigDrawer?.();
        return true;
      case 'KeyO':
        this.callbacks.onToggleRigDrawer?.();
        return true;
      case 'KeyM':
        this.toggleMode();
        return true;
      case 'KeyB':
        this.toggleBackingBand();
        return true;
      case 'KeyZ':
        if (this.mode === 'freeplay') this.toggleChordBank();
        return true;
      default:
        return false;
    }
  }

  private handleFreeplayKey(code: string, physicalCode: string): void {
    const digit = digitFromCode(code);
    if (digit >= 1 && digit <= STRING_COUNT) {
      this.pluckSingleString(digit - 1);
      const holdSec = Math.max(TREMOLO_MIN_HOLD_SEC, 60 / this.tremoloBpm / 4);
      this.heldStrings.set(physicalCode, { stringIdx: digit - 1, nextSec: this.audio.getCurrentTime() + holdSec });
      return;
    }
    const useAlt = this.moveScheme === 'wasd';
    for (const chord of CHORD_BANKS[this.chordBank]) {
      if ((useAlt ? chord.altCode : chord.code) === code) {
        this.selectAndStrumChord(chord);
        return;
      }
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.pressedCodes.delete(e.code);
    this.heldStrings.delete(e.code);
    // Released by physical key: the typed character may differ from keydown once Shift changes
    const lane = this.heldLanes.get(e.code);
    if (lane === undefined) return;
    this.heldLanes.delete(e.code);
    this.highway.setLaneHeld(lane, false);
  };

  /**
   * Another window took the keyboard, though the tab may still be in view. A running song is
   * paused behind the settings drawer: the player could not press anything until they are back.
   */
  private readonly onWindowBlur = (): void => {
    this.releaseAllInput();
    // Away from the game, the settings come up over a softly blurred stage (and a running song pauses)
    if (this.playInputEnabled) this.callbacks.onPauseSong?.();
  };

  /**
   * A hidden tab gets no animation frames, so nothing could be scheduled or judged there.
   * Freezing the audio clock pauses a running song exactly where it is until the tab is back.
   */
  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.releaseAllInput();
      if (this.playInputEnabled) this.callbacks.onPauseSong?.();
    } else {
      this.lastFrameMs = performance.now();
    }
    this.syncAudioHold();
  };

  /** Freezes the audio clock, and with it the song, while the tab is hidden or a dialog covers a running song. */
  private syncAudioHold(): void {
    if (document.hidden || (this.rhythmPlaying && !this.playInputEnabled)) this.audio.suspend();
    else this.audio.resume();
  }

  // --- HUD --------------------------------------------------------------------------------

  private markHudDirty(): void {
    this.hudDirty = true;
    // Without a running loop (launch screen) nothing would flush the flag later
    if (!this.running) this.flushHud();
  }

  private flushHud(): void {
    this.hudDirty = false;
    const duration = this.song.durationSec;
    this.callbacks.onHudUpdate({
      mode: this.mode,
      moveScheme: this.moveScheme,
      preset: this.preset,
      guitarId: this.guitarId,
      venueId: this.venueId,
      chordBank: this.chordBank,
      backingBandOn: this.backingBandOn,
      bandStyle: this.bandStyle,
      tremoloBpm: this.tremoloBpm,
      lastReadout: this.lastReadout,
      activeChordName: this.activeChord.name,
      strumCount: this.strumCount,
      score: this.score,
      combo: this.combo,
      selectedSongId: this.song.id,
      rhythmPlaying: this.rhythmPlaying,
      songProgressPct:
        this.mode === 'rhythm' && duration > 0 ? Math.max(0, Math.min(100, (this.songElapsed / duration) * 100)) : 0,
      cameraMode: this.stage.getCameraMode(),
    });
  }
}
