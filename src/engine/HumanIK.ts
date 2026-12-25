import * as THREE from 'three';

const tmpP0 = new THREE.Vector3();
const tmpP1 = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpBend = new THREE.Vector3();
const tmpElbow = new THREE.Vector3();
const tmpAim = new THREE.Vector3();
const tmpCurDir = new THREE.Vector3();
const tmpQDelta = new THREE.Quaternion();
const tmpWQ = new THREE.Quaternion();
const tmpPWQ = new THREE.Quaternion();

/**
 * Aligns a single bone segment (bone -> childBone) with a desired world-space direction.
 */
export function aimBoneWorldDirection(
  bone: THREE.Object3D | undefined,
  childBone: THREE.Object3D | undefined,
  desiredWorldDir: THREE.Vector3,
  blendWeight = 1.0
): void {
  if (!bone || !childBone || !bone.parent) return;

  bone.updateMatrixWorld(true);
  bone.getWorldPosition(tmpP0);
  childBone.getWorldPosition(tmpP1);
  tmpCurDir.copy(tmpP1).sub(tmpP0).normalize();
  tmpDir.copy(desiredWorldDir).normalize();

  if (tmpCurDir.lengthSq() < 1e-6 || tmpDir.lengthSq() < 1e-6) return;

  tmpQDelta.setFromUnitVectors(tmpCurDir, tmpDir);
  bone.getWorldQuaternion(tmpWQ);
  const desiredWorldQ = tmpQDelta.multiply(tmpWQ);

  bone.parent.getWorldQuaternion(tmpPWQ);
  const desiredLocalQ = tmpPWQ.invert().multiply(desiredWorldQ);

  if (blendWeight >= 0.99) {
    bone.quaternion.copy(desiredLocalQ);
  } else {
    bone.quaternion.slerp(desiredLocalQ, blendWeight);
  }
  bone.updateMatrixWorld(true);
}

const tmpBasisX = new THREE.Vector3();
const tmpBasisY = new THREE.Vector3();
const tmpBasisZ = new THREE.Vector3();
const tmpMat4 = new THREE.Matrix4();

/**
 * Orients a bone whose segment extends along local +Y and inner/palm face points along local +Z
 * without forearm twist.
 */
export function alignBoneBasisYZ(
  bone: THREE.Object3D | undefined,
  desiredYWorld: THREE.Vector3,
  desiredZWorld: THREE.Vector3,
  blendWeight = 1.0
): void {
  if (!bone || !bone.parent) return;

  tmpBasisY.copy(desiredYWorld).normalize();
  tmpBasisZ.copy(desiredZWorld).addScaledVector(tmpBasisY, -desiredZWorld.dot(tmpBasisY));
  if (tmpBasisZ.lengthSq() < 1e-5) {
    tmpBasisZ.set(0, 0, 1);
  }
  tmpBasisZ.normalize();
  tmpBasisX.crossVectors(tmpBasisY, tmpBasisZ).normalize();
  tmpBasisZ.crossVectors(tmpBasisX, tmpBasisY).normalize();

  tmpMat4.makeBasis(tmpBasisX, tmpBasisY, tmpBasisZ);
  tmpQDelta.setFromRotationMatrix(tmpMat4);

  bone.parent.updateMatrixWorld(true);
  bone.parent.getWorldQuaternion(tmpPWQ);
  const desiredLocalQ = tmpPWQ.invert().multiply(tmpQDelta);

  if (blendWeight >= 0.99) {
    bone.quaternion.copy(desiredLocalQ);
  } else {
    bone.quaternion.slerp(desiredLocalQ, blendWeight);
  }
  bone.updateMatrixWorld(true);
}

const tmpLocalBasis = new THREE.Matrix4();
const tmpLocalQ = new THREE.Quaternion();
const tmpAxisA = new THREE.Vector3();
const tmpAxisB = new THREE.Vector3();
const tmpAxisC = new THREE.Vector3();

function setOrthonormalBasis(out: THREE.Matrix4, primary: THREE.Vector3, secondary: THREE.Vector3): void {
  tmpAxisA.copy(primary).normalize();
  tmpAxisB.copy(secondary).addScaledVector(tmpAxisA, -secondary.dot(tmpAxisA));
  if (tmpAxisB.lengthSq() < 1e-10) {
    // Secondary is parallel to primary: any perpendicular will do, pick the one furthest from primary.
    tmpAxisB.set(Math.abs(tmpAxisA.x) < 0.9 ? 1 : 0, Math.abs(tmpAxisA.x) < 0.9 ? 0 : 1, 0);
    tmpAxisB.addScaledVector(tmpAxisA, -tmpAxisB.dot(tmpAxisA));
  }
  tmpAxisB.normalize();
  tmpAxisC.crossVectors(tmpAxisA, tmpAxisB);
  out.makeBasis(tmpAxisA, tmpAxisB, tmpAxisC);
}

/**
 * World rotation that takes a bone's local `localPrimary` axis onto `worldPrimary` and its local
 * `localSecondary` axis as close to `worldSecondary` as that allows.
 */
export function computeAxesRotation(
  localPrimary: THREE.Vector3,
  localSecondary: THREE.Vector3,
  worldPrimary: THREE.Vector3,
  worldSecondary: THREE.Vector3,
  out: THREE.Quaternion
): THREE.Quaternion {
  setOrthonormalBasis(tmpLocalBasis, localPrimary, localSecondary);
  tmpLocalQ.setFromRotationMatrix(tmpLocalBasis).invert();
  setOrthonormalBasis(tmpLocalBasis, worldPrimary, worldSecondary);
  return out.setFromRotationMatrix(tmpLocalBasis).multiply(tmpLocalQ);
}

/**
 * Fully orients a bone from two of its local axes. Unlike alignBoneBasisYZ this makes no assumption
 * about which local axes a rig uses for its length and palm directions.
 */
export function orientBoneAxes(
  bone: THREE.Object3D,
  localPrimary: THREE.Vector3,
  localSecondary: THREE.Vector3,
  worldPrimary: THREE.Vector3,
  worldSecondary: THREE.Vector3
): void {
  if (!bone.parent) return;
  computeAxesRotation(localPrimary, localSecondary, worldPrimary, worldSecondary, tmpQDelta);
  bone.parent.getWorldQuaternion(tmpPWQ);
  bone.quaternion.copy(tmpPWQ.invert().multiply(tmpQDelta));
}

