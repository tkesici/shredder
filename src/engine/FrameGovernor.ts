/**
 * Dynamic-resolution governor: watches frame intervals and trades render resolution for frame rate.
 *
 * Under vsync a comfortable frame and a barely-made frame look identical, so headroom cannot be
 * measured directly. The governor therefore drops quality as soon as frames run long, and only
 * probes back up after a calm period; a probe that immediately fails doubles the wait before the
 * next one so a device that cannot hold a level is not bounced on and off it.
 */
export class FrameGovernor {
  /** Frame interval (ms) above which the device is considered to be struggling (~48 FPS). */
  private static readonly SLOW_FRAME_MS = 21;
  /** Frame interval (ms) below which the device is considered to be keeping up with a 60 Hz display. */
  private static readonly CALM_FRAME_MS = 17.6;
  private static readonly STEP = 0.85;
  private static readonly SLOW_WINDOW_MS = 900;
  private static readonly BASE_PROBE_WAIT_MS = 4000;
  private static readonly MAX_PROBE_WAIT_MS = 300000;
  /** A lone interval longer than this is a tab switch or one-off hitch, not steady-state load. */
  private static readonly OUTLIER_MS = 250;
  /** This many long intervals in a row are no longer hitches: the device really is that slow. */
  private static readonly OUTLIER_RUN = 3;

  private scaleValue: number;
  private averageMs = 16.7;
  private lastFrameMs = -1;
  private slowForMs = 0;
  private calmForMs = 0;
  private probeWaitMs = FrameGovernor.BASE_PROBE_WAIT_MS;
  private msSinceProbe = Number.POSITIVE_INFINITY;
  private outlierRun = 0;

  constructor(
    private readonly minScale: number,
    private readonly maxScale: number,
    initialScale: number
  ) {
    this.scaleValue = initialScale;
  }

  public get scale(): number {
    return this.scaleValue;
  }

  /** Forgets timing history (after a pause, a resize or a scene change) without touching the scale. */
  public reset(): void {
    this.lastFrameMs = -1;
    this.slowForMs = 0;
    this.calmForMs = 0;
    this.outlierRun = 0;
  }

  /** Feeds one frame timestamp; returns true when the scale changed and should be applied. */
  public sample(nowMs: number): boolean {
    const last = this.lastFrameMs;
    this.lastFrameMs = nowMs;
    if (last < 0) return false;

    let interval = nowMs - last;
    if (interval > FrameGovernor.OUTLIER_MS) {
      this.outlierRun++;
      if (this.outlierRun < FrameGovernor.OUTLIER_RUN) {
        this.slowForMs = 0;
        this.calmForMs = 0;
        return false;
      }
      interval = FrameGovernor.OUTLIER_MS;
    } else {
      this.outlierRun = 0;
    }

    this.averageMs += (interval - this.averageMs) * 0.1;
    this.msSinceProbe += interval;

    if (this.averageMs > FrameGovernor.SLOW_FRAME_MS) {
      this.calmForMs = 0;
      this.slowForMs += interval;
      if (this.slowForMs >= FrameGovernor.SLOW_WINDOW_MS && this.scaleValue > this.minScale) {
        if (this.msSinceProbe < FrameGovernor.BASE_PROBE_WAIT_MS) {
          this.probeWaitMs = Math.min(FrameGovernor.MAX_PROBE_WAIT_MS, this.probeWaitMs * 2);
        }
        return this.applyScale(this.scaleValue * FrameGovernor.STEP);
      }
    } else {
      this.slowForMs = 0;
      this.calmForMs = this.averageMs < FrameGovernor.CALM_FRAME_MS ? this.calmForMs + interval : 0;
      if (this.calmForMs >= this.probeWaitMs && this.scaleValue < this.maxScale) {
        this.msSinceProbe = 0;
        return this.applyScale(this.scaleValue / FrameGovernor.STEP);
      }
    }
    return false;
  }

  private applyScale(next: number): boolean {
    const clamped = Math.min(this.maxScale, Math.max(this.minScale, next));
    this.slowForMs = 0;
    this.calmForMs = 0;
    // The new resolution needs a few frames before the average reflects it
    this.averageMs = 16.7;
    if (Math.abs(clamped - this.scaleValue) < 1e-3) return false;
    this.scaleValue = clamped;
    return true;
  }
}
