// ../../../tmp/claude-0/s/767637191183/scratchpad/wf/render-review/gov2/FrameGovernor_base.ts
var FrameGovernor = class _FrameGovernor {
  constructor(minScale, maxScale, initialScale) {
    this.minScale = minScale;
    this.maxScale = maxScale;
    this.scaleValue = initialScale;
  }
  /** Frame interval (ms) above which the device is considered to be struggling (~48 FPS). */
  static SLOW_FRAME_MS = 21;
  /** Frame interval (ms) below which the device is considered to be keeping up with a 60 Hz display. */
  static CALM_FRAME_MS = 17.6;
  /** Upper bound of the calm limit, so that a steady 50 Hz display also counts as keeping up. */
  static MAX_CALM_FRAME_MS = 20.8;
  static REFRESH_WINDOW_FRAMES = 60;
  static STEP = 0.85;
  /** Steps tried before giving up on resolution; vsync can hide the gain of a single one. */
  static TRIAL_STEPS = 3;
  /** Frames must become at least this much shorter for a descent to count as useful. */
  static USEFUL_GAIN = 0.92;
  static SLOW_WINDOW_MS = 900;
  static BASE_PROBE_WAIT_MS = 4e3;
  static MAX_PROBE_WAIT_MS = 3e5;
  /** A lone interval longer than this is a tab switch or one-off hitch, not steady-state load. */
  static OUTLIER_MS = 250;
  /** This many long intervals in a row are no longer hitches: the device really is that slow. */
  static OUTLIER_RUN = 3;
  scaleValue;
  averageMs = 16.7;
  lastFrameMs = -1;
  slowForMs = 0;
  slowFrames = 0;
  calmForMs = 0;
  probeWaitMs = _FrameGovernor.BASE_PROBE_WAIT_MS;
  msSinceProbe = Number.POSITIVE_INFINITY;
  outlierRun = 0;
  /** Scale and frame interval where the current descent began. */
  descentScale = 0;
  descentMs = 0;
  descentSteps = 0;
  /** Frame interval that lowering the resolution could not improve; 0 while none is known. */
  acceptedMs = 0;
  /** Shortest mean interval seen over a full window: an estimate of the display's refresh interval. */
  refreshMs = Number.POSITIVE_INFINITY;
  windowMs = 0;
  windowFrames = 0;
  get scale() {
    return this.scaleValue;
  }
  /** Forgets timing history (after a pause, a resize or a scene change) without touching the scale. */
  reset() {
    this.lastFrameMs = -1;
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.outlierRun = 0;
    this.descentSteps = 0;
    this.windowMs = 0;
    this.windowFrames = 0;
  }
  /** Feeds one frame timestamp; returns true when the scale changed and should be applied. */
  sample(nowMs) {
    const last = this.lastFrameMs;
    this.lastFrameMs = nowMs;
    if (last < 0) return false;
    let interval = nowMs - last;
    if (interval > _FrameGovernor.OUTLIER_MS) {
      this.outlierRun++;
      if (this.outlierRun < _FrameGovernor.OUTLIER_RUN) {
        this.slowForMs = 0;
        this.slowFrames = 0;
        this.calmForMs = 0;
        return false;
      }
      interval = _FrameGovernor.OUTLIER_MS;
    } else {
      this.outlierRun = 0;
    }
    this.averageMs += (interval - this.averageMs) * 0.1;
    this.msSinceProbe += interval;
    this.trackRefresh(interval);
    if (this.averageMs > Math.max(_FrameGovernor.SLOW_FRAME_MS, this.acceptedMs * 1.3)) {
      this.calmForMs = 0;
      this.slowForMs += interval;
      this.slowFrames++;
      if (this.slowForMs < _FrameGovernor.SLOW_WINDOW_MS) return false;
      const meanMs = this.slowForMs / this.slowFrames;
      if (this.descentSteps > 0 && meanMs < this.descentMs * _FrameGovernor.USEFUL_GAIN) this.descentSteps = 0;
      const outOfSteps = this.descentSteps >= _FrameGovernor.TRIAL_STEPS || this.scaleValue <= this.minScale;
      if (this.descentSteps > 0 && outOfSteps) {
        this.acceptedMs = meanMs;
        this.descentSteps = 0;
        return this.applyScale(this.descentScale);
      }
      if (this.scaleValue > this.minScale) {
        if (this.descentSteps === 0) {
          this.descentScale = this.scaleValue;
          this.descentMs = meanMs;
        }
        this.descentSteps++;
        if (this.msSinceProbe < _FrameGovernor.BASE_PROBE_WAIT_MS) {
          this.probeWaitMs = Math.min(_FrameGovernor.MAX_PROBE_WAIT_MS, this.probeWaitMs * 2);
        }
        return this.applyScale(this.scaleValue * _FrameGovernor.STEP);
      }
    } else {
      this.slowForMs = 0;
      this.slowFrames = 0;
      if (this.averageMs <= _FrameGovernor.SLOW_FRAME_MS && this.calmForMs > _FrameGovernor.SLOW_WINDOW_MS) {
        this.descentSteps = 0;
        this.acceptedMs = 0;
      }
      this.calmForMs = this.averageMs < this.calmLimitMs() ? this.calmForMs + interval : 0;
      if (this.calmForMs >= this.probeWaitMs && this.scaleValue < this.maxScale) {
        this.msSinceProbe = 0;
        return this.applyScale(this.scaleValue / _FrameGovernor.STEP);
      }
    }
    return false;
  }
  calmLimitMs() {
    const { CALM_FRAME_MS, MAX_CALM_FRAME_MS } = _FrameGovernor;
    return Math.min(MAX_CALM_FRAME_MS, Math.max(CALM_FRAME_MS, this.refreshMs * 1.06));
  }
  trackRefresh(interval) {
    this.windowMs += interval;
    if (++this.windowFrames < _FrameGovernor.REFRESH_WINDOW_FRAMES) return;
    this.refreshMs = Math.min(this.refreshMs, this.windowMs / this.windowFrames);
    this.windowMs = 0;
    this.windowFrames = 0;
  }
  applyScale(next) {
    const clamped = Math.min(this.maxScale, Math.max(this.minScale, next));
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.averageMs = 16.7;
    if (Math.abs(clamped - this.scaleValue) < 1e-3) return false;
    this.scaleValue = clamped;
    return true;
  }
};

// ../../../tmp/claude-0/s/767637191183/scratchpad/wf/render-review/gov2/s2_reset_base.mts
function run(resets, seconds = 60, refreshMs = 33.333) {
  const gov = new FrameGovernor(0.55, 1, 1);
  const total = seconds * 1e3;
  const rs = [...resets];
  let t = 0;
  const changes = [];
  gov.reset();
  while (t < total) {
    t += refreshMs;
    while (rs.length && t >= rs[0]) {
      gov.reset();
      rs.shift();
    }
    if (gov.sample(t)) changes.push(`${(t / 1e3).toFixed(1)}s:${gov.scale.toFixed(2)}`);
  }
  return { final: gov.scale.toFixed(2), changes };
}
var a = run([]);
console.log("baseline governor, 30 Hz cap, no reset:", a.final, a.changes.join(" "));
var m = /* @__PURE__ */ new Map();
for (let ms = 100; ms <= 7e3; ms += 100) {
  const r = run([ms]);
  const l = m.get(r.final) ?? [];
  l.push(ms);
  m.set(r.final, l);
}
for (const [k, v] of m) console.log(`  final ${k}: reset at ${v[0] / 1e3}..${v[v.length - 1] / 1e3} s (${v.length} of 70)`);
