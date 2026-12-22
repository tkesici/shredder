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
 * Targets beyond reach are approached asymptotically (the limb never snaps straight) and targets too
 * close are clamped to the fully folded limb. If `pole` is parallel to the limb, `fallbackBend` is used.
 */
export function computeTwoBoneJoints(
  rootPos: THREE.Vector3,
  l1: number,
  l2: number,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  fallbackBend: THREE.Vector3,
  outMid: THREE.Vector3,
  outEnd: THREE.Vector3
): void {
  const full = l1 + l2;
  const softStart = full * SOFT_REACH_START;
  const softRange = full * (MAX_REACH - SOFT_REACH_START);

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
  poleDirWorld: THREE.Vector3
): void {
  if (!upperBone || !foreBone || !handBone) return;

  upperBone.getWorldPosition(tmpRoot);
  foreBone.getWorldPosition(tmpElbow);
  handBone.getWorldPosition(tmpEnd);

  const l1 = tmpRoot.distanceTo(tmpElbow);
  const l2 = tmpElbow.distanceTo(tmpEnd);
  if (!(l1 > 1e-4) || !(l2 > 1e-4)) return;

  tmpFallback.copy(tmpElbow).sub(tmpRoot);
  computeTwoBoneJoints(tmpRoot, l1, l2, targetWorldPos, poleDirWorld, tmpFallback, tmpElbow, tmpEnd);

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
