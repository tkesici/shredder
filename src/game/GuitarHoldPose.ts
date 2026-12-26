import * as THREE from 'three';
import {
  computeAxesRotation,
  computeTwoBoneJoints,
  createArmRig,
  curlDigit,
  orientBoneAxes,
  SOFT_REACH_START,
  solveDigitChain,
  solveTwoBoneArmIK,
  type ArmRig,
} from '../engine/HumanIK';
import type { Fingering } from '../theory/fingering';
import type { GuitarGeometrySpec } from './AssetLoader';
import { fretboardZ, fretWireX } from './FretboardGeometry';
import { FrettingHand, type FrettingStance } from './FrettingHand';
import { buildTorsoSurfaceMap, sampleFrontZ, type TorsoSurfaceMap } from './GuitarStrap';

/**
 * How a player holds a guitar: where a strapped instrument hangs on a standing body, and how the
 * picking arm, hand and fingers are solved onto it (the fretting hand has its own module).
 * Everything is derived from the measured guitar spec and the measured rig, so it works for any
 * guitar on any character.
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

/** Finger thickness as a fraction of its bone length; rigs with bigger hands have thicker fingers. */
const FINGER_RADIUS_RATIO = 0.088;
/** Distance from the pick mesh's centre to its playing tip (see createGuitarPickMesh). */
const PICK_TIP_FROM_CENTRE = 0.0135;

/** A plectrum: local -Y is its playing tip, local Z the normal of its flat faces. */
export function createGuitarPickMesh(): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.015);
  shape.bezierCurveTo(0.012, -0.003, 0.011, 0.011, 0, 0.012);
  shape.bezierCurveTo(-0.011, 0.011, -0.012, -0.003, 0, -0.015);

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0012, bevelEnabled: false });
  geo.center();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xb45309,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.85,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'GuitarPick';
  return mesh;
}

/** How far the hand turns from its neutral direction toward the forearm, so the wrist is not over-bent. */
const WRIST_FOLLOW = 0.5;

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

/**
 * Elbow bend directions of a standing player with a strapped guitar, in character space (+X is
 * the player's left, +Z forward).
 */
export const FRETTING_ELBOW_POLE = new THREE.Vector3(0.5, -0.8, -0.35);
const PICKING_ELBOW_POLE = new THREE.Vector3(-0.75, 0.2, -0.6);

/**
 * Where the pick is taken to be when the elbow's place is decided, as a share of the way from the
 * middle of the strings to the outer bass string: a stroke then pivots the forearm about a steady elbow.
 */
const ELBOW_SETTLED_AT_STRINGS_SHARE = 0.25;
/** Radians the hand turns at the wrist, toward the side the pick is on, per metre the pick is from the middle of the strings. */
const WRIST_TURN_PER_METRE = 5;
/**
 * Share of the stretched picking arm within which its wrist is kept wherever the hand can see to
 * it: just short of SOFT_REACH_START, up to which a limb is not noticeably straight. Where the
 * pick is further from the shoulder than that leaves room for, the hand falls into line with the
 * arm (see posePickingArm).
 */
const PICKING_REACH_SHARE = SOFT_REACH_START - 0.005;
/**
 * Share of the stretched picking arm up to which it follows a wrist exactly where even a hand in
 * line with it is further off than PICKING_REACH_SHARE (a small body in the stride that pushes a
 * long guitar furthest forward): the pick stays on its string, and the arm straightens for that
 * moment further than limbs usually do.
 */
const PICKING_FOLLOW_SHARE = 0.99;
/** Halvings in the search for how far the hand has to fall into line with a stretched arm. */
const IN_LINE_HALVINGS = 7;

const frame = new GuitarFrame();

