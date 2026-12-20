import type { LaneIndex, RhythmNote } from '../game/Songs';

const LANE_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899'] as const;

export interface HitFeedback {
  text: string;
  color: string;
  age: number;
}

/**
 * Translucent perspective 4-lane Rhythm Highway rendered onto a 2D HUD canvas.
 */
export class RhythmHighway {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly laneFlashes = [0, 0, 0, 0];
  private readonly laneHeld = [false, false, false, false];
  private feedback: HitFeedback | null = null;
  private lookAheadSec = 1.85;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('RhythmHighway 2D context unavailable');
    this.ctx = ctx;
  }

  public setLaneHeld(lane: LaneIndex, held: boolean): void {
    this.laneHeld[lane] = held;
  }

  public triggerLaneFlash(lane: LaneIndex, text?: string, color?: string): void {
    this.laneFlashes[lane] = 1.0;
    if (text && color) {
      this.feedback = { text, color, age: 0 };
    }
  }

  public showMissFeedback(text = 'MISSED'): void {
    this.feedback = { text, color: '#ef4444', age: 0 };
  }

  public render(
    dt: number,
    songTime: number,
    notes: readonly RhythmNote[],
    keyLabels: readonly [string, string, string, string],
    inHotspot: boolean
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Perspective trapezoid geometry
    const topHalfW = w * 0.24;
    const botHalfW = w * 0.46;
    const topY = 14;
    const hitY = h - 48;
    const botY = h - 8;
    const cx = w / 2;

    const projectX = (laneFrac: number, y: number): number => {
      const t = (y - topY) / (botY - topY);
      const halfW = topHalfW + (botHalfW - topHalfW) * t;
      return cx + (laneFrac - 0.5) * 2 * halfW;
    };

    // Road backdrop
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - topHalfW, topY);
    ctx.lineTo(cx + topHalfW, topY);
    ctx.lineTo(cx + botHalfW, botY);
    ctx.lineTo(cx - botHalfW, botY);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, topY, 0, botY);
    grad.addColorStop(0, 'rgba(10, 15, 32, 0.25)');
    grad.addColorStop(0.3, 'rgba(10, 15, 32, 0.78)');
    grad.addColorStop(1, 'rgba(8, 12, 26, 0.94)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = inHotspot ? 'rgba(250, 204, 21, 0.75)' : 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = inHotspot ? 3 : 2;
    ctx.stroke();

    // Lane dividers
    for (let i = 1; i < 4; i++) {
      const frac = i / 4;
      ctx.beginPath();
      ctx.moveTo(projectX(frac, topY), topY);
      ctx.lineTo(projectX(frac, botY), botY);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Hit target line & receptors
    const hitLeft = projectX(0, hitY);
    const hitRight = projectX(1, hitY);
    ctx.beginPath();
    ctx.moveTo(hitLeft, hitY);
    ctx.lineTo(hitRight, hitY);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let lane = 0; lane < 4; lane++) {
      this.laneFlashes[lane] = Math.max(0, this.laneFlashes[lane] - dt * 4.5);
      const frac = (lane + 0.5) / 4;
      const rx = projectX(frac, hitY);
      const col = LANE_COLORS[lane];
      const flash = this.laneFlashes[lane];
      const held = this.laneHeld[lane];

      ctx.beginPath();
      ctx.arc(rx, hitY, held ? 23 : 20, 0, Math.PI * 2);
      ctx.fillStyle = held || flash > 0.1 ? `${col}55` : 'rgba(15, 23, 42, 0.85)';
      ctx.fill();
      ctx.lineWidth = held || flash > 0.1 ? 3.5 : 2.5;
      ctx.strokeStyle = col;
      ctx.stroke();

      if (flash > 0.05) {
        ctx.beginPath();
        ctx.arc(rx, hitY, 20 + (1 - flash) * 20, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.globalAlpha = flash * 0.85;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Key prompt label
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(keyLabels[lane], rx, hitY);
    }

    // Render upcoming falling notes
    for (const note of notes) {
      if (note.hit) continue;
      const delta = note.timeSec - songTime;
      if (delta > this.lookAheadSec || delta < -0.25) continue;

      // progress 0 at top -> 1 at hitY
      const progress = 1 - delta / this.lookAheadSec;
      const y = topY + progress * (hitY - topY);
      if (y < topY || y > botY) continue;

      const scale = 0.45 + 0.55 * Math.max(0, progress);
      const nx = projectX((note.lane + 0.5) / 4, y);
      const baseColor = note.isStar ? '#facc15' : LANE_COLORS[note.lane];
      const radius = 18 * scale;

      ctx.save();
      ctx.globalAlpha = note.missed ? 0.35 : Math.min(1, 0.3 + progress * 1.2);

      // Outer glow
      ctx.beginPath();
      ctx.arc(nx, y, radius + 4, 0, Math.PI * 2);
      ctx.fillStyle = `${baseColor}38`;
      ctx.fill();

      // Main note gem
      ctx.beginPath();
      ctx.arc(nx, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = baseColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Chord / note label inside gem when big enough
      if (scale > 0.62) {
        ctx.fillStyle = '#090d16';
        ctx.font = `bold ${Math.round(11 * scale)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(note.label, nx, y + 0.5);
      }

      ctx.restore();
    }

    // Floating judgement feedback
    if (this.feedback) {
      this.feedback.age += dt;
      if (this.feedback.age > 0.65) {
        this.feedback = null;
      } else {
        const alpha = 1 - this.feedback.age / 0.65;
        const yOff = this.feedback.age * 26;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.feedback.color;
        ctx.font = 'bold 20px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(this.feedback.text, cx, hitY - 46 - yOff);
        ctx.restore();
      }
    }

    ctx.restore();
  }
}
