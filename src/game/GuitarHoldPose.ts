import * as THREE from 'three';
import {
  computeAxesRotation,
  computeTwoBoneJoints,
  createArmRig,
  curlDigit,
  orientBoneAxes,
  solveDigitChain,
  solveTwoBoneArmIK,
  type ArmRig,
} from '../engine/HumanIK';
import type { GuitarGeometrySpec } from './AssetLoader';
import { buildTorsoSurfaceMap, sampleFrontZ, type TorsoSurfaceMap } from './GuitarStrap';

/**
 * How a player holds a guitar: where a strapped instrument hangs on a standing body, and how the
 * fretting and picking arms, hands and fingers are solved onto it. Everything is derived from the
 * measured guitar spec and the measured rig, so it works for any guitar on any character.
 */

/** A guitar's normalised space expressed in world space: unit axes, uniform scale and both transforms. */
class GuitarFrame {
  public readonly x = new THREE.Vector3();
  public readonly y = new THREE.Vector3();
  public readonly z = new THREE.Vector3();
  public readonly inverse = new THREE.Matrix4();
  public readonly matrix = new THREE.Matrix4();
  public scale = 1;

  public set(guitarMatrixWorld: THREE.Matrix4): void {
    this.matrix.copy(guitarMatrixWorld);
    this.inverse.copy(guitarMatrixWorld).invert();
    this.matrix.extractBasis(this.x, this.y, this.z);
    this.scale = this.x.length();
    this.x.normalize();
    this.y.normalize();
    this.z.normalize();
  }

  /** Guitar-space point -> world. */
  public point(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(lx, ly, lz).applyMatrix4(this.matrix);
  }

  /** Guitar-space direction -> unit world direction. */
  public direction(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(0, 0, 0).addScaledVector(this.x, lx).addScaledVector(this.y, ly).addScaledVector(this.z, lz).normalize();
  }
}

interface NeckSection {
  fretboardZ: number;
  stringZ: number;
  backZ: number;
  halfWidth: number;
  stringSpan: number;
}

/** Cross-section of the neck at guitar-space X, interpolated from the spec's nut / 5th / 12th fret measurements. */
function measureNeckSection(spec: GuitarGeometrySpec, x: number, out: NeckSection): NeckSection {
  const toFret12 = (spec.nutX - x) / (spec.nutX - spec.fret12X);
  const alongScale = (spec.nutX - x) / spec.scaleLength;
  // The back of the neck is only straight up to the heel, so it is extrapolated from nut and 5th fret.
  const fret5Distance = spec.scaleLength * (1 - 2 ** (-5 / 12));
  const toFret5 = Math.min((spec.nutX - x) / fret5Distance, 1.6);

  out.fretboardZ = THREE.MathUtils.lerp(spec.fretboardZNut, spec.fretboardZ12, toFret12);
  out.stringZ = THREE.MathUtils.lerp(spec.stringZNut, spec.stringZBridge, alongScale);
  out.backZ = THREE.MathUtils.lerp(spec.neckBackZNut, spec.neckBackZ, toFret5);
  out.halfWidth = THREE.MathUtils.lerp(spec.neckHalfWidthNut, spec.neckHalfWidth12, toFret12);
  out.stringSpan = THREE.MathUtils.lerp(spec.stringSpanNut, spec.stringSpanBridge, alongScale);
  return out;
}

/** Number of separately fretted/picked courses (a 12-string has six pairs). */
function courseCount(spec: GuitarGeometrySpec): number {
  return spec.stringCount > 6 ? spec.stringCount / 2 : spec.stringCount;
}

/** Guitar-space Y of a course given as a six-string index (0 = low E .. 5 = high E), snapped to a real course. */
function courseY(spec: GuitarGeometrySpec, sixStringIndex: number, span: number): number {
  const courses = courseCount(spec);
  const snapped = Math.round((sixStringIndex / 5) * (courses - 1)) / (courses - 1);
  return spec.neckCenterY + (0.5 - snapped) * span;
}

interface ChordShape {
  /** Six-string course index pressed by index, middle, ring and little finger. */
  readonly courses: readonly [number, number, number, number];
  /** Fingers that hover above the strings instead of fretting. */
  readonly lifted: readonly [boolean, boolean, boolean, boolean];
}

const CHORD_SHAPES: readonly ChordShape[] = [
  { courses: [3, 1, 2, 4], lifted: [false, false, false, true] }, // E / Em
  { courses: [4, 2, 1, 3], lifted: [false, false, false, true] }, // C
  { courses: [1, 0, 4, 5], lifted: [false, false, false, false] }, // G
  { courses: [3, 5, 4, 2], lifted: [false, false, false, true] }, // D / Dm
  { courses: [0, 2, 1, 2], lifted: [false, true, false, false] }, // Power / barre root
];

