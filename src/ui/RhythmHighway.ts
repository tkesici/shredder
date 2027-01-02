import { LANE_COUNT, NOTE_HIT, NOTE_MISSED, type LaneIndex, type RhythmNote } from '../game/Songs';

export type LaneKeyLabels = readonly [string, string, string, string];

const LANE_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899'] as const;
const STAR_COLOR = '#facc15';

const FEEDBACK_FONT = '800 20px Inter, system-ui, sans-serif';
const NOTE_FONT = '700 12px Inter, system-ui, sans-serif';

/** Notes fall at a steady speed whatever the highway's height, inside these bounds of warning. */
const FALL_PX_PER_SEC = 300;
const MIN_LOOK_AHEAD_SEC = 1.3;
const MAX_LOOK_AHEAD_SEC = 2.6;
const MISSED_LINGER_SEC = 0.25;
const FEEDBACK_SEC = 0.65;
const FLASH_DECAY_PER_SEC = 4.5;
const MAX_PIXEL_RATIO = 2;
const TOP_Y = 12;
/** Room under the hit line for the key caps, which are HTML over the canvas. */
const KEYS_HEIGHT = 96;
const NOTE_H = 22;

/**
 * Flat 4-lane note highway drawn on a 2D HUD canvas: notes fall straight down to a hit line
 * above the lane key caps, which light up while their key is held.
 * All drawing is in CSS pixels; the backing store follows the element size and devicePixelRatio.
 */
export class RhythmHighway {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly laneFlashes = [0, 0, 0, 0];
  private readonly laneHeld = [false, false, false, false];

  private width = 0;
  private height = 0;
  /** The display's pixel ratio the backing store was sized for. */
  private storeRatio = 0;
  private readonly laneCaps: readonly HTMLElement[];
  /** Under each key cap: the chord of the next note coming down that lane. */
  private readonly laneChordLabels: (HTMLElement | null)[];
  private readonly shownLaneChords = ['', '', '', ''];
  private readonly nextLaneChords = ['', '', '', ''];
  private readonly laneGlows: (CanvasGradient | null)[] = [null, null, null, null];

  private feedbackText = '';
  private feedbackColor = '';
  private feedbackAge = FEEDBACK_SEC;

  private needsRedraw = true;
  private lastSongTime = Number.NaN;
  private lastKeyLabels: LaneKeyLabels | null = null;

  /** `laneCaps[lane]` is the key cap under each lane; it is marked while held and flashes on a hit. */
  constructor(canvas: HTMLCanvasElement, laneCaps: readonly HTMLElement[] = []) {
    this.canvas = canvas;
    this.laneCaps = laneCaps;
    this.laneChordLabels = laneCaps.map((cap) => cap.querySelector<HTMLElement>('.lane-chord'));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('RhythmHighway 2D context unavailable');
    this.ctx = ctx;

    // Also fires when the panel goes from display:none to visible, which is when the size is first known.
    new ResizeObserver(() => this.syncBackingStore()).observe(canvas);
  }

  public setLaneHeld(lane: LaneIndex, held: boolean): void {
    if (this.laneHeld[lane] === held) return;
    this.laneHeld[lane] = held;
    this.laneCaps[lane]?.classList.toggle('is-held', held);
    this.needsRedraw = true;
  }

  public releaseAllLanes(): void {
    for (let lane = 0; lane < LANE_COUNT; lane++) this.setLaneHeld(lane as LaneIndex, false);
  }

  public triggerLaneFlash(lane: LaneIndex): void {
    this.laneFlashes[lane] = 1;
    const cap = this.laneCaps[lane];
    if (cap) {
      cap.classList.remove('is-hit');
      void cap.offsetWidth;
      cap.classList.add('is-hit');
    }
  }

  public showFeedback(text: string, color: string): void {
    this.feedbackText = text;
    this.feedbackColor = color;
    this.feedbackAge = 0;
  }

  /**
   * Draws one frame. `noteStates[i]` is the NOTE_* progress of `notes[i]`; notes must be sorted
   * by time. Returns without touching the canvas when it is hidden or nothing has changed.
   */
  public render(
    dt: number,
    songTime: number,
    notes: readonly RhythmNote[],
    noteStates: Uint8Array,
    keyLabels: LaneKeyLabels
  ): void {
    if (this.width === 0 || this.height === 0) return;
    // A new pixel ratio with the same CSS size (zoom with the panel at its widest, another display) escapes the resize observer
    if ((window.devicePixelRatio || 1) !== this.storeRatio) this.syncBackingStore();

    let animating = this.feedbackAge < FEEDBACK_SEC;
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      if (this.laneFlashes[lane] > 0) {
        this.laneFlashes[lane] = Math.max(0, this.laneFlashes[lane] - dt * FLASH_DECAY_PER_SEC);
        animating = true;
      }
    }
    if (!animating && !this.needsRedraw && songTime === this.lastSongTime && keyLabels === this.lastKeyLabels) {
      return;
    }
    this.needsRedraw = false;
    this.lastSongTime = songTime;
    this.lastKeyLabels = keyLabels;

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const hitY = h - KEYS_HEIGHT - 6;
    const laneW = w / LANE_COUNT;
    const lookAhead = Math.min(MAX_LOOK_AHEAD_SEC, Math.max(MIN_LOOK_AHEAD_SEC, (hitY - TOP_Y) / FALL_PX_PER_SEC));

