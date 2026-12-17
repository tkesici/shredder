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
 * Orients a bone whose segment points along local +Y and inner/palm face points along local +Z
 * with zero twist mismatch against parent forearm/wrist segments.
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
  const dMax = (l1 + l2) * 0.994;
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

const FINGER_GROUPS = ['Index', 'Middle', 'Ring', 'Pinky'] as const;

/**
 * Curls articulated Rocketbox hand finger joints into a realistic guitar fretting or picking grip.
 */
export function applyGuitarFingerCurl(
  model: THREE.Object3D,
  side: 'Left' | 'Right',
  curlAmount: number,
  spreadJitter = 0
): void {
  for (let f = 0; f < FINGER_GROUPS.length; f++) {
    const fg = FINGER_GROUPS[f];
    const phase = spreadJitter * (f - 1.5);
    for (let j = 1; j <= 3; j++) {
      const bone = model.getObjectByName(`${side}Hand${fg}${j}`);
      if (!bone) continue;
      const amt = curlAmount * (j === 1 ? 0.55 : j === 2 ? 0.78 : 0.45) + (j === 1 ? phase : 0);
      bone.rotation.x += amt;
    }
  }
  const thumb1 = model.getObjectByName(`${side}HandThumb1`);
  const thumb2 = model.getObjectByName(`${side}HandThumb2`);
  if (thumb1) thumb1.rotation.z += side === 'Left' ? -0.35 : 0.35;
  if (thumb2) thumb2.rotation.x += 0.38;
}