/** Finger thickness as a fraction of its bone length; rigs with bigger hands have thicker fingers. */
const FINGER_RADIUS_RATIO = 0.088;
/** How far past the outer strings the pick travels in a full strum. */
const STRUM_OVERSHOOT = 0.012;
/** Distance from the pick mesh's centre to its playing tip (see createGuitarPickMesh). */
const PICK_TIP_FROM_CENTRE = 0.0135;

/** Where the knuckle row hangs relative to the treble edge of the fretboard: below it and behind its surface. */
const KNUCKLE_DROP = 0.03;
const KNUCKLE_SETBACK = 0.006;
/** Fretting palm inclination (radians the hand axis is raised from guitar +Z toward +Y): neutral and limits. */
const FRET_PALM_ANGLE = 0.58;
const FRET_PALM_ANGLE_MIN = 0.2;
const FRET_PALM_ANGLE_MAX = 0.85;
/** How far the hand turns from its neutral direction toward the forearm, so the wrist is not over-bent. */
const WRIST_FOLLOW = 0.5;
/** Height above the strings of a finger the chord shape does not use. */
const LIFTED_FINGER_HEIGHT = 0.014;
/** Fingertip bone-end height above the string plane, in finger radii (the pad compresses a little). */
const FINGERTIP_PAD = 0.9;
/** Share of a finger's full length it may span from knuckle to tip; further strings are left to longer fingers. */
const MAX_FINGER_STRETCH = 0.9;
/** Across-the-board reach at which a fretting finger lies about 45 degrees to the fretboard. */
const FLAT_FINGER_REACH = 0.055;
/** Thumb pad position on the back of the neck: across it (in half widths) and toward the nut from the index knuckle. */
const THUMB_ACROSS_NECK = 0.3;
const THUMB_AHEAD_OF_INDEX = 0.006;

/** Neutral picking hand in guitar space: along the strings toward the neck, dropped to the treble side. */
const PICK_HAND_FORWARD = new THREE.Vector3(0.78, -0.6, -0.16);
const PICK_HAND_PALM = new THREE.Vector3(-0.05, 0.22, -1);
/** Pinch point from the index knuckle, in index proximal-phalanx lengths along the hand and out of the palm. */
const PINCH_FORWARD = 0.1;
const PINCH_OUT_OF_PALM = 1.08;
/** How much the pick leans from the palm normal toward the fingertips. */
const PICK_RAKE = 0.2;
/** Part of the pick hidden in the pinch, measured from the pinch point to the pick's centre. */
const PICK_CENTRE_FROM_PINCH = 0.007;
/** Inclination of the three phalanges of the tucked fingers, and how much tighter each next finger is. */
const TUCKED_CURL: readonly [number, number, number] = [0.4, 1.75, 2.9];
const TUCKED_CURL_STEP = 0.08;
/** Guitar-space direction the picking elbow swings toward when the sleeve would cut into the body. */
const ELBOW_SWING_GOAL = new THREE.Vector3(0, 0.45, 0.9);
/** Gap kept between the picking sleeve and the guitar top. */
const SLEEVE_CLEARANCE = 0.004;

/** Elbow bend directions of a standing player, in character space (+X is the player's left, +Z forward). */
const FRETTING_ELBOW_POLE = new THREE.Vector3(0.5, -0.8, -0.35);
const PICKING_ELBOW_POLE = new THREE.Vector3(-0.75, 0.2, -0.6);

/** Range of the fretting hand along the neck: its knuckle row stays this far from the nut and the 12th fret. */
const FRET_HAND_NUT_MARGIN = 0.07;
const FRET_HAND_BODY_MARGIN = 0.03;

/** Where the pick waits between strums, as a strum offset (bass side negative). */
const PICK_REST_OFFSET = -0.25;

/** Guitar-space X of the fretting hand for a neck position of 0 (by the nut) .. 1 (by the 12th fret). */
export function fretHandX(spec: GuitarGeometrySpec, neckPosition: number): number {
  return THREE.MathUtils.lerp(
    spec.nutX - FRET_HAND_NUT_MARGIN,
    spec.fret12X + FRET_HAND_BODY_MARGIN,
    THREE.MathUtils.clamp(neckPosition, 0, 1)
  );
}

/**
 * Pick position across the strings (-1 .. +1) for a strum that was triggered with energy 1 and has
 * decayed to `strumEnergy`; `direction` is +1 for a down-stroke and -1 for an up-stroke.
 */
export function strumOffsetFor(strumEnergy: number, direction: number): number {
  const swing = Math.sin((1 - strumEnergy) * Math.PI * 1.45) * strumEnergy * direction;
  return THREE.MathUtils.clamp(PICK_REST_OFFSET + swing, -1, 1);
}

