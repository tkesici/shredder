import * as THREE from 'three';

const tmpP0 = new THREE.Vector3();
const tmpP1 = new THREE.Vector3();
const tmpP2 = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpBend = new THREE.Vector3();
const tmpElbow = new THREE.Vector3();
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
 * without candy-wrapper forearm twist.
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

/**
 * Analytical 2-bone limb IK solver placing handBone directly at targetWorldPos
 * while bending the elbow naturally along poleDirWorld.
 */
export function solveTwoBoneArmIK(
  upperBone: THREE.Object3D | undefined,
  foreBone: THREE.Object3D | undefined,
  handBone: THREE.Object3D | undefined,
  targetWorldPos: THREE.Vector3,
  poleDirWorld: THREE.Vector3
): void {
  if (!upperBone || !foreBone || !handBone) return;

  upperBone.updateMatrixWorld(true);
  upperBone.getWorldPosition(tmpP0);
  foreBone.getWorldPosition(tmpP1);
  handBone.getWorldPosition(tmpP2);

  const l1 = tmpP0.distanceTo(tmpP1);
  const l2 = tmpP1.distanceTo(tmpP2);
  if (l1 < 0.01 || l2 < 0.01) return;

  tmpDir.copy(targetWorldPos).sub(tmpP0);
  const dMax = (l1 + l2) * 0.992;
  const dMin = Math.abs(l1 - l2) + 0.025;
  const d = THREE.MathUtils.clamp(tmpDir.length(), dMin, dMax);
  tmpDir.normalize();

  const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  tmpBend.copy(poleDirWorld).addScaledVector(tmpDir, -poleDirWorld.dot(tmpDir));
  if (tmpBend.lengthSq() < 1e-5) tmpBend.set(0, -1, 0);
  tmpBend.normalize();

  tmpElbow.copy(tmpP0).addScaledVector(tmpDir, l1 * cosA).addScaledVector(tmpBend, l1 * sinA);

  aimBoneWorldDirection(upperBone, foreBone, tmpElbow.clone().sub(tmpP0));
  foreBone.getWorldPosition(tmpP1);
  aimBoneWorldDirection(foreBone, handBone, targetWorldPos.clone().sub(tmpP1));
}

export interface FingerChordProfile {
  /** Curl intensity per finger (0=relaxed open, 1=fretted tip) [Index, Middle, Ring, Pinky] */
  curls: [number, number, number, number];
  /** Slight z-splay spread across frets [-0.15 .. +0.15] */
  splays: [number, number, number, number];
}

const CHORD_FINGER_PROFILES: readonly FingerChordProfile[] = [
  { curls: [0.92, 1.05, 1.02, 0.45], splays: [0.06, 0.02, -0.02, -0.07] }, // E / Em shape
  { curls: [0.85, 1.0, 1.08, 0.4], splays: [0.08, 0.01, -0.05, -0.08] }, // C shape
  { curls: [0.98, 1.08, 0.92, 0.96], splays: [0.07, 0.02, -0.04, -0.09] }, // G shape
  { curls: [0.95, 0.92, 1.05, 0.35], splays: [0.05, -0.01, -0.04, -0.07] }, // D / Dm shape
  { curls: [1.05, 0.88, 1.0, 0.98], splays: [0.04, 0.0, -0.04, -0.08] }, // Power chord / Barre
];

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'] as const;

export function resetFingerRotations(model: THREE.Object3D): void {
  model.traverse((obj) => {
    if (/(Index|Middle|Ring|Pinky|Thumb)(1|2|3)$/.test(obj.name)) {
      obj.rotation.set(0, 0, 0);
    }
  });
}

/**
 * Curls articulated left hand fingers onto the fretboard strings while seating the thumb
 * cleanly behind the back of the neck (never jutting underneath or forward).
 */
export function applyLeftFretHandPose(
  model: THREE.Object3D,
  shapeIndex: number,
  pressStrength = 1.0
): void {
  const prof = CHORD_FINGER_PROFILES[Math.abs(shapeIndex) % CHORD_FINGER_PROFILES.length];

  for (let f = 0; f < FINGERS.length; f++) {
    const fg = FINGERS[f];
    const curl = prof.curls[f] * (0.86 + 0.14 * pressStrength);
    const j1 = model.getObjectByName(`LeftHand${fg}1`);
    const j2 = model.getObjectByName(`LeftHand${fg}2`);
    const j3 = model.getObjectByName(`LeftHand${fg}3`);

    // Arch knuckle outward slightly then curve mid+tip sharply down onto strings (+X rotates +Y -> +Z palm)
    if (j1) {
      j1.rotation.x = curl * 0.62;
      j1.rotation.z = prof.splays[f];
    }
    if (j2) j2.rotation.x = curl * 1.12;
    if (j3) j3.rotation.x = curl * 0.74;
  }

  // Tuck left thumb neatly upward/behind the back of the neck rather than downward outward
  const t1 = model.getObjectByName('LeftHandThumb1');
  const t2 = model.getObjectByName('LeftHandThumb2');
  const t3 = model.getObjectByName('LeftHandThumb3');
  if (t1) {
    t1.rotation.x = -0.18;
    t1.rotation.y = 0.22;
    t1.rotation.z = 0.36;
  }
  if (t2) t2.rotation.x = 0.22;
  if (t3) t3.rotation.x = 0.14;
}

/**
 * Curls right hand into a natural guitar-picking pinch holding a plectrum between
 * Thumb and Index, while Middle/Ring/Pinky relax inward smoothly.
 */
export function applyRightPickHandPose(model: THREE.Object3D, strumEnergy = 0): void {
  const openBoost = strumEnergy * 0.08;

  const idx1 = model.getObjectByName('RightHandIndex1');
  const idx2 = model.getObjectByName('RightHandIndex2');
  const idx3 = model.getObjectByName('RightHandIndex3');
  if (idx1) idx1.rotation.set(0.68 - openBoost, 0, -0.08);
  if (idx2) idx2.rotation.set(0.92, 0, 0);
  if (idx3) idx3.rotation.set(0.52, 0, 0);

  const midCurls = [0.58, 0.68, 0.78] as const;
  for (let i = 1; i < FINGERS.length; i++) {
    const fg = FINGERS[i];
    const base = midCurls[i - 1] - openBoost;
    const j1 = model.getObjectByName(`RightHand${fg}1`);
    const j2 = model.getObjectByName(`RightHand${fg}2`);
    const j3 = model.getObjectByName(`RightHand${fg}3`);
    if (j1) j1.rotation.set(base * 0.55, 0, (i - 1) * 0.04);
    if (j2) j2.rotation.set(base * 0.75, 0, 0);
    if (j3) j3.rotation.set(base * 0.48, 0, 0);
  }

  // Bring right thumb cleanly across to pinch against Index2 holding the guitar pick
  const t1 = model.getObjectByName('RightHandThumb1');
  const t2 = model.getObjectByName('RightHandThumb2');
  const t3 = model.getObjectByName('RightHandThumb3');
  if (t1) t1.rotation.set(0.52, -0.35, -0.25);
  if (t2) t2.rotation.set(0.42, 0, 0);
  if (t3) t3.rotation.set(0.28, 0, 0);
}