/** Rotates a bone by the shortest arc that brings its local `localAxis` onto `worldDir`. */
export function aimBoneAxis(bone: THREE.Object3D, localAxis: THREE.Vector3, worldDir: THREE.Vector3): void {
  if (!bone.parent) return;
  tmpDir.copy(worldDir);
  if (tmpDir.lengthSq() < 1e-12) return;
  tmpDir.normalize();

  bone.getWorldQuaternion(tmpWQ);
  tmpCurDir.copy(localAxis).applyQuaternion(tmpWQ).normalize();
  tmpQDelta.setFromUnitVectors(tmpCurDir, tmpDir).multiply(tmpWQ);

  bone.parent.getWorldQuaternion(tmpPWQ);
  bone.quaternion.copy(tmpPWQ.invert().multiply(tmpQDelta));
}

/** Fraction of the fully stretched limb length beyond which the reach is eased out instead of followed. */
const SOFT_REACH_START = 0.94;
/** A limb is never driven fully straight, which would make the bend direction flip from frame to frame. */
const MAX_REACH = 0.998;

/**
 * Pure geometry of a two-bone limb: where the middle joint and the end land for a limb rooted at
 * `rootPos` with segment lengths `l1`, `l2` reaching for `target` and bending toward `pole`.
 * Targets further than the share `softReachStart` of the stretched limb are approached
 * asymptotically (the limb never snaps straight) and targets too close are clamped to the fully
 * folded limb. If `pole` is parallel to the limb, `fallbackBend` is used.
 */
export function computeTwoBoneJoints(
  rootPos: THREE.Vector3,
  l1: number,
  l2: number,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  fallbackBend: THREE.Vector3,
  outMid: THREE.Vector3,
  outEnd: THREE.Vector3,
  softReachStart = SOFT_REACH_START
): void {
  const full = l1 + l2;
  const softStart = full * softReachStart;
  const softRange = full * (MAX_REACH - softReachStart);

  tmpDir.copy(target).sub(rootPos);
  let d = tmpDir.length();
  if (!Number.isFinite(d) || d < 1e-6) {
    // No usable direction (target on the root joint, or not a finite point): keep the limb where it points.
    tmpDir.copy(fallbackBend);
    d = Math.min(Number.isFinite(d) ? d : softStart, softStart);
  }
  tmpDir.normalize();
  if (d > softStart) {
    d = softStart + softRange * (1 - Math.exp(-(d - softStart) / softRange));
  }
  d = Math.max(d, Math.abs(l1 - l2) + full * 0.02);

  const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);

  tmpBend.copy(pole).addScaledVector(tmpDir, -pole.dot(tmpDir));
  // Written as negated >= so that a NaN pole also takes the fallback.
  if (!(tmpBend.lengthSq() >= 1e-6)) {
    tmpBend.copy(fallbackBend).addScaledVector(tmpDir, -fallbackBend.dot(tmpDir));
    if (!(tmpBend.lengthSq() >= 1e-8)) tmpBend.set(0, -1, 0).addScaledVector(tmpDir, tmpDir.y);
  }
  tmpBend.normalize();

  outMid.copy(rootPos).addScaledVector(tmpDir, l1 * cosA).addScaledVector(tmpBend, l1 * sinA);
  outEnd.copy(rootPos).addScaledVector(tmpDir, d);
}

const tmpRoot = new THREE.Vector3();
const tmpEnd = new THREE.Vector3();
const tmpFallback = new THREE.Vector3();

/**
 * Analytic two-bone limb solver: puts `handBone` on `targetWorldPos` with the middle joint bent toward
 * `poleDirWorld`. Out-of-reach targets and degenerate poles are handled as in computeTwoBoneJoints, with
 * the limb's current bend direction as the fallback so the middle joint cannot flip.
 */
export function solveTwoBoneArmIK(
  upperBone: THREE.Object3D | undefined,
  foreBone: THREE.Object3D | undefined,
  handBone: THREE.Object3D | undefined,
  targetWorldPos: THREE.Vector3,
  poleDirWorld: THREE.Vector3,
  softReachStart = SOFT_REACH_START
): void {
  if (!upperBone || !foreBone || !handBone) return;

  upperBone.getWorldPosition(tmpRoot);
  foreBone.getWorldPosition(tmpElbow);
  handBone.getWorldPosition(tmpEnd);

  const l1 = tmpRoot.distanceTo(tmpElbow);
  const l2 = tmpElbow.distanceTo(tmpEnd);
  if (!(l1 > 1e-4) || !(l2 > 1e-4)) return;

  tmpFallback.copy(tmpElbow).sub(tmpRoot);
  computeTwoBoneJoints(tmpRoot, l1, l2, targetWorldPos, poleDirWorld, tmpFallback, tmpElbow, tmpEnd, softReachStart);

  tmpAim.copy(tmpElbow).sub(tmpRoot);
  aimBoneWorldDirection(upperBone, foreBone, tmpAim);
  foreBone.getWorldPosition(tmpElbow);
  tmpAim.copy(tmpEnd).sub(tmpElbow);
  aimBoneWorldDirection(foreBone, handBone, tmpAim);
}

export type BodySide = 'Left' | 'Right';