const frame = new GuitarFrame();
const neck: NeckSection = { fretboardZ: 0, stringZ: 0, backZ: 0, halfWidth: 0, stringSpan: 0 };

const handForward = new THREE.Vector3();
const handPalm = new THREE.Vector3();
const handThumbSide = new THREE.Vector3();
const handRotation = new THREE.Quaternion();
const wristTarget = new THREE.Vector3();
const shoulderPos = new THREE.Vector3();
const elbowPos = new THREE.Vector3();
const wristPos = new THREE.Vector3();
const forearmDir = new THREE.Vector3();
const bendFallback = new THREE.Vector3();
const swivelPole = new THREE.Vector3();
const swivelGoal = new THREE.Vector3();
const anchorPoint = new THREE.Vector3();
const knucklePos = new THREE.Vector3();
const knuckleLocal = new THREE.Vector3();
const tipTarget = new THREE.Vector3();
const tipDir = new THREE.Vector3();
const digitPole = new THREE.Vector3();
const offset = new THREE.Vector3();
const pinchPoint = new THREE.Vector3();
const pickDir = new THREE.Vector3();
const pickBasis = new THREE.Matrix4();
const pickSide = new THREE.Vector3();
const pickRotation = new THREE.Quaternion();
const parentRotation = new THREE.Quaternion();
const scaleProbe = new THREE.Vector3();
const segmentPoint = new THREE.Vector3();

function worldScaleOf(bone: THREE.Object3D): number {
  return scaleProbe.setFromMatrixColumn(bone.matrixWorld, 0).length();
}

function fingerLength(arm: ArmRig, finger: number): number {
  const l = arm.fingers[finger].lengths;
  return l[0] + l[1] + l[2];
}

/**
 * Sets the hand's thumb-side direction from its forward and palm directions (all unit, world space).
 * Which way the cross product points depends on whether it is a left or a right hand.
 */
function setThumbSide(arm: ArmRig): void {
  if (arm.side === 'Right') handThumbSide.crossVectors(handForward, handPalm);
  else handThumbSide.crossVectors(handPalm, handForward);
  handThumbSide.normalize();
}

const armLengths = { upper: 0, fore: 0 };

/** Reads the arm as currently posed: segment lengths, shoulder position and present bend direction. */
function measureArm(arm: ArmRig): void {
  arm.upper.getWorldPosition(shoulderPos);
  arm.fore.getWorldPosition(elbowPos);
  arm.hand.getWorldPosition(wristPos);
  armLengths.upper = shoulderPos.distanceTo(elbowPos);
  armLengths.fore = elbowPos.distanceTo(wristPos);
  bendFallback.copy(elbowPos).sub(shoulderPos);
}

/** Predicts elbow and wrist (into `elbowPos`, `wristPos`) for the current `wristTarget` without touching bones. */
function predictArm(elbowPole: THREE.Vector3): void {
  computeTwoBoneJoints(shoulderPos, armLengths.upper, armLengths.fore, wristTarget, elbowPole, bendFallback, elbowPos, wristPos);
}

/**
 * Solves shoulder and elbow so the wrist reaches `wristTarget`, then rolls the forearm and orients the
 * hand so that it points along `handForward` with its palm facing `handPalm`.
 */
function placeHand(arm: ArmRig, elbowPole: THREE.Vector3): void {
  solveTwoBoneArmIK(arm.upper, arm.fore, arm.hand, wristTarget, elbowPole);

  arm.fore.getWorldPosition(elbowPos);
  arm.hand.getWorldPosition(wristPos);
  forearmDir.copy(wristPos).sub(elbowPos).normalize();
  orientBoneAxes(arm.fore, arm.foreAxis, arm.forePalmAxis, forearmDir, handPalm);
  orientBoneAxes(arm.hand, arm.handFingerAxis, arm.handPalmAxis, handForward, handPalm);
}

/**
 * Orients the fretting hand for a palm inclination (radians the hand's forward axis is raised from the
 * guitar's +Z toward +Y) and sets `wristTarget` so the knuckle row lands on `anchorPoint`.
 */
function aimFrettingHand(arm: ArmRig, palmAngle: number, scale: number): void {
  frame.direction(0, Math.sin(palmAngle), Math.cos(palmAngle), handForward);
  frame.direction(0, Math.cos(palmAngle), -Math.sin(palmAngle), handPalm);
  computeAxesRotation(arm.handFingerAxis, arm.handPalmAxis, handForward, handPalm, handRotation);

  const indexKnuckle = arm.fingers[0].joints[0].position;
  const littleKnuckle = arm.fingers[3].joints[0].position;
  offset.copy(indexKnuckle).add(littleKnuckle).multiplyScalar(0.5 * scale).applyQuaternion(handRotation);
  wristTarget.copy(anchorPoint).sub(offset);
}