const handForward = new THREE.Vector3();
const relaxedForward = new THREE.Vector3();
const inLineForward = new THREE.Vector3();
const handPalm = new THREE.Vector3();
const handThumbSide = new THREE.Vector3();
const handRotation = new THREE.Quaternion();
const wristTarget = new THREE.Vector3();
const shoulderPos = new THREE.Vector3();
const elbowPos = new THREE.Vector3();
const wristPos = new THREE.Vector3();
const stoodAt = new THREE.Vector3();
const stoodFacing = new THREE.Quaternion();
const forearmDir = new THREE.Vector3();
const bendFallback = new THREE.Vector3();
const swivelPole = new THREE.Vector3();
const swivelGoal = new THREE.Vector3();
const anchorPoint = new THREE.Vector3();
const knucklePos = new THREE.Vector3();
const tipTarget = new THREE.Vector3();
const tipDir = new THREE.Vector3();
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
  computeTwoBoneJoints(shoulderPos, armLengths.upper, armLengths.fore, wristTarget, elbowPole, bendFallback, elbowPos, wristPos, PICKING_FOLLOW_SHARE);
}

/**
 * Solves shoulder and elbow so the wrist reaches `wristTarget`, then rolls the forearm and orients the
 * hand so that it points along `handForward` with its palm facing `handPalm`.
 */
