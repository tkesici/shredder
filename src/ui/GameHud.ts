import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import { GUITAR_CATALOG, VENUE_CATALOG, type GuitarId, type VenueId } from '../game/AssetLoader';
import {
  LANE_KEY_LABELS,
  type GameController,
  type HudSnapshot,
  type SongFinishStats,
} from '../game/GameController';
import type { LaneIndex } from '../game/Songs';
import type { CameraMode } from '../game/StageScene';
import { CHORD_BANKS, type ChordBankKey } from '../theory/chords';

export interface GameHudHandlers {
  onSelectGuitar: (id: GuitarId) => void;
  onSelectVenue: (id: VenueId) => void;
}

/** The letter rows of the keyboard map, each indented a little further, as on a real keyboard. */
const KEYBOARD_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const;
const MOVE_KEYS = {
  wasd: [['W'], ['A', 'S', 'D']],
  arrows: [['↑'], ['←', '↓', '→']],
} as const;

/** Chord names short enough for a key cap. */
function capLabel(chordName: string): string {
  return chordName.replace(' (High)', '′');
}

function makeCap(label: string, className = 'kb-cap'): HTMLSpanElement {
  const cap = document.createElement('span');
  cap.className = className;
  cap.textContent = label;
  return cap;
}

/** Replays a one-shot CSS animation on an element. */
function flash(el: HTMLElement): void {
  el.classList.remove('is-hit');
  void el.offsetWidth;
  el.classList.add('is-hit');
}

const GUITAR_NAMES = new Map<string, string>(GUITAR_CATALOG.map((g) => [g.id, g.name]));
const VENUE_NAMES = new Map<string, string>(VENUE_CATALOG.map((v) => [v.id, v.name]));

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

/** What Tab can reach inside a dialog. */
const FOCUSABLE_SELECTOR = 'button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

function buttons(selector: string): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
}

/** Marks a toggle/option button as selected, for both styling and assistive technology. */
export function setPressed(btn: HTMLElement, pressed: boolean): void {
  btn.classList.toggle('active', pressed);
  btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
}

/**
 * The in-game DOM HUD: status read-outs, settings drawer, rhythm panel and song recap.
 * `render()` diffs against the previous snapshot, so a frame in which nothing changed touches
 * no DOM at all and a changed field only touches the elements that display it.
 */
export class GameHud {
  private readonly root = byId<HTMLDivElement>('hudRoot');
  private readonly notices = byId<HTMLDivElement>('toastContainer');
  private readonly chord = byId<HTMLDivElement>('hudChord');
  private readonly rigSub = byId<HTMLDivElement>('hudRigSub');
  private readonly rhythmStats = byId<HTMLDivElement>('hudRhythmStats');
  private readonly rhythmScore = byId<HTMLSpanElement>('hudRhythmScore');
  private readonly rhythmCombo = byId<HTMLSpanElement>('hudRhythmCombo');
  private readonly btnMenu = byId<HTMLButtonElement>('btnHudMenu');

  private readonly freeplayHint = byId<HTMLDivElement>('freeplayHint');
  private readonly kbMove = byId<HTMLDivElement>('kbMove');
  private readonly kbChords = byId<HTMLDivElement>('kbChords');
  private readonly kbSpace = byId<HTMLSpanElement>('kbSpace');
  /** The key caps of the chord map, by the name of the chord each plays. */
  private chordCaps = new Map<string, HTMLSpanElement>();
  private activeChordCap: HTMLSpanElement | null = null;
  private readonly rhythmPanel = byId<HTMLDivElement>('rhythmPanel');
  private readonly songSelect = byId<HTMLSelectElement>('songSelect');
  private readonly btnStartSong = byId<HTMLButtonElement>('btnStartSong');
  private readonly btnStopSong = byId<HTMLButtonElement>('btnStopSong');
  private readonly songProgressBar = byId<HTMLDivElement>('songProgressBar');
  private readonly laneButtons = buttons('[data-lane]');
  private readonly laneKeyLabels = this.laneButtons.map((btn) => btn.querySelector<HTMLElement>('.lane-key'));

  private readonly drawer = byId<HTMLDivElement>('rigDrawer');
  private readonly btnCloseDrawer = byId<HTMLButtonElement>('btnCloseDrawer');
  private readonly btnModeFreeplay = byId<HTMLButtonElement>('btnModeFreeplay');
  private readonly btnModeRhythm = byId<HTMLButtonElement>('btnModeRhythm');
  private readonly btnMoveScheme = byId<HTMLButtonElement>('btnMoveScheme');
  private readonly moveSchemeText = byId<HTMLSpanElement>('moveSchemeText');
  private readonly btnPalmMute = byId<HTMLButtonElement>('btnPalmMute');
  private readonly btnBackingBand = byId<HTMLButtonElement>('btnBackingBand');
  private readonly btnChordBank = byId<HTMLButtonElement>('btnChordBank');
  private readonly guitarButtons = buttons('[data-stage-guitar]');
  private readonly venueButtons = buttons('[data-stage-venue]');
  private readonly presetButtons = buttons('[data-preset]');
  private readonly cameraButtons = buttons('[data-cam]');