/**
 * Fretting hand: the palm sits under the neck, the four fingers wrap over the treble edge of the
 * fretboard and press their tips onto the strings of the chord shape, and the thumb pad rests on the
 * back of the neck.
 *
 * @param fretX guitar-space X the knuckles are centred on
 * @param elbowPole world-space direction the elbow should bend toward
 */
export function poseFrettingArm(
  arm: ArmRig,
  guitarMatrixWorld: THREE.Matrix4,
  spec: GuitarGeometrySpec,
  fretX: number,
  shapeIndex: number,
  elbowPole: THREE.Vector3
): void {
  frame.set(guitarMatrixWorld);
  measureNeckSection(spec, fretX, neck);
  measureArm(arm);
  const scale = worldScaleOf(arm.hand);
  const fingerRadius = fingerLength(arm, 1) * FINGER_RADIUS_RATIO * scale;

  // The row of knuckles hangs below the treble edge of the neck, about level with the neck's back.
  frame
    .point(fretX, spec.neckCenterY - neck.halfWidth, neck.fretboardZ, anchorPoint)
    .addScaledVector(frame.y, -KNUCKLE_DROP * scale)
    .addScaledVector(frame.z, -KNUCKLE_SETBACK * scale);

  // First pass with the neutral grip shows where the forearm comes from; the palm then leans part of
  // the way toward it so the wrist is not bent further than the grip needs.
  aimFrettingHand(arm, FRET_PALM_ANGLE, scale);
  predictArm(elbowPole);
  forearmDir.copy(wristPos).sub(elbowPos);
  const forearmAngle = Math.atan2(forearmDir.dot(frame.y), forearmDir.dot(frame.z));
  const palmAngle = THREE.MathUtils.clamp(
    THREE.MathUtils.lerp(FRET_PALM_ANGLE, forearmAngle, WRIST_FOLLOW),
    FRET_PALM_ANGLE_MIN,
    FRET_PALM_ANGLE_MAX
  );
  aimFrettingHand(arm, palmAngle, scale);
  placeHand(arm, elbowPole);

  const shape = CHORD_SHAPES[Math.abs(shapeIndex) % CHORD_SHAPES.length];
  frame.direction(0, -0.35, 1, digitPole);
  for (let f = 0; f < 4; f++) {
    const chain = arm.fingers[f];
    chain.joints[0].getWorldPosition(knucklePos);
    knuckleLocal.copy(knucklePos).applyMatrix4(frame.inverse);

    measureNeckSection(spec, knuckleLocal.x, neck);
    const hover = fingerRadius * FINGERTIP_PAD + (shape.lifted[f] ? LIFTED_FINGER_HEIGHT * scale : 0);
    // A string the finger cannot span without flattening onto the board is approached only as far as it reaches.
    const stretch = (fingerLength(arm, f) * MAX_FINGER_STRETCH * scale) / frame.scale;
    const rise = neck.stringZ + hover / frame.scale - knuckleLocal.z;
    const maxAcross = Math.sqrt(Math.max(0, stretch * stretch - rise * rise));
    const stringY = Math.min(courseY(spec, shape.courses[f], neck.stringSpan), knuckleLocal.y + maxAcross);
    frame.point(knuckleLocal.x, stringY, neck.stringZ, tipTarget).addScaledVector(frame.z, hover);

    // Fingers that reach far across the board lie flatter than ones fretting the near strings.
    const reach = THREE.MathUtils.clamp((stringY - knuckleLocal.y) / FLAT_FINGER_REACH, 0.25, 1.1);
    frame.direction(0, reach, -1, tipDir);
    solveDigitChain(chain, tipTarget, tipDir, digitPole, scale);
  }

  arm.fingers[0].joints[0].getWorldPosition(knucklePos);
  const indexX = knuckleLocal.copy(knucklePos).applyMatrix4(frame.inverse).x;
  measureNeckSection(spec, indexX, neck);
  frame
    .point(indexX + THUMB_AHEAD_OF_INDEX, spec.neckCenterY + neck.halfWidth * THUMB_ACROSS_NECK, neck.backZ, tipTarget)
    .addScaledVector(frame.z, -fingerRadius * 1.1);
  frame.direction(0.3, 1, 0.12, tipDir);
  frame.direction(0, -0.3, -1, digitPole);
  solveDigitChain(arm.thumb, tipTarget, tipDir, digitPole, scale);
}

/**
 * Orients the picking hand along `handForward` (palm as close to the guitar top as that allows) and
 * sets `wristTarget` so the tip of the pinched pick lands on `anchorPoint`.
 */
