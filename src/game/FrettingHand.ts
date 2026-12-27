import * as THREE from 'three';
import {
  computeTwoBoneJoints,
  createHandModel,
  DIGIT_ANGLE_COUNT,
  HAND_BONE_SLOT,
  HAND_SKIN_BONES,
  orientBoneAxes,
  poseDigit,
  PAD_PROFILE_SAMPLES,
  SKIN_INFLUENCES,
  solveTwoBoneArmIK,
  type ArmRig,
  type DigitModel,
  type HandModel,
} from '../engine/HumanIK';
import { CHORD_BANKS } from '../theory/chords';
import { bassFingeringFor, fingeringFor, OPEN_FINGERING, type Fingering } from '../theory/fingering';
import type { FretShape } from '../theory/tunings';
import type { GuitarGeometrySpec } from './AssetLoader';
import {
  courseCount,
  courseOfString,
  courseY,
  fretboardZ,
  frettedStringTopZ,
  fretWireX,
  neckBackZ,
  neckHalfWidth,
  openStringTopZ,
  stringPlaneZ,
} from './FretboardGeometry';

/**
 * The fretting hand: places every fretting finger's pad on its string just behind its fret, lays a
 * barre across the strings it stops, lets unused fingers hover, rests the thumb on the back of the
 * neck, and moves between fingerings the way a hand does.
 *
 * A fingering is solved once per guitar and way of wearing it, in guitar space, against where the
 * body's shoulder is at rest and where its movements take it (see FrettingStance): never against
 * the frame it happens to be asked for in. A search over the hand's position and turn (and the
 * elbow's swing), among the places the arm can bring the hand to, starts from a sweep of plausible
 * grips and looks for the one from which every finger reaches with its joints in range, nothing
 * of the hand's skin is inside the neck, sounding strings are left alone and the wrist suits the
 * arm; among such grips it prefers relaxed ones. Fingers are stand-in spheres and rods while the
 * search runs and the hand's real skin, posed without the renderer, where it matters: where a pad
 * touches, what is inside the neck, how a barre lies. With the hand in place the pads, a barre,
 * the idle fingers and the thumb are each settled on that skin. Every frame then only brings the
 * arm to the stored pose and blends toward the next one.
 */

const DEG = Math.PI / 180;
const MILLIMETRE = 0.001;
const FINGER_COUNT = 4;
const THUMB = 4;
const DIGIT_COUNT = 5;

// --- Anatomy --------------------------------------------------------------------------------

/** Flexion range of a finger's knuckle; negative is bending back. */
const KNUCKLE_MIN = -15 * DEG;
const KNUCKLE_MAX = 90 * DEG;
const MIDDLE_JOINT_MAX = 110 * DEG;
const END_JOINT_MAX = 75 * DEG;
/** A finger's end joint cannot bend on its own: it follows the middle joint by this share. */
const END_JOINT_COUPLING = 0.67;
/**
 * Sideways range of each finger (index .. little), toward the thumb positive. Toward its neighbours
 * a finger is stopped by touching them long before its joint is, which the overlap cost sees to.
 */
const SPREAD_MIN: readonly number[] = [-20 * DEG, -16 * DEG, -20 * DEG, -22 * DEG];
const SPREAD_MAX: readonly number[] = [22 * DEG, 16 * DEG, 20 * DEG, 20 * DEG];
/** Thumb ranges relative to its bind pose: sideways swing and flexion of its base, then its two outer joints. */
const THUMB_SPREAD_LIMIT = 50 * DEG;
const THUMB_BASE_MIN = -35 * DEG;
const THUMB_BASE_MAX = 55 * DEG;
const THUMB_MIDDLE_MAX = 55 * DEG;
const THUMB_END_MAX = 70 * DEG;
/** How far the elbow may swing round the line from shoulder to wrist, either way from where its pole puts it. */
const ELBOW_SWING_LIMIT = 30 * DEG;
/** Wrist range: flexion (toward the palm, positive) or extension, and sideways deviation. */
const WRIST_FLEX_LIMIT = 60 * DEG;
const WRIST_DEVIATION_LIMIT = 26 * DEG;

// --- Where the pads go ----------------------------------------------------------------------

/** How far behind its fret wire a lone fingertip presses, as a share of the fret space. */
const PRESS_BEHIND_WIRE = 0.3;
/** Fingers sharing a fret space line up between these shares of it, the highest finger nearest the wire. */
const PRESS_NEAREST = 0.2;
const PRESS_FURTHEST = 0.8;
/** Fingertips side by side may squeeze together to this share of their combined radii. */
const PAD_SQUEEZE = 0.9;
/** The end of a barring finger lies between these distances past the last string it stops. */
const BARRE_OVERSHOOT_MIN = 0.003;
const BARRE_OVERSHOOT_MAX = 0.016;
/** A barring finger crosses its strings between these shares of the fret space behind the wire. */
const BARRE_NEAREST = 0.12;
const BARRE_FURTHEST = 0.7;
/** Least share of a barring finger's direction that counts as lying across the strings, where the place it crosses one is worked out. */
const MIN_BARRE_ACROSS = 0.05;
/** A barring finger may be rolled this far onto its side before it counts. */
const FREE_BARRE_ROLL = 12 * DEG;
/** A barring finger may bend this much at its two outer joints to lie on all of its strings. */
const BARRE_BEND_MAX = 18 * DEG;
/** Steps of the search that lays a barring finger on its strings: first step sizes, and how often they are halved. */
const BARRE_FIT_STEP = 4 * DEG;
const BARRE_FIT_SHIFT = 0.001;
const BARRE_FIT_HALVINGS = 7;
/** Furthest the hand is moved toward or away from the fretboard to lay a barre down. */
const BARRE_FIT_SHIFT_MAX = 0.004;
/** A string a barre leaves untouched counts this many times a string pressed as deep into the finger. */
const BARRE_FLOAT_WEIGHT = 3;
/** Skin of a barring finger that would have to sink into the fretboard counts this many times over. */
const BARRE_BOARD_WEIGHT = 6;
/** Weight of the outer joints' bend against the gaps to the strings (per radian, in metres of gap). */
const BARRE_BEND_COST = 0.002;
/**
 * Heights above the strings an unused fingertip is set to hover at, in order of preference: the
 * usual one, then higher ones that keep it out of a busy finger's way.
 */
const HOVER_HEIGHTS: readonly number[] = [0.009, 0.012, 0.015];
const HOVER_HEIGHT = HOVER_HEIGHTS[0];
const HOVER_HEIGHT_MAX = HOVER_HEIGHTS[1];
/** Height above the strings beyond which an unused finger no longer hovers over them but stands up from them. */
const IDLE_HEIGHT_LIMIT = HOVER_HEIGHTS[2];
/** Skin up to this far behind the fretboard's surface still counts as lying on it rather than behind the neck. */
const BOARD_SURFACE_MARGIN = 0.001;
/** No skin of an unused finger comes nearer to the strings than this. */
const HOVER_HEIGHT_MIN = 0.006;
/** Least flexion of an unused finger's middle joint. */
const IDLE_MIDDLE_JOINT_MIN = 40 * DEG;
/**
 * Ways an unused finger may deviate from its waiting pose to keep clear of its neighbours and to
 * find a way over the fretboard: sideways, as far as its joint goes, and by curling.
 */
const IDLE_SPREAD_SHIFTS: readonly number[] = [0, -6 * DEG, 6 * DEG, -12 * DEG, 12 * DEG, -20 * DEG, 20 * DEG, -30 * DEG, 30 * DEG];
const IDLE_MIDDLE_JOINTS: readonly number[] = [0, 60 * DEG, 85 * DEG, 105 * DEG];
/**
 * Knuckle flexions tried for an unused finger that cannot hover over the strings and waits beside
 * the neck or curled up instead. Of equally good ones the first is taken: nearly level with the
 * fretboard, from where the way back over the strings is short, then curled in further; bent back
 * it points away from the hand, and where it is over the fretboard it stands up from it. Bent back
 * as far as it goes it is held clear of a neck that leaves it no other way out (see hoverFinger).
 */
const IDLE_KNUCKLES: readonly number[] = [10 * DEG, 35 * DEG, 60 * DEG, 85 * DEG, -10 * DEG, KNUCKLE_MIN];
/**
 * Cost of an unused finger's pose per millimetre it is short of its room over the strings or deep
 * in the neck, and per millimetre it runs into a neighbour beyond what flesh gives way, against
 * one unit per IDLE_UNIT_* of deviation.
 */
const IDLE_BLOCKED_WEIGHT = 30;
const IDLE_OVERLAP_WEIGHT = 10;
/** Cost of being held at a flexion of its own, beside the neck or curled up, rather than hovering over the strings. */
const IDLE_HELD_COST = 3;
/**
 * A fingertip set to hover counts as hovering if it ends within this of the height asked for, over
 * the fretboard: where the neck is in its finger's way no flexion of the knuckle takes it there.
 */
const HOVER_HEIGHT_TOLERANCE = 0.0015;
/**
 * A fingertip that cannot get up to the usual height, its knuckle open as far as it goes, still
 * hovers if it is short of it by no more than this: no skin of it is nearer to the strings then
 * than an unused finger's may be.
 */
const HOVER_HEIGHT_SHORT = HOVER_HEIGHT - HOVER_HEIGHT_MIN;
/**
 * A fingertip hovers over the fretboard while its middle is no further beyond the board's edge than
 * this share of its radius: most of its pad is then still over the board.
 */
const HOVER_BEYOND_EDGE = 0.5;
/**
 * A finger the hand leaves no place over the fretboard waits beside it at the same height, one
 * unit of cost per tip radius further out, rather than hooked in under the neck: one unit per this
 * distance its tip is below the strings. From under there it has to swing out round the edge of
 * the fretboard for the next chord, through the outermost string as often as not.
 */
const IDLE_UNIT_BELOW_STRINGS = 0.01;
/**
 * Cost of an unused finger's knuckle bending back: one unit per IDLE_UNIT_BENT_BACK short of
 * IDLE_KNUCKLE_EASY. A resting finger curls; one held open against its stop looks strained.
 */
const IDLE_KNUCKLE_EASY = 5 * DEG;
const IDLE_UNIT_BENT_BACK = 5 * DEG;
/**
 * Shares of the way from a pose an unused finger is held in to open and bent back, at which it is
 * looked at for passing through the neck (see hoverFinger).
 */
const IDLE_WAY_OUT_SHARES: readonly number[] = [0.25, 0.5, 0.75];
/**
 * Cost of an unused finger's height above the strings: of hovering at HOVER_HEIGHT_MAX instead of
 * HOVER_HEIGHT, then per millimetre up to IDLE_HEIGHT_LIMIT, then per millimetre it stands up
 * beyond that, which is as bad as running as far into a neighbour: between fingers that leave it
 * no room, a finger stays down among them, where flesh gives, and does not point away from them.
 */
const IDLE_HIGH_HOVER_COST = 1;
const IDLE_RAISED_WEIGHT = 1;
const IDLE_STANDING_WEIGHT = IDLE_OVERLAP_WEIGHT;
const IDLE_UNIT_SPREAD = 10 * DEG;
const IDLE_UNIT_MIDDLE_JOINT = 60 * DEG;
/** Knuckle angles sampled, and halvings that follow, when a finger is set to a height above the strings. */
const HEIGHT_SAMPLES = 12;
const HEIGHT_REFINEMENTS = 6;
/**
 * Places the thumb may rest on the back of the neck, best first: across it in half widths toward
 * the bass side, and along it in fret spaces from the index finger's place toward the middle
 * finger (negative: toward the nut, where a hand high up the neck leaves its thumb short of the heel).
 */
const THUMB_ACROSS_NECK: readonly number[] = [0.25, 0.55, -0.1, 0.85];
const THUMB_BEHIND_INDEX: readonly number[] = [0.35, 0.95, -0.7, -1.8];
const THUMB_PLACES = (THUMB_ACROSS_NECK.length + 2) * THUMB_BEHIND_INDEX.length;
/** Reach a thumb hooked over the bass edge, or leaning on the treble side, is charged on top of its own (see thumbPlaceHandicap). */
const THUMB_OVER_EDGE_HANDICAP = 0.008;
const THUMB_BESIDE_NECK_HANDICAP = 0.016;
/** Where a thumb resting beside the neck has its tip: this share of the way from the back of the neck to the fretboard. */
const THUMB_BESIDE_NECK_HEIGHT = 0.5;
/** Distance either side of a point over which the slope of the neck's back is read there. */
const SLOPE_PROBE = 0.002;
/** The thumb stays this many fret spaces clear of the nut, where the neck turns into the headstock. */
const THUMB_NEAREST_NUT = 0.6;
/** Rounds of backing the thumb off the neck; more than a fingertip gets, as it is often not the tip that is inside. */
const THUMB_SETTLE_ROUNDS = 8;
/** A thumb inside the neck is this many times worse than one the same distance off it. */
const THUMB_INSIDE_WEIGHT = 4;
/** A thumb that ends no worse than this (see settleThumb) has settled, and no further place is tried. */
const THUMB_SETTLED = 0.0005;

// --- Search weights: the size of an error that counts as one unit of cost -------------------

const UNIT_REACH = 0.0002;
const UNIT_KNUCKLE = 45 * DEG;
const UNIT_MIDDLE_JOINT = 40 * DEG;
const UNIT_SPREAD = 16 * DEG;
const UNIT_TIP_LEAN = 12 * DEG;
const UNIT_WRIST = 35 * DEG;
const UNIT_WRIST_LIMIT = 0.3 * DEG;
const UNIT_DEVIATION = 15 * DEG;
const UNIT_CLEARANCE = 0.00013;
const UNIT_OVERLAP = 0.001;
const UNIT_OVERLAP_LIMIT = 0.0005;
const UNIT_STRING_CLEARANCE = 0.0006;
const UNIT_THUMB_REACH = 0.002;
const UNIT_ELBOW_SWING = 30 * DEG;
const UNIT_HAND_PLACE = 0.004;
const UNIT_BARRE_SLANT = 0.003;
const UNIT_BARRE_ROLL = 10 * DEG;
/** Joint angles a relaxed fretting finger settles at. */
const PREFERRED_KNUCKLE = 45 * DEG;
const PREFERRED_MIDDLE_JOINT = 70 * DEG;
/**
 * A fingertip may lean this far from square to the fretboard before it starts to count, and never
 * leans further than the limit: a finger lying along its string stops it with the wrong part.
 */
const FREE_TIP_LEAN = 35 * DEG;
const TIP_LEAN_LIMIT = 50 * DEG;
/** Nor does a fingertip curl in under its finger by more than this: it would press with its nail. */
const TIP_CURL_UNDER_LIMIT = 10 * DEG;
const UNIT_TIP_LEAN_LIMIT = 1.5 * DEG;
const PREFERRED_WRIST_FLEX = 30 * DEG;
const FREE_WRIST_DEVIATION = 6 * DEG;
/** Fingers pressed side by side give way to each other by up to this much. */
const FINGER_SQUEEZE = 0.0015;
/** Height by which a finger clears every string it passes over without stopping it, and the least it may clear one by. */
const STRING_CLEARANCE = 0.0015;
const STRING_CLEARANCE_MIN = 0.0003;
/** Length of string either side of a finger's root that is looked at for touching it. */
const ROOT_STRING_REACH = 0.02;
/** Share of the thumb tip's stand-in sphere that has to stay out of the neck; the pad gives way by the rest. */
const THUMB_TIP_FIRMNESS = 0.85;
/**
 * Shares of the stretched arm's length. Where a fingering is worked out, the wrist is at most the
 * first from the shoulder of the body at rest and at most the second from wherever the moving body
 * takes its shoulder (no hand further out is ever considered, see keepInReach). Up to the third
 * the arm then follows the hand exactly: a fingertip has to stay on its string while the body
 * walks, so the arm may straighten further than limbs usually do. The gap between the last two
 * covers what lies between the measured moments of a movement.
 */
const ARM_REACH_SHARE = 0.9;
const ARM_SWAY_REACH_SHARE = 0.98;
const ARM_FOLLOW_SHARE = 0.99;
/**
 * Places, either way from where its pole puts it, at which the elbow is tried for a grip taken
 * from another stance (see suitElbow), and what moving it away from where that grip had it counts
 * against what it saves the wrist: the elbow goes no further than the wrist gains by.
 */
const ELBOW_RESWING_STEPS = 6;
const ELBOW_RESWING_WEIGHT = 0.25;
/** Share of its length within which the arm of a body at rest keeps a grip worked out for another stance (see FrettingStance.gripsFrom). */
const ARM_BORROWED_REACH_SHARE = 0.95;
/** Rounds of bringing a wrist back inside every reach it has to stay in; each deals with the one it is furthest outside. */
const REACH_ROUNDS = 4;
/** Distance beyond its reach, in metres, that a wrist brought back to it may still be found at. */
const REACH_TOLERANCE = 1e-7;
/** The knuckles hang at least this far outside the treble edge of the fretboard. */
const KNUCKLE_OUTSIDE_EDGE = 0.002;

// --- Search -----------------------------------------------------------------------------------

/**
 * Grips the search starts from, tried in every combination: radians the hand's axis is raised from
 * the guitar's +Z toward +Y, radians it is turned toward the headstock, how the knuckle row is
 * tilted, and where it sits below the treble edge and in front of the fretboard surface (in
 * middle-finger lengths).
 */
const SEED_PALM_ANGLES: readonly number[] = [0.12, 0.45, 0.8];
const SEED_YAWS: readonly number[] = [-0.3, 0, 0.3];
/** Radians the knuckle row is tilted about the hand's own axis. */
const SEED_ROLLS: readonly number[] = [-0.35, 0, 0.35];
const SEED_KNUCKLE_DROPS: readonly number[] = [0.1, 0.28, 0.5];
const SEED_KNUCKLE_DEPTHS: readonly number[] = [-0.3, -0.1, 0.1];
/** Number of the best starting grips that are each searched to the end. */
const SEED_FINALISTS = 3;
/**
 * Starts refined in a quick search, for a grip the player is waiting on, and its iterations of
 * each refinement; it is not finished on the whole skin. The hand sets off toward that grip while
 * the full search goes on, and takes the better grip that search finds on the way.
 */
const QUICK_SEED_FINALISTS = 1;
const QUICK_SEARCH_ITERATIONS = 14;
/** Weight of unmet requirements when the refined grips are compared. */
const UNMET_PENALTY = 20;
/**
 * Unmet requirements (the sum of their squared residuals) from which a fingering counts as beyond
 * this hand on this instrument: about 3.5 mm short of a string, or 2 mm inside the neck.
 */
const UNMET_LIMIT = 300;
/**
 * Unmet requirements from which a fingering with nothing simpler to fall back on is given up
 * altogether: about a centimetre short of a string, as where the neck is out of the arm's reach.
 * Short of that the hand still reads as holding the chord, which an idle hand does not.
 */
const UNMET_GIVE_UP = 2500;
/**
 * Gap left between a pressing finger's skin and its string, once the hand is settled, from which
 * the fingering counts as beyond the hand whatever else it meets: a finger that floats over its
 * string is not fretting it.
 */
const PRESS_GAP_GIVE_UP = 0.0015;
const SEARCH_ITERATIONS = 28;
/** Tries per iteration at finding a step that lowers the cost, each more cautious than the last. */
const SEARCH_STEP_ATTEMPTS = 6;
/** Relative improvement of an iteration below which the search has converged. */
const SEARCH_MIN_GAIN = 1e-4;
const SEARCH_POSITION_STEP = 0.0002;
const SEARCH_ANGLE_STEP = 0.002;
const SEARCH_PARAMETERS = 7;
const MAX_RESIDUALS = 96;
/** Rounds of settling a pad on the fingertip's real skin, and the share of what is still missing that each makes up. */
const PAD_SETTLE_ROUNDS = 6;
const PAD_SETTLE_GAIN = 0.7;
/** Furthest the settling may move a fingertip's goal away from where the stand-in sphere put it. */
const MAX_PAD_CORRECTION = 0.008;
/** Skin within this height of the fingertip's lowest point counts as the pad in contact. */
const CONTACT_BAND = 0.0006;
/** Points per triangle edge at which a fingertip's skin is sampled when its pad is finally settled. */
const PAD_SAMPLING = 5;
/** Numbers per bone in `skinFrames`: its origin, then its three axes scaled to guitar units. */
const FRAME_STRIDE = 12;
/**
 * Parts of the hand that must each stay out of the neck, by the bone that moves the skin most:
 * per finger its first phalanx and its two outer ones, the thumb's first two bones, and the palm.
 * The thumb's last phalanx rests on the neck and is settled there separately.
 */