  private readonly recap = byId<HTMLDivElement>('recapModal');
  private readonly recapSongTitle = byId<HTMLHeadingElement>('recapSongTitle');
  private readonly recapStars = byId<HTMLDivElement>('recapStars');
  private readonly recapScore = byId<HTMLElement>('recapScore');
  private readonly recapCombo = byId<HTMLElement>('recapCombo');
  private readonly recapAccuracy = byId<HTMLElement>('recapAccuracy');
  private readonly recapHype = byId<HTMLElement>('recapHype');
  private readonly btnRecapRetry = byId<HTMLButtonElement>('btnRecapRetry');
  private readonly btnRecapFreeplay = byId<HTMLButtonElement>('btnRecapFreeplay');

  private prev: HudSnapshot | null = null;
  private shownProgressPermille = -1;
  private minimal = false;
  private onOverlayChange: (anyOpen: boolean) => void = () => undefined;

  public show(): void {
    this.root.classList.remove('hidden');
  }

  /**
   * H key: hides the whole HUD for an unobstructed view of the stage, and the passing notes with
   * it; a note that something could not be loaded still shows. Inert, the faded HUD's controls
   * take neither clicks nor focus, though some of them set pointer-events for themselves.
   */
  public toggleMinimal(): void {
    this.minimal = !this.minimal;
    this.root.style.opacity = this.minimal ? '0' : '';
    this.root.inert = this.minimal;
    this.notices.classList.toggle('notices-minimal', this.minimal);
  }

  /** Esc / O: closes whichever dialog is open, otherwise opens the settings drawer. */
  public toggleDrawer(): void {
    if (this.isOpen(this.recap)) {
      this.setOpen(this.recap, false);
    } else {
      this.setOpen(this.drawer, !this.isOpen(this.drawer));
    }
  }

  /** Opens the settings drawer unless a dialog is already open. */
  public openDrawer(): void {
    if (!this.isOpen(this.recap)) this.setOpen(this.drawer, true);
  }

  public showRecap(stats: SongFinishStats): void {
    this.recapSongTitle.textContent = stats.songTitle;
    this.recapStars.textContent = '★'.repeat(stats.stars) + '☆'.repeat(5 - stats.stars);
    this.recapStars.setAttribute('aria-label', `${stats.stars} out of 5 stars`);
    this.recapScore.textContent = stats.score.toLocaleString('en-US');
    this.recapCombo.textContent = `${stats.maxCombo}x`;
    this.recapAccuracy.textContent = `${stats.accuracyPct}%`;
    this.recapHype.textContent = `${stats.hypePct}%`;
    this.setOpen(this.drawer, false);
    this.setOpen(this.recap, true);
  }