function aimPickingHand(arm: ArmRig, scale: number): void {
  frame.direction(PICK_HAND_PALM.x, PICK_HAND_PALM.y, PICK_HAND_PALM.z, handPalm);
  handPalm.addScaledVector(handForward, -handPalm.dot(handForward)).normalize();
  setThumbSide(arm);
  computeAxesRotation(arm.handFingerAxis, arm.handPalmAxis, handForward, handPalm, handRotation);

  // The pick points out of the pinch toward the strings, raked slightly toward the fingertips.
  pickDir.copy(handPalm).addScaledVector(handForward, PICK_RAKE).normalize();

  const index = arm.fingers[0];
  const indexProximal = index.lengths[0] * scale;
  offset
    .copy(index.joints[0].position)
    .multiplyScalar(scale)
    .applyQuaternion(handRotation)
    .addScaledVector(handForward, indexProximal * PINCH_FORWARD)
    .addScaledVector(handPalm, indexProximal * PINCH_OUT_OF_PALM)
    .addScaledVector(pickDir, (PICK_CENTRE_FROM_PINCH + PICK_TIP_FROM_CENTRE) * scale);
  wristTarget.copy(anchorPoint).sub(offset);
}

/**
 * Smallest gap between the predicted forearm (`elbowPos` -> `wristPos`, with its measured sleeve
 * radius) and the guitar's top. Height above the top and distance outside the body outline both count
 * as gap, which rounds the body's edge and keeps the measure continuous as the arm crosses it.
 */
function forearmClearance(arm: ArmRig, spec: GuitarGeometrySpec, scale: number): number {
  const tailX = -spec.length / 2;
  let clearance = Infinity;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    segmentPoint.copy(elbowPos).lerp(wristPos, t).applyMatrix4(frame.inverse);
    const outside = Math.max(
      0,
      tailX - segmentPoint.x,
      segmentPoint.x - spec.fretboardEndX,
      segmentPoint.y - spec.upperBoutY,
      -spec.lowerBoutY - segmentPoint.y
    );
    const radius = THREE.MathUtils.lerp(arm.foreRadiusElbow, arm.foreRadiusWrist, t) * scale;
    clearance = Math.min(clearance, (segmentPoint.z - spec.frontZ + outside) * frame.scale - radius);
  }
  return clearance;
}

/**
 * Picking hand: thumb and index pinch a pick whose tip rests on the string plane at the picking
 * position; the other fingers are curled into the palm. The whole arm is solved backwards from the pick
 * tip, so the pick stays on the strings whatever the proportions of the hand, and the elbow is swung
 * forward just far enough for the sleeve to clear the edge of the guitar body.
 *
 * @param strumOffset pick position across the strings, -1 (past the bass string) .. +1 (past the treble string)
 * @param elbowPole world-space direction the elbow should bend toward when nothing is in the way
 * @param pick optional pick object; it is positioned in world space wherever it is parented
 */