const NECK_CONTACT_GROUPS = 11;
const NECK_CONTACT_GROUP_OF_BONE: readonly number[] = [0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7, 8, 9, -1, 10];
/** Rounds of a final search in which the whole skin, not a selection of it, is kept out of the neck. */
const WHOLE_SKIN_ITERATIONS = 8;
const REACH_TABLE_STEPS = 56;

// --- Motion -----------------------------------------------------------------------------------

/** A chord change takes between these times, longer the further the hand travels. */
const CHANGE_SECONDS_MIN = 0.09;
const CHANGE_SECONDS_MAX = 0.14;
const CHANGE_SECONDS_PER_METRE = 0.25;
/**
 * Ways a finger may leave its straight path between two fingerings, best first: what is added to
 * its knuckle's and to its middle joint's flexion at the middle of the change. The first lift the
 * tip off the strings by opening the knuckle while the middle joint closes a little, which draws
 * the tip up rather than out, and are all most changes need. The rest are for a finger that would
 * otherwise cut through the edge of the neck on its way between the fretboard and a place beside
 * it: it straightens out past the edge, or curls up tight.
 */
const FINGER_DETOURS: ReadonlyArray<readonly [number, number]> = [
  [-4.5 * DEG, 2.7 * DEG],
  [-9 * DEG, 5.4 * DEG],
  [-15 * DEG, 9 * DEG],
  [-22 * DEG, 13 * DEG],
  [-30 * DEG, 18 * DEG],
  [-25 * DEG, -25 * DEG],
  [-40 * DEG, -45 * DEG],
  [10 * DEG, 35 * DEG],
  [25 * DEG, 55 * DEG],
  [-10 * DEG, 70 * DEG],
];
/**
 * The same for the thumb, whose pad slides along the neck from one resting place to the next: what
 * is added to the flexion of its base and of its two outer joints. Opening the base takes the pad
 * off the neck; folding the outer joints draws the tip in toward the palm, for a thumb that has to
 * come round the edge of the neck.
 */
const THUMB_DETOURS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0],
  [-6 * DEG, 0, 0],
  [-12 * DEG, 0, 0],
  [-20 * DEG, 0, 0],
  [-30 * DEG, 0, 0],
  [0, 30 * DEG, 30 * DEG],
  [-15 * DEG, 45 * DEG, 45 * DEG],
  [-30 * DEG, 55 * DEG, 60 * DEG],
];
/** Distances the hand may ease off the neck, toward the treble side, in the middle of a change, least first. */
const CHANGE_HAND_DROPS: readonly number[] = [0, 0.004, 0.008, 0.014];
/** Depth inside the neck, mid-change, that still counts as the hand passing clear of it. */
const CHANGE_HAND_DEPTH = 0.0005;
/** By the bone that moves the skin most: whether it goes where the hand goes whatever the fingers' outer joints do (palm, first phalanges, base of the thumb). */
const MOVES_WITH_HAND: readonly boolean[] = [true, false, false, true, false, false, true, false, false, true, false, false, true, true, false, true];
/** Points of a change, as shares of its duration, at which hand and digits are checked for clearing the strings and the neck. */
const CHANGE_CHECKPOINTS: readonly number[] = [0.15, 0.3, 0.5, 0.7, 0.85];
/**
 * Least height above the strings of a finger passing over them in the middle of a change. Toward
 * either end of the change less is asked: a finger that presses a string there starts and ends
 * below their tops (see detourFor).
 */
const CHANGE_CLEARANCE = 0.002;
/** The same for a finger that swings out round the edge of the neck (see GENTLE_FINGER_DETOURS): it comes up close past the outermost string. */
const CHANGE_CLEARANCE_ROUND_EDGE = 0.001;
/** How many of FINGER_DETOURS, from the first, only lift the fingertip: the ones a finger takes over the fretboard. */
const GENTLE_FINGER_DETOURS = 5;
/** Depth by which a finger may miss its room on the way, strings or neck, before a detour counts as failing it. */
const DETOUR_TOLERANCE = 0.001;
/**
 * Most a finger that keeps to the detours that only lift its tip may miss its room over the
 * strings by, clear of the neck: in the middle of the change that leaves it brushing the top of a
 * string. One that would pass further down cuts through the string and swings out instead.
 */
const DETOUR_STRING_BRUSH = CHANGE_CLEARANCE + 0.001;
/** Change of a digit's joint angles, or distance the hand travels, from which the digit counts as moving to another place. */
const MOVING_DIGIT_ANGLE = 6 * DEG;
const MOVING_HAND_DISTANCE = 0.004;

/** How a hand holds one fingering: the hand bone in guitar space and the angles of all five digits. */
class HandPlacement {
  public readonly wrist = new THREE.Vector3();
  public readonly rotation = new THREE.Quaternion();
  public readonly angles = new Float32Array(DIGIT_COUNT * DIGIT_ANGLE_COUNT);
  /** Radians the elbow is swung round the line from shoulder to wrist, away from where the caller's pole puts it. */
  public elbowSwing = 0;

  public copy(other: HandPlacement): this {
    this.wrist.copy(other.wrist);
    this.rotation.copy(other.rotation);
    this.angles.set(other.angles);
    this.elbowSwing = other.elbowSwing;
    return this;
  }
}

/** What one finger has to do in a fingering, in guitar space. */
interface FingerTask {
  /** 0 idle (hovers), 1 presses with its tip, 2 lies across several strings. */
  kind: 0 | 1 | 2;
  /** Where the pad meets the string (for a barre: where the finger meets the first, bass-most string it covers). */
  readonly contact: THREE.Vector3;
  /** Barre only: where the finger meets the last string it covers. */
  readonly barreEnd: THREE.Vector3;
  /** Goal of the fingertip sphere's centre; starts above `contact` and is corrected toward where the real pad is. Unused by a barre. */
  readonly goal: THREE.Vector3;
  fret: number;
  course: number;
  /** Barre only: the last course it covers. */
  endCourse: number;
}

/** Distance of a finger's tip sphere from its knuckle, and the direction to it, against the middle joint's flexion. */
interface ReachTable {
  readonly distance: Float32Array;
  readonly bearing: Float32Array;
}

/**
 * Where a body's fretting arm starts from, as the guitar it wears sees it (everything in guitar
 * space). Fingerings are worked out against this, so a hand's place on the neck does not depend on
 * what the body happened to be doing in the frame the fingering was first asked for; whoever owns
 * the body measures it (see StandingGuitarHold.frettingStance). One object stands for one guitar
 * worn one way on one body: what a hand has worked out is kept by it.
 */
export interface FrettingStance {
  readonly spec: GuitarGeometrySpec;
  /** The shoulder joint with the body at rest. */
  readonly shoulder: THREE.Vector3;
  /** Where else the body's movements take the shoulder: walking, running. */
  readonly sway: readonly THREE.Vector3[];
  /** Unit direction the elbow bends toward. */
  readonly pole: THREE.Vector3;
  readonly upperArmLength: number;
  readonly forearmLength: number;
  /** Length of one unit of the hand's model. */
  readonly handUnit: number;
  /**
   * Another stance of the same body with the same guitar whose grips the hand keeps in this one
   * wherever the arm reaches them from here: its fingers are then where they were, on an arm that
   * comes to them from another side, and nothing has to be worked out anew. Only a grip that is
   * out of reach from here, or that the other stance has none for, is worked out for this stance
   * itself. Null where there is none.
   */
  readonly gripsFrom: FrettingStance | null;
}

/** What a hand has worked out for one stance. */
class StanceMemory {
  /**
   * Per fingering asked for: how the hand holds it, or the simpler fingering it shows in its stead,
   * or null where it shows the idle hand.
   */
  public readonly held = new Map<Fingering, HandPlacement | Fingering | null>();
  /** How the hand idles, by the fret its index finger waits over. */
  public readonly idle = new Map<number, HandPlacement>();
  /** How many of the hand's announced fingerings are known to be worked out, for which announcement. */
  public prepared = 0;
  public announcement = -1;
}

