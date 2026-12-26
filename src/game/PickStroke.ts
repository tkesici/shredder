import * as THREE from 'three';
import { STRING_COUNT, type FretShape } from '../theory/tunings';
import type { GuitarGeometrySpec } from './AssetLoader';
import { courseOfString, courseY } from './FretboardGeometry';

/**
 * Where the tip of the pick is from moment to moment: across the strings at the picking position
 * and above the plane they lie in. A strum crosses exactly the strings that sound, in the order
 * and at the pace the audio engine sounds them; a pluck goes to its one string. Between strokes
 * the pick waits just off the strings on the bass side, where a down-stroke starts.
 */

/** Seconds between two neighbouring strings of a strum, as the audio engine spaces them (see AudioEngine.strum). */
const STAGGER_DOWN_S = 0.018;
const STAGGER_UP_S = 0.014;
/** A stroke over one string still takes this long. */
const SWEEP_MIN_S = 0.02;
/** Metres before its first string and past its last that the pick is on the plane of the strings. */
const STROKE_MARGIN = 0.003;
/**
 * How fast the pick gets from where it waits to where a stroke begins (metres per second), and the
 * least and most time that takes. The sound starts with the key, so this is how late the picture
 * is: a down-stroke begins beside where the pick waits and meets its first string within a frame
 * of the key; an up-stroke first has to flick across all the strings.
 */
const APPROACH_SPEED = 3;
const APPROACH_MIN_S = 0.004;
const APPROACH_MAX_S = 0.03;
/** After its last string the pick carries on this far, lifting off this high, in this time. */
const FOLLOW_THROUGH = 0.012;
const FOLLOW_THROUGH_LIFT = 0.005;
const FOLLOW_THROUGH_S = 0.07;
/** Time it then takes back to where it waits, and how high it arcs over the strings on the way. */
const RETURN_S = 0.26;
const TRAVEL_ARC_LIFT = 0.006;
/** A way shorter than this crosses no string and needs no arc. */
const ARC_FROM_DISTANCE = 0.006;
/** Where the pick waits: this far to the bass side of the outer string, this high over the strings. */
const REST_BEYOND_STRINGS = 0.007;
const REST_LIFT = 0.003;
/** A plucked string is left behind by this much. */
const PLUCK_THROUGH = 0.005;
const PLUCK_S = 0.03;

const KEY_COUNT = 5;
/** Shapes of the way from one key to the next: steady, slowing down, or setting off and arriving gently. */
const EASE_LINEAR = 0;
const EASE_OUT = 1;
const EASE_IN_OUT = 2;

function eased(share: number, ease: number): number {
  if (ease === EASE_OUT) return 1 - (1 - share) * (1 - share);
  if (ease === EASE_IN_OUT) return share * share * (3 - 2 * share);
  return share;
}

export class PickStroke {
  /** Guitar-space Y of the pick's tip, relative to the neck's centre line (bass side positive). */
  public across = 0;
  /** Metres the tip is above the plane of the strings. */
  public lift = REST_LIFT;

  private spec: GuitarGeometrySpec | null = null;
  /** Keys of the stroke in progress: when the tip is where, and how it gets there from the key before. */
  private readonly times = new Float32Array(KEY_COUNT);
  private readonly acrosses = new Float32Array(KEY_COUNT);
  private readonly lifts = new Float32Array(KEY_COUNT);
  private readonly arcs = new Float32Array(KEY_COUNT);
  private readonly eases = new Uint8Array(KEY_COUNT);
  private keys = 0;
  private time = 0;

  /** Call when the guitar changes: the pick waits beside the strings of the new one. */
  public rest(spec: GuitarGeometrySpec): void {
    this.spec = spec;
    this.keys = 0;
    this.across = this.restAcross(spec);
    this.lift = REST_LIFT;
  }

