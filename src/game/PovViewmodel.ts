import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  alignBoneBasisYZ,
  applyLeftFretHandPose,
  applyRightPickPinchPose,
  resetFingerRotations,
  solveTwoBoneArmIK,
} from '../engine/HumanIK';
import type { GuitarGeometrySpec, LoadedCharacterAsset, NormalizedGuitarAsset, StageAssets } from './AssetLoader';
import { applyCharacterAppearance, DEFAULT_APPEARANCE, type CharacterAppearance } from './CharacterCustomizer';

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

/**
 * First-Person (POV) Guitar & Hand Viewmodel:
 * - Supports swappable character sleeves/skin and matching outfit colors
 * - Analytical Left fretboard touch & Right Thumb-Index pick pinch
 */
export class PovViewmodel {
  public readonly root = new THREE.Group();
  private readonly swayPivot = new THREE.Group();
  private bodyModel!: THREE.Group;
  private readonly guitarMount = new THREE.Group();
  private readonly pickMesh: THREE.Mesh;
  private guitarSpec: GuitarGeometrySpec;

  private lArm: THREE.Object3D | undefined;
  private lFore: THREE.Object3D | undefined;
  private lHand: THREE.Object3D | undefined;
  private rArm: THREE.Object3D | undefined;
  private rFore: THREE.Object3D | undefined;
  private rHand: THREE.Object3D | undefined;

  private readonly leftGripAnchor = new THREE.Object3D();
  private readonly rightPickAnchor = new THREE.Object3D();

  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpForePos = new THREE.Vector3();
  private readonly tmpHandPos = new THREE.Vector3();
  private readonly tmpForeDir = new THREE.Vector3();
  private readonly tmpFingerDir = new THREE.Vector3();
  private readonly tmpPalmNorm = new THREE.Vector3();
  private readonly tmpPole = new THREE.Vector3();
  private readonly tmpThumbBack = new THREE.Vector3();
  private readonly camWorldQ = new THREE.Quaternion();
  private readonly guitarWorldQ = new THREE.Quaternion();

  private strumEnergy = 0;
  private strumDir = 1;
  private targetFretSlide = 0.28;
  private currentFretSlide = 0.28;
  private chordShapeIdx = 0;
  private walkTime = 0;
  private lookLagX = 0;
  private lookLagY = 0;

  constructor(assets: StageAssets, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
    this.root.visible = false;
    this.root.add(this.swayPivot);

    this.pickMesh = createGuitarPickMesh();
    this.swayPivot.add(this.pickMesh);

    this.guitarMount.rotation.order = 'YXZ';
    this.guitarMount.position.set(0.06, -0.22, -0.45);
    this.guitarMount.rotation.set(-1.14, Math.PI - 0.34, 0.24);
    this.guitarMount.scale.setScalar(0.88);
    this.swayPivot.add(this.guitarMount);

    this.guitarSpec = assets.initialGuitar.spec;
    this.guitarMount.add(this.leftGripAnchor, this.rightPickAnchor);
    this.setGuitar(assets.initialGuitar);
    this.setCharacter(assets.initialCharacter, appearance);
  }