const scratchA = new THREE.Vector3();
const scratchB = new THREE.Vector3();
const scratchC = new THREE.Vector3();
const scratchD = new THREE.Vector3();
const scratchQ = new THREE.Quaternion();
const scratchQ2 = new THREE.Quaternion();
const guitarRotation = new THREE.Quaternion();
const guitarPosition = new THREE.Vector3();
const guitarScaleVec = new THREE.Vector3();
const worldWrist = new THREE.Vector3();
const worldHandRotation = new THREE.Quaternion();
const worldPalm = new THREE.Vector3();
const elbowWorld = new THREE.Vector3();
const forearmDir = new THREE.Vector3();
const parentRotation = new THREE.Quaternion();
const swungPole = new THREE.Vector3();

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Amount by which `value` lies outside [min, max]. */
function excess(value: number, min: number, max: number): number {
  return value < min ? min - value : value > max ? value - max : 0;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

const segmentSeparation = new THREE.Vector3();

/** Squared distance between the segments p1-q1 and p2-q2; leaves the vector between their closest points in `segmentSeparation`. */
function segmentDistanceSq(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3): number {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  const c = d1x * rx + d1y * ry + d1z * rz;
  const b = d1x * d2x + d1y * d2y + d1z * d2z;
  const denom = a * e - b * b;
  let s = denom > 1e-12 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
  let t = e > 1e-12 ? (b * s + f) / e : 0;
  if (t < 0) {
    t = 0;
    s = a > 1e-12 ? clamp(-c / a, 0, 1) : 0;
  } else if (t > 1) {
    t = 1;
    s = a > 1e-12 ? clamp((b - c) / a, 0, 1) : 0;
  }
  segmentSeparation.set(rx + d1x * s - d2x * t, ry + d1y * s - d2y * t, rz + d1z * s - d2z * t);
  return segmentSeparation.lengthSq();
}

/**
 * Distance from a point to the neck, negative inside it. The neck is taken as a prism: the crowned
 * fretboard on top, straight sides down to where the measured back profile begins, and that
 * profile underneath.
 */
function neckDistance(spec: GuitarGeometrySpec, x: number, y: number, z: number): number {
  const half = neckHalfWidth(spec, x);
  const across = Math.abs(y - spec.neckCenterY);
  if (across >= half) {
    const edgeTop = fretboardZ(spec, x, spec.neckCenterY + half);
    const edgeBack = neckBackZ(spec, x, spec.neckCenterY + half);
    const beyond = z > edgeTop ? z - edgeTop : z < edgeBack ? edgeBack - z : 0;
    return Math.hypot(across - half, beyond);
  }
  const top = fretboardZ(spec, x, y);
  const back = neckBackZ(spec, x, y);
  if (z >= top) return z - top;
  if (z <= back) return back - z;
  return -Math.min(top - z, z - back, half - across);
}

/** How deep a point lies inside the neck (see neckDistance); 0 outside it, which is found out quickly. */
function depthInNeck(spec: GuitarGeometrySpec, x: number, y: number, z: number): number {
  const across = Math.abs(y - spec.neckCenterY);
  if (across >= spec.neckHalfWidth12 && across >= spec.neckHalfWidthNut) return 0;
  const half = neckHalfWidth(spec, x);
  if (across >= half) return 0;
  const top = fretboardZ(spec, x, y);
  if (z >= top) return 0;
  const back = neckBackZ(spec, x, y);
  if (z <= back) return 0;
  return Math.min(top - z, z - back, half - across);
}

/** Fret the index finger idles at while nothing is fretted yet. */
export const REST_FRET = 3;
const SIX_STRING_COURSES = 6;

/** Fingering of a six-string chord shape on this instrument, which may be a bass with fewer strings. */
export function fingeringOn(spec: GuitarGeometrySpec, frets: FretShape): Fingering {
  return courseCount(spec) < SIX_STRING_COURSES ? bassFingeringFor(frets) : fingeringFor(frets);
}

/**
 * A search for a grip takes a good part of a frame, and several hands have dozens to work out when
 * the stage is entered or the guitar changes. No search is therefore run in one go: all hands
 * together search for at most this share of the time that passes, and never for more than this
 * many milliseconds at a stretch, which is what a frame can spare. What is left of a search is
 * taken up again in the next frame.
 */
const SEARCH_TIME_SHARE = 0.25;
const SEARCH_TIME_MOST_MS = 4;
/**
 * Where frames take longer than that share allows for, a stretch may take the same share of one,
 * up to this many milliseconds: a slow machine would otherwise wait for a grip through several of
 * its long frames, and it is the lengthening of a frame in proportion that shows.
 */
const SEARCH_TIME_MOST_SLOW_MS = 12;
/**
 * A search for something no hand shows yet stops while this much of that time is still left, for
 * a hand that comes later in the frame and needs a fingering the player has just asked for.
 */
const SEARCH_TIME_KEPT_MS = SEARCH_TIME_MOST_MS / 2;
/**
 * A grip the player has just asked for and is waiting on, while the hand still shows another, is
 * first searched for quickly (see QUICK_SEED_FINALISTS) and may take up to this many milliseconds
 * of a frame: the change then starts within a frame or two, as it did when grips were searched for
 * in one go, without one frame taking all of the search.
 */
const SEARCH_TIME_ASKED_MS = 8;
/**
 * A hand that gives way to the player does not search in the moments after the player hits the
 * strings: the strum, and the chord change it may have started, are on screen for about that long.
 */
const PREPARE_QUIET_AFTER_HIT_MS = 300;
/**
 * Longest a hand that gives way to the player (see FrettingHand's constructor) puts off a
 * fingering it needs now because the player has just played.
 */
const YIELD_TO_PLAYER_MS = 600;
/** A hand that has not asked for its turn at preparing for this long is no longer waiting for one. */
const TURN_CLAIM_MS = 250;
/** When the player last hit the strings (performance.now()). */
let lastHitAt = -Infinity;
/** Milliseconds the hands may still search for now (negative: owed), and when that was last brought up to date (performance.now()). */
let searchTimeLeftMs = SEARCH_TIME_MOST_MS;
let searchTimeAt = -Infinity;
/** How long the frame in progress is taken to last, in milliseconds: what the last hand to be posed was told had passed. */
let frameMs = 0;

/** Credits the hands with their share of the time that has passed since they last searched. */
function resumeSearching(): void {
  const now = performance.now();
  const most = clamp(frameMs * SEARCH_TIME_SHARE, SEARCH_TIME_MOST_MS, SEARCH_TIME_MOST_SLOW_MS);
  searchTimeLeftMs = Math.min(most, searchTimeLeftMs + (now - searchTimeAt) * SEARCH_TIME_SHARE);
  searchTimeAt = now;
}

/**
 * Charges the hands for the time searched since the last call, and says whether more than `keptMs`
 * of their time is left. A search that could not wait leaves them owing no more than one stretch.
 */
function maySearchOn(keptMs: number): boolean {
  const now = performance.now();
  searchTimeLeftMs = Math.max(-SEARCH_TIME_MOST_MS, searchTimeLeftMs - (now - searchTimeAt));
  searchTimeAt = now;
  return searchTimeLeftMs > keptMs;
}
/**
 * Hands take turns at preparing: which one prepared last, and which other one has asked for the
 * next turn, and when. Hands are known by a number so that none is kept alive from here.
 */
let lastPreparedBy = 0;
let nextInTurn = 0;
let nextInTurnAskedAt = -Infinity;
let handCount = 0;

/**
 * Tells the fretting hands that the player has just hit the strings. They keep the frame of a hit,
 * and the moments after it, free of everything but the fingering it calls for (see FrettingHand.prepare).
 */
export function notePlayerHit(): void {
  lastHitAt = performance.now();
}

/** Whether every fret a fingering stops lies on the instrument's fretboard. */
function onFretboard(spec: GuitarGeometrySpec, fingering: Fingering): boolean {
  for (const placement of fingering.placements) {
    if (placement.fret > spec.fretCount) return false;
  }
  return true;
}

/** Fingerings of every chord the player's keys can call up, on this instrument, bank by bank. */
export function chordBankFingerings(spec: GuitarGeometrySpec): Fingering[][] {
  return Object.values(CHORD_BANKS).map((bank) => bank.map((chord) => fingeringOn(spec, chord.frets)));
}

/** A search for a grip that is under way (see FrettingHand.searchFor). */
interface GripSearch {
  readonly stance: FrettingStance;
  readonly fingering: Fingering | null;
  readonly restFret: number;
  /** Whether it is for something the hand was asked to show, rather than worked out ahead of need. */
  readonly asked: boolean;
  /** Whether it is the quick search for a grip the player is waiting on (see QUICK_SEED_FINALISTS). */
  readonly quick: boolean;
  readonly steps: Generator<void, HandPlacement, void>;
}

/**
 * A grip found by a quick search, shown while the full search for the same grip goes on; none
 * where the quick one did not manage the fingering, which then waits for the full one.
 */
interface QuickGrip {
  readonly stance: FrettingStance;
  readonly fingering: Fingering;
  readonly placement: HandPlacement | null;
}

export class FrettingHand {
  private readonly arm: ArmRig;
  private readonly hand: HandModel | null;
  private readonly reach: ReachTable[] = [];
  private readonly thumbReach: ReachTable | null = null;

  private readonly id = ++handCount;
  private readonly yieldsToPlayer: boolean;
  /** What has been worked out, per stance: kept for as long as the hand lives, so coming back to a guitar costs nothing. */
  private readonly memories = new Map<FrettingStance, StanceMemory>();
  /** Guitar the hand was last posed on. */
  private spec: GuitarGeometrySpec | null = null;

  /** Whether the hand is working ahead of need (see prepareNext) rather than on what it is asked to show now. */
  private ahead = false;
  /** The search this hand has not finished yet, if any: nothing else may use the candidate pose until it is finished or given up. */
  private searching: GripSearch | null = null;
  /** Whether searchFor is finishing the search under way before it starts another (it does not do that twice over). */
  private finishingSearch = false;
  /** The grip a quick search found for what the player asked for, until the full search for it is finished. */
  private quickGrip: QuickGrip | null = null;
  /** For each fingering announced by prepare, the number of the group it was announced in. */
  private readonly announcedGroups: number[] = [];
  /** Fingerings announced by prepare, in the order they are worked out in, and a count of the announcements. */
  private readonly announced: Fingering[] = [];
  private announcement = 0;
  /** The fingering last asked for and when it was first asked for (performance.now()). */
  private asked: Fingering | null = null;
  private askedAt = -Infinity;

  private target: HandPlacement | null = null;
  private readonly from = new HandPlacement();
  private readonly current = new HandPlacement();
  private changeProgress = 1;
  private changeSeconds = CHANGE_SECONDS_MIN;
  /** How far the hand eases off the neck's treble edge at the middle of the change in progress. */
  private handDrop = 0;
  /** Per digit, which of its detours (see detourDigit) it takes during the change in progress (-1: none, it stays put). */
  private readonly detours = new Int8Array(DIGIT_COUNT).fill(-1);

  // Search state: the candidate hand pose, in guitar space.
  private readonly wrist = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private elbowSwing = 0;
  private readonly inverse = new THREE.Quaternion();
  private readonly angles = new Float32Array(DIGIT_COUNT * DIGIT_ANGLE_COUNT);
  private readonly tasks: FingerTask[] = [];
  /** Hand model units to guitar units. */
  private unit = 1;
  /** The stance being searched: its shoulder at rest and in movement, its elbow pole and arm lengths. */
  private readonly shoulder = new THREE.Vector3();
  private sway: readonly THREE.Vector3[] = [];
  private reachedFrom: THREE.Vector3 = this.shoulder;
  /** Whether a fingering has been worked out since update last cleared this. */
  private searched = false;
  private readonly pole = new THREE.Vector3();
  private upperLength = 0;
  private foreLength = 0;
  /** Where the thumb's tip sphere may go (see THUMB_ACROSS_NECK) and the one the candidate pose uses. */
  private readonly thumbGoals = Array.from({ length: THUMB_PLACES }, () => new THREE.Vector3());
  /** Unit direction from the thumb's pad into the neck at each of those places, in guitar space. */
  private readonly thumbPresses = Array.from({ length: THUMB_PLACES }, () => new THREE.Vector3());
  private thumbPlace = 0;
  /** While set, evaluate keeps the thumb's place instead of choosing it afresh: a search step is judged against one place. */
  private thumbPlaceHeld = false;
  /** X the knuckle row is centred on, which keeps an otherwise unconstrained hand in place. */
  private homeX = 0;
  /** Radius of the guitar's thickest string. */
  private thickestString = 0;
  /** Per course, the highest fret at which the fingering stops it (0 where no finger does), and whether it rings open. */
  private readonly stopFrets = new Float32Array(SIX_STRING_COURSES);
  private readonly ringsOpen = new Uint8Array(SIX_STRING_COURSES);

  private readonly residuals = new Float64Array(MAX_RESIDUALS);
  private residualCount = 0;
  /** Sum of squares of the requirements at the last evaluation, and whether preferences are switched off. */
  private unmet = 0;
  /** How the candidate hand is bent at the wrist, in radians (see bendWrist). */
  private wristFlex = 0;
  private wristDeviation = 0;
  private requirementsOnly = false;
  private readonly baseResiduals = new Float64Array(MAX_RESIDUALS);
  private readonly jacobian = new Float64Array(MAX_RESIDUALS * SEARCH_PARAMETERS);
  private readonly normal = new Float64Array(SEARCH_PARAMETERS * SEARCH_PARAMETERS);
  private readonly gradient = new Float64Array(SEARCH_PARAMETERS);
  private readonly step = new Float64Array(SEARCH_PARAMETERS);
  private readonly triedWrist = new THREE.Vector3();
  private readonly triedRotation = new THREE.Quaternion();
  private triedSwing = 0;
  private readonly finalistSwings = new Float64Array(SEED_FINALISTS + 1);
  private readonly finalistWrists = Array.from({ length: SEED_FINALISTS + 1 }, () => new THREE.Vector3());
  private readonly finalistRotations = Array.from({ length: SEED_FINALISTS + 1 }, () => new THREE.Quaternion());
  private readonly finalistCosts = new Float64Array(SEED_FINALISTS + 1);
  private readonly bestGoals = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  // Digit geometry of the candidate pose, in guitar space: three joints and the tip sphere per digit.
  private readonly joints: THREE.Vector3[] = [];
  private readonly digitForward = new THREE.Vector3();
  private readonly digitHinge = new THREE.Vector3();
  private readonly digitPalmward = new THREE.Vector3();
  private readonly digitAlong = new THREE.Vector3();
  private readonly digitAcross = new THREE.Vector3();
  private readonly digitAlongMiddle = new THREE.Vector3();
  private readonly digitAcrossMiddle = new THREE.Vector3();
  /** Both ends of the rod through the flesh of each finger's three phalanges, as last computed (guitar space). */
  private readonly flesh = Array.from({ length: FINGER_COUNT * 3 * 2 }, () => new THREE.Vector3());
  /** Hinge axis of each finger as last computed (guitar space): the direction its width lies along. */
  private readonly hinges = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Guitar-space frame of every bone that moves the hand's skin, for the candidate pose (see FRAME_STRIDE). */
  private readonly skinFrames = new Float64Array(HAND_SKIN_BONES * FRAME_STRIDE);
  /** Guitar-space xyz of the skin vertices, as last posed by poseSkin. */
  private skinPositions = new Float64Array(0);
  /** Whether the candidate's whole skin is tested against the neck, or only an even selection of its palm side. */
  private wholeSkin = false;
  private readonly deepest = new Float64Array(NECK_CONTACT_GROUPS);
  private readonly localGoal = new THREE.Vector3();
  private readonly padStart = new THREE.Vector3();
  private readonly padGoal = new THREE.Vector3();
  private readonly contactPoint = new THREE.Vector3();
  private readonly pressDirection = new THREE.Vector3(0, 0, -1);

  /**
   * `model` must still be in its bind pose (see createArmRig). A hand that `yieldsToPlayer` puts
   * off working out a fingering it needs while the player has only just played, and shows the
   * previous one a little longer: right for a band member, whose hand nobody watches that closely.
   */
  constructor(model: THREE.Object3D, arm: ArmRig, yieldsToPlayer = false) {
    this.arm = arm;
    this.yieldsToPlayer = yieldsToPlayer;
    this.hand = createHandModel(model, arm);
    for (let d = 0; d < DIGIT_COUNT; d++) {
      for (let j = 0; j < 4; j++) this.joints.push(new THREE.Vector3());
      this.tasks.push({ kind: 0, contact: new THREE.Vector3(), barreEnd: new THREE.Vector3(), goal: new THREE.Vector3(), fret: 0, course: 0, endCourse: 0 });
    }
    if (!this.hand) return;
    this.skinPositions = new Float64Array(this.hand.skin.count * 3);
    for (const finger of this.hand.fingers) this.reach.push(buildReachTable(finger, MIDDLE_JOINT_MAX, END_JOINT_COUPLING, END_JOINT_MAX, 0, 0));
    const thumb = this.hand.thumb;
    this.thumbReach = buildReachTable(thumb, THUMB_MIDDLE_MAX, THUMB_END_MAX / THUMB_MIDDLE_MAX, THUMB_END_MAX, thumb.restAngles[2], thumb.restAngles[3]);
  }

  /**
   * Poses the arm, hand and fingers on the guitar. `fingering` is what the hand holds (null: it
   * idles with its index finger over `restFret`); a change from the previous call starts a timed
   * move. `stance` names the guitar and how the body wears it; `elbowPole` is the world-space
   * direction the elbow bends toward in this frame.
   */
  public update(
    guitarMatrixWorld: THREE.Matrix4,
    stance: FrettingStance,
    fingering: Fingering | null,
    restFret: number,
    elbowPole: THREE.Vector3,
    dt: number
  ): void {
    const hand = this.hand;
    if (!hand) return;
    frameMs = dt * 1000;
    const arm = this.arm;
    const spec = stance.spec;
    // What the hand shows belongs to the guitar it was worked out on: on another it starts afresh.
    if (spec !== this.spec) {
      this.spec = spec;
      this.target = null;
      this.searching = null;
      this.quickGrip = null;
    }

    const restKey = Math.round(restFret);
    const memory = this.memoryOf(stance);
    const now = performance.now();
    if (fingering !== this.asked) {
      this.asked = fingering;
      this.askedAt = now;
    }
    // A fingering that is not known yet is searched for over as many frames as it takes, and one
    // that turns out to need a simpler one in its stead leaves the hand as it is for a frame
    // longer. Only a hand with nothing to show yet cannot wait.
    let searches = this.target === null ? Infinity : 1;
    if (this.yieldsToPlayer && this.target !== null && now - lastHitAt < PREPARE_QUIET_AFTER_HIT_MS && now - this.askedAt < YIELD_TO_PLAYER_MS) searches = 0;
    this.searched = false;
    const placement = this.placementFor(stance, memory, fingering, restKey, searches, this.target !== null) ?? this.target;
    if (!placement) return;
    // A hand that is neither asked for another fingering nor on its way to one has the frame to
    // spare for what prepare announced.
    if (!this.searched && placement === this.target && this.changeProgress >= 1) this.prepareNext(stance, memory, restKey);
    guitarMatrixWorld.decompose(guitarPosition, guitarRotation, guitarScaleVec);

    if (placement !== this.target) {
      if (this.target === null) {
        this.current.copy(placement);
        this.changeProgress = 1;
      } else {
        // Working out the way there uses the candidate pose: a search for something else that
        // was under way starts afresh later.
        this.searching = null;
        this.unit = stance.handUnit;
        this.from.copy(this.current);
        this.changeProgress = 0;
        this.changeSeconds = clamp(
          CHANGE_SECONDS_MIN + this.from.wrist.distanceTo(placement.wrist) * CHANGE_SECONDS_PER_METRE,
          CHANGE_SECONDS_MIN,
          CHANGE_SECONDS_MAX
        );
        this.handDrop = this.handDropFor(spec, placement);
        for (let d = 0; d < DIGIT_COUNT; d++) this.detours[d] = this.detourFor(spec, d, placement);
      }
      this.target = placement;
    }

    if (this.changeProgress < 1) {
      this.changeProgress = Math.min(1, this.changeProgress + dt / this.changeSeconds);
      const eased = smoothstep(this.changeProgress);
      const current = this.current;
      current.wrist.lerpVectors(this.from.wrist, placement.wrist, eased);
      current.rotation.slerpQuaternions(this.from.rotation, placement.rotation, eased);
      current.elbowSwing = this.from.elbowSwing + (placement.elbowSwing - this.from.elbowSwing) * eased;
      for (let o = 0; o < current.angles.length; o++) {
        current.angles[o] = this.from.angles[o] + (placement.angles[o] - this.from.angles[o]) * eased;
      }
      // Mid-move the hand eases off the neck and the moving fingers leave the strings.
      const swell = Math.sin(Math.PI * this.changeProgress);
      current.wrist.y -= this.handDrop * swell;
      for (let d = 0; d < DIGIT_COUNT; d++) detourDigit(current.angles, d, this.detours[d], swell);
    }

    // Bring the arm to the hand's place on the guitar, then pose the hand and digits.
    worldWrist.copy(this.current.wrist).applyMatrix4(guitarMatrixWorld);
    worldHandRotation.copy(guitarRotation).multiply(this.current.rotation);
    arm.upper.getWorldPosition(scratchA);
    swungPole.copy(elbowPole).applyAxisAngle(scratchB.copy(worldWrist).sub(scratchA).normalize(), this.current.elbowSwing);
    solveTwoBoneArmIK(arm.upper, arm.fore, arm.hand, worldWrist, swungPole, ARM_FOLLOW_SHARE);

    arm.fore.getWorldPosition(elbowWorld);
    arm.hand.getWorldPosition(scratchA);
    forearmDir.copy(scratchA).sub(elbowWorld).normalize();
    worldPalm.copy(arm.handPalmAxis).applyQuaternion(worldHandRotation);
    orientBoneAxes(arm.fore, arm.foreAxis, arm.forePalmAxis, forearmDir, worldPalm);
    arm.fore.getWorldQuaternion(parentRotation);
    arm.hand.quaternion.copy(parentRotation.invert()).multiply(worldHandRotation);

    for (let f = 0; f < FINGER_COUNT; f++) poseDigit(hand.fingers[f], this.current.angles, f * DIGIT_ANGLE_COUNT);
    poseDigit(hand.thumb, this.current.angles, THUMB * DIGIT_ANGLE_COUNT);
  }

  /**
   * Announces fingerings that are likely to be asked for, in groups of which the player uses one
   * at a time (a chord bank). They are worked out one at a time for whatever stance the hand is
   * then posed in, a little in every frame (see SEARCH_TIME_SHARE), so that the first chord of
   * each kind does not have to be searched for when it is played. The hand's idle pose comes
   * first, then the group of the fingering the hand was last asked for, and what a fingering falls
   * back on before the fingering itself.
   */
  public prepare(groups: readonly (readonly Fingering[])[]): void {
    this.announced.length = 0;
    this.announcedGroups.length = 0;
    this.announced.push(OPEN_FINGERING);
    this.announcedGroups.push(-1);
    groups.forEach((fingerings, group) => {
      for (const fingering of fingerings) {
        if (fingering.simpler) {
          this.announced.push(fingering.simpler);
          this.announcedGroups.push(group);
        }
        this.announced.push(fingering);
        this.announcedGroups.push(group);
      }
    });
    this.announcement++;
  }

  /**
   * What update does for the fingerings announced by prepare, for a stance the hand is not posed
   * in now: works out the next of them if this is the time to.
   */
  public prepareAhead(stance: FrettingStance, restFret: number): void {
    if (this.hand) this.prepareNext(stance, this.memoryOf(stance), Math.round(restFret));
  }

  /**
   * Lets the hand take up whatever it is asked for next at once, without a move from what it
   * showed last: for a hand that has not been posed for a while.
   */
  public settle(): void {
    this.target = null;
  }

  private memoryOf(stance: FrettingStance): StanceMemory {
    let memory = this.memories.get(stance);
    if (!memory) {
      memory = new StanceMemory();
      this.memories.set(stance, memory);
    }
    return memory;
  }

  /**
   * Goes on working out what prepare announced and is not known for the stance yet, if this is
   * the time to: not out of turn while another hand waits, and never beyond the time the hands
   * have for searching in this frame. A search this hand has under way is finished first,
   * whatever it is for.
   */
  private prepareNext(stance: FrettingStance, memory: StanceMemory, restFret: number): void {
    this.ahead = true;
    this.prepareOn(stance, memory, restFret);
    this.ahead = false;
  }

  /** Whether what was announced at `index` is known for the stance `memory` belongs to. */
  private isPrepared(memory: StanceMemory, index: number, restFret: number): boolean {
    const fingering = this.announced[index];
    return fingering.placements.length > 0 ? memory.held.has(fingering) : memory.idle.has(restFret);
  }

  /** What prepareNext does, between marking the hand as working ahead of need and unmarking it. */
  private prepareOn(stance: FrettingStance, memory: StanceMemory, restFret: number): void {
    const under = this.searching;
    if (under) {
      if (this.placementFor(under.stance, this.memoryOf(under.stance), under.fingering, under.restFret, 1) !== null) lastPreparedBy = this.id;
      return;
    }
    if (memory.announcement !== this.announcement) {
      memory.announcement = this.announcement;
      memory.prepared = 0;
    }
    const announced = this.announced;
    while (memory.prepared < announced.length && this.isPrepared(memory, memory.prepared, restFret)) memory.prepared++;
    if (memory.prepared >= announced.length) return;
    // The idle hand first, then what the player is most likely to play next: the rest of the
    // group the fingering last asked for is in.
    let next = memory.prepared;
    if (next > 0) {
      const group = this.asked ? this.announcedGroups[announced.indexOf(this.asked)] : undefined;
      if (group !== undefined && group >= 0 && this.announcedGroups[next] !== group) {
        for (let index = next + 1; index < announced.length; index++) {
          if (this.announcedGroups[index] === group && !this.isPrepared(memory, index, restFret)) {
            next = index;
            break;
          }
        }
      }
    }
    const now = performance.now();
    // The turn goes round: a hand that did not prepare last claims the next one.
    if (lastPreparedBy !== this.id) {
      nextInTurn = this.id;
      nextInTurnAskedAt = now;
    }
    if (lastPreparedBy === this.id && nextInTurn !== this.id && now - nextInTurnAskedAt < TURN_CLAIM_MS) return;
    if (this.placementFor(stance, memory, announced[next], restFret, 1) !== null) lastPreparedBy = this.id;
  }

  /**
   * How far the hand has to ease off the neck, toward the treble side, at the middle of the move
   * from where it is now to `to`: the least of CHANGE_HAND_DROPS that keeps the palm, the roots of
   * the fingers and the thumb's base out of the neck on the way, or the one that comes closest.
   * Two grips can differ so much that the straight way between them leads through the neck's edge.
   */
  private handDropFor(spec: GuitarGeometrySpec, to: HandPlacement): number {
    const hand = this.hand!;
    const from = this.from;
    const tested = hand.skin.palmSide;
    const positions = this.skinPositions;
    let best = 0;
    let least = Infinity;
    for (const drop of CHANGE_HAND_DROPS) {
      let depth = 0;
      for (const progress of CHANGE_CHECKPOINTS) {
        const eased = smoothstep(progress);
        this.wrist.lerpVectors(from.wrist, to.wrist, eased);
        this.wrist.y -= drop * Math.sin(Math.PI * progress);
        this.rotation.slerpQuaternions(from.rotation, to.rotation, eased);
        for (let o = 0; o < this.angles.length; o++) this.angles[o] = from.angles[o] + (to.angles[o] - from.angles[o]) * eased;
        this.frameHand();
        for (let d = 0; d < DIGIT_COUNT; d++) this.computeDigit(d < FINGER_COUNT ? hand.fingers[d] : hand.thumb, d * DIGIT_ANGLE_COUNT);
        this.poseSkin(tested);
        for (let i = 0; i < tested.length; i++) {
          const v = tested[i];
          if (!MOVES_WITH_HAND[hand.skin.parts[v]]) continue;
          depth = Math.max(depth, depthInNeck(spec, positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]));
        }
      }
      if (depth <= CHANGE_HAND_DEPTH) return drop;
      if (depth < least) {
        least = depth;
        best = drop;
      }
    }
    return best;
  }

  /**
   * Which of its detours (see detourDigit) digit `d` takes in the move from where the hand is now
   * to `to`, to pass clear of the strings and the neck on its way: the first that does, or the one
   * that comes closest. A digit that stays where it is takes none (-1).
   *
   * A finger keeps to the detours that only lift its tip for as long as one of them nearly does,
   * or misses only by brushing a string: the others swing the whole finger out, which shows far
   * more than a fingertip a hair too low does, and are for a finger that would otherwise pass
   * through the neck itself or through a string. Of those, it takes the one that passes with its
   * tip rising least.
   */
  private detourFor(spec: GuitarGeometrySpec, d: number, to: HandPlacement): number {
    const from = this.from;
    const o = d * DIGIT_ANGLE_COUNT;
    let change = 0;
    for (let k = 0; k < DIGIT_ANGLE_COUNT; k++) change = Math.max(change, Math.abs(to.angles[o + k] - from.angles[o + k]));
    if (change < MOVING_DIGIT_ANGLE && from.wrist.distanceTo(to.wrist) < MOVING_HAND_DISTANCE) return -1;

    const isFinger = d < FINGER_COUNT;
    const digit = isFinger ? this.hand!.fingers[d] : this.hand!.thumb;
    const count = isFinger ? FINGER_DETOURS.length : THUMB_DETOURS.length;
    // What the finger clears the strings by where it starts and where it ends: no more can be
    // asked of it on the way there than a lift from the one to the other.
    const startClearance = isFinger ? this.changeClearance(spec, d, to, -1, 0) : 0;
    const endClearance = isFinger ? this.changeClearance(spec, d, to, -1, 1) : 0;
    let best = 0;
    let bestRoom = -Infinity;
    let bestDepth = 0;
    let lowest = -1;
    let lowestRise = Infinity;
    for (let detour = 0; detour < count; detour++) {
      if (isFinger && detour === GENTLE_FINGER_DETOURS && (bestRoom >= -DETOUR_TOLERANCE || (bestDepth <= DETOUR_TOLERANCE && bestRoom >= -DETOUR_STRING_BRUSH))) break;
      let room = Infinity;
      let depth = 0;
      let rise = -Infinity;
      const clearance = detour < GENTLE_FINGER_DETOURS ? CHANGE_CLEARANCE : CHANGE_CLEARANCE_ROUND_EDGE;
      const startAsked = Math.min(startClearance, clearance);
      const endAsked = Math.min(endClearance, clearance);
      for (const progress of CHANGE_CHECKPOINTS) {
        const swell = Math.sin(Math.PI * progress);
        // A finger also has to pass over the strings; the thumb is behind the neck.
        if (isFinger) {
          const ends = startAsked + (endAsked - startAsked) * smoothstep(progress);
          const asked = ends + (clearance - ends) * swell;
          room = Math.min(room, this.changeClearance(spec, d, to, detour, progress) - asked);
          rise = Math.max(rise, this.tipHeight(spec, d));
        } else {
          this.poseForChange(d, to, detour, progress);
          this.poseSkin(digit.skinVertices);
        }
        depth = Math.max(depth, this.skinDepthInNeck(spec, digit));
      }
      room = Math.min(room, -depth);
      if (room >= 0) {
        if (!isFinger || detour < GENTLE_FINGER_DETOURS) return detour;
        if (rise < lowestRise) {
          lowestRise = rise;
          lowest = detour;
        }
      }
      if (room > bestRoom) {
        bestRoom = room;
        bestDepth = depth;
        best = detour;
      }
    }
    return lowest >= 0 ? lowest : best;
  }

  /**
   * Puts the candidate hand, and digit `d` of it, where the move from where the hand is now to
   * `to` has them the share `progress` of the way through, the digit taking `detour`.
   */
  private poseForChange(d: number, to: HandPlacement, detour: number, progress: number): void {
    const from = this.from;
    const o = d * DIGIT_ANGLE_COUNT;
    const eased = smoothstep(progress);
    const swell = Math.sin(Math.PI * progress);
    this.wrist.lerpVectors(from.wrist, to.wrist, eased);
    this.wrist.y -= this.handDrop * swell;
    this.rotation.slerpQuaternions(from.rotation, to.rotation, eased);
    for (let k = 0; k < DIGIT_ANGLE_COUNT; k++) this.angles[o + k] = from.angles[o + k] + (to.angles[o + k] - from.angles[o + k]) * eased;
    detourDigit(this.angles, d, detour, swell);
    this.frameHand();
    this.computeDigit(d < FINGER_COUNT ? this.hand!.fingers[d] : this.hand!.thumb, o);
  }

  /** Height of finger `f`'s skin above the strings at that point of the move (see poseForChange); leaves its skin posed. */
  private changeClearance(spec: GuitarGeometrySpec, f: number, to: HandPlacement, detour: number, progress: number): number {
    this.poseForChange(f, to, detour, progress);
    return this.skinClearance(spec, f);
  }

  /**
   * How the hand holds a fingering in a stance (null or empty: how it idles), worked out on first
   * use and kept. A fingering this hand cannot manage there gives way to the simpler one it names;
   * one that is out of its reach altogether gives way to the idle hand even where there is nothing
   * simpler: fingers held clear of the strings, not stretched out short of where they belong. At
   * most `searches` fingerings are searched for on the way (a hand that may search without end
   * does not stop for want of time either); null if that was not enough, or if the time the hands
   * have for searching ran out, in which case the search goes on with the next call. With
   * `quickly`, a grip that is not known yet is first searched for quickly and shown while the full
   * search for it goes on (see QUICK_SEED_FINALISTS).
   */
  private placementFor(
    stance: FrettingStance,
    memory: StanceMemory,
    fingering: Fingering | null,
    restFret: number,
    searches: number,
    quickly = false
  ): HandPlacement | null {
    let wanted = fingering !== null && fingering.placements.length > 0 ? fingering : null;
    for (;;) {
      if (wanted === null) {
        let idle = memory.idle.get(restFret);
        if (!idle) {
          const found = searches > 0 ? this.searchFor(stance, null, restFret, searches !== Infinity) : null;
          if (!found) return null;
          searches--;
          idle = found;
          memory.idle.set(restFret, idle);
        }
        return idle;
      }
      let known = memory.held.get(wanted);
      if (known === undefined) {
        if (!onFretboard(stance.spec, wanted)) known = wanted.simpler;
        else {
          // What the stance to take grips from holds is worked out first, in a frame of its own.
          const lent = stance.gripsFrom ? this.memoryOf(stance.gripsFrom) : null;
          if (stance.gripsFrom && lent && lent.held.get(wanted) === undefined) {
            if (this.placementFor(stance.gripsFrom, lent, wanted, restFret, searches) === null || searches <= 1) return null;
          }
          const grip = lent?.held.get(wanted);
          if (grip instanceof HandPlacement && this.reaches(stance, grip.wrist)) known = this.suitElbow(stance, grip);
          else {
            const quick = this.quickGrip;
            const showsQuick = quick !== null && quick.stance === stance && quick.fingering === wanted;
            if (quickly && !showsQuick && searches > 0 && searches !== Infinity && !stance.gripsFrom) {
              // The player waits on a hand that still shows something else: a quick search first,
              // whose grip the hand sets off toward while the full one goes on.
              const found = this.searchFor(stance, wanted, restFret, true, true);
              if (!found) return null;
              const shown = this.manages(stance.spec, wanted) ? found : null;
              this.quickGrip = { stance, fingering: wanted, placement: shown };
              return shown;
            }
            const placement = searches > 0 ? this.searchFor(stance, wanted, restFret, searches !== Infinity) : null;
            if (!placement) return showsQuick ? quick.placement : null;
            searches--;
            if (showsQuick) this.quickGrip = null;
            known = this.manages(stance.spec, wanted) ? placement : wanted.simpler;
          }
        }
        memory.held.set(wanted, known);
      }
      if (known instanceof HandPlacement) return known;
      wanted = known !== null && known.placements.length > 0 ? known : null;
    }
  }

  /**
   * Whether the arm of `stance` reaches a wrist at `wrist` (guitar space), a grip taken from another
   * stance, wherever the body's movements take its shoulder.
   */
  private reaches(stance: FrettingStance, wrist: THREE.Vector3): boolean {
    const arm = stance.upperArmLength + stance.forearmLength;
    if (wrist.distanceTo(stance.shoulder) > arm * ARM_BORROWED_REACH_SHARE) return false;
    for (const shoulder of stance.sway) {
      if (wrist.distanceTo(shoulder) > arm * ARM_FOLLOW_SHARE) return false;
    }
    return true;
  }

  /**
   * Whether the grip just searched for holds `wanted` well enough to be shown, rather than the
   * simpler fingering it names. Something simpler that leaves the hand idle is nothing to fall
   * back on.
   */
  private manages(spec: GuitarGeometrySpec, wanted: Fingering): boolean {
    const hasSimpler = wanted.simpler !== null && wanted.simpler.placements.length > 0;
    return this.unmet <= (hasSimpler ? UNMET_LIMIT : UNMET_GIVE_UP) && this.pressGap(spec) <= PRESS_GAP_GIVE_UP;
  }

  // --- Solving a fingering ----------------------------------------------------------------------

  /**
   * Searches for the grip of `fingering` in `stance` (null: the idle hand over `restFret`): goes
   * on with the search for it that is under way, or starts one. A `patient` search first finishes
   * one under way for another grip the hand was asked for, and stops when the time the hands have
   * for searching in this frame is used up and returns null; the next call for the same grip takes
   * it up where it stopped. An impatient one gives up a search for anything else and is finished
   * at once. A `quick` one refines fewer starts and may take more of a frame (see SEARCH_TIME_ASKED_MS).
   */
  private searchFor(stance: FrettingStance, fingering: Fingering | null, restFret: number, patient: boolean, quick = false): HandPlacement | null {
    let search = this.searching;
    if (patient && search && search.asked && !this.finishingSearch && (search.stance !== stance || search.fingering !== fingering || search.restFret !== restFret)) {
      // A grip the hand was asked for is found and kept before another is started: asked for two
      // unknown grips in turn faster than either can be found, the hand would otherwise find
      // neither. One worked out ahead of need is given up instead, for what is needed now. The
      // new search starts in a frame of its own, whose time its first long step may need.
      this.finishingSearch = true;
      this.placementFor(search.stance, this.memoryOf(search.stance), search.fingering, search.restFret, 1);
      this.finishingSearch = false;
      return null;
    }
    if (!search || search.stance !== stance || search.fingering !== fingering || search.restFret !== restFret || search.quick !== quick) {
      // The full search for a grip a quick one already shows is not waited on: it gives way to
      // the next grip asked for like work ahead of need.
      const shown = this.quickGrip;
      const following = !quick && shown !== null && shown.placement !== null && shown.stance === stance && shown.fingering === fingering;
      search = { stance, fingering, restFret, asked: !this.ahead && !following, quick, steps: this.solveSteps(stance, fingering, restFret, quick) };
      this.searching = search;
    }
    this.searched = true;
    // Whatever was posed since the search stopped may have been at another size.
    this.unit = stance.handUnit;
    resumeSearching();
    if (quick) searchTimeLeftMs = Math.max(searchTimeLeftMs, SEARCH_TIME_ASKED_MS);
    const kept = this.ahead ? SEARCH_TIME_KEPT_MS : 0;
    if (patient && !maySearchOn(kept)) return null;
    for (;;) {
      const step = search.steps.next();
      if (step.done) {
        this.searching = null;
        maySearchOn(0);
        return step.value;
      }
      if (patient && !maySearchOn(kept)) return null;
    }
  }

  /**
   * The search for a grip, in steps of a fraction of a millisecond: each `next()` takes it one
   * further, the last returns the grip. Between two steps nothing else may touch the candidate
   * pose (see `searching`).
   */
  private *solveSteps(stance: FrettingStance, fingering: Fingering | null, restFret: number, quick: boolean): Generator<void, HandPlacement, void> {
    const spec = stance.spec;
    this.unit = stance.handUnit;
    this.shoulder.copy(stance.shoulder);
    this.sway = stance.sway;
    this.pole.copy(stance.pole);
    this.upperLength = stance.upperArmLength;
    this.foreLength = stance.forearmLength;

    this.thickestString = Math.max(...spec.stringRadii);
    this.planTasks(spec, fingering, restFret);
    yield* this.findGrip(spec, quick);

    // With the hand in place: lay down a barre, which may still move the hand a little, then
    // settle the pads, hover the idle fingers and rest the thumb.
    this.inverse.copy(this.rotation).invert();
    for (let f = 0; f < FINGER_COUNT; f++) {
      if (this.tasks[f].kind !== 2) continue;
      this.solveBarre(spec, f);
      yield;
    }
    for (let f = 0; f < FINGER_COUNT; f++) {
      if (this.tasks[f].kind === 1) this.settlePad(f);
    }
    yield;
    for (let f = 0; f < FINGER_COUNT; f++) {
      if (this.tasks[f].kind === 0) yield* this.hoverFinger(spec, f);
    }
    this.placeThumb(spec);

    const placement = new HandPlacement();
    placement.wrist.copy(this.wrist);
    placement.rotation.copy(this.rotation);
    placement.elbowSwing = this.elbowSwing;
    placement.angles.set(this.angles);
    return placement;
  }

  /** Works out, per finger, what it presses and exactly where. */
  private planTasks(spec: GuitarGeometrySpec, fingering: Fingering | null, restFret: number): void {
    const hand = this.hand!;
    const tasks = this.tasks;
    for (let f = 0; f < FINGER_COUNT; f++) tasks[f].kind = 0;
    this.stopFrets.fill(0);
    this.ringsOpen.fill(0);

    let indexFret = clamp(restFret, 1, spec.fretCount - 3);
    if (fingering) {
      // The fret the index finger is at, or would be at with one finger per fret.
      indexFret = Infinity;
      for (const placement of fingering.placements) {
        indexFret = Math.min(indexFret, placement.finger === 1 ? placement.fret : placement.fret - (placement.finger - 1));
        if (placement.finger === 1) break;
      }
      indexFret = Math.max(1, indexFret);

      for (const placement of fingering.placements) {
        const task = tasks[placement.finger - 1];
        task.kind = placement.barreToString !== placement.string && courseOfString(spec, placement.barreToString) !== courseOfString(spec, placement.string) ? 2 : 1;
        task.fret = placement.fret;
        task.course = courseOfString(spec, placement.string);
      }

      for (const placement of fingering.placements) {
        const first = courseOfString(spec, placement.string);
        const last = courseOfString(spec, placement.barreToString);
        for (let course = first; course <= last; course++) this.stopFrets[course] = Math.max(this.stopFrets[course], placement.fret);
      }
      // String numbers count from the treble side, courses from the bass side; an instrument
      // with fewer courses carries the lowest strings.
      const courses = courseCount(spec);
      for (let course = 0; course < courses; course++) this.ringsOpen[course] = (fingering.openStrings >> (SIX_STRING_COURSES - 1 - course)) & 1;

      // Along the neck: a lone finger presses just behind its wire; fingers sharing a fret space
      // line up side by side, the higher finger nearer the wire.
      for (const placement of fingering.placements) {
        const f = placement.finger - 1;
        const task = tasks[f];
        const wire = fretWireX(spec, task.fret);
        const space = fretWireX(spec, task.fret - 1) - wire;
        let behind = 0;
        let total = 0;
        let sharing = 0;
        let previous = -1;
        for (let other = FINGER_COUNT - 1; other >= 0; other--) {
          if (tasks[other].kind === 0 || tasks[other].fret !== task.fret) continue;
          if (previous >= 0) {
            // Whatever strings they are on, two fingers reach into the fret space side by side:
            // their tips may squeeze together, their middle phalanges, which are wider and run
            // next to each other above the strings, need their whole width. The little finger
            // comes to its fret from further down the neck and leans away from its neighbour.
            const tips = (hand.fingers[other].halfWidths[2] + hand.fingers[previous].halfWidths[2]) * PAD_SQUEEZE;
            const middles = previous === FINGER_COUNT - 1 ? 0 : hand.fingers[other].halfWidths[1] + hand.fingers[previous].halfWidths[1];
            const stagger = (Math.max(tips, middles) * this.unit) / space;
            total += stagger;
            if (other >= f) behind += stagger;
          }
          previous = other;
          sharing++;
        }
        let share = PRESS_BEHIND_WIRE;
        if (sharing > 1) {
          const room = PRESS_FURTHEST - PRESS_NEAREST;
          const fit = total > room ? room / total : 1;
          const first = clamp(PRESS_BEHIND_WIRE - (total * fit) / 2, PRESS_NEAREST, PRESS_FURTHEST);
          share = first + behind * fit;
        }
        const x = wire + space * share;
        task.contact.set(x, courseY(spec, task.course, x), frettedStringTopZ(spec, task.course, x));
        if (task.kind === 2) {
          task.endCourse = courseOfString(spec, placement.barreToString);
          task.barreEnd.set(x, courseY(spec, task.endCourse, x), frettedStringTopZ(spec, task.endCourse, x));
        }
      }
    }

    // Idle fingers wait above the strings: one fret per finger away from the nearest busy finger
    // and over its course, or spaced from the index finger's fret over the middle of the neck when
    // no finger is busy.
    const middleCourse = (courseCount(spec) - 1) / 2;
    for (let f = 0; f < FINGER_COUNT; f++) {
      const task = tasks[f];
      if (task.kind !== 0) continue;
      let fret = indexFret + f;
      let course = middleCourse;
      for (let reach = 1; reach < FINGER_COUNT; reach++) {
        const below = f - reach >= 0 && tasks[f - reach].kind !== 0 ? tasks[f - reach] : null;
        const above = f + reach < FINGER_COUNT && tasks[f + reach].kind !== 0 ? tasks[f + reach] : null;
        if (below || above) {
          fret = below ? below.fret + reach : above!.fret - reach;
          course = (below ?? above)!.course;
          break;
        }
      }
      task.fret = clamp(fret, 1, spec.fretCount);
      const wire = fretWireX(spec, task.fret);
      const x = wire + (fretWireX(spec, task.fret - 1) - wire) * PRESS_BEHIND_WIRE;
      const lower = Math.floor(course);
      const upper = Math.min(lower + 1, courseCount(spec) - 1);
      const y = THREE.MathUtils.lerp(courseY(spec, lower, x), courseY(spec, upper, x), course - lower);
      task.course = lower;
      task.contact.set(x, y, Math.max(openStringTopZ(spec, lower, x), openStringTopZ(spec, upper, x)) + HOVER_HEIGHT);
    }

    this.resetGoals();

    // The thumb opposes the index and middle fingers, on the back of the neck.
    const indexSpace = fretWireX(spec, indexFret - 1) - fretWireX(spec, indexFret);
    let place = 0;
    const thumbRadius = hand.thumb.tipRadius * this.unit;
    for (const behind of THUMB_BEHIND_INDEX) {
      const thumbX = Math.min(tasks[0].contact.x - behind * indexSpace, fretWireX(spec, THUMB_NEAREST_NUT));
      for (const across of THUMB_ACROSS_NECK) {
        const thumbY = spec.neckCenterY + across * neckHalfWidth(spec, thumbX);
        const slope = (neckBackZ(spec, thumbX, thumbY + SLOPE_PROBE) - neckBackZ(spec, thumbX, thumbY - SLOPE_PROBE)) / (2 * SLOPE_PROBE);
        const press = this.thumbPresses[place].set(0, -slope, 1).normalize();
        this.thumbGoals[place++].set(thumbX, thumbY, neckBackZ(spec, thumbX, thumbY)).addScaledVector(press, -thumbRadius);
      }
    }
    // Last resorts, beside the neck: hooked over its bass edge, then, for a hand that has come
    // round in front of the neck high up, against its treble side. The thumb leans on the edge.
    for (let side = 1; side >= -1; side -= 2) {
      for (const behind of THUMB_BEHIND_INDEX) {
        const thumbX = Math.min(tasks[0].contact.x - behind * indexSpace, fretWireX(spec, THUMB_NEAREST_NUT));
        const edgeY = spec.neckCenterY + side * neckHalfWidth(spec, thumbX);
        const edgeZ = THREE.MathUtils.lerp(neckBackZ(spec, thumbX, edgeY), fretboardZ(spec, thumbX, edgeY), THUMB_BESIDE_NECK_HEIGHT);
        this.thumbPresses[place].set(0, -side, 0);
        this.thumbGoals[place++].set(thumbX, edgeY + side * thumbRadius, edgeZ);
      }
    }

    this.homeX = fretWireX(spec, indexFret + 1);
  }

  /**
   * Finds the hand's place and turn for the planned tasks. The cost has several valleys (a hand can
   * strain toward a chord from more than one side), so a coarse sweep of plausible grips picks where
   * to start, and the best few are each refined.
   */
  private *findGrip(spec: GuitarGeometrySpec, quick: boolean): Generator<void, void, void> {
    // Starts are ranked by how well they meet the requirements first and by comfort second. Each is
    // then refined on the requirements alone before anything else counts: preferences pull a
    // far-off start into poses that look comfortable but do not reach.
    this.requirementsOnly = false;
    const costs = this.finalistCosts.fill(Infinity);
    for (const palmAngle of SEED_PALM_ANGLES) {
      for (const yaw of SEED_YAWS) {
        for (const roll of SEED_ROLLS) {
          for (const drop of SEED_KNUCKLE_DROPS) {
            for (const depth of SEED_KNUCKLE_DEPTHS) {
              this.placeSeed(spec, palmAngle, yaw, roll, drop, depth);
              const cost = this.evaluate(spec) + this.unmet * UNMET_PENALTY;
              // Insertion into the short list of best starts, best first.
              let slot = SEED_FINALISTS;
              while (slot > 0 && cost < costs[slot - 1]) slot--;
              if (slot === SEED_FINALISTS) continue;
              for (let k = SEED_FINALISTS - 1; k > slot; k--) {
                costs[k] = costs[k - 1];
                this.finalistWrists[k].copy(this.finalistWrists[k - 1]);
                this.finalistRotations[k].copy(this.finalistRotations[k - 1]);
                this.finalistSwings[k] = this.finalistSwings[k - 1];
              }
              costs[slot] = cost;
              this.finalistWrists[slot].copy(this.wrist);
              this.finalistRotations[slot].copy(this.rotation);
              this.finalistSwings[slot] = this.elbowSwing;
            }
            yield;
          }
        }
      }
    }

    let best = Infinity;
    const bestWrist = this.finalistWrists[SEED_FINALISTS];
    const bestRotation = this.finalistRotations[SEED_FINALISTS];
    const finalists = quick ? QUICK_SEED_FINALISTS : SEED_FINALISTS;
    const iterations = quick ? QUICK_SEARCH_ITERATIONS : SEARCH_ITERATIONS;
    for (let k = 0; k < finalists; k++) {
      this.wrist.copy(this.finalistWrists[k]);
      this.rotation.copy(this.finalistRotations[k]);
      this.elbowSwing = this.finalistSwings[k];
      this.resetGoals();
      this.requirementsOnly = true;
      yield* this.refine(spec, iterations);
      this.requirementsOnly = false;
      yield* this.refine(spec, iterations);
      // The searches kept only a selection of the skin out of the neck; the grips are compared on
      // all of it. A pose that leaves a requirement unmet loses to any that meets them, whatever
      // else it offers.
      this.wholeSkin = true;
      const cost = this.evaluate(spec) + this.unmet * UNMET_PENALTY;
      this.wholeSkin = false;
      if (cost < best) {
        best = cost;
        bestWrist.copy(this.wrist);
        bestRotation.copy(this.rotation);
        this.finalistSwings[SEED_FINALISTS] = this.elbowSwing;
        for (let f = 0; f < FINGER_COUNT; f++) this.bestGoals[f].copy(this.tasks[f].goal);
      }
    }
    this.wrist.copy(bestWrist);
    this.rotation.copy(bestRotation);
    this.elbowSwing = this.finalistSwings[SEED_FINALISTS];
    for (let f = 0; f < FINGER_COUNT; f++) this.tasks[f].goal.copy(this.bestGoals[f]);
    if (quick) {
      this.evaluate(spec);
      return;
    }
    // The winner is finished with its whole skin kept out of the neck, unless that only makes it worse.
    this.wholeSkin = true;
    const before = this.evaluate(spec) + this.unmet * UNMET_PENALTY;
    const finished = yield* this.refine(spec, WHOLE_SKIN_ITERATIONS);
    if (finished + this.unmet * UNMET_PENALTY > before) {
      this.wrist.copy(bestWrist);
      this.rotation.copy(bestRotation);
      this.elbowSwing = this.finalistSwings[SEED_FINALISTS];
      for (let f = 0; f < FINGER_COUNT; f++) this.tasks[f].goal.copy(this.bestGoals[f]);
      this.evaluate(spec);
    }
    this.wholeSkin = false;
  }

  /** Puts every finger's goal back where the stand-in sphere alone would have it: straight above its contact. */
  private resetGoals(): void {
    for (let f = 0; f < FINGER_COUNT; f++) {
      const task = this.tasks[f];
      task.goal.copy(task.contact);
      task.goal.z += this.hand!.fingers[f].tipRadius * this.unit;
    }
  }

  /**
   * Moves each pressing fingertip's goal part of the way by which its real pad is off its contact
   * in the pose last evaluated, within MAX_PAD_CORRECTION of where it started. A finger that has
   * come to lie along its string has no pad to speak of: its goal is left alone, so that the
   * search stands it up again before anything is corrected.
   */
  private refineGoals(): void {
    for (let f = 0; f < FINGER_COUNT; f++) {
      const task = this.tasks[f];
      if (task.kind !== 1) continue;
      const finger = this.hand!.fingers[f];
      const o = f * DIGIT_ANGLE_COUNT;
      this.computeDigit(finger, o);
      if (excess(this.tipLean(f), -TIP_CURL_UNDER_LIMIT, TIP_LEAN_LIMIT) > 0) continue;
      this.findPadContact(finger, o, this.pressDirection);
      task.goal.addScaledVector(scratchA.copy(task.contact).sub(this.contactPoint), PAD_SETTLE_GAIN);
      const start = scratchA.copy(task.contact);
      start.z += finger.tipRadius * this.unit;
      if (task.goal.distanceTo(start) > MAX_PAD_CORRECTION) task.goal.sub(start).setLength(MAX_PAD_CORRECTION).add(start);
    }
  }

  /** A starting grip: palm under the neck, knuckles along it below the treble edge. */
  private placeSeed(spec: GuitarGeometrySpec, palmAngle: number, yaw: number, roll: number, drop: number, depth: number): void {
    const hand = this.hand!;
    const arm = this.arm;
    const forward = scratchA.set(0, Math.sin(palmAngle), Math.cos(palmAngle));
    const palm = scratchB.set(0, Math.cos(palmAngle), -Math.sin(palmAngle));
    // The thumb side follows from the hand's chirality: toward the headstock for a left hand.
    const thumbSide = arm.side === 'Left' ? 1 : -1;
    forward.multiplyScalar(Math.cos(yaw));
    forward.x = Math.sin(yaw) * thumbSide;
    palm.multiplyScalar(Math.cos(roll)).addScaledVector(scratchC.crossVectors(forward, palm), Math.sin(roll));
    setRotationFromAxes(this.rotation, arm.handFingerAxis, arm.handPalmAxis, forward, palm);
    this.elbowSwing = 0;

    // Along the neck, the busy fingers' knuckles line up with the places they press (all four
    // knuckles with their waiting places when none is busy).
    let busy = 0;
    for (let f = 0; f < FINGER_COUNT; f++) busy += this.tasks[f].kind !== 0 ? 1 : 0;
    let centreX = 0;
    let counted = 0;
    scratchC.set(0, 0, 0);
    for (let f = 0; f < FINGER_COUNT; f++) {
      if (busy > 0 && this.tasks[f].kind === 0) continue;
      centreX += this.tasks[f].contact.x;
      scratchC.add(hand.fingers[f].base);
      counted++;
    }
    centreX /= counted;
    const knuckleX = scratchC.multiplyScalar(this.unit / counted).applyQuaternion(this.rotation).x;

    const middle = hand.fingers[1].chain.lengths;
    const fingerLength = (middle[0] + middle[1] + middle[2]) * this.unit;
    const half = neckHalfWidth(spec, centreX);
    scratchC.copy(hand.fingers[0].base).add(hand.fingers[3].base).multiplyScalar(0.5 * this.unit).applyQuaternion(this.rotation);
    this.wrist.set(
      centreX - knuckleX,
      spec.neckCenterY - half - drop * fingerLength - scratchC.y,
      fretboardZ(spec, centreX, spec.neckCenterY) + depth * fingerLength - scratchC.z
    );
  }

  /**
   * Levenberg-Marquardt over the hand's position and rotation and the elbow's swing, from the
   * current candidate, for at most `iterations` rounds, each a step of the search (see
   * solveSteps). Returns the cost reached, and leaves everything evaluate works out as it is for
   * the pose reached.
   */
  private *refine(spec: GuitarGeometrySpec, iterations: number): Generator<void, number, void> {
    const n = SEARCH_PARAMETERS;
    let cost = this.evaluate(spec);
    let damping = 0.01;
    for (let iteration = 0; iteration < iterations; iteration++) {
      // The stand-in sphere misjudges where a flat-lying fingertip touches; correcting the goals as
      // the search closes in keeps it aiming the real pads at the strings.
      if (iteration > 0) {
        this.refineGoals();
        cost = this.evaluate(spec);
      }
      const count = this.residualCount;
      this.baseResiduals.set(this.residuals);
      this.triedWrist.copy(this.wrist);
      this.triedRotation.copy(this.rotation);
      this.triedSwing = this.elbowSwing;

      // Numeric Jacobian: nudge each of the freedoms in turn. The hand is moved toward the
      // shoulder, never away from it, so a hand at the end of the arm's reach is not brought back
      // by keepInReach with the effect of its move lost.
      this.thumbPlaceHeld = true;
      for (let p = 0; p < n; p++) {
        const towardShoulder = p < 3 && this.wrist.getComponent(p) > this.shoulder.getComponent(p) ? -1 : 1;
        const h = (p < 3 ? SEARCH_POSITION_STEP : SEARCH_ANGLE_STEP) * towardShoulder;
        this.nudge(p, h);
        this.evaluate(spec);
        for (let r = 0; r < count; r++) this.jacobian[r * n + p] = (this.residuals[r] - this.baseResiduals[r]) / h;
        this.wrist.copy(this.triedWrist);
        this.rotation.copy(this.triedRotation);
        this.elbowSwing = this.triedSwing;
        // With the whole skin posed for it, one evaluation is a step's worth of work.
        if (this.wholeSkin) yield;
      }
      this.gradient.fill(0);
      this.normal.fill(0);
      for (let r = 0; r < count; r++) {
        for (let a = 0; a < n; a++) {
          const ja = this.jacobian[r * n + a];
          this.gradient[a] += ja * this.baseResiduals[r];
          for (let b = a; b < n; b++) this.normal[a * n + b] += ja * this.jacobian[r * n + b];
        }
      }

      let gain = -1;
      for (let attempt = 0; attempt < SEARCH_STEP_ATTEMPTS && gain < 0; attempt++) {
        if (solveDamped(this.normal, this.gradient, damping, this.step)) {
          for (let p = 0; p < n; p++) this.nudge(p, -this.step[p]);
          const tried = this.evaluate(spec);
          if (tried < cost) {
            gain = (cost - tried) / cost;
            cost = tried;
            damping = Math.max(damping / 3, 1e-7);
            break;
          }
          this.wrist.copy(this.triedWrist);
          this.rotation.copy(this.triedRotation);
          this.elbowSwing = this.triedSwing;
          if (this.wholeSkin) yield;
        }
        damping *= 4;
      }
      this.thumbPlaceHeld = false;
      // Either no step helps any more, or the last ones barely did.
      if (gain < 0 || (gain < SEARCH_MIN_GAIN && iteration >= 3)) break;
      yield;
    }
    // The last thing evaluated may have been a step that was turned down.
    return this.evaluate(spec);
  }

  /** Moves the candidate along one of its freedoms: 0-2 translate the hand, 3-5 turn it about the guitar's axes, 6 swings the elbow. */
  private nudge(parameter: number, amount: number): void {
    if (parameter < 3) {
      this.wrist.setComponent(parameter, this.wrist.getComponent(parameter) + amount);
      return;
    }
    if (parameter === 6) {
      this.elbowSwing += amount;
      return;
    }
    scratchA.set(parameter === 3 ? 1 : 0, parameter === 4 ? 1 : 0, parameter === 5 ? 1 : 0);
    this.rotation.premultiply(scratchQ.setFromAxisAngle(scratchA, amount)).normalize();
  }

  /** A requirement of the pose: reaching, joint ranges, staying out of the neck. */
  private pushRequirement(value: number): void {
    if (this.residualCount < MAX_RESIDUALS) this.residuals[this.residualCount++] = value;
    this.unmet += value * value;
  }

  /** A preference between poses that meet the requirements; left out while only those are searched for. */
  private pushPreference(value: number): void {
    if (this.residualCount < MAX_RESIDUALS) this.residuals[this.residualCount++] = this.requirementsOnly ? 0 : value;
  }

  /**
   * Cost of the candidate hand pose: fills `residuals` (each an error in units of what is tolerable)
   * and returns their sum of squares. Also leaves the finger angles it implies in `angles`.
   */
  private evaluate(spec: GuitarGeometrySpec): number {
    const hand = this.hand!;
    const unit = this.unit;
    this.residualCount = 0;
    this.unmet = 0;
    this.keepInReach();
    this.inverse.copy(this.rotation).invert();

    for (let f = 0; f < FINGER_COUNT; f++) {
      const task = this.tasks[f];
      const finger = hand.fingers[f];
      const o = f * DIGIT_ANGLE_COUNT;
      this.toHand(task.goal, this.localGoal);

      if (task.kind === 2) {
        // A barre: the straight finger lies on the first and on the last string it covers, crossing
        // both inside the fret space, with its end a little past the first.
        const miss = this.aimStraight(f, this.toHand(task.contact, this.localGoal));
        const travel = scratchA.copy(this.localGoal).sub(finger.base).length();
        const length = finger.chain.lengths[0] + finger.chain.lengths[1] + finger.tipLength;
        this.pushRequirement(excess((length - travel) * unit, BARRE_OVERSHOOT_MIN, BARRE_OVERSHOOT_MAX) / UNIT_REACH);
        this.pushRequirement((miss.spread * travel * unit) / UNIT_REACH);
        this.pushRequirement((miss.knuckle * travel * unit) / UNIT_REACH);
        this.computeDigit(finger, o);
        // Where the finger passes over the last string it covers.
        const knuckle = this.joints[f * 4];
        const across = this.digitAlong.y;
        const travelEnd = (task.barreEnd.y - knuckle.y) / ((across < 0 ? -1 : 1) * Math.max(Math.abs(across), MIN_BARRE_ACROSS));
        const padDepth = padDepthAt(finger, travelEnd / unit) * unit;
        this.pushRequirement((knuckle.z + travelEnd * this.digitAlong.z + padDepth * this.digitAcross.z - task.barreEnd.z) / UNIT_REACH);
        const crossingX = knuckle.x + travelEnd * this.digitAlong.x + padDepth * this.digitAcross.x;
        const wire = fretWireX(spec, task.fret);
        const space = fretWireX(spec, task.fret - 1) - wire;
        this.pushRequirement(excess(crossingX, wire + space * BARRE_NEAREST, wire + space * BARRE_FURTHEST) / UNIT_REACH);
        this.pushPreference((crossingX - task.barreEnd.x) / UNIT_BARRE_SLANT);
        // Its pad, not its side, faces the strings.
        const roll = Math.asin(clamp(Math.abs(this.digitHinge.z), 0, 1));
        this.pushPreference(Math.max(0, roll - FREE_BARRE_ROLL) / UNIT_BARRE_ROLL);
        continue;
      }

      const miss = this.reachFor(f, this.localGoal);
      this.computeDigit(finger, o);
      if (task.kind === 0) {
        // An unused finger asks one thing of the hand's place: room for its root to come over the
        // edge of the fretboard without lying on a string that sounds there.
        // Some room is preferred; a string running through the root is not to be.
        const rootClearance = this.rootClearance(spec, f);
        this.pushPreference(Math.max(0, STRING_CLEARANCE - rootClearance) / UNIT_STRING_CLEARANCE);
        this.pushRequirement(Math.max(0, -rootClearance) / UNIT_CLEARANCE);
        continue;
      }

      const distance = scratchA.copy(this.localGoal).sub(finger.base).length() * unit;
      this.pushRequirement((miss.reach * unit) / UNIT_REACH);
      this.pushRequirement((miss.spread * distance) / UNIT_REACH);
      this.pushRequirement((miss.knuckle * distance) / UNIT_REACH);
      this.pushPreference((this.angles[o + 2] - PREFERRED_MIDDLE_JOINT) / UNIT_MIDDLE_JOINT);
      this.pushPreference((this.angles[o + 1] - PREFERRED_KNUCKLE) / UNIT_KNUCKLE);
      this.pushPreference(this.angles[o] / UNIT_SPREAD);
      // The last phalanx should come down on the string, not lie along it or curl in under itself.
      const lean = this.tipLean(f);
      this.pushPreference(Math.max(0, lean - FREE_TIP_LEAN) / UNIT_TIP_LEAN);
      this.pushRequirement(excess(lean, -TIP_CURL_UNDER_LIMIT, TIP_LEAN_LIMIT) / UNIT_TIP_LEAN_LIMIT);
      // It should clear every string but its own, and must clear those that sound: judged
      // quickly on spheres here, on its real skin at the end.
      this.pushPreference(Math.max(0, STRING_CLEARANCE - this.clearanceOverStrings(spec, f, false)) / UNIT_STRING_CLEARANCE);
      if (!this.wholeSkin) this.pushRequirement(Math.max(0, STRING_CLEARANCE_MIN - this.clearanceOverStrings(spec, f, true)) / UNIT_CLEARANCE);
    }

    // Neighbouring fingers must not run through each other: best not at all, and never by more
    // than flesh gives way.
    for (let f = 0; f + 1 < FINGER_COUNT; f++) {
      if (this.tasks[f].kind === 0 || this.tasks[f + 1].kind === 0) continue;
      const overlap = this.fingerOverlap(f, f + 1);
      this.pushPreference(Math.max(0, overlap) / UNIT_OVERLAP);
      this.pushRequirement(Math.max(0, overlap - FINGER_SQUEEZE) / UNIT_OVERLAP_LIMIT);
    }

    // The knuckles hang below the treble edge of the neck.
    for (let f = 0; f < FINGER_COUNT; f++) {
      const knuckle = this.joints[f * 4];
      const edge = spec.neckCenterY - neckHalfWidth(spec, knuckle.x) - KNUCKLE_OUTSIDE_EDGE;
      this.pushRequirement(Math.max(0, knuckle.y - edge) / UNIT_HAND_PLACE);
    }

    // The thumb must reach its place on the neck within its joints' ranges. It rests wherever it
    // reaches most easily, counting a place beside the neck as if it were that much harder to
    // reach than it is; earlier places win a tie.
    const thumb = hand.thumb;
    const thumbBase = scratchA.copy(thumb.base).multiplyScalar(unit).applyQuaternion(this.rotation).add(this.wrist);
    let easiest = Infinity;
    for (let place = 0; place < THUMB_PLACES && easiest > 0 && !this.thumbPlaceHeld; place++) {
      const miss = this.aimThumb(this.thumbGoals[place]);
      const strain = miss.reach * unit + (miss.spread + miss.knuckle) * thumbBase.distanceTo(this.thumbGoals[place]) + thumbPlaceHandicap(place);
      if (strain < easiest) {
        easiest = strain;
        this.thumbPlace = place;
      }
    }
    const thumbGoal = this.thumbGoals[this.thumbPlace];
    const thumbDistance = thumbBase.distanceTo(thumbGoal);
    const thumbMiss = this.aimThumb(thumbGoal);
    this.computeDigit(thumb, THUMB * DIGIT_ANGLE_COUNT);
    this.pushPreference((thumbMiss.reach * unit + thumbPlaceHandicap(this.thumbPlace)) / UNIT_THUMB_REACH);
    this.pushPreference((thumbMiss.spread * thumbDistance) / UNIT_THUMB_REACH);
    this.pushPreference((thumbMiss.knuckle * thumbDistance) / UNIT_THUMB_REACH);
    // A thumb that cannot fold up far enough ends inside the neck: the hand has to give it room.
    const thumbTip = this.joints[THUMB * 4 + 3];
    const thumbRoom = neckDistance(spec, thumbTip.x, thumbTip.y, thumbTip.z) - thumb.tipRadius * unit * THUMB_TIP_FIRMNESS;
    this.pushRequirement(Math.max(0, -thumbRoom) / UNIT_CLEARANCE);

    // No skin of the hand may be inside the neck: fingers and thumb come round it, the palm stays off it.
    this.frameHand();
    const skin = hand.skin;
    const tested = this.wholeSkin ? null : skin.palmSide;
    this.poseSkin(tested);
    const deepest = this.deepest.fill(0);
    const positions = this.skinPositions;
    const testedCount = tested ? tested.length : skin.count;
    for (let i = 0; i < testedCount; i++) {
      const v = tested ? tested[i] : i;
      const group = NECK_CONTACT_GROUP_OF_BONE[skin.parts[v]];
      if (group < 0) continue;
      const depth = depthInNeck(spec, positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
      if (depth > deepest[group]) deepest[group] = depth;
    }
    for (let group = 0; group < NECK_CONTACT_GROUPS; group++) this.pushRequirement(deepest[group] / UNIT_CLEARANCE);
    if (this.wholeSkin) {
      for (let f = 0; f < FINGER_COUNT; f++) {
        if (this.tasks[f].kind === 1) this.pushRequirement(Math.max(0, STRING_CLEARANCE_MIN - this.skinClearanceOverStrings(spec, f, this.tasks[f].course)) / UNIT_CLEARANCE);
      }
      // An unused finger must have a way of keeping off the strings that sound: bent back as far
      // as it goes, its root may not lie on one. Where it then waits is settled later (hoverFinger).
      for (let f = 0; f < FINGER_COUNT; f++) {
        if (this.tasks[f].kind !== 0) continue;
        const o = f * DIGIT_ANGLE_COUNT;
        const knuckle = this.angles[o + 1];
        this.angles[o + 1] = KNUCKLE_MIN;
        this.computeDigit(hand.fingers[f], o);
        this.poseSkin(hand.fingers[f].skinTriangleVertices);
        this.pushRequirement(Math.max(0, STRING_CLEARANCE_MIN - this.skinClearanceOverStrings(spec, f, -1)) / UNIT_CLEARANCE);
        this.angles[o + 1] = knuckle;
        this.computeDigit(hand.fingers[f], o);
      }
    }

    // Wrist: comfortable for the forearm that comes from this shoulder.
    this.bendWrist();
    const flex = this.wristFlex;
    const deviation = this.wristDeviation;
    this.pushPreference((flex - PREFERRED_WRIST_FLEX) / UNIT_WRIST);
    this.pushRequirement(excess(flex, -WRIST_FLEX_LIMIT, WRIST_FLEX_LIMIT) / UNIT_WRIST_LIMIT);
    this.pushPreference(Math.max(0, Math.abs(deviation) - FREE_WRIST_DEVIATION) / UNIT_DEVIATION);
    this.pushRequirement(excess(deviation, -WRIST_DEVIATION_LIMIT, WRIST_DEVIATION_LIMIT) / UNIT_WRIST_LIMIT);
    this.pushRequirement(excess(this.elbowSwing, -ELBOW_SWING_LIMIT, ELBOW_SWING_LIMIT) / UNIT_WRIST_LIMIT);
    this.pushPreference(this.elbowSwing / UNIT_ELBOW_SWING);

    // Nothing else holds a hand with few busy fingers along the neck: keep its knuckles by its frets.
    const middleKnuckleX = (this.joints[4].x + this.joints[8].x) / 2;
    this.pushPreference((middleKnuckleX - this.homeX) / (UNIT_HAND_PLACE * 6));

    let cost = 0;
    for (let r = 0; r < this.residualCount; r++) cost += this.residuals[r] * this.residuals[r];
    return cost;
  }

  /**
   * How the candidate hand is bent at the wrist by the forearm that comes to it from the shoulder,
   * with the elbow swung as the candidate has it: into wristFlex (toward the palm positive) and
   * wristDeviation. Needs `inverse` to be the inverse of the candidate's rotation.
   */
  private bendWrist(): void {
    swungPole.copy(this.pole).applyAxisAngle(scratchB.copy(this.wrist).sub(this.shoulder).normalize(), this.elbowSwing);
    computeTwoBoneJoints(this.shoulder, this.upperLength, this.foreLength, this.wrist, swungPole, swungPole, scratchB, scratchC, ARM_FOLLOW_SHARE);
    const forearm = scratchC.copy(this.wrist).sub(scratchB).normalize().applyQuaternion(this.inverse);
    const arm = this.arm;
    const alongHand = forearm.dot(arm.handFingerAxis);
    const towardPalm = forearm.dot(arm.handPalmAxis);
    const towardThumb = forearm.dot(arm.handThumbSideAxis);
    // The hand is flexed when the forearm points away from the palm's side of it.
    this.wristFlex = Math.atan2(-towardPalm, alongHand);
    this.wristDeviation = Math.atan2(-towardThumb, Math.hypot(alongHand, towardPalm));
  }

  /**
   * A grip worked out for another stance, as the arm of `stance` holds it: the hand and every
   * finger where they are, the elbow swung to where the forearm that comes from this stance's
   * shoulder bends the wrist least. The guitar held up to be watched is tipped toward the face,
   * and the forearm that suited the strapped guitar would bend the hand back on itself. Returns
   * `grip` itself where its elbow is as good as any.
   */
  private suitElbow(stance: FrettingStance, grip: HandPlacement): HandPlacement {
    // This uses the candidate pose: a search that was under way starts afresh later.
    this.searching = null;
    this.shoulder.copy(stance.shoulder);
    this.pole.copy(stance.pole);
    this.upperLength = stance.upperArmLength;
    this.foreLength = stance.forearmLength;
    this.wrist.copy(grip.wrist);
    this.rotation.copy(grip.rotation);
    this.inverse.copy(grip.rotation).invert();
    const strain = (swing: number): number => {
      this.elbowSwing = swing;
      this.bendWrist();
      const flexed = Math.max(0, Math.abs(this.wristFlex) - PREFERRED_WRIST_FLEX) / UNIT_WRIST;
      const deviated = Math.max(0, Math.abs(this.wristDeviation) - FREE_WRIST_DEVIATION) / UNIT_DEVIATION;
      const swung = (swing - grip.elbowSwing) / UNIT_ELBOW_SWING;
      return flexed * flexed + deviated * deviated + swung * swung * ELBOW_RESWING_WEIGHT;
    };
    let best = grip.elbowSwing;
    let least = strain(best);
    for (let step = -ELBOW_RESWING_STEPS; step <= ELBOW_RESWING_STEPS; step++) {
      const swing = (step / ELBOW_RESWING_STEPS) * ELBOW_SWING_LIMIT;
      const cost = strain(swing);
      if (cost < least) {
        least = cost;
        best = swing;
      }
    }
    if (best === grip.elbowSwing) return grip;
    const suited = new HandPlacement().copy(grip);
    suited.elbowSwing = best;
    return suited;
  }

  /**
   * How far the candidate's wrist is beyond the arm's reach (negative: within it): from the
   * shoulder of the body at rest, or from any of the places its movements take the shoulder to,
   * whichever it is furthest beyond. Leaves that shoulder in `reachedFrom`.
   */
  private reachExcess(): number {
    const arm = this.upperLength + this.foreLength;
    let worst = this.wrist.distanceTo(this.shoulder) - arm * ARM_REACH_SHARE;
    this.reachedFrom = this.shoulder;
    const swayReach = arm * ARM_SWAY_REACH_SHARE;
    for (const shoulder of this.sway) {
      const beyond = this.wrist.distanceTo(shoulder) - swayReach;
      if (beyond > worst) {
        worst = beyond;
        this.reachedFrom = shoulder;
      }
    }
    return worst;
  }

  /** Whether the candidate's wrist is where the arm reaches it, at rest and in movement. */
  private withinReach(): boolean {
    return this.reachExcess() <= REACH_TOLERANCE;
  }

  /**
   * Brings a candidate whose wrist is beyond the arm's reach back into it. The search only ever
   * weighs hands the arm can bring to their place, so the fingers are posed for where the hand
   * will be, not for a place it then stops short of.
   */
  private keepInReach(): void {
    for (let round = 0; round < REACH_ROUNDS; round++) {
      const beyond = this.reachExcess();
      if (beyond <= 0) return;
      const from = this.reachedFrom;
      const distance = this.wrist.distanceTo(from);
      this.wrist.sub(from).multiplyScalar((distance - beyond) / distance).add(from);
    }
  }

  /** Guitar-space point to hand space, in hand model units. */
  private toHand(point: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(point).sub(this.wrist).applyQuaternion(this.inverse).divideScalar(this.unit);
  }

  private readonly miss = { reach: 0, spread: 0, knuckle: 0 };

  /**
   * Finger angles that put the tip sphere's centre on `goal` (hand space), written to `angles`.
   * Returns how far the goal lies outside what the joints allow: `reach` as a distance, the others
   * as angles.
   */
  private reachFor(f: number, goal: THREE.Vector3): { reach: number; spread: number; knuckle: number } {
    const finger = this.hand!.fingers[f];
    const table = this.reach[f];
    const o = f * DIGIT_ANGLE_COUNT;
    const rel = scratchD.copy(goal).sub(finger.base);

    // Spread turns the plane the finger curls in until it holds the goal. The tip sphere may sit a
    // little to one side of that plane, which shifts where the plane has to pass.
    let spread = 0;
    for (let pass = 0; pass < 2; pass++) {
      const sideways = rel.dot(finger.side);
      const ahead = Math.max(rel.dot(finger.forward), 1e-5);
      spread = Math.atan2(sideways, ahead);
      if (pass === 0 && finger.tipCentre.z !== 0) {
        this.digitFrame(finger, clamp(spread, SPREAD_MIN[f], SPREAD_MAX[f]));
        rel.addScaledVector(this.digitHinge, -finger.tipCentre.z);
      }
    }
    const miss = this.miss;
    miss.spread = excess(spread, SPREAD_MIN[f], SPREAD_MAX[f]);
    spread = clamp(spread, SPREAD_MIN[f], SPREAD_MAX[f]);
    this.digitFrame(finger, spread);

    const ahead = rel.dot(this.digitForward);
    const palmward = rel.dot(finger.palmward);
    const distance = Math.hypot(ahead, palmward);
    const offPlane = rel.dot(this.digitHinge);

    // The middle joint sets how far the tip is from the knuckle; the knuckle then aims it.
    const steps = REACH_TABLE_STEPS - 1;
    let lowIndex = 0;
    let highIndex = steps;
    while (highIndex - lowIndex > 1) {
      const mid = (lowIndex + highIndex) >> 1;
      if (table.distance[mid] > distance) lowIndex = mid;
      else highIndex = mid;
    }
    const span = table.distance[lowIndex] - table.distance[highIndex];
    const within = span > 1e-9 ? clamp((table.distance[lowIndex] - distance) / span, 0, 1) : 0;
    const middle = ((lowIndex + within) / steps) * MIDDLE_JOINT_MAX;
    const bearing = table.bearing[lowIndex] + (table.bearing[highIndex] - table.bearing[lowIndex]) * within;
    const reachMiss = excess(distance, table.distance[steps], table.distance[0]);

    const knuckle = Math.atan2(palmward, ahead) - bearing;
    miss.knuckle = excess(knuckle, KNUCKLE_MIN, KNUCKLE_MAX);
    miss.reach = Math.hypot(reachMiss, offPlane);

    this.angles[o] = spread;
    this.angles[o + 1] = clamp(knuckle, KNUCKLE_MIN, KNUCKLE_MAX);
    this.angles[o + 2] = middle;
    this.angles[o + 3] = Math.min(middle * END_JOINT_COUPLING, END_JOINT_MAX);
    return miss;
  }

  /**
   * Aims a straight finger so that its pad passes through `contact` (hand space), writing its
   * angles. Returns how far that lies outside what the knuckle allows, as angles.
   */
  private aimStraight(f: number, contact: THREE.Vector3): { reach: number; spread: number; knuckle: number } {
    const finger = this.hand!.fingers[f];
    const o = f * DIGIT_ANGLE_COUNT;
    const rel = scratchD.copy(contact).sub(finger.base);
    const rawSpread = Math.atan2(rel.dot(finger.side), Math.max(rel.dot(finger.forward), 1e-5));
    const spread = clamp(rawSpread, SPREAD_MIN[f], SPREAD_MAX[f]);
    this.digitFrame(finger, spread);
    // The pad lies palmward of the bone, so the bone passes a little to the back of the contact.
    const distance = Math.max(rel.length(), 1e-6);
    const sag = Math.asin(clamp(padDepthAt(finger, distance) / distance, 0, 1));
    const rawKnuckle = Math.atan2(rel.dot(finger.palmward), rel.dot(this.digitForward)) - sag;
    const miss = this.miss;
    miss.reach = 0;
    miss.spread = Math.abs(rawSpread - spread);
    miss.knuckle = excess(rawKnuckle, KNUCKLE_MIN, KNUCKLE_MAX);
    this.angles[o] = spread;
    this.angles[o + 1] = clamp(rawKnuckle, KNUCKLE_MIN, KNUCKLE_MAX);
    this.angles[o + 2] = 0;
    this.angles[o + 3] = 0;
    return miss;
  }

  /** Hand-space frame of a digit at the given spread: `digitForward` and `digitHinge`. */
  private digitFrame(digit: DigitModel, spread: number): void {
    this.digitForward.copy(digit.forward).multiplyScalar(Math.cos(spread)).addScaledVector(digit.side, Math.sin(spread));
    this.digitHinge.crossVectors(this.digitForward, digit.palmward);
  }

  /**
   * Guitar-space joints of a digit for the angles at `offset`: its three joints, then the centre of
   * its tip sphere, into `joints`, and the frames of its three bones into `skinFrames`. Leaves the
   * frames of the last and the middle phalanx in digitAlong / digitAcross / digitHinge and
   * digitAlongMiddle / digitAcrossMiddle (guitar space).
   */
  private computeDigit(digit: DigitModel, offset: number): void {
    const unit = this.unit;
    const d = offset / DIGIT_ANGLE_COUNT;
    const index = d * 4;
    const frames = this.skinFrames;
    this.digitFrame(digit, this.angles[offset]);
    this.digitForward.applyQuaternion(this.rotation);
    this.digitHinge.applyQuaternion(this.rotation);
    this.digitPalmward.copy(digit.palmward).applyQuaternion(this.rotation);
    const hinge = this.digitHinge;

    let joint = this.joints[index].copy(digit.base).multiplyScalar(unit).applyQuaternion(this.rotation).add(this.wrist);
    let inclination = 0;
    for (let j = 0; j < 3; j++) {
      inclination += this.angles[offset + 1 + j];
      const along = this.digitAlong.copy(this.digitForward).multiplyScalar(Math.cos(inclination)).addScaledVector(this.digitPalmward, Math.sin(inclination));
      const across = this.digitAcross.copy(this.digitForward).multiplyScalar(-Math.sin(inclination)).addScaledVector(this.digitPalmward, Math.cos(inclination));
      const o = (d * 3 + j) * FRAME_STRIDE;
      frames[o] = joint.x;
      frames[o + 1] = joint.y;
      frames[o + 2] = joint.z;
      frames[o + 3] = along.x * unit;
      frames[o + 4] = along.y * unit;
      frames[o + 5] = along.z * unit;
      frames[o + 6] = across.x * unit;
      frames[o + 7] = across.y * unit;
      frames[o + 8] = across.z * unit;
      frames[o + 9] = hinge.x * unit;
      frames[o + 10] = hinge.y * unit;
      frames[o + 11] = hinge.z * unit;
      if (d < FINGER_COUNT) {
        // The rod through the middle of this phalanx's flesh, which lies palmward of the bone.
        const length = (j < 2 ? digit.chain.lengths[j] : Math.max(digit.tipLength - digit.radii[2], 0)) * unit;
        const start = this.flesh[(d * 3 + j) * 2].copy(joint).addScaledVector(across, digit.fleshOffsets[j] * unit);
        this.flesh[(d * 3 + j) * 2 + 1].copy(start).addScaledVector(along, length);
      }
      if (j < 2) joint = this.joints[index + j + 1].copy(joint).addScaledVector(along, digit.chain.lengths[j] * unit);
      if (j === 1) {
        this.digitAlongMiddle.copy(along);
        this.digitAcrossMiddle.copy(across);
      }
    }
    if (d < FINGER_COUNT) this.hinges[d].copy(hinge);
    this.joints[index + 3]
      .copy(joint)
      .addScaledVector(this.digitAlong, digit.tipCentre.x * unit)
      .addScaledVector(this.digitAcross, digit.tipCentre.y * unit)
      .addScaledVector(hinge, digit.tipCentre.z * unit);
  }

  /** Writes the hand bone's own frame for the candidate pose into `skinFrames`. */
  private frameHand(): void {
    const frames = this.skinFrames;
    const o = HAND_BONE_SLOT * FRAME_STRIDE;
    frames[o] = this.wrist.x;
    frames[o + 1] = this.wrist.y;
    frames[o + 2] = this.wrist.z;
    for (let axis = 0; axis < 3; axis++) {
      scratchA.set(axis === 0 ? this.unit : 0, axis === 1 ? this.unit : 0, axis === 2 ? this.unit : 0).applyQuaternion(this.rotation);
      frames[o + 3 + axis * 3] = scratchA.x;
      frames[o + 4 + axis * 3] = scratchA.y;
      frames[o + 5 + axis * 3] = scratchA.z;
    }
  }

  /**
   * Works out where the listed skin vertices (all of them for null) are in guitar space, into
   * `skinPositions`. The frames of the bones that move them must be current: computeDigit for the
   * digits, frameHand for the hand.
   */
  private poseSkin(vertices: Uint16Array | null): void {
    const skin = this.hand!.skin;
    const { slots, weights, locals } = skin;
    const frames = this.skinFrames;
    const positions = this.skinPositions;
    const count = vertices ? vertices.length : skin.count;
    for (let i = 0; i < count; i++) {
      const v = vertices ? vertices[i] : i;
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = 0; k < SKIN_INFLUENCES; k++) {
        const o = v * SKIN_INFLUENCES + k;
        const weight = weights[o];
        if (weight === 0) break;
        const f = slots[o] * FRAME_STRIDE;
        const lx = locals[o * 3];
        const ly = locals[o * 3 + 1];
        const lz = locals[o * 3 + 2];
        x += weight * (frames[f] + lx * frames[f + 3] + ly * frames[f + 6] + lz * frames[f + 9]);
        y += weight * (frames[f + 1] + lx * frames[f + 4] + ly * frames[f + 7] + lz * frames[f + 10]);
        z += weight * (frames[f + 2] + lx * frames[f + 5] + ly * frames[f + 8] + lz * frames[f + 11]);
      }
      positions[v * 3] = x;
      positions[v * 3 + 1] = y;
      positions[v * 3 + 2] = z;
    }
  }

  /**
   * Point of a digit's fingertip skin that is furthest along `direction` (guitar space), averaged
   * over the skin vertices within CONTACT_BAND of it, into `contactPoint`. Quick, and as coarse as
   * the mesh: the search uses it, findPadContact settles the pad. Needs computeDigit to have run.
   */
  private findContact(digit: DigitModel, offset: number, direction: THREE.Vector3): void {
    const vertices = digit.tipVertices;
    this.poseSkin(vertices);
    const points = this.skinPositions;
    let furthest = -Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const o = vertices[i] * 3;
      furthest = Math.max(furthest, points[o] * direction.x + points[o + 1] * direction.y + points[o + 2] * direction.z);
    }
    let weight = 0;
    this.contactPoint.set(0, 0, 0);
    for (let i = 0; i < vertices.length; i++) {
      const o = vertices[i] * 3;
      const reach = points[o] * direction.x + points[o + 1] * direction.y + points[o + 2] * direction.z;
      const w = 1 - (furthest - reach) / CONTACT_BAND;
      if (w <= 0) continue;
      this.contactPoint.x += points[o] * w;
      this.contactPoint.y += points[o + 1] * w;
      this.contactPoint.z += points[o + 2] * w;
      weight += w;
    }
    if (weight > 0) this.contactPoint.divideScalar(weight);
    else this.contactPoint.copy(this.joints[(offset / DIGIT_ANGLE_COUNT) * 4 + 3]);
  }

  /**
   * Where a digit's pad meets something it is pressed against along `direction` (guitar space):
   * the centre of the patch of fingertip skin within CONTACT_BAND of its furthest point, found on
   * the skin's triangles, into `contactPoint`. Needs computeDigit to have run.
   */
  private findPadContact(digit: DigitModel, offset: number, direction: THREE.Vector3): void {
    const triangles = digit.tipTriangles;
    this.poseSkin(digit.tipVertices);
    const points = this.skinPositions;
    let furthest = -Infinity;
    for (let i = 0; i < triangles.length; i++) {
      const o = triangles[i] * 3;
      furthest = Math.max(furthest, points[o] * direction.x + points[o + 1] * direction.y + points[o + 2] * direction.z);
    }
    let weight = 0;
    this.contactPoint.set(0, 0, 0);
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t] * 3;
      const b = triangles[t + 1] * 3;
      const c = triangles[t + 2] * 3;
      // Each sample stands for an equal share of its triangle's area, so the patch is weighted by area.
      scratchA.set(points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2]);
      scratchB.set(points[c] - points[a], points[c + 1] - points[a + 1], points[c + 2] - points[a + 2]);
      const area = scratchC.crossVectors(scratchA, scratchB).length();
      for (let i = 0; i < PAD_SAMPLING; i++) {
        for (let j = 0; i + j < PAD_SAMPLING; j++) {
          const u = (i + 1 / 3) / PAD_SAMPLING;
          const v = (j + 1 / 3) / PAD_SAMPLING;
          const x = points[a] + scratchA.x * u + scratchB.x * v;
          const y = points[a + 1] + scratchA.y * u + scratchB.y * v;
          const z = points[a + 2] + scratchA.z * u + scratchB.z * v;
          if (furthest - (x * direction.x + y * direction.y + z * direction.z) > CONTACT_BAND) continue;
          this.contactPoint.x += x * area;
          this.contactPoint.y += y * area;
          this.contactPoint.z += z * area;
          weight += area;
        }
      }
    }
    if (weight > 0) this.contactPoint.divideScalar(weight);
    else this.findContact(digit, offset, direction);
  }

  /**
   * Angle of finger `f`'s last phalanx from square to the fretboard: positive where it leans the
   * way the finger reaches, toward lying flat, negative where it curls in under the finger. Needs
   * computeDigit to have run for it.
   */
  private tipLean(f: number): number {
    const knuckle = this.joints[f * 4];
    const lastJoint = this.joints[f * 4 + 2];
    const reachX = lastJoint.x - knuckle.x;
    const reachY = lastJoint.y - knuckle.y;
    const reach = Math.hypot(reachX, reachY);
    const outward = reach > 1e-6 ? (this.digitAlong.x * reachX + this.digitAlong.y * reachY) / reach : 0;
    return Math.atan2(outward, -this.digitAlong.z);
  }

  /**
   * Whether a course would be silenced by a finger touching it in the fret space `fret`: it rings
   * open, or is stopped nearer the nut than that.
   */
  private soundsUnder(course: number, fret: number): boolean {
    const stopped = this.stopFrets[course];
    return stopped > 0 ? stopped < fret : this.ringsOpen[course] === 1;
  }

  /**
   * How far a fretting finger clears the strings it passes over on its way to the one it stops
   * (negative: it lies on one), or with `soundingOnly` those of them that sound. The finger is
   * taken as spheres along the flesh of its two outer phalanges. Needs computeDigit to have run.
   */
  private clearanceOverStrings(spec: GuitarGeometrySpec, f: number, soundingOnly: boolean): number {
    const finger = this.hand!.fingers[f];
    const unit = this.unit;
    const own = this.tasks[f].course;
    const courses = courseCount(spec);
    let clearance = Infinity;
    for (let sample = 0; sample < 4; sample++) {
      // Tip sphere, last joint, middle of the middle phalanx, middle joint.
      const centre = scratchA;
      let radius = finger.tipRadius * unit;
      if (sample === 0) {
        centre.copy(this.joints[f * 4 + 3]);
      } else {
        const phalanx = sample === 1 ? 2 : 1;
        radius = finger.radii[phalanx] * unit;
        if (sample === 1) centre.copy(this.joints[f * 4 + 2]).addScaledVector(this.digitAcross, finger.fleshOffsets[2] * unit);
        else {
          centre.copy(this.joints[f * 4 + 1]);
          if (sample === 2) centre.lerp(this.joints[f * 4 + 2], 0.5);
          centre.addScaledVector(this.digitAcrossMiddle, finger.fleshOffsets[1] * unit);
        }
      }
      for (let course = 0; course < courses; course++) {
        if (course === own || (soundingOnly && !this.soundsUnder(course, this.tasks[f].fret))) continue;
        const aside = courseY(spec, course, centre.x) - centre.y;
        if (Math.abs(aside) >= radius) continue;
        const underside = centre.z - Math.sqrt(radius * radius - aside * aside);
        clearance = Math.min(clearance, underside - openStringTopZ(spec, course, centre.x));
      }
    }
    return clearance;
  }

  /**
   * How far the flesh of finger `f`'s first phalanx is from the nearest string that sounds where
   * the finger is (negative: the string runs through it), the phalanx taken as a rod. Needs
   * computeDigit to have run for it.
   */
  private rootClearance(spec: GuitarGeometrySpec, f: number): number {
    const finger = this.hand!.fingers[f];
    const start = this.flesh[f * 3 * 2];
    const end = this.flesh[f * 3 * 2 + 1];
    const fret = this.tasks[f].fret;
    const courses = courseCount(spec);
    const fromX = Math.min(start.x, end.x) - ROOT_STRING_REACH;
    const toX = Math.max(start.x, end.x) + ROOT_STRING_REACH;
    let clearance = Infinity;
    for (let course = 0; course < courses; course++) {
      if (!this.soundsUnder(course, fret)) continue;
      const radius = spec.stringRadii[course];
      scratchA.set(fromX, courseY(spec, course, fromX), openStringTopZ(spec, course, fromX) - radius);
      scratchB.set(toX, courseY(spec, course, toX), openStringTopZ(spec, course, toX) - radius);
      clearance = Math.min(clearance, Math.sqrt(segmentDistanceSq(start, end, scratchA, scratchB)) - radius);
    }
    return clearance - finger.radii[0] * this.unit;
  }

  /**
   * The same on the finger's real skin, for the strings that sound: where its triangles' edges
   * pass over one, how far above it they are at least. `own` is the course the finger stops
   * itself (-1: none, it is idle). Needs the finger's skin posed (see DigitModel.skinTriangleVertices).
   */
  private skinClearanceOverStrings(spec: GuitarGeometrySpec, f: number, own: number): number {
    const triangles = this.hand!.fingers[f].skinTriangles;
    const points = this.skinPositions;
    const fret = this.tasks[f].fret;
    const last = courseCount(spec) - 1;
    let clearance = Infinity;
    for (let t = 0; t < triangles.length; t += 3) {
      for (let edge = 0; edge < 3; edge++) {
        const a = triangles[t + edge] * 3;
        const b = triangles[t + ((edge + 1) % 3)] * 3;
        const x = (points[a] + points[b]) / 2;
        if (x > spec.nutX || x < spec.fretboardEndX) continue;
        // Courses are evenly spaced across the neck, so the ones an edge passes over follow from
        // where its ends lie between them.
        const spacing = (courseY(spec, 0, x) - courseY(spec, last, x)) / last;
        const top = courseY(spec, 0, x);
        const atA = (top - points[a + 1]) / spacing;
        const atB = (top - points[b + 1]) / spacing;
        const from = Math.max(0, Math.ceil(Math.min(atA, atB)));
        const to = Math.min(last, Math.floor(Math.max(atA, atB)));
        for (let course = from; course <= to; course++) {
          if (course === own || !this.soundsUnder(course, fret)) continue;
          const along = atA === atB ? 0 : (course - atA) / (atB - atA);
          const z = points[a + 2] + (points[b + 2] - points[a + 2]) * along;
          clearance = Math.min(clearance, z - openStringTopZ(spec, course, x));
        }
      }
    }
    return clearance;
  }

  /**
   * Moves a fretting finger until its pad, as found on its real skin and not on the stand-in
   * sphere, is on the string. A pad's place on a fingertip shifts as the finger's angle changes, so
   * each round only makes up part of what is missing, and the closest pose met on the way is kept.
   */
  private settlePad(f: number): void {
    const finger = this.hand!.fingers[f];
    const task = this.tasks[f];
    const o = f * DIGIT_ANGLE_COUNT;
    const start = this.padStart.copy(task.contact);
    start.z += finger.tipRadius * this.unit;
    const goal = this.padGoal.copy(task.goal);
    let closest = Infinity;
    for (let round = 0; round < PAD_SETTLE_ROUNDS; round++) {
      this.reachFor(f, this.toHand(goal, this.localGoal));
      this.computeDigit(finger, o);
      this.findPadContact(finger, o, this.pressDirection);
      const miss = this.contactPoint.distanceTo(task.contact);
      if (miss < closest) {
        closest = miss;
        task.goal.copy(goal);
      }
      goal.addScaledVector(scratchA.copy(task.contact).sub(this.contactPoint), PAD_SETTLE_GAIN);
      // A finger held back by a joint limit cannot follow its goal; do not let the goal run away from it.
      if (goal.distanceTo(start) > MAX_PAD_CORRECTION) goal.sub(start).setLength(MAX_PAD_CORRECTION).add(start);
    }
    this.reachFor(f, this.toHand(task.goal, this.localGoal));
    this.computeDigit(finger, o);
  }

  /**
   * Lays a barring finger on its strings: from the straight finger the search aimed, its knuckle,
   * a slight bend of its outer joints and the hand's distance from the fretboard are adjusted
   * until its real skin lies on every string it has to stop.
   */
  private solveBarre(spec: GuitarGeometrySpec, f: number): void {
    const o = f * DIGIT_ANGLE_COUNT;
    this.aimStraight(f, this.toHand(this.tasks[f].contact, this.localGoal));
    const startZ = this.wrist.z;
    let miss = this.barreMiss(spec, f);
    let turn = BARRE_FIT_STEP;
    let shift = BARRE_FIT_SHIFT;
    for (let halving = 0; halving < BARRE_FIT_HALVINGS; halving++) {
      for (let parameter = 0; parameter <= 3; parameter++) {
        const min = parameter === 0 ? startZ - BARRE_FIT_SHIFT_MAX : parameter === 1 ? KNUCKLE_MIN : 0;
        const max = parameter === 0 ? startZ + BARRE_FIT_SHIFT_MAX : parameter === 1 ? KNUCKLE_MAX : BARRE_BEND_MAX;
        for (let direction = -1; direction <= 1; direction += 2) {
          const before = parameter === 0 ? this.wrist.z : this.angles[o + parameter];
          const tried = clamp(before + direction * (parameter === 0 ? shift : turn), min, max);
          if (parameter === 0) this.wrist.z = tried;
          else this.angles[o + parameter] = tried;
          const triedMiss = this.withinReach() ? this.barreMiss(spec, f) : Infinity;
          if (triedMiss < miss) miss = triedMiss;
          else if (parameter === 0) this.wrist.z = before;
          else this.angles[o + parameter] = before;
        }
      }
      turn /= 2;
      shift /= 2;
    }
    this.frameHand();
    this.computeDigit(this.hand!.fingers[f], o);
  }

  /**
   * The widest gap any pressing finger of the candidate pose leaves between its skin and a string
   * it has to stop (negative: every one of them is pressed into the flesh).
   */
  private pressGap(spec: GuitarGeometrySpec): number {
    let widest = -Infinity;
    this.frameHand();
    for (let f = 0; f < FINGER_COUNT; f++) {
      const task = this.tasks[f];
      if (task.kind === 0) continue;
      const finger = this.hand!.fingers[f];
      this.computeDigit(finger, f * DIGIT_ANGLE_COUNT);
      this.poseSkin(finger.skinTriangleVertices);
      const last = task.kind === 2 ? task.endCourse : task.course;
      for (let course = task.course; course <= last; course++) {
        if (!this.stoppedElsewhere(f, course)) widest = Math.max(widest, this.skinOverString(spec, f, course, task.fret));
      }
    }
    return widest;
  }

  /** Whether another finger stops `course` further up the neck than finger `f` does, which then need not. */
  private stoppedElsewhere(f: number, course: number): boolean {
    for (let other = 0; other < FINGER_COUNT; other++) {
      const task = this.tasks[other];
      if (other !== f && task.kind !== 0 && task.course === course && task.fret > this.tasks[f].fret) return true;
    }
    return false;
  }

  /**
   * How badly a barring finger with its current angles misses the strings it has to stop: the sum
   * of the squared gaps between its skin and each of them, plus a little for bending. A string
   * left untouched counts several times over one pressed into the flesh, which gives way. Strings
   * another finger stops further up the neck do not need the barre.
   */
  private barreMiss(spec: GuitarGeometrySpec, f: number): number {
    const finger = this.hand!.fingers[f];
    const task = this.tasks[f];
    const o = f * DIGIT_ANGLE_COUNT;
    this.frameHand();
    this.computeDigit(finger, o);
    this.poseSkin(finger.skinTriangleVertices);

    let miss = (this.angles[o + 2] + this.angles[o + 3]) * BARRE_BEND_COST;
    miss *= miss;
    for (let course = task.course; course <= task.endCourse; course++) {
      if (this.stoppedElsewhere(f, course)) continue;
      const gap = Math.min(this.skinOverString(spec, f, course, task.fret), BARRE_FIT_SHIFT_MAX);
      miss += gap > 0 ? (gap * BARRE_FLOAT_WEIGHT) ** 2 : gap * gap;
      // Flesh gives way to a string, not to the fretboard under it.
      const inBoard = -gap - (frettedStringTopZ(spec, course, task.contact.x) - fretboardZ(spec, task.contact.x, courseY(spec, course, task.contact.x)));
      if (inBoard > 0) miss += (inBoard * BARRE_BOARD_WEIGHT) ** 2;
    }
    return miss;
  }

  /**
   * How far the lowest skin of finger `f` over a course's string, inside one fret space, is above
   * the top of the string as it is held down there (negative: the string is that deep in the
   * flesh; Infinity: no skin is over it). Found on the skin's triangles, which poseSkin must have
   * posed for the finger.
   */
  private skinOverString(spec: GuitarGeometrySpec, f: number, course: number, fret: number): number {
    const triangles = this.hand!.fingers[f].skinTriangles;
    const points = this.skinPositions;
    const wire = fretWireX(spec, fret);
    const previousWire = fretWireX(spec, fret - 1);
    const middle = (wire + previousWire) / 2;
    const stringY = courseY(spec, course, middle);
    let lowest = Infinity;
    for (let t = 0; t < triangles.length; t += 3) {
      // Where the vertical plane through the string cuts the triangle: a segment between two of its edges.
      let cuts = 0;
      let x0 = 0;
      let z0 = 0;
      let x1 = 0;
      let z1 = 0;
      for (let edge = 0; edge < 3; edge++) {
        const a = triangles[t + edge] * 3;
        const b = triangles[t + ((edge + 1) % 3)] * 3;
        const sideA = points[a + 1] - stringY;
        const sideB = points[b + 1] - stringY;
        if (sideA >= 0 === sideB >= 0) continue;
        const along = sideA / (sideA - sideB);
        const x = points[a] + (points[b] - points[a]) * along;
        const z = points[a + 2] + (points[b + 2] - points[a + 2]) * along;
        if (cuts === 0) {
          x0 = x;
          z0 = z;
        } else {
          x1 = x;
          z1 = z;
        }
        cuts++;
      }
      if (cuts < 2) continue;
      if (x0 > x1) {
        const x = x0;
        const z = z0;
        x0 = x1;
        z0 = z1;
        x1 = x;
        z1 = z;
      }
      if (x1 < wire || x0 > previousWire) continue;
      // Only the part of the cut inside the fret space counts.
      const slope = x1 > x0 ? (z1 - z0) / (x1 - x0) : 0;
      lowest = Math.min(lowest, z0 + slope * Math.max(0, wire - x0), z1 - slope * Math.max(0, x1 - previousWire));
    }
    return lowest - frettedStringTopZ(spec, course, middle);
  }

  /**
   * How far the flesh of fingers `a` and `b` runs into each other (negative: the gap between
   * them). Each phalanx is taken as a rod along the middle of its flesh, wider than it is thick,
   * so its reach toward the other finger depends on the direction between them. The first
   * phalanges of two fingers always meet at the web between them and are not compared with each
   * other. Needs computeDigit to have run for both.
   */
  private fingerOverlap(a: number, b: number): number {
    const hand = this.hand!;
    const unit = this.unit;
    let overlap = -Infinity;
    for (let ja = 0; ja < 3; ja++) {
      const startA = this.flesh[(a * 3 + ja) * 2];
      const endA = this.flesh[(a * 3 + ja) * 2 + 1];
      for (let jb = ja === 0 ? 1 : 0; jb < 3; jb++) {
        const startB = this.flesh[(b * 3 + jb) * 2];
        const endB = this.flesh[(b * 3 + jb) * 2 + 1];
        const gap = Math.sqrt(segmentDistanceSq(startA, endA, startB, endB));
        const toward = scratchA.copy(segmentSeparation);
        if (gap > 1e-6) toward.divideScalar(gap);
        else toward.copy(this.hinges[a]);
        let reach = 0;
        for (let side = 0; side < 2; side++) {
          const finger = hand.fingers[side === 0 ? a : b];
          const j = side === 0 ? ja : jb;
          const sideways = toward.dot(this.hinges[side === 0 ? a : b]);
          reach += Math.sqrt((finger.halfWidths[j] * sideways) ** 2 + finger.radii[j] ** 2 * Math.max(0, 1 - sideways * sideways));
        }
        overlap = Math.max(overlap, reach * unit - gap);
      }
    }
    return overlap;
  }

  /**
   * Least height of finger `f`'s skin above the open strings where it is over the fretboard, in
   * front of it (Infinity where none of it is). Needs computeDigit to have run for it.
   */
  private skinClearance(spec: GuitarGeometrySpec, f: number): number {
    const vertices = this.hand!.fingers[f].skinVertices;
    this.poseSkin(vertices);
    const positions = this.skinPositions;
    let clearance = Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i] * 3;
      const x = positions[v];
      const y = positions[v + 1];
      const z = positions[v + 2];
      if (x > spec.nutX || x < spec.fretboardEndX || Math.abs(y - spec.neckCenterY) > neckHalfWidth(spec, x)) continue;
      // Skin behind the fretboard's surface is in the neck or behind it, which is not this measure's business.
      if (z < fretboardZ(spec, x, y) - BOARD_SURFACE_MARGIN) continue;
      clearance = Math.min(clearance, z - stringPlaneZ(spec, x) - 2 * this.thickestString);
    }
    return clearance;
  }

  /** How far the deepest point of a digit's skin is inside the neck (0 if none is). Needs its skin posed, as skinClearance leaves a finger's. */
  private skinDepthInNeck(spec: GuitarGeometrySpec, digit: DigitModel): number {
    const vertices = digit.skinVertices;
    const positions = this.skinPositions;
    let depth = 0;
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i] * 3;
      depth = Math.max(depth, depthInNeck(spec, positions[v], positions[v + 1], positions[v + 2]));
    }
    return depth;
  }

  /**
   * Knuckle flexion at which the lowest point of finger `f` is `height` above the strings, the rest
   * of its angles staying as they are; with `onSkin` the lowest point is found on the finger's real
   * skin instead of its fingertip's stand-in sphere. Returns the nearest it can get if that height
   * is out of its range.
   */
  private knuckleForHeight(spec: GuitarGeometrySpec, f: number, height: number, onSkin: boolean): number {
    const finger = this.hand!.fingers[f];
    const o = f * DIGIT_ANGLE_COUNT;
    const clearanceAt = (knuckle: number): number => {
      this.angles[o + 1] = knuckle;
      this.computeDigit(finger, o);
      return onSkin ? this.skinClearance(spec, f) : this.tipHeight(spec, f);
    };

    // Flexing the knuckle brings the tip down: find where it passes the height, coming from above.
    let above = KNUCKLE_MIN;
    let below = KNUCKLE_MIN;
    let bracketed = false;
    let previous = clearanceAt(KNUCKLE_MIN);
    let nearest = KNUCKLE_MIN;
    let nearestMiss = Math.abs(previous - height);
    for (let i = 1; i <= HEIGHT_SAMPLES && !bracketed; i++) {
      const knuckle = KNUCKLE_MIN + ((KNUCKLE_MAX - KNUCKLE_MIN) * i) / HEIGHT_SAMPLES;
      const clearance = clearanceAt(knuckle);
      if (Math.abs(clearance - height) < nearestMiss) {
        nearestMiss = Math.abs(clearance - height);
        nearest = knuckle;
      }
      if (previous >= height && clearance < height) {
        above = knuckle - (KNUCKLE_MAX - KNUCKLE_MIN) / HEIGHT_SAMPLES;
        below = knuckle;
        bracketed = true;
      }
      previous = clearance;
    }
    if (!bracketed) return nearest;
    for (let i = 0; i < HEIGHT_REFINEMENTS; i++) {
      const knuckle = (above + below) / 2;
      if (clearanceAt(knuckle) >= height) above = knuckle;
      else below = knuckle;
    }
    return above;
  }

  /**
   * An idle finger: curled toward its waiting place above the strings, in whichever nearby pose
   * keeps it clear of the fingers next to it, of the strings and of the neck without standing up
   * from the fretboard; beside the fretboard at that height where the hand leaves it no place
   * over it. In steps of the search (see solveSteps): a finger with no good place to
   * wait at has many poses to be tried on its real skin.
   */
  private *hoverFinger(spec: GuitarGeometrySpec, f: number): Generator<void, void, void> {
    const finger = this.hand!.fingers[f];
    const o = f * DIGIT_ANGLE_COUNT;
    this.reachFor(f, this.toHand(this.tasks[f].goal, this.localGoal));
    const waitingSpread = this.angles[o];
    // A resting finger stays curled even where its waiting place would have it stretch out.
    const waitingMiddle = Math.max(this.angles[o + 2], IDLE_MIDDLE_JOINT_MIN);

    // Where the hand lies against the neck, the root of a finger can rest on the outermost string
    // however the finger is held: what it cannot get out of by bending back as far as it goes is
    // not held against any of its poses.
    this.angles[o + 1] = KNUCKLE_MIN;
    this.angles[o + 2] = waitingMiddle;
    this.angles[o + 3] = Math.min(waitingMiddle * END_JOINT_COUPLING, END_JOINT_MAX);
    this.computeDigit(finger, o);
    const rootOnString = this.idleStringMiss(spec, f);

    let best = Infinity;
    let bestSpread = waitingSpread;
    let bestMiddle = waitingMiddle;
    let bestKnuckle = 0;
    let bestHeight = 0;
    let bestBlocked = 0;
    const options = HOVER_HEIGHTS.length + IDLE_KNUCKLES.length;
    for (const shift of IDLE_SPREAD_SHIFTS) {
      const spread = clamp(waitingSpread + shift, SPREAD_MIN[f], SPREAD_MAX[f]);
      for (const curl of IDLE_MIDDLE_JOINTS) {
        const middle = curl === 0 ? waitingMiddle : curl;
        this.angles[o] = spread;
        this.angles[o + 2] = middle;
        this.angles[o + 3] = Math.min(middle * END_JOINT_COUPLING, END_JOINT_MAX);
        for (let option = 0; option < options; option++) {
          // First hovering at the usual height, then higher, then simply held at some flexion.
          const hovering = option < HOVER_HEIGHTS.length;
          let beyondEdge = 0;
          const height = hovering ? HOVER_HEIGHTS[option] : 0;
          const knuckle = hovering ? this.knuckleForHeight(spec, f, height, false) : IDLE_KNUCKLES[option - HOVER_HEIGHTS.length];
          this.angles[o + 1] = knuckle;
          this.computeDigit(finger, o);
          if (hovering) {
            // No knuckle flexion may bring the tip to that height: such a finger does not hover,
            // whatever it is called, and is judged among the held poses instead. One that gets
            // there beside the fretboard pays for how far out it is.
            const tip = this.joints[f * 4 + 3];
            const radius = finger.tipRadius * this.unit;
            beyondEdge = Math.max(0, Math.abs(tip.y - spec.neckCenterY) - neckHalfWidth(spec, tip.x) - radius * HOVER_BEYOND_EDGE) / radius;
            const short = height - this.tipHeight(spec, f);
            if (short < -HOVER_HEIGHT_TOLERANCE || short > (option === 0 ? HOVER_HEIGHT_SHORT : HOVER_HEIGHT_TOLERANCE)) continue;
          }

          let cost = Math.abs(spread - waitingSpread) / IDLE_UNIT_SPREAD + Math.abs(middle - waitingMiddle) / IDLE_UNIT_MIDDLE_JOINT;
          cost += Math.max(0, IDLE_KNUCKLE_EASY - knuckle) / IDLE_UNIT_BENT_BACK + beyondEdge;
          if (!hovering) cost += IDLE_HELD_COST + Math.max(0, -this.tipHeight(spec, f)) / IDLE_UNIT_BELOW_STRINGS;
          // Everything that follows can only add to the cost, and is far more work to find out.
          if (cost >= best) continue;

          // What it must keep out of: the strings, the neck, and its neighbours that are busy, or
          // idle and placed already (lower fingers come first). A finger with nothing to press
          // has no reason to squeeze against one.
          const clearance = this.skinClearance(spec, f);
          const blocked = Math.max(0, HOVER_HEIGHT_MIN - clearance, this.skinDepthInNeck(spec, finger), this.idleStringMiss(spec, f) - rootOnString);
          let overlap = 0;
          if (f > 0) overlap = Math.max(overlap, this.fingerOverlap(f, f - 1));
          if (f + 1 < FINGER_COUNT && this.tasks[f + 1].kind !== 0) overlap = Math.max(overlap, this.fingerOverlap(f, f + 1));
          cost += (blocked / MILLIMETRE) * IDLE_BLOCKED_WEIGHT + (overlap / MILLIMETRE) * IDLE_OVERLAP_WEIGHT;
          cost += raisedFingerCost(Math.max(Number.isFinite(clearance) ? clearance : 0, this.tipHeight(spec, f)));
          if (cost >= best) continue;

          if (!hovering || beyondEdge > 0) {
            // A finger beside the neck, or curled in under it, has to come out again for the next
            // chord: the way from there to open and bent back, where it is clear of everything,
            // must not lead its skin through the neck. Every chord change it takes part in starts
            // or ends along that way, and no detour gets round the edge from a place that blocks it.
            let through = 0;
            for (const share of IDLE_WAY_OUT_SHARES) {
              this.angles[o + 1] = knuckle + (KNUCKLE_MIN - knuckle) * share;
              this.angles[o + 2] = middle + (waitingMiddle - middle) * share;
              this.angles[o + 3] = Math.min(this.angles[o + 2] * END_JOINT_COUPLING, END_JOINT_MAX);
              this.computeDigit(finger, o);
              this.poseSkin(finger.skinVertices);
              through = Math.max(through, this.skinDepthInNeck(spec, finger));
            }
            cost += (through / MILLIMETRE) * IDLE_BLOCKED_WEIGHT;
            this.angles[o + 1] = knuckle;
            this.angles[o + 2] = middle;
            this.angles[o + 3] = Math.min(middle * END_JOINT_COUPLING, END_JOINT_MAX);
            this.computeDigit(finger, o);
          }

          if (cost < best) {
            best = cost;
            bestSpread = spread;
            bestMiddle = middle;
            bestKnuckle = knuckle;
            // Beside the fretboard there is no skin over the strings to set a height by.
            bestHeight = beyondEdge > 0 ? 0 : height;
            bestBlocked = blocked;
          }
        }
        yield;
      }
    }
    this.angles[o] = bestSpread;
    this.angles[o + 2] = bestMiddle;
    this.angles[o + 3] = Math.min(bestMiddle * END_JOINT_COUPLING, END_JOINT_MAX);
    this.angles[o + 1] = bestKnuckle;
    if (bestHeight > 0) {
      // The stand-in sphere only tells where the fingertip is: the height is the lowest skin's.
      // Kept only if it leaves the finger no worse off against strings and neck than it was, and
      // no higher above the strings than a hovering finger is.
      this.angles[o + 1] = this.knuckleForHeight(spec, f, bestHeight, true);
      this.computeDigit(finger, o);
      const clearance = this.skinClearance(spec, f);
      const blocked = Math.max(HOVER_HEIGHT_MIN - clearance, this.skinDepthInNeck(spec, finger), this.idleStringMiss(spec, f) - rootOnString);
      const height = Math.max(Number.isFinite(clearance) ? clearance : 0, this.tipHeight(spec, f));
      if (blocked > bestBlocked || height > Math.max(bestHeight, IDLE_HEIGHT_LIMIT)) this.angles[o + 1] = bestKnuckle;
    }
    this.computeDigit(finger, o);
  }

  /**
   * How far idle finger `f` is short of clearing the strings that sound by STRING_CLEARANCE where
   * its skin passes over them. Its skin's corners alone do not tell: where the finger comes over
   * the edge of the fretboard, the flat of a triangle can lie across the outermost string with
   * every corner clear of it. Needs computeDigit to have run for it and the hand's frame to be current.
   */
  private idleStringMiss(spec: GuitarGeometrySpec, f: number): number {
    this.poseSkin(this.hand!.fingers[f].skinTriangleVertices);
    return Math.max(0, STRING_CLEARANCE - this.skinClearanceOverStrings(spec, f, -1));
  }

  /** Height of the underside of finger `f`'s tip above the strings, over the fretboard or beside it. Needs computeDigit to have run for it. */
  private tipHeight(spec: GuitarGeometrySpec, f: number): number {
    const tip = this.joints[f * 4 + 3];
    return tip.z - this.hand!.fingers[f].tipRadius * this.unit - stringPlaneZ(spec, tip.x) - 2 * this.thickestString;
  }

  /**
   * Thumb angles that put its tip sphere's centre on `goal` (guitar space), written to `angles`.
   * Returns how far the goal lies outside what its joints allow, like reachFor.
   */
  private aimThumb(goal: THREE.Vector3): { reach: number; spread: number; knuckle: number } {
    const thumb = this.hand!.thumb;
    const table = this.thumbReach!;
    const o = THUMB * DIGIT_ANGLE_COUNT;
    const rel = this.toHand(goal, this.localGoal).sub(thumb.base);
    const rawSpread = Math.atan2(rel.dot(thumb.side), Math.max(rel.dot(thumb.forward), 1e-5));
    const spread = clamp(rawSpread, -THUMB_SPREAD_LIMIT, THUMB_SPREAD_LIMIT);
    this.digitFrame(thumb, spread);
    const ahead = rel.dot(this.digitForward);
    const palmward = rel.dot(thumb.palmward);
    const distance = Math.hypot(ahead, palmward);

    // How far the two outer joints curl sets the distance; the base then aims.
    const steps = REACH_TABLE_STEPS - 1;
    let lowIndex = 0;
    let highIndex = steps;
    while (highIndex - lowIndex > 1) {
      const mid = (lowIndex + highIndex) >> 1;
      if (table.distance[mid] > distance) lowIndex = mid;
      else highIndex = mid;
    }
    const span = table.distance[lowIndex] - table.distance[highIndex];
    const within = span > 1e-9 ? clamp((table.distance[lowIndex] - distance) / span, 0, 1) : 0;
    const share = (lowIndex + within) / steps;
    const bearing = table.bearing[lowIndex] + (table.bearing[highIndex] - table.bearing[lowIndex]) * within;
    const base = Math.atan2(palmward, ahead) - bearing;

    const miss = this.miss;
    miss.spread = Math.abs(rawSpread - spread);
    miss.knuckle = excess(base, THUMB_BASE_MIN, THUMB_BASE_MAX);
    miss.reach = Math.hypot(excess(distance, table.distance[steps], table.distance[0]), rel.dot(this.digitHinge));
    this.angles[o] = spread;
    this.angles[o + 1] = clamp(base, THUMB_BASE_MIN, THUMB_BASE_MAX);
    this.angles[o + 2] = thumb.restAngles[2] + (THUMB_MIDDLE_MAX - thumb.restAngles[2]) * share;
    this.angles[o + 3] = thumb.restAngles[3] + (THUMB_END_MAX - thumb.restAngles[3]) * share;
    return miss;
  }

  /**
   * Rests the thumb on the neck: at the place the search found easiest to reach if it settles
   * there, else at the first of its places, in their order of preference, where it does, else
   * where it ends least badly.
   */
  private placeThumb(spec: GuitarGeometrySpec): void {
    const easiest = this.thumbPlace;
    let best = Infinity;
    let last = -1;
    for (let candidate = -1; candidate < THUMB_PLACES && best > THUMB_SETTLED; candidate++) {
      last = candidate < 0 ? easiest : candidate;
      if (candidate === easiest) continue;
      const miss = this.settleThumb(spec, last);
      if (miss < best) {
        best = miss;
        this.thumbPlace = last;
      }
    }
    if (last !== this.thumbPlace) this.settleThumb(spec, this.thumbPlace);
  }

  /**
   * Brings the thumb's pad to one of its places on the neck and backs it off until none of its
   * skin is inside. Returns how badly that ends: the depth still inside, counted several times
   * over, or the gap left between thumb and neck.
   */
  private settleThumb(spec: GuitarGeometrySpec, place: number): number {
    const thumb = this.hand!.thumb;
    const o = THUMB * DIGIT_ANGLE_COUNT;
    const start = this.thumbGoals[place];
    const press = this.thumbPresses[place];
    const goal = scratchC.copy(start);
    const vertices = thumb.skinVertices;
    const positions = this.skinPositions;
    let nearest = 0;
    for (let round = 0; round <= THUMB_SETTLE_ROUNDS; round++) {
      this.aimThumb(goal);
      this.computeDigit(thumb, o);
      this.poseSkin(vertices);
      nearest = Infinity;
      for (let i = 0; i < vertices.length; i++) {
        const v = vertices[i] * 3;
        nearest = Math.min(nearest, neckDistance(spec, positions[v], positions[v + 1], positions[v + 2]));
      }
      if (round === THUMB_SETTLE_ROUNDS) break;
      // Positive: the thumb is still short of the neck; negative: its deepest point is that far inside.
      goal.addScaledVector(press, nearest);
      if (goal.distanceTo(start) > MAX_PAD_CORRECTION) goal.sub(start).setLength(MAX_PAD_CORRECTION).add(start);
    }
    return nearest < 0 ? -nearest * THUMB_INSIDE_WEIGHT : nearest;
  }
}

