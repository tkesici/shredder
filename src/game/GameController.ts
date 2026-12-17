import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import type { AudioEngine } from '../audio/AudioEngine';
import type { BandAndCrowdAudio } from '../audio/BandAndCrowdAudio';
import { CHORD_BANKS, type ChordBankKey, type ChordDefinition } from '../theory/chords';
import { midiToNoteName, TUNINGS } from '../theory/tunings';
import type { RhythmHighway } from '../ui/RhythmHighway';
import { createConcertSongs, type ConcertSong, type LaneIndex, type RhythmNote } from './Songs';
import { CAMERA_MODE_LABELS, type StageScene } from './StageScene';

export type GameMode = 'freeplay' | 'rhythm';
export type MoveScheme = 'arrows' | 'wasd';

export interface HudSnapshot {
  mode: GameMode;
  moveScheme: MoveScheme;
  preset: PresetKey;
  chordBank: ChordBankKey;
  palmMute: boolean;
  backingBandOn: boolean;
  activeChordName: string;
  lastReadout: string;
  score: number;
  combo: number;
  maxCombo: number;
  hypePct: number;
  hypeLabel: string;
  inHotspot: boolean;
  nearFans: boolean;
  hotspotName: string;
  selectedSongId: string;
  rhythmPlaying: boolean;
  songProgressPct: number;
  hitsCount: number;
  missesCount: number;
  cameraLabel: string;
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
  onToast: (msg: string, accent?: string) => void;
  onToggleMinimalHud?: () => void;
  onToggleRigDrawer?: () => void;
}

const PERFECT_WINDOW = 0.09;
const GOOD_WINDOW = 0.175;
const RHYTHM_KEYS_ARROWS = ['a', 's', 'd', 'f'] as const;
const RHYTHM_KEYS_WASD = ['j', 'k', 'l', 'u'] as const;

/**
 * Coordinates Freeplay Concert, Rhythm Mode, Backing Groove, Scoring, Crowd Hype,
 * and keyboard/UI actions across AudioEngine, BandAndCrowdAudio, StageScene, and RhythmHighway.
 */
export class GameController {
  private readonly audio: AudioEngine;
  private readonly bandAudio: BandAndCrowdAudio;
  private readonly stage: StageScene;
  private readonly highway: RhythmHighway;
  private readonly callbacks: GameControllerCallbacks;

  public readonly songs: ConcertSong[] = createConcertSongs();

  private mode: GameMode = 'freeplay';
  private moveScheme: MoveScheme = 'arrows';
  private preset: PresetKey = 'crunch';
  private chordBank: ChordBankKey = 'open';
  private palmMute = false;
  private backingBandOn = true;

  private activeChord: ChordDefinition = CHORD_BANKS.open[1]; // Em default
  private lastReadout = 'Em';

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private hype = 0.3; // 0..1
  private hitsCount = 0;
  private missesCount = 0;

  private inHotspot = false;
  private nearFans = false;
  private hotspotName = 'Ön Orta Mikrofon';

  // Rhythm mode state
  private selectedSongIdx = 0;
  private rhythmPlaying = false;
  private songStartAudioTime = 0;
  private songElapsed = 0;
  private activeNotes: RhythmNote[] = [];
  private nextBackingIdx = 0;

  // Freeplay backing groove state
  private freeplayBeatInterval = 60 / 110 / 2; // 8th notes at 110 BPM
  private freeplayBeatAccum = 0;
  private freeplayStep = 0;
  private lastFreeplayRootMidi = 40; // E2

  // Key movement state
  private readonly pressedKeys = new Set<string>();
  private lastCheerAt = 0;
  private lastLoopMs = performance.now();
  private rafId = 0;
  private hudThrottle = 0;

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