    ctx.clearRect(0, 0, w, h);

    // Lanes: a glow rising from the key while it is held or was just hit
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const glow = Math.max(this.laneHeld[lane] ? 0.8 : 0, this.laneFlashes[lane]);
      if (glow <= 0.02) continue;
      ctx.globalAlpha = glow;
      ctx.fillStyle = this.getLaneGlow(lane, hitY);
      ctx.fillRect(lane * laneW, TOP_Y, laneW, h - TOP_Y);
    }
    ctx.globalAlpha = 1;

    ctx.beginPath();
    for (let i = 1; i < LANE_COUNT; i++) {
      const x = Math.round(i * laneW) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Hit line
    ctx.fillStyle = 'rgba(244, 244, 245, 0.75)';
    ctx.fillRect(0, hitY - 1, w, 2);

    // Missed notes fall past the hit line, but not over the key caps
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, hitY + NOTE_H);
    ctx.clip();

    // Falling notes: a pill per chord, named
    this.nextLaneChords.fill('');
    const noteW = Math.min(64, laneW * 0.76);
    ctx.font = NOTE_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      const delta = note.timeSec - songTime;
      if (delta > lookAhead) break;
      const state = noteStates[i];
      if (state === NOTE_HIT || delta < -MISSED_LINGER_SEC) continue;
      if (state !== NOTE_MISSED && this.nextLaneChords[note.lane] === '') this.nextLaneChords[note.lane] = note.label;

      const y = hitY - (delta / lookAhead) * (hitY - TOP_Y);
      if (y - NOTE_H / 2 > h) continue;
      const x = (note.lane + 0.5) * laneW;
      const color = note.isStar ? STAR_COLOR : LANE_COLORS[note.lane];
      ctx.globalAlpha = state === NOTE_MISSED ? 0.3 : Math.min(1, 0.35 + (1 - delta / lookAhead) * 1.3);

      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(x - noteW / 2, y - NOTE_H / 2, noteW, NOTE_H, NOTE_H / 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#09090b';
      ctx.fillText(note.label, x, y + 0.5, noteW - 8);
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'transparent';
    ctx.restore();

    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const chord = this.nextLaneChords[lane];
      if (chord === this.shownLaneChords[lane]) continue;
      this.shownLaneChords[lane] = chord;
      const label = this.laneChordLabels[lane];
      if (label) label.textContent = chord;
    }

    // Floating judgement text
    if (this.feedbackAge < FEEDBACK_SEC) {
      this.feedbackAge += dt;
      const life = Math.min(1, this.feedbackAge / FEEDBACK_SEC);
      ctx.globalAlpha = 1 - life;
      ctx.fillStyle = this.feedbackColor;
      ctx.font = FEEDBACK_FONT;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(this.feedbackText, w / 2, hitY - 40 - this.feedbackAge * 26);
      ctx.globalAlpha = 1;
    }
  }

  private syncBackingStore(): void {
    const cssW = this.canvas.clientWidth;
    const cssH = this.canvas.clientHeight;
    this.width = cssW;
    this.height = cssH;
    if (cssW === 0 || cssH === 0) return;

    this.storeRatio = window.devicePixelRatio || 1;
    const ratio = Math.min(this.storeRatio, MAX_PIXEL_RATIO);
    const pxW = Math.round(cssW * ratio);
    const pxH = Math.round(cssH * ratio);
    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }
    // Resizing resets the context state, so the scale is re-applied either way.
    this.ctx.setTransform(pxW / cssW, 0, 0, pxH / cssH, 0, 0);
    this.laneGlows.fill(null);
    this.needsRedraw = true;
  }

  private getLaneGlow(lane: number, hitY: number): CanvasGradient {
    let glow = this.laneGlows[lane];
    if (!glow) {
      glow = this.ctx.createLinearGradient(0, hitY, 0, TOP_Y);
      glow.addColorStop(0, `${LANE_COLORS[lane]}55`);
      glow.addColorStop(0.55, `${LANE_COLORS[lane]}00`);
      this.laneGlows[lane] = glow;
    }
    return glow;
  }
}