/**
 * Takes digit `d` (the thumb last) of a set of digit angles the share `amount` of the way along
 * one of its detours, FINGER_DETOURS or THUMB_DETOURS (none for -1), within its joints' ranges.
 */
function detourDigit(angles: Float32Array, d: number, detour: number, amount: number): void {
  if (detour < 0) return;
  const o = d * DIGIT_ANGLE_COUNT;
  if (d === THUMB) {
    angles[o + 1] = clamp(angles[o + 1] + THUMB_DETOURS[detour][0] * amount, THUMB_BASE_MIN, THUMB_BASE_MAX);
    angles[o + 2] = Math.min(angles[o + 2] + THUMB_DETOURS[detour][1] * amount, THUMB_MIDDLE_MAX);
    angles[o + 3] = Math.min(angles[o + 3] + THUMB_DETOURS[detour][2] * amount, THUMB_END_MAX);
    return;
  }
  angles[o + 1] = clamp(angles[o + 1] + FINGER_DETOURS[detour][0] * amount, KNUCKLE_MIN, KNUCKLE_MAX);
  angles[o + 2] = clamp(angles[o + 2] + FINGER_DETOURS[detour][1] * amount, 0, MIDDLE_JOINT_MAX);
}

/** What an unused finger's height above the strings costs its pose (see IDLE_RAISED_WEIGHT). */
function raisedFingerCost(height: number): number {
  const highHover = (clamp(height, HOVER_HEIGHT, HOVER_HEIGHT_MAX) - HOVER_HEIGHT) / (HOVER_HEIGHT_MAX - HOVER_HEIGHT);
  const raised = clamp(height, HOVER_HEIGHT_MAX, IDLE_HEIGHT_LIMIT) - HOVER_HEIGHT_MAX;
  const standing = Math.max(0, height - IDLE_HEIGHT_LIMIT);
  return highHover * IDLE_HIGH_HOVER_COST + (raised / MILLIMETRE) * IDLE_RAISED_WEIGHT + (standing / MILLIMETRE) * IDLE_STANDING_WEIGHT;
}