/** Three phalanges of one digit, measured once from the rig so no pose code depends on its bone axes. */
export interface DigitChain {
  readonly joints: readonly [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  /** Bind-pose local rotations, restored before every solve because animation clips may key them. */
  readonly rest: readonly [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion];
  /** Unit direction toward the next joint, in each joint's own local space. */
  readonly axes: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  /** Segment lengths in model units (metres at model scale 1). */
  readonly lengths: readonly [number, number, number];
}

/** One arm with the local axes of its forearm and hand measured from the rig's bind pose. */
export interface ArmRig {
  readonly side: BodySide;
  readonly upper: THREE.Object3D;
  readonly fore: THREE.Object3D;
  readonly hand: THREE.Object3D;
  /** Forearm-local unit direction elbow -> wrist. */
  readonly foreAxis: THREE.Vector3;
  /** Forearm-local direction the palm faces in the bind pose. */
  readonly forePalmAxis: THREE.Vector3;
  /** Hand-local unit direction wrist -> middle knuckle. */
  readonly handFingerAxis: THREE.Vector3;
  /** Hand-local unit palm normal (pointing out of the palm). */
  readonly handPalmAxis: THREE.Vector3;
  /** Hand-local unit direction from the little-finger side toward the thumb side. */
  readonly handThumbSideAxis: THREE.Vector3;
  /** Forearm radius including clothing, near the elbow and near the wrist, in model units. */
  readonly foreRadiusElbow: number;
  readonly foreRadiusWrist: number;
  /** Index, middle, ring, little. */
  readonly fingers: readonly DigitChain[];
  readonly thumb: DigitChain;
}

const DIGIT_NAMES = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
/** Distal phalanx length relative to the middle one, for rigs that have no fingertip end joint. */
const DISTAL_TO_MIDDLE_RATIO = 0.82;

function findBone(model: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return model.getObjectByName(name);
}

function createDigitChain(model: THREE.Object3D, prefix: string): DigitChain | null {
  const j1 = findBone(model, `${prefix}1`);
  const j2 = findBone(model, `${prefix}2`);
  const j3 = findBone(model, `${prefix}3`);
  if (!j1 || !j2 || !j3) return null;
  const tip = findBone(model, `${prefix}4`);

  const l1 = j2.position.length();
  const l2 = j3.position.length();
  const axis1 = j2.position.clone().normalize();
  const axis2 = j3.position.clone().normalize();
  const axis3 = tip && tip.position.lengthSq() > 1e-8 ? tip.position.clone().normalize() : axis2.clone();
  const l3 = tip && tip.position.lengthSq() > 1e-8 ? tip.position.length() : l2 * DISTAL_TO_MIDDLE_RATIO;

  return {
    joints: [j1, j2, j3],
    rest: [j1.quaternion.clone(), j2.quaternion.clone(), j3.quaternion.clone()],
    axes: [axis1, axis2, axis3],
    lengths: [l1, l2, l3],
  };
}

/** Vertices further than this from a limb's axis belong to some other body part. */
const LIMB_SEARCH_RADIUS = 0.1;
const DEFAULT_LIMB_RADII: readonly [number, number] = [0.045, 0.035];

/**
 * Largest distance of the skinned surface from the segment `bone` -> `childBone`, separately for the
 * half nearer `bone` and the half nearer `childBone`. Expects the bind pose, where the limb is clear
 * of the rest of the body.
 */
function measureLimbRadii(model: THREE.Object3D, bone: THREE.Object3D, childBone: THREE.Object3D): [number, number] {
  model.updateMatrixWorld(true);
  const start = bone.getWorldPosition(new THREE.Vector3());
  const axis = childBone.getWorldPosition(new THREE.Vector3()).sub(start);
  const length = axis.length();
  if (length < 1e-4) return [DEFAULT_LIMB_RADII[0], DEFAULT_LIMB_RADII[1]];
  axis.divideScalar(length);

  const radii: [number, number] = [0, 0];
  const vertex = new THREE.Vector3();
  model.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton.bones.includes(bone as THREE.Bone)) return;
    const positions = mesh.geometry.attributes.position;
    const stride = positions.count > 9000 ? 2 : 1;
    for (let i = 0; i < positions.count; i += stride) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld).sub(start);
      const along = vertex.dot(axis) / length;
      if (along < 0.08 || along > 0.92) continue;
      const radial = Math.sqrt(Math.max(0, vertex.lengthSq() - (along * length) ** 2));
      if (radial > LIMB_SEARCH_RADIUS) continue;
      const half = along < 0.5 ? 0 : 1;
      if (radial > radii[half]) radii[half] = radial;
    }
  });
  return [radii[0] || DEFAULT_LIMB_RADII[0], radii[1] || DEFAULT_LIMB_RADII[1]];
}

/**
 * Measures one arm of a humanoid rig (Mixamo bone names). Must be called while the model is in its bind
 * pose, i.e. before an AnimationMixer has written to it. Returns null if the rig lacks arm or digit bones.
 */
export function createArmRig(model: THREE.Object3D, side: BodySide): ArmRig | null {
  const upper = findBone(model, `${side}Arm`);
  const fore = findBone(model, `${side}ForeArm`);
  const hand = findBone(model, `${side}Hand`);
  if (!upper || !fore || !hand) return null;

  const fingers: DigitChain[] = [];
  for (const name of DIGIT_NAMES) {
    const chain = createDigitChain(model, `${side}Hand${name}`);
    if (!chain) return null;
    fingers.push(chain);
  }
  const thumb = createDigitChain(model, `${side}HandThumb`);
  if (!thumb) return null;

  const indexKnuckle = fingers[0].joints[0].position;
  const middleKnuckle = fingers[1].joints[0].position;
  const littleKnuckle = fingers[3].joints[0].position;

  const handFingerAxis = middleKnuckle.clone().normalize();
  const handThumbSideAxis = indexKnuckle.clone().sub(littleKnuckle);
  handThumbSideAxis.addScaledVector(handFingerAxis, -handThumbSideAxis.dot(handFingerAxis)).normalize();
  // Chirality fixes which face of the hand is the palm once finger and thumb-side directions are known.
  const handPalmAxis =
    side === 'Right'
      ? new THREE.Vector3().crossVectors(handThumbSideAxis, handFingerAxis)
      : new THREE.Vector3().crossVectors(handFingerAxis, handThumbSideAxis);
  handPalmAxis.normalize();

  const foreAxis = hand.position.clone().normalize();
  const forePalmAxis = handPalmAxis.clone().applyQuaternion(hand.quaternion);
  forePalmAxis.addScaledVector(foreAxis, -forePalmAxis.dot(foreAxis)).normalize();

  const [foreRadiusElbow, foreRadiusWrist] = measureLimbRadii(model, fore, hand);

  return {
    side,
    upper,
    fore,
    hand,
    foreRadiusElbow,
    foreRadiusWrist,
    foreAxis,
    forePalmAxis,
    handFingerAxis,
    handPalmAxis,
    handThumbSideAxis,
    fingers,
    thumb,
  };
}

const tmpJoint0 = new THREE.Vector3();
const tmpJoint1 = new THREE.Vector3();
const tmpJoint2 = new THREE.Vector3();
const tmpDip = new THREE.Vector3();
const tmpChainDir = new THREE.Vector3();
const tmpChainBend = new THREE.Vector3();
const tmpChainAim = new THREE.Vector3();

function restoreDigit(chain: DigitChain): void {
  chain.joints[0].quaternion.copy(chain.rest[0]);
  chain.joints[1].quaternion.copy(chain.rest[1]);
  chain.joints[2].quaternion.copy(chain.rest[2]);
}

