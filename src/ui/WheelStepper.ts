/** Wheel travel that makes one step, in pixels: a mouse-wheel notch is 100 in most browsers, but a slow one in Chrome on macOS only about 4. */
const STEP_DISTANCE_PX = 4;
/** A pause this long ends a gesture: a trackpad flick keeps sending ever smaller deltas for a second or more. */
const GESTURE_GAP_MS = 250;
/** Pixels per line and per page, for wheels that report in those units (Firefox with a mouse). */
const LINE_HEIGHT_PX = 40;
const PAGE_HEIGHT_PX = 800;

/**
 * Turns a stream of wheel events into at most one step per gesture, so that one inertial
 * trackpad flick or one notch of a free-spinning wheel picks the next item, not seven of them.
 * A gesture ends when the wheel has been quiet for GESTURE_GAP_MS.
 */
export class WheelStepper {
  private travelPx = 0;
  private lastEventMs = Number.NEGATIVE_INFINITY;
  private stepped = false;

  /** Feeds one event; returns the direction of the step it completes, or 0. */
  public push(e: WheelEvent, nowMs: number): -1 | 0 | 1 {
    if (nowMs - this.lastEventMs > GESTURE_GAP_MS) {
      this.travelPx = 0;
      this.stepped = false;
    }
    this.lastEventMs = nowMs;
    if (this.stepped) return 0;

    const unit =
      e.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT_PX : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? PAGE_HEIGHT_PX : 1;
    this.travelPx += e.deltaY * unit;
    if (Math.abs(this.travelPx) < STEP_DISTANCE_PX) return 0;
    this.stepped = true;
    return this.travelPx > 0 ? 1 : -1;
  }
}