  public render(snap: HudSnapshot): void {
    const prev = this.prev;
    this.prev = snap;

    if (!prev || prev.lastReadout !== snap.lastReadout) {
      this.chord.textContent = snap.lastReadout;
    }
    if (!prev || prev.guitarId !== snap.guitarId || prev.preset !== snap.preset || prev.venueId !== snap.venueId) {
      const guitar = GUITAR_NAMES.get(snap.guitarId) ?? '';
      const venue = VENUE_NAMES.get(snap.venueId) ?? '';
      this.rigSub.textContent = `${guitar} · ${AMP_PRESETS[snap.preset].label} · ${venue}`;
    }
    if (!prev || prev.guitarId !== snap.guitarId) {
      for (const btn of this.guitarButtons) setPressed(btn, btn.dataset.stageGuitar === snap.guitarId);
    }
    if (!prev || prev.venueId !== snap.venueId) {
      for (const btn of this.venueButtons) setPressed(btn, btn.dataset.stageVenue === snap.venueId);
    }
    if (!prev || prev.preset !== snap.preset) {
      for (const btn of this.presetButtons) setPressed(btn, btn.dataset.preset === snap.preset);
    }

    if (!prev || prev.mode !== snap.mode) {
      const rhythm = snap.mode === 'rhythm';
      this.rhythmStats.classList.toggle('hidden', !rhythm);
      this.rhythmPanel.classList.toggle('hidden', !rhythm);
      setPressed(this.btnModeFreeplay, !rhythm);
      setPressed(this.btnModeRhythm, rhythm);
    }
    if (!prev || prev.moveScheme !== snap.moveScheme || prev.chordBank !== snap.chordBank) {
      this.buildKeyboardMap(snap.moveScheme, snap.chordBank);
      this.showActiveChord(snap.activeChordName);
    } else if (prev.activeChordName !== snap.activeChordName) {
      this.showActiveChord(snap.activeChordName);
    }
    if (prev && prev.strumCount !== snap.strumCount) {
      if (this.activeChordCap) flash(this.activeChordCap);
      flash(this.kbSpace);
    }
    if (!prev || prev.moveScheme !== snap.moveScheme) {
      this.moveSchemeText.textContent = snap.moveScheme === 'arrows' ? 'Arrow Keys' : 'WASD';
      const laneKeys = LANE_KEY_LABELS[snap.moveScheme];
      this.laneKeyLabels.forEach((label, lane) => {
        if (label) label.textContent = laneKeys[lane];
      });
    }
    if (!prev || prev.mode !== snap.mode || prev.cameraMode !== snap.cameraMode) {
      // In first person the lower edge of the picture is where the picking hand is: the hint line would lie over it.
      this.freeplayHint.classList.toggle('hidden', snap.mode === 'rhythm' || snap.cameraMode === 1);
    }
    if (!prev || prev.cameraMode !== snap.cameraMode) {
      // And its lower middle is the guitar with both hands on it: the highway goes where the stage floor and the crowd are.
      this.rhythmPanel.classList.toggle('rhythm-panel-aside', snap.cameraMode === 1);
      const active = String(snap.cameraMode);
      for (const btn of this.cameraButtons) setPressed(btn, btn.dataset.cam === active);
    }

    if (!prev || prev.palmMute !== snap.palmMute) setPressed(this.btnPalmMute, snap.palmMute);
    if (!prev || prev.backingBandOn !== snap.backingBandOn) setPressed(this.btnBackingBand, snap.backingBandOn);
    if (!prev || prev.chordBank !== snap.chordBank) setPressed(this.btnChordBank, snap.chordBank === 'power');

    if (!prev || prev.score !== snap.score) this.rhythmScore.textContent = snap.score.toLocaleString('en-US');
    if (!prev || prev.combo !== snap.combo) this.rhythmCombo.textContent = `${snap.combo}x`;
    if (!prev || prev.rhythmPlaying !== snap.rhythmPlaying) {
      this.btnStartSong.textContent = snap.rhythmPlaying ? 'Restart' : 'Play';
    }
    if (!prev || prev.selectedSongId !== snap.selectedSongId) this.songSelect.value = snap.selectedSongId;

    const permille = Math.round(snap.songProgressPct * 10);
    if (permille !== this.shownProgressPermille) {
      this.shownProgressPermille = permille;
      this.songProgressBar.style.transform = `scaleX(${permille / 1000})`;
    }
  }

  /** Draws the keyboard map for a key scheme: the movement keys, and every chord on the key that plays it. */
  private buildKeyboardMap(scheme: 'wasd' | 'arrows', bank: ChordBankKey): void {
    this.kbMove.replaceChildren(
      ...MOVE_KEYS[scheme].map((keys) => {
        const row = document.createElement('div');
        row.className = 'kb-row';
        for (const k of keys) row.appendChild(makeCap(k, 'kb-cap kb-move-cap'));
        return row;
      })
    );
    const chordByLetter = new Map<string, string>();
    for (const chord of CHORD_BANKS[bank]) {
      chordByLetter.set((scheme === 'wasd' ? chord.altCode : chord.code).replace('Key', ''), chord.name);
    }
    this.chordCaps = new Map();
    this.activeChordCap = null;
    this.kbChords.replaceChildren(
      ...KEYBOARD_ROWS.map((letters, r) => {
        const row = document.createElement('div');
        row.className = 'kb-row';
        row.style.paddingLeft = `${r * 12}px`;
        for (const letter of letters) {
          const chordName = chordByLetter.get(letter);
          const cap = makeCap(letter, chordName ? 'kb-key kb-key-chord' : 'kb-key');
          if (chordName) {
            const name = document.createElement('b');
            name.textContent = capLabel(chordName);
            cap.appendChild(name);
            this.chordCaps.set(chordName, cap);
          }
          row.appendChild(cap);
        }
        return row;
      })
    );
  }

  private showActiveChord(chordName: string): void {
    this.activeChordCap?.classList.remove('is-active');
    this.activeChordCap = this.chordCaps.get(chordName) ?? null;
    this.activeChordCap?.classList.add('is-active');
  }