export function posePickingArm(
  arm: ArmRig,
  guitarMatrixWorld: THREE.Matrix4,
  spec: GuitarGeometrySpec,
  strumOffset: number,
  elbowPole: THREE.Vector3,
  pick?: THREE.Object3D
): void {
  frame.set(guitarMatrixWorld);
  measureArm(arm);
  const scale = worldScaleOf(arm.hand);
  const index = arm.fingers[0];
  const fingerRadius = fingerLength(arm, 1) * FINGER_RADIUS_RATIO * scale;
  const indexProximal = index.lengths[0] * scale;

  const halfSweep = spec.stringSpanBridge * 0.5 + STRUM_OVERSHOOT;
  const stringZ = THREE.MathUtils.lerp(spec.stringZNut, spec.stringZBridge, (spec.nutX - spec.pickupX) / spec.scaleLength);

  // Neutral hand: along the strings pointing at the neck, dropped toward the treble side.
  frame.direction(PICK_HAND_FORWARD.x, PICK_HAND_FORWARD.y, PICK_HAND_FORWARD.z, handForward);

  // Swing the elbow from its relaxed direction toward the front of the guitar until the sleeve clears
  // the body. This is decided with the pick at rest, so a strum pivots the forearm about a steady
  // elbow, and bisection keeps the result continuous from frame to frame.
  frame.point(spec.pickupX, spec.neckCenterY - PICK_REST_OFFSET * halfSweep, stringZ, anchorPoint);
  aimPickingHand(arm, scale);
  frame.direction(ELBOW_SWING_GOAL.x, ELBOW_SWING_GOAL.y, ELBOW_SWING_GOAL.z, swivelGoal);
  const sleeveMargin = SLEEVE_CLEARANCE * scale;
  swivelPole.copy(elbowPole);
  predictArm(swivelPole);
  if (forearmClearance(arm, spec, scale) < sleeveMargin) {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      swivelPole.copy(elbowPole).lerp(swivelGoal, mid);
      predictArm(swivelPole);
      if (forearmClearance(arm, spec, scale) < sleeveMargin) low = mid;
      else high = mid;
    }
    swivelPole.copy(elbowPole).lerp(swivelGoal, high);
  }

  frame.point(spec.pickupX, spec.neckCenterY - strumOffset * halfSweep, stringZ, anchorPoint);
  aimPickingHand(arm, scale);
  predictArm(swivelPole);

  // Let the hand follow the forearm part of the way so the wrist stays relaxed, then re-aim the pick.
  forearmDir.copy(wristPos).sub(elbowPos);
  forearmDir.addScaledVector(handPalm, -forearmDir.dot(handPalm)).normalize();
  handForward.lerp(forearmDir, WRIST_FOLLOW).normalize();
  aimPickingHand(arm, scale);
  placeHand(arm, swivelPole);

  index.joints[0].getWorldPosition(knucklePos);
  pinchPoint
    .copy(knucklePos)
    .addScaledVector(handForward, indexProximal * PINCH_FORWARD)
    .addScaledVector(handPalm, indexProximal * PINCH_OUT_OF_PALM);

  // Index finger curls back so the side of its last phalanx backs the pick.
  tipTarget.copy(pinchPoint).addScaledVector(handThumbSide, -fingerRadius * 0.7);
  tipDir.copy(handPalm).multiplyScalar(0.8).addScaledVector(handForward, -0.6).normalize();
  solveDigitChain(index, tipTarget, tipDir, handForward, scale);

  // Thumb pad closes on the other face of the pick.
  tipTarget.copy(pinchPoint).addScaledVector(handThumbSide, fingerRadius * 0.9);
  tipDir.copy(handForward).multiplyScalar(0.8).addScaledVector(handPalm, 0.6).addScaledVector(handThumbSide, -0.2).normalize();
  solveDigitChain(arm.thumb, tipTarget, tipDir, handThumbSide, scale);

  // Remaining fingers tuck into the palm, each a little tighter than the last.
  for (let f = 1; f < 4; f++) {
    const tighten = (f - 1) * TUCKED_CURL_STEP;
    curlDigit(arm.fingers[f], handForward, handPalm, TUCKED_CURL[0] + tighten, TUCKED_CURL[1] + tighten, TUCKED_CURL[2] + tighten);
  }

  if (pick?.parent) {
    // Pick mesh: local -Y is the playing tip, local Z the flat face normal.
    pickSide.crossVectors(handThumbSide, pickDir).normalize();
    pickBasis.makeBasis(pickSide, offset.copy(pickDir).negate(), handThumbSide);
    pickRotation.setFromRotationMatrix(pickBasis);
    pick.parent.getWorldQuaternion(parentRotation);
    pick.quaternion.copy(parentRotation.invert().multiply(pickRotation));

    tipTarget.copy(pinchPoint).addScaledVector(pickDir, PICK_CENTRE_FROM_PINCH * scale);
    pick.position.copy(pick.parent.worldToLocal(tipTarget));
  }
}

/** Gap kept between the back of the guitar and the body surface. */
const BODY_CLEARANCE = 0.016;
/** Thigh radius used to keep the lower bout off the legs while walking. */
const THIGH_RADIUS = 0.105;
const BACK_SAMPLE_COLUMNS = 7;
const BACK_SAMPLE_ROWS = 6;

/** How far to the player's right of the hips the picking position hangs, in units of torso length. */
const HANG_RIGHT_OF_HIPS = 0.24;
/** How far below the shoulder the picking position hangs, in arm lengths, so every build plays with a similar elbow bend. */
const HANG_BELOW_SHOULDER = 0.8;
/** Long-scale instruments hang further toward the picking side so the nut stays within reach. */
const LONG_BODY_SHIFT = 0.8;
/** Deep-bodied guitars are worn higher so the picking arm can still reach over them. */
const THIN_BODY_DEPTH = 0.05;
const RAISE_PER_BODY_DEPTH = 1.2;

interface ThighSegment {
  readonly hip: THREE.Object3D;
  readonly knee: THREE.Object3D;
  /** Joint positions in character-root space, refreshed every fit. */
  readonly hipPos: THREE.Vector3;
  readonly kneePos: THREE.Vector3;
}

export interface GuitarHoldState {
  /** Guitar-space X the fretting hand is centred on (see fretHandX). */
  fretX: number;
  chordShapeIndex: number;
  /** Pick position across the strings, -1 .. +1 (bass side to treble side; see strumOffsetFor). */
  strumOffset: number;
}

/**
 * A standing player holding a strapped guitar: hangs the guitar in front of the body with a small
 * positive gap to the measured torso and thighs, and poses both arms onto it.
 *
 * Must be constructed while the model is still in its bind pose (before its AnimationMixer runs).
 */
