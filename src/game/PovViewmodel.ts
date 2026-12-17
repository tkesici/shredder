import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  alignBoneBasisYZ,
  applyGuitarFingerCurl,
  solveTwoBoneArmIK,
} from '../engine/HumanIK';
import type { LoadedConcertAssets } from './AssetLoader';

/**
 * True Full-Body First-Person (POV) Guitar Viewmodel:
 * - Filters SkinnedMesh geometry to keep ONLY real photo-textured Rocketbox arms,
 *   t-shirt sleeves, wrists, and 10 articulated fingers (zero head/collar clipping).
 * - Aligns ForeArm + Hand using shared YZ basis (alignBoneBasisYZ) so wrists have
 *   zero candy-wrapper twist, left palm cups behind/under the neck onto frets, and
 *   right hand rests naturally over the middle/bridge pickups.
 */
export class PovViewmodel {
  public readonly root = new THREE.Group();
  private readonly swayPivot = new THREE.Group();
  private readonly bodyModel: THREE.Group;
  private readonly guitarGroup: THREE.Group;

  private readonly lArm: THREE.Object3D | undefined;
  private readonly lFore: THREE.Object3D | undefined;
  private readonly lHand: THREE.Object3D | undefined;
  private readonly rArm: THREE.Object3D | undefined;
  private readonly rFore: THREE.Object3D | undefined;
  private readonly rHand: THREE.Object3D | undefined;

  private readonly leftGripAnchor = new THREE.Object3D();
  private readonly rightPickAnchor = new THREE.Object3D();

  private readonly stringLines: THREE.Mesh[] = [];
  private readonly stringTimers = [0, 0, 0, 0, 0, 0];

  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpForePos = new THREE.Vector3();
  private readonly tmpHandPos = new THREE.Vector3();
  private readonly tmpForeDir = new THREE.Vector3();
  private readonly tmpFingerDir = new THREE.Vector3();
  private readonly tmpPalmNorm = new THREE.Vector3();
  private readonly tmpPole = new THREE.Vector3();
  private readonly camWorldQ = new THREE.Quaternion();
  private readonly guitarWorldQ = new THREE.Quaternion();

  private strumEnergy = 0;
  private strumDir = 1;
  private targetFretSlide = 0.35;
  private currentFretSlide = 0.35;
  private walkTime = 0;
  private lookLagX = 0;
  private lookLagY = 0;