  /** Wires every HUD control to the controller. Call once, after the controller exists. */
  public bindControls(controller: GameController, handlers: GameHudHandlers): void {
    this.onOverlayChange = (anyOpen) => controller.setPlayInputEnabled(!anyOpen);

    for (const song of controller.songs) {
      const option = document.createElement('option');
      option.value = song.id;
      option.textContent = `${song.title} · ${song.difficulty} · ${song.bpm} BPM`;
      option.title = song.subtitle;
      this.songSelect.appendChild(option);
    }

    this.btnMenu.addEventListener('click', () => this.toggleDrawer());
    this.btnCloseDrawer.addEventListener('click', () => this.setOpen(this.drawer, false));
    this.drawer.addEventListener('click', (e) => {
      if (e.target === this.drawer) this.setOpen(this.drawer, false);
    });

    for (const btn of this.guitarButtons) {
      btn.addEventListener('click', () => handlers.onSelectGuitar(btn.dataset.stageGuitar as GuitarId));
    }
    for (const btn of this.venueButtons) {
      btn.addEventListener('click', () => handlers.onSelectVenue(btn.dataset.stageVenue as VenueId));
    }
    for (const btn of this.presetButtons) {
      btn.addEventListener('click', () => controller.applyPreset(btn.dataset.preset as PresetKey, true));
    }
    for (const btn of this.cameraButtons) {
      btn.addEventListener('click', () => controller.setCameraMode(Number(btn.dataset.cam) as CameraMode));
    }

    this.btnModeFreeplay.addEventListener('click', () => controller.setMode('freeplay'));
    this.btnModeRhythm.addEventListener('click', () => controller.setMode('rhythm'));
    this.btnMoveScheme.addEventListener('click', () => controller.toggleMoveScheme());
    this.btnPalmMute.addEventListener('click', () => controller.togglePalmMute());
    this.btnBackingBand.addEventListener('click', () => controller.toggleBackingBand());
    this.btnChordBank.addEventListener('click', () => controller.toggleChordBank());

    this.laneButtons.forEach((btn, lane) => {
      // pointerdown, not click: a click only fires on release, far too late for a timing game
      btn.addEventListener('pointerdown', (e) => {
        // Only the primary button (a touch, a pen tip or the left mouse button) plays a lane
        if (e.button !== 0) return;
        e.preventDefault();
        controller.hitRhythmLane(lane as LaneIndex);
      });
      btn.addEventListener('click', (e) => {
        if (e.detail === 0) controller.hitRhythmLane(lane as LaneIndex);
      });
    });

    this.songSelect.addEventListener('change', () => {
      controller.selectSong(this.songSelect.value);
      this.songSelect.blur();
    });
    this.btnStartSong.addEventListener('click', () => controller.startOrRestartSong());
    this.btnStopSong.addEventListener('click', () => controller.stopSong());

    this.btnRecapRetry.addEventListener('click', () => {
      this.setOpen(this.recap, false);
      controller.startOrRestartSong();
    });
    this.btnRecapFreeplay.addEventListener('click', () => {
      this.setOpen(this.recap, false);
      controller.setMode('freeplay');
    });

    document.addEventListener('keydown', this.keepFocusInDialog);

    // A button clicked with the mouse must not keep focus, or the next Space/Enter meant for the
    // guitar would press it again. Keyboard activation (detail 0) keeps focus for Tab navigation.
    document.addEventListener('click', (e) => {
      if (e.detail > 0 && e.target instanceof Element) e.target.closest('button')?.blur();
    });
  }

  /**
   * Both dialogs are modal: Tab and Shift+Tab cycle through their own controls. Were focus to
   * reach a HUD button behind the dialog, Space and Enter would press it unseen (start a song
   * behind the settings, for example) instead of reaching the guitar once the dialog closes.
   */
  private readonly keepFocusInDialog = (e: KeyboardEvent): void => {
    if (e.key !== 'Tab') return;
    const dialog = this.isOpen(this.recap) ? this.recap : this.isOpen(this.drawer) ? this.drawer : null;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => el.getClientRects().length > 0
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = active instanceof HTMLElement && dialog.contains(active);
    // Focus on something inside that is not in the tab order (the recap's title) wraps like focus outside the dialog
    const inOrder = inside && focusable.includes(active);
    if (!inOrder || (e.shiftKey && active === first) || (!e.shiftKey && active === last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };

  private isOpen(dialog: HTMLElement): boolean {
    return !dialog.classList.contains('hidden');
  }

  private setOpen(dialog: HTMLElement, open: boolean): void {
    if (this.isOpen(dialog) === open) return;
    dialog.classList.toggle('hidden', !open);
    if (open) {
      document.exitPointerLock?.();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    } else if (document.activeElement instanceof HTMLElement && dialog.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    this.onOverlayChange(this.isOpen(this.drawer) || this.isOpen(this.recap));
  }
}