export class StandingGuitarHold {
  private readonly leftArm: ArmRig | null;
  private readonly rightArm: ArmRig | null;
  private readonly torso: TorsoSurfaceMap;
  private readonly hips: THREE.Object3D | undefined;
  private readonly spine2: THREE.Object3D | undefined;
  private readonly thighs: ThighSegment[] = [];
  private readonly torsoLength: number;
  /** Height of the picking position above the hip bone for a thin-bodied guitar. */
  private readonly hangHeight: number;

  private readonly backSamples: THREE.Vector3[] = [];
  private sampledSpec: GuitarGeometrySpec | null = null;

  private readonly guitarToRoot = new THREE.Matrix4();
  private readonly rootInverse = new THREE.Matrix4();
  private readonly rootRotation = new THREE.Quaternion();
  private readonly spineRotation = new THREE.Quaternion();
  private readonly spineDelta = new THREE.Quaternion();
  private readonly spineDeltaInverse = new THREE.Quaternion();
  private readonly hipsPos = new THREE.Vector3();
  private readonly spinePos = new THREE.Vector3();
  private readonly sample = new THREE.Vector3();
  private readonly surface = new THREE.Vector3();
  private readonly anchorOffset = new THREE.Vector3();
  private readonly pole = new THREE.Vector3();

  constructor(model: THREE.Object3D) {
    this.leftArm = createArmRig(model, 'Left');
    this.rightArm = createArmRig(model, 'Right');
    this.torso = buildTorsoSurfaceMap(model);
    this.hips = model.getObjectByName('Hips');
    this.spine2 = model.getObjectByName('Spine2');
    for (const side of ['Left', 'Right']) {
      const hip = model.getObjectByName(`${side}UpLeg`);
      const knee = model.getObjectByName(`${side}Leg`);
      if (hip && knee) this.thighs.push({ hip, knee, hipPos: new THREE.Vector3(), kneePos: new THREE.Vector3() });
    }

    model.updateMatrixWorld(true);
    this.torsoLength =
      this.hips && this.spine2
        ? this.spine2.getWorldPosition(this.spinePos).distanceTo(this.hips.getWorldPosition(this.hipsPos))
        : 0.35;

    const arm = this.rightArm;
    if (arm && this.hips) {
      const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
      const elbow = arm.fore.getWorldPosition(new THREE.Vector3());
      const armLength = shoulder.distanceTo(elbow) + elbow.distanceTo(arm.hand.getWorldPosition(this.spinePos));
      this.hangHeight = shoulder.y - this.hips.getWorldPosition(this.hipsPos).y - HANG_BELOW_SHOULDER * armLength;
    } else {
      this.hangHeight = 0.2 * this.torsoLength;
    }
  }

  /**
   * Positions `pivot` (a child of `characterRoot`; its rotation and that of `mount` below it are left
   * alone) so the guitar hangs at the hip with its back just clear of the torso and thighs.
   * `mount` is the node whose local space is normalised guitar space.
   */
  public hangGuitar(
    characterRoot: THREE.Object3D,
    pivot: THREE.Object3D,
    mount: THREE.Object3D,
    spec: GuitarGeometrySpec
  ): void {
    if (!this.hips || !this.spine2) return;
    this.rootInverse.copy(characterRoot.matrixWorld).invert();
    this.hips.getWorldPosition(this.hipsPos).applyMatrix4(this.rootInverse);
    this.spine2.getWorldPosition(this.spinePos).applyMatrix4(this.rootInverse);

    const deepBodyRaise = Math.max(0, spec.frontZ - spec.bodyBackZ - THIN_BODY_DEPTH) * RAISE_PER_BODY_DEPTH;
    // Hang the picking position at the right hip; the rest of the guitar follows from the mount rotation.
    const anchorX = spec.pickupX + Math.max(0, spec.length - 1) * LONG_BODY_SHIFT;
    this.anchorOffset.set(anchorX, 0, 0).applyQuaternion(mount.quaternion).applyQuaternion(pivot.quaternion);
    pivot.position.set(
      this.hipsPos.x - HANG_RIGHT_OF_HIPS * this.torsoLength - this.anchorOffset.x,
      this.hipsPos.y + this.hangHeight + deepBodyRaise - this.anchorOffset.y,
      this.hipsPos.z
    );
    pivot.updateMatrixWorld(true);
    pivot.position.z += this.measureForwardShift(characterRoot, mount, spec);
    pivot.updateMatrixWorld(true);
  }