/**
 * Places the tip of a finger or thumb on `tipTarget` with its last phalanx pointing along `tipDir`
 * (unit, world space) and the middle joint bulging toward `pole`. `scale` is the world scale of the
 * model the chain belongs to. If the target is out of reach the digit stretches toward it instead.
 */
export function solveDigitChain(
  chain: DigitChain,
  tipTarget: THREE.Vector3,
  tipDir: THREE.Vector3,
  pole: THREE.Vector3,
  scale = 1
): void {
  restoreDigit(chain);
  const [j1, j2, j3] = chain.joints;
  const l1 = chain.lengths[0] * scale;
  const l2 = chain.lengths[1] * scale;
  const l3 = chain.lengths[2] * scale;

  j1.getWorldPosition(tmpJoint0);
  tmpDip.copy(tipTarget).addScaledVector(tipDir, -l3);

  tmpChainDir.copy(tmpDip).sub(tmpJoint0);
  const rawDist = tmpChainDir.length();
  if (rawDist < 1e-6) tmpChainDir.copy(pole);
  tmpChainDir.normalize();
  const d = THREE.MathUtils.clamp(rawDist, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.999);

  const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  tmpChainBend.copy(pole).addScaledVector(tmpChainDir, -pole.dot(tmpChainDir));
  if (tmpChainBend.lengthSq() < 1e-10) tmpChainBend.copy(tipDir).negate();
  tmpChainBend.normalize();

  tmpChainAim.copy(tmpChainDir).multiplyScalar(cosA).addScaledVector(tmpChainBend, sinA);
  aimBoneAxis(j1, chain.axes[0], tmpChainAim);

  j2.getWorldPosition(tmpJoint1);
  tmpChainAim.copy(tmpDip).sub(tmpJoint1);
  aimBoneAxis(j2, chain.axes[1], tmpChainAim);

  j3.getWorldPosition(tmpJoint2);
  tmpChainAim.copy(tipTarget).sub(tmpJoint2);
  aimBoneAxis(j3, chain.axes[2], tmpChainAim);
}

/**
 * Curls a digit in the plane spanned by `forward` and `inward` (unit, world space). The angles are the
 * absolute inclination of each phalanx from `forward` toward `inward`, in radians.
 */
export function curlDigit(
  chain: DigitChain,
  forward: THREE.Vector3,
  inward: THREE.Vector3,
  angle1: number,
  angle2: number,
  angle3: number
): void {
  restoreDigit(chain);
  tmpChainAim.copy(forward).multiplyScalar(Math.cos(angle1)).addScaledVector(inward, Math.sin(angle1));
  aimBoneAxis(chain.joints[0], chain.axes[0], tmpChainAim);
  tmpChainAim.copy(forward).multiplyScalar(Math.cos(angle2)).addScaledVector(inward, Math.sin(angle2));
  aimBoneAxis(chain.joints[1], chain.axes[1], tmpChainAim);
  tmpChainAim.copy(forward).multiplyScalar(Math.cos(angle3)).addScaledVector(inward, Math.sin(angle3));
  aimBoneAxis(chain.joints[2], chain.axes[2], tmpChainAim);
}

// ---------------------------------------------------------------------------------------------
// Digits posed by joint angles
// ---------------------------------------------------------------------------------------------

/** Angles that pose one digit, in radians: sideways spread of its first joint, then the flexion of its three joints. */
export const DIGIT_ANGLE_COUNT = 4;

/**
 * A digit described in the space of its hand bone, so that it can be posed by anatomical joint
 * angles whatever local axes and bind pose the rig uses, together with the measured shape of its
 * skin. Lengths are in model units.
 */
export interface DigitModel {
  readonly chain: DigitChain;
  /** First joint, in hand space. */
  readonly base: THREE.Vector3;
  /**
   * Hand-space unit frame of the digit at zero angles: `forward` along the straight digit,
   * `palmward` the way its pad faces and it curls, `side` the way positive spread swings it (the
   * fingers spread toward the thumb).
   */
  readonly forward: THREE.Vector3;
  readonly palmward: THREE.Vector3;
  readonly side: THREE.Vector3;
  /** Per joint, the rotation from bone space to the frame (along the bone, hinge axis, their cross product). */
  readonly localFrames: readonly [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion];
  /** The bind pose expressed in digit angles. */
  readonly restAngles: readonly [number, number, number, number];
  /**
   * Per phalanx: half the thickness of the flesh (back to pad), half its width, and how far its
   * centreline lies palmward of the bone.
   */
  readonly radii: readonly [number, number, number];
  readonly halfWidths: readonly [number, number, number];
  readonly fleshOffsets: readonly [number, number, number];
  /** Distance from the last joint to the far end of the fingertip, along the bone. */
  readonly tipLength: number;
  /**
   * Sphere that stands in for the fingertip: its centre in the last phalanx's frame (along the bone,
   * palmward, along the hinge) and its radius.
   */
  readonly tipCentre: THREE.Vector3;
  readonly tipRadius: number;
  /**
   * The digit's part of the hand's skin (see HandSkin), as vertex indices and as index triples of
   * triangles: every vertex the digit's bones move most, the triangles with a corner among them
   * (which include those that join the digit to the palm), and every vertex of those triangles,
   * which is what has to be posed before they are used. Separately the fingertip, whose triangles
   * lie wholly on the last phalanx. Contact with strings and neck is found on these.
   */
  readonly skinVertices: Uint16Array;
  readonly skinTriangles: Uint16Array;
  readonly skinTriangleVertices: Uint16Array;
  readonly tipVertices: Uint16Array;
  readonly tipTriangles: Uint16Array;
  /**
   * How far the skin on the pad side lies from the bone, at PAD_PROFILE_SAMPLES evenly spaced
   * stations along each of the three phalanges in turn (the last one measured to the fingertip's
   * end). A finger laid flat across strings touches them with this surface.
   */
  readonly padProfile: Float32Array;
}

export const PAD_PROFILE_SAMPLES = 6;

/** Bones that move a hand's skin: three per digit (digit * 3 + phalanx; thumb last), then the hand bone. */
export const HAND_SKIN_BONES = 16;
export const HAND_BONE_SLOT = 15;
/** Bones that can share one skin vertex. */
export const SKIN_INFLUENCES = 4;

/**
 * The skin of one hand in a form that can be posed without the renderer: every vertex the hand
 * bone or a digit bone moves most, as it sits in the frame of each bone that moves it. A digit
 * bone's frame is (along the bone, palmward, hinge axis) at its joint; the hand bone's is its own
 * local space. Lengths are in model units.
 */
