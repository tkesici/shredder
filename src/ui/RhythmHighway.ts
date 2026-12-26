import { LANE_COUNT, NOTE_HIT, NOTE_MISSED, type LaneIndex, type RhythmNote } from '../game/Songs';

export type LaneKeyLabels = readonly [string, string, string, string];

const LANE_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899'] as const;
const LANE_FILLS_ACTIVE = LANE_COLORS.map((c) => `${c}55`);
const LANE_GLOWS = LANE_COLORS.map((c) => `${c}38`);
const STAR_COLOR = '#facc15';
const STAR_GLOW = `${STAR_COLOR}38`;

const KEY_FONT = 'bold 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FEEDBACK_FONT = 'bold 20px Inter, system-ui, sans-serif';
const NOTE_FONT_MAX_PX = 11;
const NOTE_FONTS = Array.from({ length: NOTE_FONT_MAX_PX + 1 }, (_, px) => `bold ${px}px Inter, system-ui, sans-serif`);

const LOOK_AHEAD_SEC = 1.85;
const MISSED_LINGER_SEC = 0.25;
const FEEDBACK_SEC = 0.65;
const FLASH_DECAY_PER_SEC = 4.5;
const MAX_PIXEL_RATIO = 2;
const TOP_Y = 14;
const TWO_PI = Math.PI * 2;

/**
 * Translucent perspective 4-lane note highway drawn on a 2D HUD canvas.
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
  private roadGradient: CanvasGradient | null = null;

  private feedbackText = '';
  private feedbackColor = '';
  private feedbackAge = FEEDBACK_SEC;

  private needsRedraw = true;
  private lastSongTime = Number.NaN;
  private lastKeyLabels: LaneKeyLabels | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('RhythmHighway 2D context unavailable');
    this.ctx = ctx;

    // Also fires when the panel goes from display:none to visible, which is when the size is first known.
    new ResizeObserver(() => this.syncBackingStore()).observe(canvas);
  }

  public setLaneHeld(lane: LaneIndex, held: boolean): void {
    if (this.laneHeld[lane] === held) return;
    this.laneHeld[lane] = held;
    this.needsRedraw = true;
  }

  public releaseAllLanes(): void {
    for (let lane = 0; lane < LANE_COUNT; lane++) this.setLaneHeld(lane as LaneIndex, false);
  }

  public triggerLaneFlash(lane: LaneIndex): void {
    this.laneFlashes[lane] = 1;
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
    const hitY = h - 48;
    const botY = h - 8;
    const cx = w / 2;
    const topHalfW = w * 0.24;
    const halfWPerY = (w * 0.46 - topHalfW) / (botY - TOP_Y);
    const receptorR = Math.min(20, w * 0.05);

    ctx.clearRect(0, 0, w, h);

    // Road
    ctx.beginPath();
    ctx.moveTo(cx - topHalfW, TOP_Y);
    ctx.lineTo(cx + topHalfW, TOP_Y);
    ctx.lineTo(cx + w * 0.46, botY);
    ctx.lineTo(cx - w * 0.46, botY);
    ctx.closePath();
    ctx.fillStyle = this.getRoadGradient(botY);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Lane dividers
    ctx.beginPath();
    for (let i = 1; i < LANE_COUNT; i++) {
      const side = (i / LANE_COUNT - 0.5) * 2;
      ctx.moveTo(cx + side * topHalfW, TOP_Y);
      ctx.lineTo(cx + side * w * 0.46, botY);
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Hit line
    const hitHalfW = topHalfW + halfWPerY * (hitY - TOP_Y);
    ctx.beginPath();
    ctx.moveTo(cx - hitHalfW, hitY);
    ctx.lineTo(cx + hitHalfW, hitY);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Receptors with key prompts
    ctx.font = KEY_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const rx = cx + ((lane + 0.5) / LANE_COUNT - 0.5) * 2 * hitHalfW;
      const color = LANE_COLORS[lane];
      const flash = this.laneFlashes[lane];
      const held = this.laneHeld[lane];
      const lit = held || flash > 0.1;

      ctx.beginPath();
      ctx.arc(rx, hitY, held ? receptorR * 1.15 : receptorR, 0, TWO_PI);
      ctx.fillStyle = lit ? LANE_FILLS_ACTIVE[lane] : 'rgba(15, 23, 42, 0.85)';
      ctx.fill();
      ctx.lineWidth = lit ? 3.5 : 2.5;
      ctx.strokeStyle = color;
      ctx.stroke();

      if (flash > 0.05) {
        ctx.beginPath();
        ctx.arc(rx, hitY, receptorR * (2 - flash), 0, TWO_PI);
        ctx.globalAlpha = flash * 0.85;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(keyLabels[lane], rx, hitY);
    }

    // Falling notes
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    let fontPx = -1;
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      const delta = note.timeSec - songTime;
      if (delta > LOOK_AHEAD_SEC) break;
      const state = noteStates[i];
      if (state === NOTE_HIT || delta < -MISSED_LINGER_SEC) continue;

      const progress = 1 - delta / LOOK_AHEAD_SEC;
      const y = TOP_Y + progress * (hitY - TOP_Y);
      if (y > botY) continue;

      const scale = 0.45 + 0.55 * progress;
      const halfW = topHalfW + halfWPerY * (y - TOP_Y);
      const nx = cx + ((note.lane + 0.5) / LANE_COUNT - 0.5) * 2 * halfW;
      const radius = receptorR * 0.9 * scale;

      ctx.globalAlpha = state === NOTE_MISSED ? 0.35 : Math.min(1, 0.3 + progress * 1.2);

      ctx.beginPath();
      ctx.arc(nx, y, radius + 4, 0, TWO_PI);
      ctx.fillStyle = note.isStar ? STAR_GLOW : LANE_GLOWS[note.lane];
      ctx.fill();

      ctx.beginPath();
      ctx.arc(nx, y, radius, 0, TWO_PI);
      ctx.fillStyle = note.isStar ? STAR_COLOR : LANE_COLORS[note.lane];
      ctx.fill();
      ctx.stroke();

      // Chord label, once the gem is large enough to read
      if (scale > 0.62) {
        const px = Math.min(NOTE_FONT_MAX_PX, Math.round(NOTE_FONT_MAX_PX * scale));
        if (px !== fontPx) {
          fontPx = px;
          ctx.font = NOTE_FONTS[px];
        }
        ctx.fillStyle = '#090d16';
        ctx.fillText(note.label, nx, y + 0.5);
      }
    }
    ctx.globalAlpha = 1;

    // Floating judgement text
    if (this.feedbackAge < FEEDBACK_SEC) {
      this.feedbackAge += dt;
      const life = Math.min(1, this.feedbackAge / FEEDBACK_SEC);
      ctx.globalAlpha = 1 - life;
      ctx.fillStyle = this.feedbackColor;
      ctx.font = FEEDBACK_FONT;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(this.feedbackText, cx, hitY - 46 - this.feedbackAge * 26);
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
    this.roadGradient = null;
    this.needsRedraw = true;
  }

  private getRoadGradient(botY: number): CanvasGradient {
    if (!this.roadGradient) {
      const gradient = this.ctx.createLinearGradient(0, TOP_Y, 0, botY);
      gradient.addColorStop(0, 'rgba(10, 15, 32, 0.25)');
      gradient.addColorStop(0.3, 'rgba(10, 15, 32, 0.78)');
      gradient.addColorStop(1, 'rgba(8, 12, 26, 0.94)');
      this.roadGradient = gradient;
    }
    return this.roadGradient;
  }
}
