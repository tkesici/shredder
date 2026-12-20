import * as THREE from 'three';

const tmpP0 = new THREE.Vector3();
const tmpP1 = new THREE.Vector3();
const tmpP2 = new THREE.Vector3();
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

  tmpAim.copy(tmpElbow).sub(tmpP0);
  aimBoneWorldDirection(upperBone, foreBone, tmpAim);
  foreBone.getWorldPosition(tmpP1);
  tmpAim.copy(targetWorldPos).sub(tmpP1);
  aimBoneWorldDirection(foreBone, handBone, tmpAim);
}

export interface FingerChordProfile {
  curls: [number, number, number, number];
  splays: [number, number, number, number];
}

const CHORD_FINGER_PROFILES: readonly FingerChordProfile[] = [
  { curls: [0.76, 0.82, 0.78, 0.58], splays: [0.03, 0.01, -0.02, -0.05] }, // E / Em
  { curls: [0.72, 0.78, 0.84, 0.62], splays: [0.04, 0.01, -0.03, -0.05] }, // C
  { curls: [0.78, 0.84, 0.74, 0.76], splays: [0.04, 0.01, -0.02, -0.05] }, // G
  { curls: [0.76, 0.74, 0.82, 0.56], splays: [0.03, -0.01, -0.02, -0.04] }, // D / Dm
  { curls: [0.82, 0.72, 0.78, 0.76], splays: [0.03, 0.0, -0.02, -0.05] }, // Power / Barre
];

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'] as const;

export function resetFingerRotations(model: THREE.Object3D): void {
  model.traverse((obj) => {
    if (/(Index|Middle|Ring|Pinky|Thumb)(1|2|3)$/.test(obj.name)) {
      obj.rotation.set(0, 0, 0);
    }
  });
}

const tmpThumbTarget = new THREE.Vector3();
const tmpBoneWorld = new THREE.Vector3();

/**
 * Node-verified Left Fretting Grip:
 * Curls Index..Pinky distal tips onto the fretboard string plane while aiming
 * Thumb1->Thumb2->Thumb3 behind the back of the neck.
 */
export function applyLeftFretHandPose(
  model: THREE.Object3D,
  shapeIndex: number,
  pressStrength: number,
  guitarWorldMatrix: THREE.Matrix4,
  neckBackLocalPos: THREE.Vector3
): void {
  const prof = CHORD_FINGER_PROFILES[Math.abs(shapeIndex) % CHORD_FINGER_PROFILES.length];

  for (let f = 0; f < FINGERS.length; f++) {
    const fg = FINGERS[f];
    const curl = prof.curls[f] * (0.9 + 0.1 * pressStrength);
    const j1 = model.getObjectByName(`LeftHand${fg}1`);
    const j2 = model.getObjectByName(`LeftHand${fg}2`);
    const j3 = model.getObjectByName(`LeftHand${fg}3`);

    if (j1) {
      j1.rotation.x = curl * 0.92;
      j1.rotation.z = prof.splays[f];
    }
    if (j2) j2.rotation.x = curl * 1.15;
    if (j3) j3.rotation.x = curl * 0.66;
  }

  // Aim thumb cleanly onto back center of the guitar neck
  const t1 = model.getObjectByName('LeftHandThumb1');
  const t2 = model.getObjectByName('LeftHandThumb2');
  const t3 = model.getObjectByName('LeftHandThumb3');
  if (t1 && t2 && t3) {
    tmpThumbTarget.copy(neckBackLocalPos).applyMatrix4(guitarWorldMatrix);
    t1.getWorldPosition(tmpBoneWorld);
    tmpAim.copy(tmpThumbTarget).sub(tmpBoneWorld);
    aimBoneWorldDirection(t1, t2, tmpAim);
    t2.getWorldPosition(tmpBoneWorld);
    tmpAim.copy(tmpThumbTarget).sub(tmpBoneWorld);
    aimBoneWorldDirection(t2, t3, tmpAim);
  }
}

const tmpIdx2 = new THREE.Vector3();
const tmpIdx3 = new THREE.Vector3();
const tmpTh4 = new THREE.Vector3();
const tmpPinch = new THREE.Vector3();
const tmpPickX = new THREE.Vector3();
const tmpPickY = new THREE.Vector3();
const tmpPickZ = new THREE.Vector3();
const tmpPickMat = new THREE.Matrix4();