export interface HandSkin {
  readonly count: number;
  /** SKIN_INFLUENCES bone slots per vertex, and the share each has in it (0 for unused entries). */
  readonly slots: Uint8Array;
  readonly weights: Float32Array;
  /** Per vertex and influence, the bind-pose vertex in that bone's frame (xyz). */
  readonly locals: Float32Array;
  /** Per vertex, the slot of the bone that moves it most. */
  readonly parts: Uint8Array;
  /** Vertex index triples. */
  readonly triangles: Uint16Array;
  /** An even selection of the vertices on the palm's side of the hand, which is the side that meets what the hand holds. */
  readonly palmSide: Uint16Array;
}

/** The digits of one hand, ready to be posed by angles. */
export interface HandModel {
  /** Index, middle, ring, little. */
  readonly fingers: readonly DigitModel[];
  readonly thumb: DigitModel;
  readonly skin: HandSkin;
  /** Half the thickness of the palm and how far its mid-plane lies palmward of the hand bone's knuckle plane. */
  readonly palmHalfThickness: number;
  readonly palmOffset: number;
}

/** Smallest bend between two thumb bones in the bind pose from which the thumb's hinge axis can be read. */
const MIN_BIND_CURL = 0.07;
/** Part of a phalanx, as fractions of its length, whose skin gives its thickness (clear of the joints). */
const SHAFT_START = 0.25;
const SHAFT_END = 0.9;
/** The pad of a fingertip is looked for beyond this fraction of the tip's length. */
const PAD_START = 0.35;
const DEFAULT_DIGIT_RADIUS = 0.008;
/** Band of the palm between wrist and knuckles, as fractions of the knuckle distance, that gives its thickness. */
const PALM_BAND_START = 0.35;
const PALM_BAND_END = 0.85;
/** Skin weight above which a vertex is taken to move rigidly with a bone. */
const RIGID_SKIN_WEIGHT = 0.5;
/** Number of palm-side vertices kept for quick contact tests. */
const PALM_SIDE_SAMPLES = 64;
/** How far to the back of a digit's or the palm's mid-plane, in half thicknesses, skin still counts as palm side. */
const PALM_SIDE_REACH = 0.35;

interface PhalanxSkin {
  /** (along, palmward, hinge) triples of the vertices bound to the phalanx. */
  readonly points: number[];
  /** Greatest palmward reach of the skin's triangles at each station along the phalanx (-Infinity where none crosses). */
  readonly profile: Float32Array;
}

/** What createDigitModel needs to know about the digit's share of the hand's skin. */
interface DigitSkinLists {
  readonly skinVertices: Uint16Array;
  readonly skinTriangles: Uint16Array;
  readonly skinTriangleVertices: Uint16Array;
  readonly tipVertices: Uint16Array;
  readonly tipTriangles: Uint16Array;
}

const digitForward = new THREE.Vector3();
const digitHinge = new THREE.Vector3();
const digitDir = new THREE.Vector3();
const digitThird = new THREE.Vector3();
const digitBasis = new THREE.Matrix4();
const digitRotation = new THREE.Quaternion();
const digitParentInverse = new THREE.Quaternion();

/**
 * Builds the angle model of one digit from its bind pose. `forward`, `palmward` and `side` are the
 * hand-space frame its angles are measured in; `handInverse` is the hand bone's inverse world rotation.
 */
function createDigitModel(
  chain: DigitChain,
  forward: THREE.Vector3,
  palmward: THREE.Vector3,
  side: THREE.Vector3,
  handInverse: THREE.Quaternion,
  skin: readonly PhalanxSkin[],
  lists: DigitSkinLists
): DigitModel {
  const hinge = new THREE.Vector3().crossVectors(forward, palmward);
  const localFrames: THREE.Quaternion[] = [];
  const bindDirs: THREE.Vector3[] = [];
  const boneRotation = new THREE.Quaternion();
  const boneHinge = new THREE.Vector3();
  for (let j = 0; j < 3; j++) {
    chain.joints[j].getWorldQuaternion(boneRotation).premultiply(handInverse);
    const dir = chain.axes[j].clone().applyQuaternion(boneRotation);
    bindDirs.push(dir);
    // The bone hinges about the digit's axis as nearly as its own bind direction allows.
    boneHinge.copy(hinge).addScaledVector(dir, -hinge.dot(dir)).normalize().applyQuaternion(boneRotation.invert());
    setOrthonormalBasis(digitBasis, chain.axes[j], boneHinge);
    localFrames.push(new THREE.Quaternion().setFromRotationMatrix(digitBasis).invert());
  }

  const spread = Math.atan2(bindDirs[0].dot(side), bindDirs[0].dot(forward));
  const spreadForward = new THREE.Vector3().copy(forward).multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.sin(spread));
  const inclination = bindDirs.map((dir) => Math.atan2(dir.dot(palmward), dir.dot(spreadForward)));
  const restAngles: [number, number, number, number] = [spread, inclination[0], inclination[1] - inclination[0], inclination[2] - inclination[1]];

  const radii: [number, number, number] = [0, 0, 0];
  const halfWidths: [number, number, number] = [0, 0, 0];
  const fleshOffsets: [number, number, number] = [0, 0, 0];
  for (let j = 2; j >= 0; j--) {
    const points = skin[j].points;
    const length = chain.lengths[j];
    let low = Infinity;
    let high = -Infinity;
    let left = Infinity;
    let right = -Infinity;
    let count = 0;
    for (let pass = 0; pass < 2 && count < 3; pass++) {
      // Second pass: too few vertices on the shaft (a coarse mesh), so take the whole phalanx.
      for (let o = 0; o < points.length; o += 3) {
        if (pass === 0 && (points[o] < SHAFT_START * length || points[o] > SHAFT_END * length)) continue;
        low = Math.min(low, points[o + 1]);
        high = Math.max(high, points[o + 1]);
        left = Math.min(left, points[o + 2]);
        right = Math.max(right, points[o + 2]);
        count++;
      }
    }
    if (count >= 3) {
      radii[j] = (high - low) / 2;
      halfWidths[j] = (right - left) / 2;
      fleshOffsets[j] = (high + low) / 2;
    }
    // A coarse mesh leaves some phalanges with no skin of their own, or a sliver of it: a digit
    // never gets thicker toward its tip, so each is at least as thick as the one after it.
    const next = j < 2 ? radii[j + 1] : DEFAULT_DIGIT_RADIUS;
    const nextWidth = j < 2 ? halfWidths[j + 1] : DEFAULT_DIGIT_RADIUS;
    if (count < 3) fleshOffsets[j] = j < 2 ? fleshOffsets[j + 1] : 0;
    if (count < 3 || radii[j] < next) radii[j] = next;
    if (count < 3 || halfWidths[j] < nextWidth) halfWidths[j] = nextWidth;
  }

  const tipPoints = skin[2].points;
  let tipLength = chain.lengths[2];
  for (let o = 0; o < tipPoints.length; o += 3) tipLength = Math.max(tipLength, tipPoints[o]);
  let padDepth = -Infinity;
  let backDepth = -Infinity;
  let left = Infinity;
  let right = -Infinity;
  for (let o = 0; o < tipPoints.length; o += 3) {
    if (tipPoints[o] < PAD_START * tipLength) continue;
    padDepth = Math.max(padDepth, tipPoints[o + 1]);
    backDepth = Math.max(backDepth, -tipPoints[o + 1]);
    left = Math.min(left, tipPoints[o + 2]);
    right = Math.max(right, tipPoints[o + 2]);
  }
  // Stations no triangle crossed (a coarse mesh) take the phalanx's overall pad depth.
  const padProfile = new Float32Array(3 * PAD_PROFILE_SAMPLES);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < PAD_PROFILE_SAMPLES; i++) {
      const measured = skin[j].profile[i];
      padProfile[j * PAD_PROFILE_SAMPLES + i] = Number.isFinite(measured) ? measured : radii[j] + fleshOffsets[j];
    }
  }

  const hasPad = Number.isFinite(padDepth) && padDepth + backDepth > 0;
  const tipRadius = hasPad ? Math.min((padDepth + backDepth) / 2, (right - left) / 2, tipLength / 2) : radii[2];
  const tipCentre = hasPad
    ? new THREE.Vector3(tipLength - tipRadius, padDepth - tipRadius, (left + right) / 2)
    : new THREE.Vector3(tipLength - tipRadius, 0, 0);

  return {
    chain,
    base: chain.joints[0].position.clone(),
    forward,
    palmward,
    side,
    localFrames: [localFrames[0], localFrames[1], localFrames[2]],
    restAngles,
    radii,
    halfWidths,
    fleshOffsets,
    tipLength,
    tipCentre,
    tipRadius,
    ...lists,
    padProfile,
  };
}