/** How much harder than it is a thumb place counts as being to reach: nothing on the back of the neck, more beside it. */
function thumbPlaceHandicap(place: number): number {
  const onBack = THUMB_ACROSS_NECK.length * THUMB_BEHIND_INDEX.length;
  return place < onBack ? 0 : place < onBack + THUMB_BEHIND_INDEX.length ? THUMB_OVER_EDGE_HANDICAP : THUMB_BESIDE_NECK_HANDICAP;
}

/** Distance from the bone to the pad of a straight digit, `travel` along it from its first joint (model units). */
function padDepthAt(digit: DigitModel, travel: number): number {
  const lengths = digit.chain.lengths;
  let phalanx = 0;
  let within = travel;
  while (phalanx < 2 && within > lengths[phalanx]) within -= lengths[phalanx++];
  const length = phalanx < 2 ? lengths[phalanx] : digit.tipLength;
  const station = clamp(Math.floor((within / length) * PAD_PROFILE_SAMPLES), 0, PAD_PROFILE_SAMPLES - 1);
  return digit.padProfile[phalanx * PAD_PROFILE_SAMPLES + station];
}

/**
 * Tabulates, for evenly spaced flexions of a digit's middle joint up to `middleMax` (the end joint
 * following by `coupling`, both starting from the given rest flexions), how far the tip sphere's
 * centre is from the first joint and at what angle from the first phalanx it lies.
 */