/**
 * Node-verified Right Picking Grip:
 * Curls Index and Thumb into a physically touching (<4mm) plectrum pinch and
 * locks the 3D pick directly at the pinch midpoint oriented toward the strings.
 */
export function applyRightPickPinchPose(
  model: THREE.Object3D,
  pickObj: THREE.Object3D | undefined,
  strumEnergy: number,
  guitarWorldQuat: THREE.Quaternion
): void {
  const openBoost = strumEnergy * 0.06;

  const i1 = model.getObjectByName('RightHandIndex1');
  const i2 = model.getObjectByName('RightHandIndex2');
  const i3 = model.getObjectByName('RightHandIndex3');
  if (i1) i1.rotation.set(0.65 - openBoost, 0, -0.05);
  if (i2) i2.rotation.set(0.95, 0, 0);
  if (i3) i3.rotation.set(0.55, 0, 0);

  const midCurls = [0.88, 0.94, 0.98] as const;
  for (let i = 1; i < FINGERS.length; i++) {
    const fg = FINGERS[i];
    const base = midCurls[i - 1] - openBoost;
    const j1 = model.getObjectByName(`RightHand${fg}1`);
    const j2 = model.getObjectByName(`RightHand${fg}2`);
    const j3 = model.getObjectByName(`RightHand${fg}3`);
    if (j1) j1.rotation.set(base * 0.72, 0, 0);
    if (j2) j2.rotation.set(base * 0.85, 0, 0);
    if (j3) j3.rotation.set(base * 0.52, 0, 0);
  }

  const th1 = model.getObjectByName('RightHandThumb1');
  const th2 = model.getObjectByName('RightHandThumb2');
  const thTip = model.getObjectByName('RightHandThumb4') ?? model.getObjectByName('RightHandThumb3');
  if (!i2 || !i3 || !th1 || !th2 || !thTip) return;

  model.updateMatrixWorld(true);
  i2.getWorldPosition(tmpIdx2);
  i3.getWorldPosition(tmpIdx3);
  tmpPinch.copy(tmpIdx2).lerp(tmpIdx3, 0.5);

  th1.getWorldPosition(tmpBoneWorld);
  tmpAim.copy(tmpPinch).sub(tmpBoneWorld);
  aimBoneWorldDirection(th1, th2, tmpAim);
  th2.getWorldPosition(tmpBoneWorld);
  tmpAim.copy(tmpPinch).sub(tmpBoneWorld);
  aimBoneWorldDirection(th2, thTip, tmpAim);

  if (pickObj && pickObj.parent) {
    model.updateMatrixWorld(true);
    i2.getWorldPosition(tmpIdx2);
    i3.getWorldPosition(tmpIdx3);
    thTip.getWorldPosition(tmpTh4);
    tmpPinch.copy(tmpIdx2).lerp(tmpIdx3, 0.5).lerp(tmpTh4, 0.45);

    // Orient pick flat face clamped between thumb & index with pointed tip aimed down (-Z_G) onto strings
    tmpPickY.set(0.1, 0.15, 0.98).normalize().applyQuaternion(guitarWorldQuat); // base toward thumb top (+Z_G)
    tmpPickZ.set(0.85, -0.45, -0.15).normalize().applyQuaternion(guitarWorldQuat); // flat face normal between fingers
    tmpPickX.crossVectors(tmpPickY, tmpPickZ).normalize();
    tmpPickZ.crossVectors(tmpPickX, tmpPickY).normalize();
    tmpPickMat.makeBasis(tmpPickX, tmpPickY, tmpPickZ);

    pickObj.parent.updateMatrixWorld(true);
    tmpAim.copy(tmpPinch);
    pickObj.parent.worldToLocal(tmpAim);
    pickObj.position.copy(tmpAim);

    pickObj.parent.getWorldQuaternion(tmpPWQ);
    pickObj.quaternion.copy(tmpPWQ.invert().multiply(tmpQDelta.setFromRotationMatrix(tmpPickMat)));
  }
}