/**
 * Measures the digits of one hand for posing by angles, including their skin. Like createArmRig it
 * needs the model in its bind pose. Returns null if a digit does not hang directly off the hand bone.
 */
export function createHandModel(model: THREE.Object3D, arm: ArmRig): HandModel | null {
  const chains = [...arm.fingers, arm.thumb];
  if (chains.some((chain) => chain.joints[0].parent !== arm.hand)) return null;

  model.updateMatrixWorld(true);
  const handRotation = arm.hand.getWorldQuaternion(new THREE.Quaternion());
  const handInverse = handRotation.clone().invert();
  const handPosition = arm.hand.getWorldPosition(new THREE.Vector3());
  const worldScale = new THREE.Vector3().setFromMatrixColumn(arm.hand.matrixWorld, 0).length();

  // The thumb curls about its own axis, which its bind pose shows as the bend between its bones.
  const thumbDirs = arm.thumb.joints.map((joint, j) =>
    arm.thumb.axes[j].clone().applyQuaternion(joint.getWorldQuaternion(new THREE.Quaternion()).premultiply(handInverse))
  );
  const thumbForward = thumbDirs[0];
  const thumbHinge = new THREE.Vector3().crossVectors(thumbDirs[0], thumbDirs[1]);
  if (thumbHinge.length() < MIN_BIND_CURL) {
    // A straight bind pose: the thumb then sweeps across the palm, toward the little finger.
    thumbHinge.crossVectors(arm.handPalmAxis, thumbForward);
    if (digitDir.crossVectors(thumbHinge, thumbForward).dot(arm.handThumbSideAxis) > 0) thumbHinge.negate();
  }
  thumbHinge.addScaledVector(thumbForward, -thumbHinge.dot(thumbForward)).normalize();
  const thumbPalmward = new THREE.Vector3().crossVectors(thumbHinge, thumbForward);

  const frames = chains.map((_chain, d) =>
    d < 4
      ? { forward: arm.handFingerAxis, palmward: arm.handPalmAxis, side: arm.handThumbSideAxis }
      : { forward: thumbForward, palmward: thumbPalmward, side: thumbHinge }
  );

  // World-space bind frame of every digit bone, to sort the skin into.
  const boneSlots = new Map<THREE.Object3D, number>();
  const boneOrigins: THREE.Vector3[] = [];
  const boneAxes: THREE.Vector3[][] = [];
  const phalanxSkin: PhalanxSkin[][] = [];
  const boneRotation = new THREE.Quaternion();
  chains.forEach((chain, d) => {
    phalanxSkin.push([0, 1, 2].map(() => ({ points: [], profile: new Float32Array(PAD_PROFILE_SAMPLES).fill(-Infinity) })));
    const hinge = new THREE.Vector3().crossVectors(frames[d].forward, frames[d].palmward).applyQuaternion(handRotation);
    for (let j = 0; j < 3; j++) {
      const joint = chain.joints[j];
      boneSlots.set(joint, d * 3 + j);
      boneOrigins.push(joint.getWorldPosition(new THREE.Vector3()));
      const along = chain.axes[j].clone().applyQuaternion(joint.getWorldQuaternion(boneRotation));
      const across = hinge.clone().addScaledVector(along, -hinge.dot(along)).normalize();
      boneAxes.push([along, new THREE.Vector3().crossVectors(across, along), across]);
    }
  });
  boneSlots.set(arm.hand, HAND_BONE_SLOT);

  const palm = { low: Infinity, high: -Infinity };
  const palmNormal = arm.handPalmAxis.clone().applyQuaternion(handRotation);
  const fingerDir = arm.handFingerAxis.clone().applyQuaternion(handRotation);
  const thumbSide = arm.handThumbSideAxis.clone().applyQuaternion(handRotation);
  const knuckleDistance = arm.fingers[1].joints[0].position.length() * worldScale;
  // The ball of the thumb would double the reading, so only the half below the middle knuckle counts.
  const middleKnuckleSide = arm.fingers[1].joints[0].position.dot(arm.handThumbSideAxis) * worldScale;

  // The hand's skin: every vertex a hand or digit bone moves most, in the frame of each bone that
  // moves it. Bones further up the arm share a few vertices at the wrist; their share goes to the hand.
  const skinSlots: number[] = [];
  const skinWeights: number[] = [];
  const skinLocals: number[] = [];
  const skinParts: number[] = [];
  const skinWorld: number[] = [];
  const skinTriangles: number[] = [];
  const vertex = new THREE.Vector3();
  const local = new THREE.Vector3();
  const shares = new Float32Array(HAND_SKIN_BONES);
  model.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton.bones.includes(arm.hand as THREE.Bone)) return;
    const slotOfBone = mesh.skeleton.bones.map((bone) => boneSlots.get(bone) ?? -1);
    const skinIndex = mesh.geometry.attributes.skinIndex;
    const skinWeight = mesh.geometry.attributes.skinWeight;
    const skinVertexOf = new Int32Array(skinIndex.count).fill(-1);
    for (let i = 0; i < skinIndex.count; i++) {
      shares.fill(0);
      let part = -1;
      let partWeight = 0;
      let total = 0;
      for (let k = 0; k < 4; k++) {
        const weight = skinWeight.getComponent(i, k);
        if (weight <= 0) continue;
        const slot = slotOfBone[skinIndex.getComponent(i, k)];
        total += weight;
        shares[slot < 0 ? HAND_BONE_SLOT : slot] += weight;
        if (weight > partWeight) {
          partWeight = weight;
          part = slot;
        }
      }
      if (part < 0) continue;

      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      skinVertexOf[i] = skinParts.length;
      skinParts.push(part);
      skinWorld.push(vertex.x, vertex.y, vertex.z);
      let influences = 0;
      for (let slot = 0; slot < HAND_SKIN_BONES; slot++) {
        if (shares[slot] <= 0) continue;
        if (slot === HAND_BONE_SLOT) local.copy(vertex).sub(handPosition).applyQuaternion(handInverse).divideScalar(worldScale);
        else {
          vertex.sub(boneOrigins[slot]).divideScalar(worldScale);
          local.set(vertex.dot(boneAxes[slot][0]), vertex.dot(boneAxes[slot][1]), vertex.dot(boneAxes[slot][2]));
          vertex.multiplyScalar(worldScale).add(boneOrigins[slot]);
        }
        skinSlots.push(slot);
        skinWeights.push(shares[slot] / total);
        skinLocals.push(local.x, local.y, local.z);
        influences++;
      }
      for (; influences < SKIN_INFLUENCES; influences++) {
        skinSlots.push(0);
        skinWeights.push(0);
        skinLocals.push(0, 0, 0);
      }

      if (partWeight < RIGID_SKIN_WEIGHT) continue;
      if (part === HAND_BONE_SLOT) {
        vertex.sub(handPosition);
        const along = vertex.dot(fingerDir) / knuckleDistance;
        if (along < PALM_BAND_START || along > PALM_BAND_END || vertex.dot(thumbSide) > middleKnuckleSide) continue;
        palm.low = Math.min(palm.low, vertex.dot(palmNormal));
        palm.high = Math.max(palm.high, vertex.dot(palmNormal));
        continue;
      }
      // Skin that moves rigidly with a phalanx gives its thickness and the shape of its pad.
      const o = (skinParts.length - 1) * SKIN_INFLUENCES;
      for (let k = 0; k < SKIN_INFLUENCES; k++) {
        if (skinWeights[o + k] > 0 && skinSlots[o + k] === part) phalanxSkin[Math.floor(part / 3)][part % 3].points.push(skinLocals[(o + k) * 3], skinLocals[(o + k) * 3 + 1], skinLocals[(o + k) * 3 + 2]);
      }
    }

    const index = mesh.geometry.index;
    const corners = index ? index.count : skinIndex.count;
    for (let t = 0; t + 2 < corners; t += 3) {
      const a = skinVertexOf[index ? index.getX(t) : t];
      const b = skinVertexOf[index ? index.getX(t + 1) : t + 1];
      const c = skinVertexOf[index ? index.getX(t + 2) : t + 2];
      if (a >= 0 && b >= 0 && c >= 0) skinTriangles.push(a, b, c);
    }
  });

  // Pad profile: where the skin's triangles cross each station along each phalanx, how far palmward
  // they reach. Vertices alone are too sparse for that on a coarse hand. The last phalanx is
  // measured as far as its skin goes, which a rig's tip joint may fall short of.
  const stationLengths = chains.map((chain, d) => {
    let tipLength = chain.lengths[2];
    for (let o = 0; o < phalanxSkin[d][2].points.length; o += 3) tipLength = Math.max(tipLength, phalanxSkin[d][2].points[o]);
    return [chain.lengths[0], chain.lengths[1], tipLength];
  });
  const rigidSlot = (v: number): number => {
    for (let k = 0; k < SKIN_INFLUENCES; k++) {
      if (skinWeights[v * SKIN_INFLUENCES + k] >= RIGID_SKIN_WEIGHT) return skinSlots[v * SKIN_INFLUENCES + k];
    }
    return -1;
  };
  const along = [0, 0, 0];
  const palmward = [0, 0, 0];
  const cornerSlots = [0, 0, 0];
  for (let t = 0; t < skinTriangles.length; t += 3) {
    for (let k = 0; k < 3; k++) cornerSlots[k] = rigidSlot(skinTriangles[t + k]);
    const digit = Math.floor(cornerSlots[0] / 3);
    if (cornerSlots.some((slot) => slot < 0 || slot === HAND_BONE_SLOT || Math.floor(slot / 3) !== digit)) continue;
    for (let j = 0; j < 3; j++) {
      const slot = digit * 3 + j;
      if (!cornerSlots.includes(slot)) continue;
      for (let k = 0; k < 3; k++) {
        local.fromArray(skinWorld, skinTriangles[t + k] * 3).sub(boneOrigins[slot]).divideScalar(worldScale);
        along[k] = local.dot(boneAxes[slot][0]);
        palmward[k] = local.dot(boneAxes[slot][1]);
      }
      const profile = phalanxSkin[digit][j].profile;
      for (let i = 0; i < PAD_PROFILE_SAMPLES; i++) {
        const station = ((i + 0.5) / PAD_PROFILE_SAMPLES) * stationLengths[digit][j];
        for (let k = 0; k < 3; k++) {
          const next = (k + 1) % 3;
          if (along[k] - station > 0 === along[next] - station > 0) continue;
          const reach = palmward[k] + ((station - along[k]) / (along[next] - along[k])) * (palmward[next] - palmward[k]);
          if (reach > profile[i]) profile[i] = reach;
        }
      }
    }
  }

  // Each digit's share of the skin.
  const digitOf = (v: number): number => (skinParts[v] === HAND_BONE_SLOT ? -1 : Math.floor(skinParts[v] / 3));
  const lists = chains.map((_chain, d): DigitSkinLists => {
    const vertices: number[] = [];
    const tipVertices: number[] = [];
    for (let v = 0; v < skinParts.length; v++) {
      if (digitOf(v) !== d) continue;
      vertices.push(v);
      if (skinParts[v] === d * 3 + 2) tipVertices.push(v);
    }
    const triangles: number[] = [];
    const tipTriangles: number[] = [];
    for (let t = 0; t < skinTriangles.length; t += 3) {
      const corners = [skinTriangles[t], skinTriangles[t + 1], skinTriangles[t + 2]];
      if (corners.some((v) => digitOf(v) === d)) triangles.push(...corners);
      if (corners.every((v) => skinParts[v] === d * 3 + 2)) tipTriangles.push(...corners);
    }
    return {
      skinVertices: Uint16Array.from(vertices),
      skinTriangles: Uint16Array.from(triangles),
      skinTriangleVertices: Uint16Array.from(new Set(triangles)),
      tipVertices: Uint16Array.from(tipVertices),
      tipTriangles: Uint16Array.from(tipTriangles),
    };
  });

  const digits = chains.map((chain, d) =>
    createDigitModel(chain, frames[d].forward, frames[d].palmward, frames[d].side, handInverse, phalanxSkin[d], lists[d])
  );
  const hasPalm = palm.high > palm.low;
  const palmHalfThickness = hasPalm ? (palm.high - palm.low) / (2 * worldScale) : digits[1].radii[0];
  const palmOffset = hasPalm ? (palm.high + palm.low) / (2 * worldScale) : 0;

  // Palm-side skin: on a digit, what lies palmward of the flesh's centreline (or nearly); on the
  // hand itself, what lies palmward of the palm's mid-plane.
  const candidates: number[] = [];
  for (let v = 0; v < skinParts.length; v++) {
    const part = skinParts[v];
    for (let k = 0; k < SKIN_INFLUENCES; k++) {
      const o = v * SKIN_INFLUENCES + k;
      if (skinWeights[o] <= 0 || skinSlots[o] !== part) continue;
      if (part === HAND_BONE_SLOT) {
        local.fromArray(skinLocals, o * 3);
        if (local.dot(arm.handPalmAxis) > palmOffset - PALM_SIDE_REACH * palmHalfThickness) candidates.push(v);
      } else {
        const digit = digits[Math.floor(part / 3)];
        if (skinLocals[o * 3 + 1] > digit.fleshOffsets[part % 3] - PALM_SIDE_REACH * digit.radii[part % 3]) candidates.push(v);
      }
    }
  }

  return {
    fingers: digits.slice(0, 4),
    thumb: digits[4],
    skin: {
      count: skinParts.length,
      slots: Uint8Array.from(skinSlots),
      weights: Float32Array.from(skinWeights),
      locals: Float32Array.from(skinLocals),
      parts: Uint8Array.from(skinParts),
      triangles: Uint16Array.from(skinTriangles),
      palmSide: spreadSelection(candidates, skinWorld, PALM_SIDE_SAMPLES),
    },
    palmHalfThickness,
    palmOffset,
  };
}