function placeHand(arm: ArmRig, elbowPole: THREE.Vector3): void {
  solveTwoBoneArmIK(arm.upper, arm.fore, arm.hand, wristTarget, elbowPole, PICKING_FOLLOW_SHARE);

  arm.fore.getWorldPosition(elbowPos);
  arm.hand.getWorldPosition(wristPos);
  forearmDir.copy(wristPos).sub(elbowPos).normalize();
  orientBoneAxes(arm.fore, arm.foreAxis, arm.forePalmAxis, forearmDir, handPalm);
  orientBoneAxes(arm.hand, arm.handFingerAxis, arm.handPalmAxis, handForward, handPalm);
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
 * @param pickAcross guitar-space Y of the pick's tip relative to the neck's centre line (bass side positive)
 * @param pickLift metres the pick's tip is above the plane of the strings
 * @param elbowPole world-space direction the elbow should bend toward when nothing is in the way
 * @param pick optional pick object; it is positioned in world space wherever it is parented
 */
export function posePickingArm(
  arm: ArmRig,
  guitarMatrixWorld: THREE.Matrix4,
  spec: GuitarGeometrySpec,
  pickAcross: number,
  pickLift: number,
  elbowPole: THREE.Vector3,
  pick?: THREE.Object3D
): void {
  frame.set(guitarMatrixWorld);
  measureArm(arm);
  const scale = worldScaleOf(arm.hand);
  const index = arm.fingers[0];
  const fingerRadius = fingerLength(arm, 1) * FINGER_RADIUS_RATIO * scale;
  const indexProximal = index.lengths[0] * scale;

  const stringZ = spec.stringZ;

  // Neutral hand: along the strings pointing at the neck, dropped toward the treble side.
  frame.direction(PICK_HAND_FORWARD.x, PICK_HAND_FORWARD.y, PICK_HAND_FORWARD.z, handForward);

  // Swing the elbow from its relaxed direction toward the front of the guitar until the sleeve clears
  // the body. This is decided with the pick at one place over the strings, so a strum pivots the
  // forearm about a steady elbow, and bisection keeps the result continuous from frame to frame.
  frame.point(spec.pickupX, spec.neckCenterY + ELBOW_SETTLED_AT_STRINGS_SHARE * spec.stringSpanBridge * 0.5, stringZ, anchorPoint);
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

  frame.point(spec.pickupX, spec.neckCenterY + pickAcross, stringZ + pickLift, anchorPoint);
  aimPickingHand(arm, scale);
  predictArm(swivelPole);

  // Let the hand follow the forearm part of the way so the wrist stays relaxed, and turn at the
  // wrist with the stroke: a strum is made by the wrist as much as by the forearm. Then re-aim the pick.
  forearmDir.copy(wristPos).sub(elbowPos);
  forearmDir.addScaledVector(handPalm, -forearmDir.dot(handPalm)).normalize();
  handForward.lerp(forearmDir, WRIST_FOLLOW).normalize();
  handForward.applyAxisAngle(handPalm, -pickAcross * WRIST_TURN_PER_METRE);
  aimPickingHand(arm, scale);

  // A hand held like that has its wrist well to the side of the line from the shoulder to the
  // pick. Where the guitar is too far off for it (a stride pushes it forward, a stroke ends on the
  // far string), the hand falls into line with the arm just far enough for the wrist to stay within
  // the arm's reach: the pick stays on the strings and the wrist straightens, as a stretched arm's does.
  const reach = (armLengths.upper + armLengths.fore) * PICKING_REACH_SHARE;
  if (wristTarget.distanceToSquared(shoulderPos) > reach * reach) {
    relaxedForward.copy(handForward);
    inLineForward.copy(anchorPoint).sub(shoulderPos).normalize();
    let low = 0;
    let high = 1;
    for (let i = 0; i < IN_LINE_HALVINGS; i++) {
      const mid = (low + high) / 2;
      handForward.copy(relaxedForward).lerp(inLineForward, mid).normalize();
      aimPickingHand(arm, scale);
      if (wristTarget.distanceToSquared(shoulderPos) > reach * reach) low = mid;
      else high = mid;
    }
    handForward.copy(relaxedForward).lerp(inLineForward, high).normalize();
    aimPickingHand(arm, scale);
  }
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
/** Thigh radius used to keep the lower bout off the legs while walking and running. */
const THIGH_RADIUS = 0.105;
const BACK_SAMPLE_COLUMNS = 7;
const BACK_SAMPLE_ROWS = 6;

/** How far to the player's right of the hips the picking position hangs, in units of torso length. */
const HANG_RIGHT_OF_HIPS = 0.24;
/** How far below the shoulder the picking position hangs, in arm lengths, so every build plays with a similar elbow bend. */
const HANG_BELOW_SHOULDER = 0.8;
/** Long-scale instruments hang further toward the picking side so the nut stays within reach. */
const LONG_BODY_SHIFT = 0.8;
/** Body depth up to which a guitar counts as thin: the deeper ones are worn higher (see GuitarWear.raisePerBodyDepth). */
const THIN_BODY_DEPTH = 0.05;
/** How much higher a strapped guitar is worn per metre its body is deeper than a thin one, so the picking arm can still reach over it. */
export const STRAPPED_RAISE_PER_BODY_DEPTH = 1.2;

/** Moments of each of a body's animation clips, evenly spread over it, at which its shoulder's place over the neck is measured. */
const STANCE_MOMENTS_PER_CLIP = 12;

/** One animated property of one bone, as a clip's track has it. */
interface PosedProperty {
  readonly node: THREE.Object3D;
  readonly property: 'position' | 'quaternion' | 'scale';
  readonly times: ArrayLike<number>;
  readonly values: ArrayLike<number>;
}

const keyBefore = new THREE.Quaternion();
const keyAfter = new THREE.Quaternion();

/**
 * Puts a rig into the pose one of its animation clips has at a given moment, and back into the
 * pose it was in: for measuring, in the middle of a frame and without a mixer, what the body does
 * in the course of a clip.
 */
class ClipPoser {
  private readonly clips: PosedProperty[][] = [];
  private readonly durations: number[] = [];
  private readonly nodes: THREE.Object3D[] = [];
  /** Position, quaternion and scale of every node the clips move, as `hold` found them. */
  private readonly held: Float64Array;

  constructor(model: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    const seen = new Set<THREE.Object3D>();
    for (const clip of clips) {
      const properties: PosedProperty[] = [];
      for (const track of clip.tracks) {
        const path = THREE.PropertyBinding.parseTrackName(track.name);
        const node: THREE.Object3D | undefined = THREE.PropertyBinding.findNode(model, path.nodeName);
        const property = path.propertyName;
        if (!node?.isObject3D || track.times.length === 0) continue;
        if (property !== 'position' && property !== 'quaternion' && property !== 'scale') continue;
        properties.push({ node, property, times: track.times, values: track.values });
        if (!seen.has(node)) {
          seen.add(node);
          this.nodes.push(node);
        }
      }
      this.clips.push(properties);
      this.durations.push(clip.duration);
    }
    this.held = new Float64Array(this.nodes.length * 10);
  }

  public get clipCount(): number {
    return this.clips.length;
  }

  /** Remembers the rig as it is. */
  public hold(): void {
    this.nodes.forEach((node, i) => {
      node.position.toArray(this.held, i * 10);
      node.quaternion.toArray(this.held, i * 10 + 3);
      node.scale.toArray(this.held, i * 10 + 7);
    });
  }

  /** Puts the rig back as `hold` found it. */
  public release(): void {
    this.nodes.forEach((node, i) => {
      node.position.fromArray(this.held, i * 10);
      node.quaternion.fromArray(this.held, i * 10 + 3);
      node.scale.fromArray(this.held, i * 10 + 7);
    });
  }

  /** Poses the rig as clip `clip` has it the share `phase` (0 .. 1) of the way through. */
  public pose(clip: number, phase: number): void {
    const time = this.durations[clip] * phase;
    for (const { node, property, times, values } of this.clips[clip]) {
      let before = 0;
      let after = times.length - 1;
      while (after - before > 1) {
        const middle = (before + after) >> 1;
        if (times[middle] <= time) before = middle;
        else after = middle;
      }
      const span = times[after] - times[before];
      const share = span > 0 ? THREE.MathUtils.clamp((time - times[before]) / span, 0, 1) : 0;
      if (property === 'quaternion') {
        node.quaternion.slerpQuaternions(keyBefore.fromArray(values, before * 4), keyAfter.fromArray(values, after * 4), share);
      } else {
        const a = before * 3;
        const b = after * 3;
        node[property].set(
          values[a] + (values[b] - values[a]) * share,
          values[a + 1] + (values[b + 1] - values[a + 1]) * share,
          values[a + 2] + (values[b + 2] - values[a + 2]) * share
        );
      }
    }
  }
}

const thighAxis = new THREE.Vector3();

/**
 * Z of the front of a thigh on the line along Z through (x, y), or null where that line misses the
 * thigh: a round limb of THIGH_RADIUS from the hip joint to the knee joint, rounded off at the knee.
 * A raised thigh leans forward, and its front is then further out than its axis by more than its radius.
 */
function thighFrontZ(x: number, y: number, hip: THREE.Vector3, knee: THREE.Vector3): number | null {
  const length = thighAxis.subVectors(knee, hip).length();
  if (length < 1e-3) return null;
  thighAxis.divideScalar(length);
  const fromHipX = x - hip.x;
  const fromHipY = y - hip.y;
  // Points (x, y, hip.z + depth) at THIGH_RADIUS from the thigh's axis: a quadratic in depth.
  const alongFlat = fromHipX * thighAxis.x + fromHipY * thighAxis.y;
  const a = 1 - thighAxis.z * thighAxis.z;
  const b = -2 * alongFlat * thighAxis.z;
  const c = fromHipX * fromHipX + fromHipY * fromHipY - alongFlat * alongFlat - THIGH_RADIUS * THIGH_RADIUS;
  const discriminant = b * b - 4 * a * c;
  if (a > 1e-4 && discriminant >= 0) {
    const depth = (-b + Math.sqrt(discriminant)) / (2 * a);
    const along = alongFlat + depth * thighAxis.z;
    if (along >= 0 && along <= length) return hip.z + depth;
    if (along < 0) return null;
  }
  const fromKneeX = x - knee.x;
  const fromKneeY = y - knee.y;
  const inKnee = THIGH_RADIUS * THIGH_RADIUS - fromKneeX * fromKneeX - fromKneeY * fromKneeY;
  return inKnee > 0 ? knee.z + Math.sqrt(inKnee) : null;
}

/**
 * A way of wearing the guitar. Each object stands for one way, and what is measured for it is
 * kept under it.
 */
export interface GuitarWear {
  /** Attitude of normalised guitar space in the wearer's own space. */
  readonly attitude: THREE.Quaternion;
  /** Metres the guitar is held above where its strap leaves it hanging. */
  readonly lift: number;
  /** Metres it is worn higher per metre its body is deeper than a thin one. */
  readonly raisePerBodyDepth: number;
  /** Direction the fretting arm's elbow bends toward, in the wearer's own space. */
  readonly frettingElbow: THREE.Vector3;
  /** A way of wearing whose grips the fretting hand takes where it finds none for this one (see FrettingStance.gripsFrom). */
  readonly gripsFrom: GuitarWear | null;
}

/** Where a way of wearing puts the guitar and the fretting elbow. */
export type GuitarPlace = Omit<GuitarWear, 'gripsFrom'>;

/** A way of wearing that can be set: for the moments between two ways. */
interface WearBetween {
  attitude: THREE.Quaternion;
  lift: number;
  raisePerBodyDepth: number;
  frettingElbow: THREE.Vector3;
}

const NO_TURN = new THREE.Quaternion();
const UNIT_SCALE = new THREE.Vector3(1, 1, 1);

interface ThighSegment {
  readonly hip: THREE.Object3D;
  readonly knee: THREE.Object3D;
  /** Joint positions in character-root space, refreshed every fit. */
  readonly hipPos: THREE.Vector3;
  readonly kneePos: THREE.Vector3;
}

export interface GuitarHoldState {
  /** What the fretting hand holds; null lets it idle with its index finger over `restFret`. */
  fingering: Fingering | null;
  restFret: number;
  /** Guitar-space Y of the pick's tip relative to the neck's centre line (bass side positive), and metres it is above the strings' plane. */
  pickAcross: number;
  pickLift: number;
}

/**
 * A standing player holding a strapped guitar: hangs the guitar in front of the body with a small
 * positive gap to the measured torso and thighs, and poses both arms onto it.
 *
 * Must be constructed while the model is still in its bind pose (before its AnimationMixer runs).
 */
export class StandingGuitarHold {
  private readonly frettingHand: FrettingHand | null;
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

  private readonly model: THREE.Object3D;
  private readonly leftArm: ArmRig | null;
  private readonly poser: ClipPoser;
  /** What frettingStance has measured, per guitar and way of wearing it. */
  private readonly stances = new Map<GuitarGeometrySpec, Map<GuitarWear, FrettingStance>>();

  private readonly guitarToRoot = new THREE.Matrix4();
  private readonly guitarRotation = new THREE.Quaternion();
  private readonly hangPosition = new THREE.Vector3();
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
  private readonly between: WearBetween = { attitude: new THREE.Quaternion(), lift: 0, raisePerBodyDepth: 0, frettingElbow: new THREE.Vector3() };
  /** Direction the fretting elbow bends toward for the way the guitar was last hung, in the character root's space. */
  private readonly frettingElbow = new THREE.Vector3().copy(FRETTING_ELBOW_POLE);

  /**
   * `clips` are the animations the body will play, the one it rests in first: the fretting hand's
   * reach is measured over them (see frettingStance). `yieldsToPlayer`: see FrettingHand.
   */
  constructor(model: THREE.Object3D, clips: readonly THREE.AnimationClip[], yieldsToPlayer = false) {
    this.model = model;
    this.poser = new ClipPoser(model, clips);
    const leftArm = createArmRig(model, 'Left');
    this.leftArm = leftArm;
    this.frettingHand = leftArm ? new FrettingHand(model, leftArm, yieldsToPlayer) : null;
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
   * Turns `mount` (the node whose local space is normalised guitar space) as `wear` has the guitar
   * and positions `pivot` (its parent, a child of `characterRoot`; its own rotation is left alone)
   * so that the guitar hangs at the hip with its back just clear of the torso and thighs.
   * `toward` and `share` (0 .. 1) put it that share of the way to another way of wearing it.
   */
  public hangGuitar(
    characterRoot: THREE.Object3D,
    pivot: THREE.Object3D,
    mount: THREE.Object3D,
    spec: GuitarGeometrySpec,
    wear: GuitarWear,
    toward: GuitarWear = wear,
    share = 0
  ): void {
    if (!this.hips || !this.spine2) return;
    let worn: GuitarPlace = share >= 1 ? toward : wear;
    if (share > 0 && share < 1 && toward !== wear) {
      const between = this.between;
      between.attitude.slerpQuaternions(wear.attitude, toward.attitude, share);
      between.lift = wear.lift + (toward.lift - wear.lift) * share;
      between.raisePerBodyDepth = wear.raisePerBodyDepth + (toward.raisePerBodyDepth - wear.raisePerBodyDepth) * share;
      between.frettingElbow.lerpVectors(wear.frettingElbow, toward.frettingElbow, share);
      worn = between;
    }
    this.frettingElbow.copy(worn.frettingElbow);
    mount.quaternion.copy(worn.attitude);
    this.readBody(characterRoot, this.hips, this.spine2);
    this.solveHang(spec, pivot.quaternion, worn, pivot.position);
    pivot.updateMatrixWorld(true);
  }

  /** Reads where the body is, in the character root's space: what the guitar hangs from and has to keep clear of. */
  private readBody(characterRoot: THREE.Object3D, hips: THREE.Object3D, spine2: THREE.Object3D): void {
    this.rootInverse.copy(characterRoot.matrixWorld).invert();
    hips.getWorldPosition(this.hipsPos).applyMatrix4(this.rootInverse);
    spine2.getWorldPosition(this.spinePos).applyMatrix4(this.rootInverse);

    characterRoot.getWorldQuaternion(this.rootRotation);
    spine2.getWorldQuaternion(this.spineRotation);
    // Rotation of the upper spine away from the pose the torso map was measured in.
    this.spineDelta.copy(this.rootRotation).invert().multiply(this.spineRotation);
    this.spineDeltaInverse.copy(this.torso.restSp2Quat).invert();
    this.spineDelta.multiply(this.spineDeltaInverse);
    this.spineDeltaInverse.copy(this.spineDelta).invert();

    for (const thigh of this.thighs) {
      thigh.hip.getWorldPosition(thigh.hipPos).applyMatrix4(this.rootInverse);
      thigh.knee.getWorldPosition(thigh.kneePos).applyMatrix4(this.rootInverse);
    }
  }

  /**
   * Where the guitar's pivot goes (character-root space, into `out`) for the body as readBody
   * found it, with the pivot turned as given and the guitar worn as `wear` has it.
   */
  private solveHang(spec: GuitarGeometrySpec, pivotRotation: THREE.Quaternion, wear: GuitarPlace, out: THREE.Vector3): void {
    const deepBodyRaise = Math.max(0, spec.frontZ - spec.bodyBackZ - THIN_BODY_DEPTH) * wear.raisePerBodyDepth;
    // Hang the picking position at the right hip; the rest of the guitar follows from its attitude.
    const anchorX = spec.pickupX + Math.max(0, spec.length - 1) * LONG_BODY_SHIFT;
    this.guitarRotation.copy(pivotRotation).multiply(wear.attitude);
    this.anchorOffset.set(anchorX, 0, 0).applyQuaternion(this.guitarRotation);
    out.set(
      this.hipsPos.x - HANG_RIGHT_OF_HIPS * this.torsoLength - this.anchorOffset.x,
      this.hipsPos.y + this.hangHeight + deepBodyRaise + wear.lift - this.anchorOffset.y,
      this.hipsPos.z
    );
    out.z += this.measureForwardShift(spec, out);
  }

  /**
   * Runs `measure` with the rig as it stands at the start of the animation it rests in, whatever
   * it is doing now, and puts it back as it was: what is measured then does not depend on the moment.
   */
  public atRest<T>(measure: () => T): T {
    this.poser.hold();
    if (this.poser.clipCount > 0) this.poser.pose(0, 0);
    this.model.updateMatrixWorld(true);
    const result = measure();
    this.poser.release();
    this.model.updateMatrixWorld(true);
    return result;
  }

  /**
   * How openly eyes at `eye` (character-root space) see the fretboard at `fret` with the guitar
   * worn as `wear` on the body as it stands: the angle in radians between their line of sight and
   * the fretboard's plane. Zero is edge-on; negative, the eyes are behind the fretboard.
   */
  public fretboardSight(characterRoot: THREE.Object3D, spec: GuitarGeometrySpec, wear: GuitarPlace, eye: THREE.Vector3, fret: number): number {
    if (!this.hips || !this.spine2) return 0;
    this.readBody(characterRoot, this.hips, this.spine2);
    this.solveHang(spec, NO_TURN, wear, this.hangPosition);
    const x = fretWireX(spec, fret);
    const toEye = this.sample.set(x, spec.neckCenterY, fretboardZ(spec, x, spec.neckCenterY)).applyQuaternion(wear.attitude).add(this.hangPosition);
    toEye.subVectors(eye, toEye).normalize();
    const faces = this.surface.set(0, 0, 1).applyQuaternion(wear.attitude);
    return Math.asin(THREE.MathUtils.clamp(faces.dot(toEye), -1, 1));
  }

  /**
   * Where the point (x, y, z) of guitar `spec` is, in the character root's space (into `out`), with
   * the guitar worn as `wear` on the body as it stands.
   */
  public pointOnBody(
    characterRoot: THREE.Object3D,
    spec: GuitarGeometrySpec,
    wear: GuitarPlace,
    x: number,
    y: number,
    z: number,
    out: THREE.Vector3
  ): THREE.Vector3 {
    out.set(x, y, z);
    if (!this.hips || !this.spine2) return out;
    this.readBody(characterRoot, this.hips, this.spine2);
    this.solveHang(spec, NO_TURN, wear, this.hangPosition);
    return out.applyQuaternion(wear.attitude).add(this.hangPosition);
  }

  /** Announces fingerings the player is likely to hold on the guitar in use, in the groups they are used in (see FrettingHand.prepare). */
  public prepareFingerings(groups: readonly (readonly Fingering[])[]): void {
    this.frettingHand?.prepare(groups);
  }

  /**
   * Lets the fretting hand use a spare moment on what it was announced for a way of wearing the
   * guitar it is not posed in now (see FrettingHand.prepareAhead). `characterRoot`'s world matrix
   * must be current.
   */
  public prepareFrettingStance(characterRoot: THREE.Object3D, spec: GuitarGeometrySpec, wear: GuitarWear, restFret: number): void {
    if (!this.frettingHand) return;
    const stance = this.frettingStance(characterRoot, spec, wear);
    if (stance) this.frettingHand.prepareAhead(stance, restFret);
  }

  /** See FrettingHand.settle. */
  public settleFrettingHand(): void {
    this.frettingHand?.settle();
  }

  /**
   * Where the fretting arm starts from for a guitar worn one way: the shoulder over the neck with
   * the body at rest, and where the body's animations take it from there. Measured on first use,
   * by putting the rig through moments of its clips and hanging the guitar on each, and kept.
   * `characterRoot`'s world matrix must be current. Null for a rig without a fretting arm.
   */
  public frettingStance(characterRoot: THREE.Object3D, spec: GuitarGeometrySpec, wear: GuitarWear): FrettingStance | null {
    const arm = this.leftArm;
    if (!arm || !this.hips || !this.spine2) return null;
    let worn = this.stances.get(spec);
    if (!worn) {
      worn = new Map();
      this.stances.set(spec, worn);
    }
    let stance = worn.get(wear);
    if (stance) return stance;

    // The search for a grip is sensitive to the last digits of what it starts from: a stance
    // measured where the body happens to stand on the stage, or with the arm as the last frame
    // left it, would give the same chord another grip from one session to the next. Everything is
    // therefore measured with the body at the origin of its own space, in moments of its clips.
    const shoulders: THREE.Vector3[] = [];
    const poser = this.poser;
    stoodAt.copy(characterRoot.position);
    stoodFacing.copy(characterRoot.quaternion);
    characterRoot.position.set(0, 0, 0);
    characterRoot.quaternion.identity();
    characterRoot.updateMatrixWorld(true);
    poser.hold();
    for (let clip = 0; clip < poser.clipCount; clip++) {
      for (let moment = 0; moment < STANCE_MOMENTS_PER_CLIP; moment++) {
        poser.pose(clip, moment / STANCE_MOMENTS_PER_CLIP);
        this.model.updateMatrixWorld(true);
        shoulders.push(this.shoulderOverGuitar(characterRoot, arm, spec, wear, this.hips, this.spine2));
      }
    }
    if (poser.clipCount > 0) {
      poser.pose(0, 0);
      this.model.updateMatrixWorld(true);
    }
    // A rig without clips stands as it is.
    if (shoulders.length === 0) shoulders.push(this.shoulderOverGuitar(characterRoot, arm, spec, wear, this.hips, this.spine2));
    // Bone lengths are the same in any pose; the guitar is as large as the character root makes it.
    const rootScale = worldScaleOf(characterRoot);
    arm.upper.getWorldPosition(shoulderPos);
    arm.fore.getWorldPosition(elbowPos);
    arm.hand.getWorldPosition(wristPos);
    const upperArmLength = shoulderPos.distanceTo(elbowPos) / rootScale;
    const forearmLength = elbowPos.distanceTo(wristPos) / rootScale;
    const handUnit = worldScaleOf(arm.hand) / rootScale;
    poser.release();
    characterRoot.position.copy(stoodAt);
    characterRoot.quaternion.copy(stoodFacing);
    characterRoot.updateMatrixWorld(true);

    stance = {
      spec,
      shoulder: shoulders[0],
      sway: shoulders.slice(1),
      pole: wear.frettingElbow.clone().applyQuaternion(this.guitarRotation.copy(wear.attitude).invert()).normalize(),
      upperArmLength,
      forearmLength,
      handUnit,
      gripsFrom: wear.gripsFrom ? this.frettingStance(characterRoot, spec, wear.gripsFrom) : null,
    };
    worn.set(wear, stance);
    return stance;
  }

  /** The fretting shoulder in the space of the guitar as it hangs on the body in the pose the rig is in now. */
  private shoulderOverGuitar(
    characterRoot: THREE.Object3D,
    arm: ArmRig,
    spec: GuitarGeometrySpec,
    wear: GuitarWear,
    hips: THREE.Object3D,
    spine2: THREE.Object3D
  ): THREE.Vector3 {
    this.readBody(characterRoot, hips, spine2);
    this.solveHang(spec, NO_TURN, wear, this.hangPosition);
    this.guitarToRoot.compose(this.hangPosition, wear.attitude, UNIT_SCALE).invert();
    return arm.upper.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.rootInverse).applyMatrix4(this.guitarToRoot);
  }

  /**
   * Poses both arms onto the guitar. Call after hangGuitar, once the mount's world matrix is current.
   * `stance` is what frettingStance returned for the guitar and the way it is worn; `dt` drives the
   * fretting hand's moves between fingerings.
   */
  public poseArms(
    characterRoot: THREE.Object3D,
    mount: THREE.Object3D,
    spec: GuitarGeometrySpec,
    stance: FrettingStance | null,
    state: GuitarHoldState,
    dt: number,
    pick?: THREE.Object3D
  ): void {
    characterRoot.getWorldQuaternion(this.rootRotation);
    if (this.frettingHand && stance) {
      this.pole.copy(this.frettingElbow).applyQuaternion(this.rootRotation);
      this.frettingHand.update(mount.matrixWorld, stance, state.fingering, state.restFret, this.pole, dt);
    }
    if (this.rightArm) {
      this.pole.copy(PICKING_ELBOW_POLE).applyQuaternion(this.rootRotation);
      posePickingArm(this.rightArm, mount.matrixWorld, spec, state.pickAcross, state.pickLift, this.pole, pick);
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

  /**
   * How far along the character's forward axis the guitar must move from `pivotPosition`, turned
   * as `guitarRotation` has it, to clear the body readBody found by BODY_CLEARANCE.
   */
  private measureForwardShift(spec: GuitarGeometrySpec, pivotPosition: THREE.Vector3): number {
    if (this.sampledSpec !== spec) this.rebuildBackSamples(spec);
    this.guitarToRoot.compose(pivotPosition, this.guitarRotation, UNIT_SCALE);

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
        const front = thighFrontZ(this.sample.x, this.sample.y, hipPos, kneePos);
        if (front !== null) shift = Math.max(shift, front - this.sample.z);
      }
    }
    return shift === -Infinity ? 0 : shift + BODY_CLEARANCE;
  }
}