function buildReachTable(digit: DigitModel, middleMax: number, coupling: number, endMax: number, middleRest: number, endRest: number): ReachTable {
  const distance = new Float32Array(REACH_TABLE_STEPS);
  const bearing = new Float32Array(REACH_TABLE_STEPS);
  const [first, second] = digit.chain.lengths;
  for (let i = 0; i < REACH_TABLE_STEPS; i++) {
    const share = i / (REACH_TABLE_STEPS - 1);
    const middle = middleRest + (middleMax - middleRest) * share;
    const end = endRest > 0 || middleRest > 0 ? endRest + (endMax - endRest) * share : Math.min(middle * coupling, endMax);
    const tipAngle = middle + end;
    const ahead = first + second * Math.cos(middle) + digit.tipCentre.x * Math.cos(tipAngle) - digit.tipCentre.y * Math.sin(tipAngle);
    const palmward = second * Math.sin(middle) + digit.tipCentre.x * Math.sin(tipAngle) + digit.tipCentre.y * Math.cos(tipAngle);
    distance[i] = Math.hypot(ahead, palmward);
    bearing[i] = Math.atan2(palmward, ahead);
    // Curling further never brings the tip back out; flatten any numerical wobble so lookups stay ordered.
    if (i > 0 && distance[i] > distance[i - 1]) distance[i] = distance[i - 1];
  }
  return { distance, bearing };
}