/**
 * Picks `count` of the candidate vertices (indices into the xyz list `positions`) that lie as far
 * from one another as possible: each next pick is the candidate furthest from all picked so far.
 */
function spreadSelection(candidates: readonly number[], positions: readonly number[], count: number): Uint16Array {
  if (candidates.length <= count) return Uint16Array.from(candidates);
  const picked: number[] = [candidates[0]];
  const distance = new Float32Array(candidates.length).fill(Infinity);
  while (picked.length < count) {
    const last = picked[picked.length - 1] * 3;
    let furthest = 0;
    for (let i = 0; i < candidates.length; i++) {
      const o = candidates[i] * 3;
      const d = (positions[o] - positions[last]) ** 2 + (positions[o + 1] - positions[last + 1]) ** 2 + (positions[o + 2] - positions[last + 2]) ** 2;
      if (d < distance[i]) distance[i] = d;
      if (distance[i] > distance[furthest]) furthest = i;
    }
    picked.push(candidates[furthest]);
  }
  return Uint16Array.from(picked);
}

/**
 * Poses a digit from its angles (`angles[offset]` spread, then the flexion of its three joints),
 * writing the local rotation of its three bones.
 */
export function poseDigit(digit: DigitModel, angles: ArrayLike<number>, offset = 0): void {
  const spread = angles[offset];
  digitForward.copy(digit.forward).multiplyScalar(Math.cos(spread)).addScaledVector(digit.side, Math.sin(spread));
  digitHinge.crossVectors(digitForward, digit.palmward);
  digitParentInverse.identity();
  let inclination = 0;
  for (let j = 0; j < 3; j++) {
    inclination += angles[offset + 1 + j];
    digitDir.copy(digitForward).multiplyScalar(Math.cos(inclination)).addScaledVector(digit.palmward, Math.sin(inclination));
    digitBasis.makeBasis(digitDir, digitHinge, digitThird.crossVectors(digitDir, digitHinge));
    digitRotation.setFromRotationMatrix(digitBasis).multiply(digit.localFrames[j]);
    digit.chain.joints[j].quaternion.copy(digitParentInverse).multiply(digitRotation);
    digitParentInverse.copy(digitRotation).invert();
  }
}

const tmpTipQ = new THREE.Quaternion();

/** World position of a digit's tip (end of the last phalanx). */
export function getDigitTipWorld(chain: DigitChain, scale: number, out: THREE.Vector3): THREE.Vector3 {
  const last = chain.joints[2];
  last.getWorldQuaternion(tmpTipQ);
  out.copy(chain.axes[2]).applyQuaternion(tmpTipQ).multiplyScalar(chain.lengths[2] * scale);
  last.getWorldPosition(tmpJoint2);
  return out.add(tmpJoint2);
}

/** Frees the bone textures of a cloned rig; geometry and materials stay shared with its template. */
export function disposeSkeletons(model: THREE.Object3D): void {
  model.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
  });
}