  /** Starts a strum over the sounding strings of `frets`: bass to treble going down, treble to bass going up. */
  public strum(spec: GuitarGeometrySpec, frets: FretShape, direction: 'down' | 'up'): void {
    let bass = -Infinity;
    let treble = Infinity;
    // Strings the pick meets: a bass has fewer than sound, and the notes of the others fall on its last one.
    let sounding = 0;
    let lastCourse = -1;
    for (let s = 0; s < STRING_COUNT; s++) {
      if (frets[s] < 0) continue;
      const course = courseOfString(spec, s + 1);
      if (course === lastCourse) continue;
      lastCourse = course;
      const y = courseY(spec, course, spec.pickupX) - spec.neckCenterY;
      bass = Math.max(bass, y);
      treble = Math.min(treble, y);
      sounding++;
    }
    if (sounding === 0) return;
    const down = direction === 'down';
    const from = down ? bass + STROKE_MARGIN : treble - STROKE_MARGIN;
    const to = down ? treble - STROKE_MARGIN : bass + STROKE_MARGIN;
    // The strings are crossed at the audio engine's pace; the margins before the first and after the last add to that.
    const acrossStrings = bass - treble;
    const pace = acrossStrings > 0 ? (acrossStrings + 2 * STROKE_MARGIN) / acrossStrings : 1;
    const sweep = Math.max(SWEEP_MIN_S, (sounding - 1) * (down ? STAGGER_DOWN_S : STAGGER_UP_S) * pace);
    this.begin(spec, from, to, sweep, Math.sign(to - from) * FOLLOW_THROUGH);
  }

  /** Starts a pluck of one string (0 is the high E), downward as a pick takes a single note. */
  public pluck(spec: GuitarGeometrySpec, stringIdx: number): void {
    const y = this.stringAcross(spec, stringIdx);
    this.begin(spec, y + STROKE_MARGIN, y - PLUCK_THROUGH, PLUCK_S, 0);
  }

  public update(dt: number): void {
    if (this.keys === 0) return;
    this.time += dt;
    const last = this.keys - 1;
    if (this.time >= this.times[last]) {
      this.across = this.acrosses[last];
      this.lift = this.lifts[last];
      this.keys = 0;
      return;
    }
    let k = 1;
    while (this.time > this.times[k]) k++;
    const span = this.times[k] - this.times[k - 1];
    const share = span > 0 ? (this.time - this.times[k - 1]) / span : 1;
    const way = eased(share, this.eases[k]);
    this.across = this.acrosses[k - 1] + (this.acrosses[k] - this.acrosses[k - 1]) * way;
    this.lift = this.lifts[k - 1] + (this.lifts[k] - this.lifts[k - 1]) * way + this.arcs[k] * Math.sin(Math.PI * share);
  }

  /** Y of a string's course at the picking position, relative to the neck's centre line. */
  private stringAcross(spec: GuitarGeometrySpec, stringIdx: number): number {
    return courseY(spec, courseOfString(spec, stringIdx + 1), spec.pickupX) - spec.neckCenterY;
  }

  private restAcross(spec: GuitarGeometrySpec): number {
    return courseY(spec, 0, spec.pickupX) - spec.neckCenterY + REST_BEYOND_STRINGS;
  }

  /**
   * Lays out a stroke from where the tip is now: over to `from`, along the strings' plane to `to`
   * in `sweep` seconds, on by `follow`, and back to where the pick waits.
   */
  private begin(spec: GuitarGeometrySpec, from: number, to: number, sweep: number, follow: number): void {
    if (this.spec !== spec) this.rest(spec);
    const approachDistance = Math.abs(from - this.across);
    const approach = THREE.MathUtils.clamp(approachDistance / APPROACH_SPEED, APPROACH_MIN_S, APPROACH_MAX_S);
    const home = this.restAcross(spec);
    this.setKey(0, 0, this.across, this.lift, 0, EASE_LINEAR);
    this.setKey(1, approach, from, 0, approachDistance > ARC_FROM_DISTANCE ? TRAVEL_ARC_LIFT : 0, EASE_OUT);
    this.setKey(2, approach + sweep, to, 0, 0, EASE_LINEAR);
    this.setKey(3, approach + sweep + FOLLOW_THROUGH_S, to + follow, FOLLOW_THROUGH_LIFT, 0, EASE_OUT);
    this.setKey(4, approach + sweep + FOLLOW_THROUGH_S + RETURN_S, home, REST_LIFT, TRAVEL_ARC_LIFT, EASE_IN_OUT);
    this.keys = KEY_COUNT;
    this.time = 0;
  }

  private setKey(k: number, time: number, across: number, lift: number, arc: number, ease: number): void {
    this.times[k] = time;
    this.acrosses[k] = across;
    this.lifts[k] = lift;
    this.arcs[k] = arc;
    this.eases[k] = ease;
  }
}