  public setCharacter(charAsset: LoadedCharacterAsset, appearance: CharacterAppearance): void {
    if (this.bodyModel) {
      this.swayPivot.remove(this.bodyModel);
    }

    const nextBody = SkeletonUtils.clone(charAsset.template) as THREE.Group;
    nextBody.rotation.y = Math.PI;
    nextBody.position.set(0, -1.48, -0.13);

    nextBody.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      if (/eyelash|eyeball|eye|teeth|tongue|head|hair|ponytail|brow/i.test(m.name)) {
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
          let w = 0;
          for (let k = 0; k < 4; k++) {
            const bIdx = k === 0 ? skinIdx.getX(vIdx) : k === 1 ? skinIdx.getY(vIdx) : k === 2 ? skinIdx.getZ(vIdx) : skinIdx.getW(vIdx);
            const wt = k === 0 ? skinWt.getX(vIdx) : k === 1 ? skinWt.getY(vIdx) : k === 2 ? skinWt.getZ(vIdx) : skinWt.getW(vIdx);
            if (armBoneIndices.has(Math.round(bIdx))) w += wt;
          }
          return w >= 0.45;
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

    this.bodyModel = nextBody;
    this.swayPivot.add(this.bodyModel);

    this.lArm = this.bodyModel.getObjectByName('LeftArm');
    this.lFore = this.bodyModel.getObjectByName('LeftForeArm');
    this.lHand = this.bodyModel.getObjectByName('LeftHand');
    this.rArm = this.bodyModel.getObjectByName('RightArm');
    this.rFore = this.bodyModel.getObjectByName('RightForeArm');
    this.rHand = this.bodyModel.getObjectByName('RightHand');

    applyCharacterAppearance(this.bodyModel, appearance, { skipHeadAccessories: true });
  }

  public setAppearance(appearance: CharacterAppearance): void {
    if (this.bodyModel) {
      applyCharacterAppearance(this.bodyModel, appearance, { skipHeadAccessories: true });
    }
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    for (let i = this.guitarMount.children.length - 1; i >= 0; i--) {
      const c = this.guitarMount.children[i];
      if (c !== this.leftGripAnchor && c !== this.rightPickAnchor) {
        this.guitarMount.remove(c);
      }
    }
    this.guitarMount.add(guitar.root.clone());
    this.guitarSpec = guitar.spec;
    this.updateAnchorBaseline();
  }

  private updateAnchorBaseline(): void {
    const s = this.guitarSpec;
    const fretX = THREE.MathUtils.lerp(s.nutX, s.fret12X, this.currentFretSlide);
    this.leftGripAnchor.position.set(fretX - 0.012, s.neckBottomY - 0.06, s.neckBackZ - 0.008);
    this.rightPickAnchor.position.set(s.pickupX - 0.022, 0.052, s.frontZ + 0.044);
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public addLookInertia(deltaYaw: number, deltaPitch: number): void {
    this.lookLagX = THREE.MathUtils.clamp(this.lookLagX + deltaYaw * 0.14, -0.025, 0.025);
    this.lookLagY = THREE.MathUtils.clamp(this.lookLagY + deltaPitch * 0.14, -0.02, 0.02);
  }

  public triggerStrum(direction: 'down' | 'up' = 'down', fretRatio = 0.28, chordIdx = 0): void {
    this.strumEnergy = 1.0;
    this.strumDir = direction === 'down' ? 1 : -1;
    this.targetFretSlide = fretRatio;
    this.chordShapeIdx = chordIdx;
  }

  public triggerStringPluck(_stringIdx: number, fretRatio = 0.35, chordIdx = 0): void {
    this.strumEnergy = Math.max(this.strumEnergy, 0.72);
    this.targetFretSlide = fretRatio;
    this.chordShapeIdx = chordIdx;
  }

  public update(dt: number, moveSpeedRatio: number, beatPulse: number): void {
    if (!this.root.visible) return;

    this.walkTime += dt * (moveSpeedRatio > 0.05 ? 9.0 : 1.6);
    const bobAmp = moveSpeedRatio > 0.05 ? 0.012 * moveSpeedRatio : 0.0025;
    const swayX = Math.cos(this.walkTime * 0.5) * bobAmp * 1.1;
    const swayY = Math.abs(Math.sin(this.walkTime)) * bobAmp + beatPulse * 0.004;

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
      -swayY + this.lookLagY - this.strumEnergy * 0.006,
      this.strumEnergy * 0.006
    );
    this.swayPivot.rotation.set(this.strumEnergy * 0.02, this.lookLagX * 0.25, swayX * 0.25);

    this.updateAnchorBaseline();
    const strumSweep =
      Math.sin((1 - this.strumEnergy) * Math.PI * 1.45) * 0.036 * this.strumEnergy * this.strumDir;
    this.rightPickAnchor.position.y -= strumSweep;

    this.root.updateMatrixWorld(true);
    this.root.getWorldQuaternion(this.camWorldQ);
    this.guitarMount.getWorldQuaternion(this.guitarWorldQ);
    resetFingerRotations(this.bodyModel);

    // 1. Left Arm IK + Analytical Fretboard Touch
    this.leftGripAnchor.getWorldPosition(this.tmpTarget);
    this.tmpPole.set(-0.35, -1.0, 0.15).applyQuaternion(this.camWorldQ);
    solveTwoBoneArmIK(this.lArm, this.lFore, this.lHand, this.tmpTarget, this.tmpPole);

    if (this.lFore && this.lHand) {
      this.lFore.getWorldPosition(this.tmpForePos);
      this.lHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(-0.08, 0.24, -0.97).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir.set(-0.04, 0.18, 0.98).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lHand, this.tmpFingerDir, this.tmpPalmNorm);
    }

    const activeFretX = THREE.MathUtils.lerp(this.guitarSpec.nutX, this.guitarSpec.fret12X, this.currentFretSlide);
    this.tmpThumbBack.set(activeFretX + 0.01, 0.004, this.guitarSpec.neckBackZ - 0.008);
    applyLeftFretHandPose(
      this.bodyModel,
      this.chordShapeIdx,
      0.7 + this.strumEnergy * 0.3,
      this.guitarMount.matrixWorld,
      this.tmpThumbBack
    );

    // 2. Right Arm IK + Locked Pinch
    this.rightPickAnchor.getWorldPosition(this.tmpTarget);
    this.tmpPole.set(0.68, 0.25, 0.42).applyQuaternion(this.camWorldQ);
    solveTwoBoneArmIK(this.rArm, this.rFore, this.rHand, this.tmpTarget, this.tmpPole);

    if (this.rFore && this.rHand) {
      this.rFore.getWorldPosition(this.tmpForePos);
      this.rHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(-0.12, -0.18, -0.97).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir
        .set(0.48, -0.78 - strumSweep * 2.2, -0.4)
        .normalize()
        .applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rHand, this.tmpFingerDir, this.tmpPalmNorm);
    }
    applyRightPickPinchPose(this.bodyModel, this.pickMesh, this.strumEnergy, this.guitarWorldQ);
  }
}