const axesBasisFrom = new THREE.Matrix4();
const axesBasisTo = new THREE.Matrix4();
const axesThird = new THREE.Vector3();

/** Rotation taking the orthonormal pair (fromA, fromB) onto the orthonormal pair (toA, toB). */
function setRotationFromAxes(out: THREE.Quaternion, fromA: THREE.Vector3, fromB: THREE.Vector3, toA: THREE.Vector3, toB: THREE.Vector3): void {
  axesBasisFrom.makeBasis(fromA, fromB, axesThird.crossVectors(fromA, fromB));
  axesBasisTo.makeBasis(toA, toB, axesThird.crossVectors(toA, toB));
  out.setFromRotationMatrix(axesBasisTo).multiply(scratchQ2.setFromRotationMatrix(axesBasisFrom).invert());
}

const eliminationMatrix = new Float64Array(SEARCH_PARAMETERS * (SEARCH_PARAMETERS + 1));

/**
 * Solves (N + damping * diag(N)) * step = gradient for the symmetric matrix N given by its upper
 * triangle. Returns false if the system is singular.
 */
function solveDamped(normal: Float64Array, gradient: Float64Array, damping: number, step: Float64Array): boolean {
  const n = SEARCH_PARAMETERS;
  const width = n + 1;
  const m = eliminationMatrix;
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) m[a * width + b] = a <= b ? normal[a * n + b] : normal[b * n + a];
    m[a * width + a] += damping * Math.max(normal[a * n + a], 1e-9);
    m[a * width + n] = gradient[a];
  }
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(m[row * width + column]) > Math.abs(m[pivot * width + column])) pivot = row;
    }
    if (Math.abs(m[pivot * width + column]) < 1e-14) return false;
    if (pivot !== column) {
      for (let k = column; k < width; k++) {
        const swap = m[column * width + k];
        m[column * width + k] = m[pivot * width + k];
        m[pivot * width + k] = swap;
      }
    }
    for (let row = column + 1; row < n; row++) {
      const factor = m[row * width + column] / m[column * width + column];
      for (let k = column; k < width; k++) m[row * width + k] -= factor * m[column * width + k];
    }
  }
  for (let row = n - 1; row >= 0; row--) {
    let sum = m[row * width + n];
    for (let k = row + 1; k < n; k++) sum -= m[row * width + k] * step[k];
    step[row] = sum / m[row * width + row];
  }
  return true;
}