  constructor(assets: LoadedConcertAssets) {
    this.root.visible = false;
    this.root.add(this.swayPivot);

    this.bodyModel = SkeletonUtils.clone(assets.guitaristTemplate) as THREE.Group;
    this.bodyModel.rotation.y = Math.PI;
    // Position shoulders comfortably behind/below lens so arms arch naturally above guitar body
    this.bodyModel.position.set(0, -1.52, -0.12);

    // Keep ONLY real sleeves, forearms, wrists & hands in POV
    this.bodyModel.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      if (/^h_(L|R|Teeth)/i.test(m.name)) {
        m.visible = false;
        return;
      }
      m.castShadow = false;
      m.frustumCulled = false;

      const skinned = m as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh && skinned.skeleton && skinned.geometry.index) {
        const armBoneIndices = new Set<number>();
        skinned.skeleton.bones.forEach((b, idx) => {
          if (/^(Left|Right)(Arm|ForeArm|Hand)/.test(b.name)) {
            armBoneIndices.add(idx);
          }
        });

        const geo = skinned.geometry.clone();
        const idxAttr = geo.index!;
        const skinIdx = geo.attributes.skinIndex;
        const skinWt = geo.attributes.skinWeight;

        const isArmVertex = (vIdx: number): boolean => {
          let armWeight = 0;
          for (let k = 0; k < 4; k++) {
            const bIdx =
              k === 0
                ? skinIdx.getX(vIdx)
                : k === 1
                  ? skinIdx.getY(vIdx)
                  : k === 2
                    ? skinIdx.getZ(vIdx)
                    : skinIdx.getW(vIdx);
            const wt =
              k === 0
                ? skinWt.getX(vIdx)
                : k === 1
                  ? skinWt.getY(vIdx)
                  : k === 2
                    ? skinWt.getZ(vIdx)
                    : skinWt.getW(vIdx);
            if (armBoneIndices.has(Math.round(bIdx))) {
              armWeight += wt;
            }
          }
          return armWeight >= 0.35;
        };

        const keptIndices: number[] = [];
        for (let i = 0; i < idxAttr.count; i += 3) {
          const a = idxAttr.getX(i);
          const b = idxAttr.getX(i + 1);
          const c = idxAttr.getX(i + 2);
          if (isArmVertex(a) && isArmVertex(b) && isArmVertex(c)) {
            keptIndices.push(a, b, c);
          }
        }
        geo.setIndex(keptIndices);
        skinned.geometry = geo;
      }
    });

    this.swayPivot.add(this.bodyModel);

    this.lArm = this.bodyModel.getObjectByName('LeftArm');
    this.lFore = this.bodyModel.getObjectByName('LeftForeArm');
    this.lHand = this.bodyModel.getObjectByName('LeftHand');
    this.rArm = this.bodyModel.getObjectByName('RightArm');
    this.rFore = this.bodyModel.getObjectByName('RightForeArm');
    this.rHand = this.bodyModel.getObjectByName('RightHand');

    // Frame full guitar cleanly above bottom stomp strip
    this.guitarGroup = assets.electricGuitar.clone();
    this.guitarGroup.rotation.order = 'YXZ';
    this.guitarGroup.position.set(-0.02, -0.165, -0.58);
    this.guitarGroup.rotation.set(-0.84, -0.2, -0.18);
    this.guitarGroup.scale.multiplyScalar(0.73);
    this.swayPivot.add(this.guitarGroup);

    // Left wrist sits cleanly behind/under neck so thumb & palm never clip into fretboard edge
    this.leftGripAnchor.position.set(-0.22, -0.065, -0.048);
    // Right wrist rests high above the lower-rear body (+Z_guitar = +0.122) so picking fingers land over middle/bridge pickups without clipping the pickguard
    this.rightPickAnchor.position.set(0.45, 0.08, 0.122);
    this.guitarGroup.add(this.leftGripAnchor, this.rightPickAnchor);

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.72,
      });
      const str = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.0024, 0.0024), mat);
      str.position.set(-0.04, -0.017 + i * 0.007, 0.028);
      this.guitarGroup.add(str);
      this.stringLines.push(str);
    }
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public addLookInertia(deltaYaw: number, deltaPitch: number): void {
    this.lookLagX = THREE.MathUtils.clamp(this.lookLagX + deltaYaw * 0.18, -0.03, 0.03);
    this.lookLagY = THREE.MathUtils.clamp(this.lookLagY + deltaPitch * 0.18, -0.025, 0.025);
  }

  public triggerStrum(direction: 'down' | 'up' = 'down', fretRatio = 0.45): void {
    this.strumEnergy = 1.0;
    this.strumDir = direction === 'down' ? 1 : -1;
    this.targetFretSlide = fretRatio;
    for (let i = 0; i < 6; i++) {
      this.stringTimers[i] = 0.36;
    }
  }

  public triggerStringPluck(stringIdx: number, fretRatio = 0.5): void {
    this.strumEnergy = Math.max(this.strumEnergy, 0.72);
    this.targetFretSlide = fretRatio;
    if (stringIdx >= 0 && stringIdx < 6) {
      this.stringTimers[stringIdx] = 0.42;
    }
  }

  public update(dt: number, moveSpeedRatio: number, beatPulse: number): void {
    if (!this.root.visible) return;

    this.walkTime += dt * (moveSpeedRatio > 0.05 ? 9.5 : 1.8);
    const bobAmp = moveSpeedRatio > 0.05 ? 0.014 * moveSpeedRatio : 0.003;
    const swayX = Math.cos(this.walkTime * 0.5) * bobAmp * 1.2;
    const swayY = Math.abs(Math.sin(this.walkTime)) * bobAmp + beatPulse * 0.005;

    this.lookLagX = THREE.MathUtils.lerp(this.lookLagX, 0, Math.min(1, dt * 10));
    this.lookLagY = THREE.MathUtils.lerp(this.lookLagY, 0, Math.min(1, dt * 10));

    this.strumEnergy = Math.max(0, this.strumEnergy - dt * 3.8);
    this.currentFretSlide = THREE.MathUtils.lerp(
      this.currentFretSlide,
      this.targetFretSlide,
      Math.min(1, dt * 14)
    );

    this.swayPivot.position.set(
      swayX - this.lookLagX,
      -swayY + this.lookLagY - this.strumEnergy * 0.009,
      this.strumEnergy * 0.01
    );
    this.swayPivot.rotation.set(
      this.strumEnergy * 0.03,
      this.lookLagX * 0.3,
      swayX * 0.3
    );

    this.leftGripAnchor.position.x = -0.14 - this.currentFretSlide * 0.2;
    const strumSweep =
      Math.sin((1 - this.strumEnergy) * Math.PI * 1.5) * 0.045 * this.strumEnergy * this.strumDir;
    this.rightPickAnchor.position.y = 0.08 - strumSweep;

    this.root.updateMatrixWorld(true);
    this.root.getWorldQuaternion(this.camWorldQ);
    this.guitarGroup.getWorldQuaternion(this.guitarWorldQ);

    this.bodyModel.traverse((obj) => {
      if (obj.name.includes('Hand') && /(Index|Middle|Ring|Pinky|Thumb)(1|2|3)$/.test(obj.name)) {
        obj.rotation.set(0, 0, 0);
      }
    });

    // 1. Left Arm IK + Twist-Free Basis Alignment
    this.leftGripAnchor.getWorldPosition(this.tmpTarget);
    this.tmpPole.set(-0.55, -1.0, 0.1).applyQuaternion(this.camWorldQ);
    solveTwoBoneArmIK(this.lArm, this.lFore, this.lHand, this.tmpTarget, this.tmpPole);

    if (this.lFore && this.lHand) {
      this.lFore.getWorldPosition(this.tmpForePos);
      this.lHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(0, 0.1, 1).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir.set(0.08, 0.99, 0.1).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lHand, this.tmpFingerDir, this.tmpPalmNorm);
    }
    applyGuitarFingerCurl(this.bodyModel, 'Left', 1.72, 0.08);

    // 2. Right Arm IK (elbow elevated onto upper bout so forearm stays above pickguard!)
    this.rightPickAnchor.getWorldPosition(this.tmpTarget);
    this.tmpPole.set(0.55, 0.65, 0.35).applyQuaternion(this.camWorldQ);
    solveTwoBoneArmIK(this.rArm, this.rFore, this.rHand, this.tmpTarget, this.tmpPole);

    if (this.rFore && this.rHand) {
      this.rFore.getWorldPosition(this.tmpForePos);
      this.rHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(0, 0.15, -1).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir
        .set(-0.72, -0.68 - strumSweep * 2.2, -0.06)
        .normalize()
        .applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rHand, this.tmpFingerDir, this.tmpPalmNorm);
    }
    applyGuitarFingerCurl(this.bodyModel, 'Right', 0.42);

    for (let i = 0; i < 6; i++) {
      this.stringTimers[i] = Math.max(0, this.stringTimers[i] - dt);
      const t = this.stringTimers[i];
      const mat = this.stringLines[i].material as THREE.MeshBasicMaterial;
      if (t > 0) {
        mat.color.setHex(0xfef08a);
        mat.opacity = 0.95;
        this.stringLines[i].scale.y = 1 + Math.sin(this.walkTime * 22 + i) * t * 2.4;
      } else {
        mat.color.setHex(0xe2e8f0);
        mat.opacity = 0.68;
        this.stringLines[i].scale.y = 1;
      }
    }
  }
}