  /** Poses both arms onto the guitar. Call after hangGuitar, once the mount's world matrix is current. */
  public poseArms(
    characterRoot: THREE.Object3D,
    mount: THREE.Object3D,
    spec: GuitarGeometrySpec,
    state: GuitarHoldState,
    pick?: THREE.Object3D
  ): void {
    characterRoot.getWorldQuaternion(this.rootRotation);
    if (this.leftArm) {
      this.pole.copy(FRETTING_ELBOW_POLE).applyQuaternion(this.rootRotation);
      poseFrettingArm(this.leftArm, mount.matrixWorld, spec, state.fretX, state.chordShapeIndex, this.pole);
    }
    if (this.rightArm) {
      this.pole.copy(PICKING_ELBOW_POLE).applyQuaternion(this.rootRotation);
      posePickingArm(this.rightArm, mount.matrixWorld, spec, state.strumOffset, this.pole, pick);
    }
  }

  /** Samples of the guitar's back (guitar space) that must stay in front of the body. */
  private rebuildBackSamples(spec: GuitarGeometrySpec): void {
    this.sampledSpec = spec;
    this.backSamples.length = 0;
    const tailX = -spec.length / 2;
    // The body reaches the neck joint, which is past the fretboard end on acoustics; the strap button
    // on the shoulder or horn marks it.
    const bodyEndX = Math.max(spec.fretboardEndX, spec.upperStrapPin.x) + 0.01;
    for (let iy = 0; iy < BACK_SAMPLE_ROWS; iy++) {
      const y = THREE.MathUtils.lerp(-spec.lowerBoutY, spec.upperBoutY, 0.04 + (0.92 * iy) / (BACK_SAMPLE_ROWS - 1));
      for (let ix = 0; ix < BACK_SAMPLE_COLUMNS; ix++) {
        const x = THREE.MathUtils.lerp(tailX, bodyEndX, 0.03 + (0.97 * ix) / (BACK_SAMPLE_COLUMNS - 1));
        this.backSamples.push(new THREE.Vector3(x, y, spec.bodyBackZ));
      }
    }
    // Neck heel and the back of the neck, which pass close to the chest on deep-bodied guitars.
    this.backSamples.push(
      new THREE.Vector3(spec.fret12X, spec.neckCenterY, spec.neckBackZ12),
      new THREE.Vector3((spec.fret12X + spec.nutX) / 2, spec.neckCenterY, spec.neckBackZ)
    );
  }

  /** How far along the character's forward axis the guitar must move to clear the body by BODY_CLEARANCE. */
  private measureForwardShift(characterRoot: THREE.Object3D, mount: THREE.Object3D, spec: GuitarGeometrySpec): number {
    if (!this.spine2) return 0;
    if (this.sampledSpec !== spec) this.rebuildBackSamples(spec);

    this.guitarToRoot.multiplyMatrices(this.rootInverse, mount.matrixWorld);
    characterRoot.getWorldQuaternion(this.rootRotation);
    this.spine2.getWorldQuaternion(this.spineRotation);
    // Rotation of the upper spine away from the pose the torso map was measured in.
    this.spineDelta.copy(this.rootRotation).invert().multiply(this.spineRotation);
    this.spineDeltaInverse.copy(this.torso.restSp2Quat).invert();
    this.spineDelta.multiply(this.spineDeltaInverse);
    this.spineDeltaInverse.copy(this.spineDelta).invert();

    for (const thigh of this.thighs) {
      thigh.hip.getWorldPosition(thigh.hipPos).applyMatrix4(this.rootInverse);
      thigh.knee.getWorldPosition(thigh.kneePos).applyMatrix4(this.rootInverse);
    }

    let shift = -Infinity;
    for (const backSample of this.backSamples) {
      this.sample.copy(backSample).applyMatrix4(this.guitarToRoot);

      this.surface.copy(this.sample).sub(this.spinePos).applyQuaternion(this.spineDeltaInverse);
      const frontZ = sampleFrontZ(this.torso, this.surface.x, this.surface.y);
      if (frontZ > -900) {
        this.surface.z = frontZ;
        this.surface.applyQuaternion(this.spineDelta).add(this.spinePos);
        shift = Math.max(shift, this.surface.z - this.sample.z);
      }

      for (const { hipPos, kneePos } of this.thighs) {
        if (this.sample.y > hipPos.y) continue;
        const along = (hipPos.y - this.sample.y) / Math.max(1e-3, hipPos.y - kneePos.y);
        if (along > 1) continue;
        const axisX = THREE.MathUtils.lerp(hipPos.x, kneePos.x, along);
        const axisZ = THREE.MathUtils.lerp(hipPos.z, kneePos.z, along);
        const dx = this.sample.x - axisX;
        if (Math.abs(dx) >= THIGH_RADIUS) continue;
        shift = Math.max(shift, axisZ + Math.sqrt(THIGH_RADIUS * THIGH_RADIUS - dx * dx) - this.sample.z);
      }
    }
    return shift === -Infinity ? 0 : shift + BODY_CLEARANCE;
  }
}