    this.applyPreset(this.preset, false);
    this.updateStageDisplay();
  }

  public start(): void {
    this.bindKeyboard();
    this.lastLoopMs = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - this.lastLoopMs) / 1000);
      this.lastLoopMs = now;
      this.update(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    this.emitHud();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }

  public setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.rhythmPlaying = false;
    this.combo = 0;
    if (mode === 'rhythm') {
      this.selectSong(this.songs[this.selectedSongIdx].id);
      this.callbacks.onToast('Ritim Modu: Şarkıyı başlat ve notaları yakala!', '#38bdf8');
    } else {
      this.updateStageDisplay();
      this.callbacks.onToast('Serbest Konser: Sahnede gez ve istediğin gibi çal!', '#f59e0b');
    }
    this.emitHud();
  }

  public toggleMoveScheme(): void {
    this.moveScheme = this.moveScheme === 'arrows' ? 'wasd' : 'arrows';
    const label = this.moveScheme === 'arrows' ? 'Ok Tuşları (↑↓←→)' : 'WASD Tuşları';
    this.callbacks.onToast(`Yönlendirme: ${label}`, '#38bdf8');
    this.emitHud();
  }

  public toggleChordBank(): void {
    this.chordBank = this.chordBank === 'open' ? 'power' : 'open';
    this.activeChord = CHORD_BANKS[this.chordBank][0];
    this.callbacks.onToast(
      this.chordBank === 'open' ? 'Açık Akorlar Seçildi' : 'Rock Power Chordlar Seçildi',
      '#fb923c'
    );
    this.emitHud();
  }

  public togglePalmMute(): void {
    this.palmMute = !this.palmMute;
    this.audio.setPalmMute(this.palmMute);
    this.callbacks.onToast(this.palmMute ? 'Palm Mute: AÇIK' : 'Palm Mute: KAPALI', '#ef4444');
    this.emitHud();
  }

  public toggleBackingBand(): void {
    this.backingBandOn = !this.backingBandOn;
    this.callbacks.onToast(
      this.backingBandOn ? 'Canlı Davul & Bas Eşliği: AÇIK' : 'Canlı Davul & Bas Eşliği: KAPALI',
      '#22c55e'
    );
    this.emitHud();
  }

  public applyPreset(preset: PresetKey, notify = true): void {
    this.preset = preset;
    this.audio.applyPreset(preset);
    this.updateStageDisplay();
    if (notify) {
      const p = AMP_PRESETS[preset];
      this.callbacks.onToast(`Amfi Tonu: ${p.label}`, p.color);
    }
    this.emitHud();
  }

  public togglePovTps(): string {
    const modeIdx = this.stage.togglePovTps();
    const name = CAMERA_MODE_LABELS[modeIdx];
    this.callbacks.onToast(`Görünüm: ${name}`, '#38bdf8');
    this.emitHud();
    return name;
  }

  public cycleCamera(): string {
    const modeIdx = this.stage.cycleCameraMode();
    const name = CAMERA_MODE_LABELS[modeIdx];
    this.callbacks.onToast(`Kamera: ${name}`, '#38bdf8');
    this.emitHud();
    return name;
  }

  public selectSong(songId: string): void {
    const idx = this.songs.findIndex((s) => s.id === songId);
    if (idx === -1) return;
    this.selectedSongIdx = idx;
    const song = this.songs[idx];
    this.applyPreset(song.preset, false);
    this.rhythmPlaying = false;
    this.songElapsed = 0;
    this.activeNotes = song.notes.map((n) => ({ ...n, hit: false, missed: false }));
    this.nextBackingIdx = 0;
    this.updateStageDisplay();
    this.emitHud();
  }

  public startOrRestartSong(): void {
    this.audio.init();
    this.mode = 'rhythm';
    const song = this.songs[this.selectedSongIdx];
    this.applyPreset(song.preset, false);

    this.activeNotes = song.notes.map((n) => ({ ...n, hit: false, missed: false }));
    this.nextBackingIdx = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hitsCount = 0;
    this.missesCount = 0;
    this.hype = Math.max(0.35, this.hype);

    this.songStartAudioTime = this.audio.getCurrentTime() + 0.08;
    this.songElapsed = -0.08;
    this.rhythmPlaying = true;
    this.updateStageDisplay();
    this.callbacks.onToast(`Konser Başladı: ${song.title}!`, '#facc15');
    this.emitHud();
  }

  public stopSong(): void {
    this.rhythmPlaying = false;
    this.songElapsed = 0;
    this.emitHud();
  }

  public triggerHotspotChange(inHotspot: boolean, nearFans: boolean, hotspotName: string): void {
    if (inHotspot && !this.inHotspot) {
      this.callbacks.onToast(`Yıldız Alanındasın! (x2 Puan & Coşku)`, '#facc15');
    }
    this.inHotspot = inHotspot;
    this.nearFans = nearFans;
    this.hotspotName = hotspotName;
    this.emitHud();
  }

  public strumActiveChord(direction: 'down' | 'up' = 'down'): void {
    this.selectAndStrumChord(this.activeChord, direction);
  }

  public selectAndStrumChord(chord: ChordDefinition, direction: 'down' | 'up' = 'down'): void {
    this.audio.init();
    this.activeChord = chord;
    this.lastReadout = chord.name;
    this.audio.strum(chord.frets, direction);
    const firstFret = chord.frets.find((f) => f > 0) ?? 2;
    this.stage.triggerGuitarHit(direction, undefined, Math.min(1, firstFret / 10));

    // Update freeplay bass root from lowest played string
    for (let s = 5; s >= 0; s--) {
      if (chord.frets[s] >= 0) {
        this.lastFreeplayRootMidi = TUNINGS.standard[s] + chord.frets[s];
        break;
      }
    }

    if (this.mode === 'freeplay') {
      this.rewardFreeplayHit(16, 0.032);
    }
    this.updateStageDisplay();
    this.emitHud();
  }

  public pluckSingleString(stringIdx: number): void {
    this.audio.init();
    const fret = Math.max(0, this.activeChord.frets[stringIdx]);
    this.audio.pluckString(stringIdx, fret);
    const midi = TUNINGS.standard[stringIdx] + fret;
    this.lastReadout = `${midiToNoteName(midi)} (${this.activeChord.name})`;
    this.stage.triggerGuitarHit('down', stringIdx, Math.min(1, fret / 10));

    if (this.mode === 'freeplay') {
      this.rewardFreeplayHit(8, 0.018);
    }
    this.updateStageDisplay();
    this.emitHud();
  }

  public triggerRockShowJump(): void {
    this.audio.init();
    if (this.stage.triggerRockJump()) {
      this.bandAudio.playPyroBoom();
      this.bandAudio.playCrowdCheer(Math.max(0.65, this.hype));
      this.audio.strum(this.activeChord.frets, 'down', 1.1);
      this.hype = Math.min(1, this.hype + 0.08);
      this.score += this.inHotspot ? 120 : 60;
      this.callbacks.onToast('SAHNE ŞOVU! Hayranlar Çıldırdı!', '#facc15');
      this.emitHud();
    }
  }

  public hitRhythmLane(lane: LaneIndex): void {
    this.audio.init();
    if (this.mode !== 'rhythm' || !this.rhythmPlaying) {
      // Allow testing guitar chord sound even before song starts
      const fallback = CHORD_BANKS[this.chordBank][lane];
      this.selectAndStrumChord(fallback);
      this.highway.triggerLaneFlash(lane);
      return;
    }

    // Find earliest unhit, unmissed note on this lane inside GOOD_WINDOW
    let candidate: RhythmNote | null = null;
    let bestAbsDiff = Infinity;
    for (const note of this.activeNotes) {
      if (note.hit || note.missed || note.lane !== lane) continue;
      const diff = Math.abs(note.timeSec - this.songElapsed);
      if (diff <= GOOD_WINDOW && diff < bestAbsDiff) {
        bestAbsDiff = diff;
        candidate = note;
      }
    }

    if (!candidate) {
      this.combo = 0;
      this.missesCount++;
      this.hype = Math.max(0.08, this.hype - 0.025);
      this.audio.playMissScratch();
      this.highway.showMissFeedback('BOŞ VURUŞ');
      this.updateStageDisplay();
      this.emitHud();
      return;
    }

    candidate.hit = true;
    const isPerfect = bestAbsDiff <= PERFECT_WINDOW;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.hitsCount++;

    // Real guitar audio playback for the hit note!
    this.lastReadout = candidate.label;
    this.audio.strum(candidate.frets, 'down', isPerfect ? 1.05 : 0.88);
    const firstFret = candidate.frets.find((f) => f > 0) ?? 2;
    this.stage.triggerGuitarHit('down', undefined, Math.min(1, firstFret / 10));

    const comboMul = Math.min(4, 1 + Math.floor(this.combo / 8));
    const stageMul = this.inHotspot ? 2 : 1;
    const basePts = isPerfect ? 150 : 90;
    const starBonus = candidate.isStar ? 100 : 0;
    this.score += (basePts + starBonus) * comboMul * stageMul;

    const hypeGain = (isPerfect ? 0.045 : 0.026) * (this.inHotspot ? 1.5 : 1) * (this.nearFans ? 1.25 : 1);
    this.hype = Math.min(1, this.hype + hypeGain);

    if (candidate.isStar || this.combo % 12 === 0) {
      this.stage.triggerPyroBurst(candidate.isStar ? 1.2 : 0.85);
      this.bandAudio.playPyroBoom();
      this.triggerMilestoneCheer();
    }

    const label = candidate.isStar
      ? `★ YILDIZ! +${(basePts + starBonus) * comboMul * stageMul}`
      : isPerfect
        ? `MÜKEMMEL! +${basePts * comboMul * stageMul}`
        : `İYİ! +${basePts * comboMul * stageMul}`;
    this.highway.triggerLaneFlash(lane, label, isPerfect ? '#facc15' : '#38bdf8');
    this.updateStageDisplay();
    this.emitHud();
  }

  private rewardFreeplayHit(basePoints: number, hypeGain: number): void {
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const stageMul = this.inHotspot ? 2 : 1;
    const fanMul = this.nearFans ? 1.25 : 1;
    this.score += Math.round(basePoints * stageMul * fanMul);
    this.hype = Math.min(1, this.hype + hypeGain * stageMul * fanMul);

    if (this.combo % 10 === 0) {
      this.stage.triggerPyroBurst(0.8);
      this.triggerMilestoneCheer();
    }
  }

  private triggerMilestoneCheer(): void {
    const now = performance.now();
    if (now - this.lastCheerAt > 2600) {
      this.lastCheerAt = now;
      this.bandAudio.playCrowdCheer(Math.max(0.55, this.hype));
    }
  }

  private update(dt: number): void {
    this.updateMovementVector();

    if (this.mode === 'rhythm' && this.rhythmPlaying) {
      const song = this.songs[this.selectedSongIdx];
      this.songElapsed = this.audio.getCurrentTime() - this.songStartAudioTime;

      // Trigger backing track beats synchronized to AudioContext time
      while (
        this.nextBackingIdx < song.backing.length &&
        song.backing[this.nextBackingIdx].timeSec <= this.songElapsed + 0.08
      ) {
        const b = song.backing[this.nextBackingIdx];
        const exactAudioTime = this.songStartAudioTime + b.timeSec;
        if (b.kick) this.bandAudio.playKick(exactAudioTime);
        if (b.snare) this.bandAudio.playSnare(exactAudioTime);
        if (b.hat) this.bandAudio.playHiHat(false, exactAudioTime);
        if (b.openHat) this.bandAudio.playHiHat(true, exactAudioTime);
        if (b.crash) this.bandAudio.playCrash(exactAudioTime);
        if (b.bassMidi !== undefined) {
          this.bandAudio.playBassNote(b.bassMidi, b.bassDur ?? 0.35, exactAudioTime);
        }
        if (b.kick || b.snare) {
          this.stage.triggerBeat(Boolean(b.isDownbeat));
        }
        this.nextBackingIdx++;
      }

      // Check missed notes
      for (const note of this.activeNotes) {
        if (!note.hit && !note.missed && this.songElapsed - note.timeSec > GOOD_WINDOW) {
          note.missed = true;
          this.combo = 0;
          this.missesCount++;
          this.hype = Math.max(0.08, this.hype - 0.03);
          this.highway.showMissFeedback('KAÇTI');
          this.updateStageDisplay();
        }
      }

      // Render highway
      const keyLabels =
        this.moveScheme === 'arrows' ? (['A', 'S', 'D', 'F'] as const) : (['J', 'K', 'L', 'U'] as const);
      this.highway.render(dt, this.songElapsed, this.activeNotes, keyLabels, this.inHotspot);

      // End of song check
      if (this.songElapsed >= song.durationSec) {
        this.finishSong(song);
      }
    } else if (this.mode === 'rhythm') {
      const keyLabels =
        this.moveScheme === 'arrows' ? (['A', 'S', 'D', 'F'] as const) : (['J', 'K', 'L', 'U'] as const);
      this.highway.render(dt, 0, this.activeNotes, keyLabels, this.inHotspot);
    } else {
      // Freeplay mode: optional live drum & bass groove
      if (this.backingBandOn && this.audio.isReady) {
        this.freeplayBeatAccum += dt;
        if (this.freeplayBeatAccum >= this.freeplayBeatInterval) {
          this.freeplayBeatAccum -= this.freeplayBeatInterval;
          const step = this.freeplayStep % 8;
          if (step === 0 || step === 3 || step === 4) {
            this.bandAudio.playKick();
            this.stage.triggerBeat(step === 0);
          }
          if (step === 2 || step === 6) {
            this.bandAudio.playSnare();
            this.stage.triggerBeat(false);
          }
          this.bandAudio.playHiHat(step === 7);
          if (step % 2 === 0) {
            this.bandAudio.playBassNote(this.lastFreeplayRootMidi, 0.34);
          }
          this.freeplayStep++;
        }
      }
      // Gentle crowd hype decay if idle in freeplay, keeping warm arena floor (0.24)
      this.hype = Math.max(0.24, this.hype - dt * 0.012);
    }

    this.stage.setHype(this.hype);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.1) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private finishSong(song: ConcertSong): void {
    this.rhythmPlaying = false;
    this.bandAudio.playCrowdCheer(1.0);
    this.stage.triggerPyroBurst(1.4);

    const total = Math.max(1, this.hitsCount + this.missesCount);
    const accuracyPct = Math.round((this.hitsCount / total) * 100);
    let stars = 1;
    if (accuracyPct >= 92) stars = 5;
    else if (accuracyPct >= 80) stars = 4;
    else if (accuracyPct >= 65) stars = 3;
    else if (accuracyPct >= 45) stars = 2;

    this.callbacks.onSongFinished({
      songTitle: song.title,
      score: this.score,
      maxCombo: this.maxCombo,
      accuracyPct,
      hypePct: Math.round(this.hype * 100),
      stars,
    });
    this.emitHud();
  }

  private updateMovementVector(): void {
    let mx = 0;
    let my = 0;

    if (this.moveScheme === 'arrows') {
      if (this.pressedKeys.has('ArrowLeft')) mx -= 1;
      if (this.pressedKeys.has('ArrowRight')) mx += 1;
      if (this.pressedKeys.has('ArrowUp')) my -= 1;
      if (this.pressedKeys.has('ArrowDown')) my += 1;
    } else {
      if (this.pressedKeys.has('KeyA')) mx -= 1;
      if (this.pressedKeys.has('KeyD')) mx += 1;
      if (this.pressedKeys.has('KeyW')) my -= 1;
      if (this.pressedKeys.has('KeyS')) my += 1;
    }

    const sprinting = this.pressedKeys.has('ShiftLeft') || this.pressedKeys.has('ShiftRight');
    this.stage.setMoveInput(mx, my, sprinting);
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'SELECT') return;

      this.pressedKeys.add(e.code);

      // Prevent arrow / space page scrolling
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space' ||
        e.code === 'Enter'
      ) {
        e.preventDefault();
      }

      if (e.repeat) return;

      const key = e.key.toLowerCase();

      // Global shortcuts
      if (e.code === 'Tab') {
        e.preventDefault();
        this.toggleMoveScheme();
        return;
      }
      if (key === 'v') {
        this.togglePovTps();
        return;
      }
      if (key === 'c') {
        this.cycleCamera();
        return;
      }
      if (key === 'h') {
        this.callbacks.onToggleMinimalHud?.();
        return;
      }
      if (key === 'o') {
        this.callbacks.onToggleRigDrawer?.();
        return;
      }
      if (key === 'm') {
        this.togglePalmMute();
        return;
      }
      if (key === 'b') {
        this.toggleBackingBand();
        return;
      }
      if (key === 'z' && this.mode === 'freeplay') {
        this.toggleChordBank();
        return;
      }
      if (e.code === 'Enter') {
        this.triggerRockShowJump();
        return;
      }

      // Rhythm mode lane triggers
      if (this.mode === 'rhythm') {
        const laneKeys = this.moveScheme === 'arrows' ? RHYTHM_KEYS_ARROWS : RHYTHM_KEYS_WASD;
        const laneIdx = (laneKeys as readonly string[]).indexOf(key);
        if (laneIdx !== -1) {
          this.highway.setLaneHeld(laneIdx as LaneIndex, true);
          this.hitRhythmLane(laneIdx as LaneIndex);
          return;
        }
        if (key >= '1' && key <= '4') {
          const numLane = (Number(key) - 1) as LaneIndex;
          this.highway.setLaneHeld(numLane, true);
          this.hitRhythmLane(numLane);
          return;
        }
        if (e.code === 'Space') {
          this.selectAndStrumChord(this.activeChord, e.shiftKey ? 'up' : 'down');
          return;
        }
        return;
      }

      // Freeplay mode controls
      if (e.code === 'Space') {
        this.selectAndStrumChord(this.activeChord, e.shiftKey ? 'up' : 'down');
        return;
      }

      if (key >= '1' && key <= '6') {
        const strIdx = 6 - Number(key);
        this.pluckSingleString(strIdx);
        return;
      }

      const chords = CHORD_BANKS[this.chordBank];
      const chordMatch = chords.find((c) =>
        this.moveScheme === 'arrows' ? c.key.toLowerCase() === key : c.altKey.toLowerCase() === key
      );
      if (chordMatch) {
        this.selectAndStrumChord(chordMatch);
      }
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.pressedKeys.delete(e.code);
      const key = e.key.toLowerCase();
      if (this.mode === 'rhythm') {
        const laneKeys = this.moveScheme === 'arrows' ? RHYTHM_KEYS_ARROWS : RHYTHM_KEYS_WASD;
        const idx = (laneKeys as readonly string[]).indexOf(key);
        if (idx !== -1) this.highway.setLaneHeld(idx as LaneIndex, false);
        if (key >= '1' && key <= '4') {
          this.highway.setLaneHeld((Number(key) - 1) as LaneIndex, false);
        }
      }
    });

    window.addEventListener('blur', () => {
      this.pressedKeys.clear();
    });
  }

  private getHypeLabel(): string {
    if (this.hype >= 0.85) return 'STADYUM ÇILDIRDI!';
    if (this.hype >= 0.62) return 'HAYRANLAR COŞUYOR!';
    if (this.hype >= 0.38) return 'SAHNE ISINIYOR';
    return 'KONSER BAŞLIYOR';
  }

  private updateStageDisplay(): void {
    const p = AMP_PRESETS[this.preset];
    const song = this.songs[this.selectedSongIdx];
    const title = this.mode === 'rhythm' ? song.title : 'SAHNE YILDIZI 3D';
    this.stage.setThemeAndDisplay(title, this.lastReadout, p.color, this.combo);
  }

  private emitHud(): void {
    const song = this.songs[this.selectedSongIdx];
    const progressPct =
      this.mode === 'rhythm' && song.durationSec > 0
        ? Math.max(0, Math.min(100, (this.songElapsed / song.durationSec) * 100))
        : 0;

    this.callbacks.onHudUpdate({
      mode: this.mode,
      moveScheme: this.moveScheme,
      preset: this.preset,
      chordBank: this.chordBank,
      palmMute: this.palmMute,
      backingBandOn: this.backingBandOn,
      activeChordName: this.activeChord.name,
      lastReadout: this.lastReadout,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      hypePct: Math.round(this.hype * 100),
      hypeLabel: this.getHypeLabel(),
      inHotspot: this.inHotspot,
      nearFans: this.nearFans,
      hotspotName: this.hotspotName,
      selectedSongId: song.id,
      rhythmPlaying: this.rhythmPlaying,
      songProgressPct: progressPct,
      hitsCount: this.hitsCount,
      missesCount: this.missesCount,
      cameraLabel: CAMERA_MODE_LABELS[this.stage.getCameraMode()],
    });
  }
}
