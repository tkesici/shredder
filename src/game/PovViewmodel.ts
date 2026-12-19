import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  alignBoneBasisYZ,
  applyLeftFretHandPose,
  applyRightPickHandPose,
  resetFingerRotations,
  solveTwoBoneArmIK,
} from '../engine/HumanIK';
import type { GuitarGeometrySpec, NormalizedGuitarAsset, StageAssets } from './AssetLoader';

function createGuitarPickMesh(): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.015);
  shape.bezierCurveTo(0.013, -0.004, 0.012, 0.012, 0, 0.013);
  shape.bezierCurveTo(-0.012, 0.012, -0.013, -0.004, 0, -0.015);

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0012, bevelEnabled: false });
  geo.center();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xb45309,
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 0.9,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'GuitarPick';
  return mesh;
}

/**
 * First-Person (POV) Guitar & Photorealistic Arm/Hand Viewmodel:
 * - Uses AvatarSDK stitched shirt cuffs, realistic skin, knuckle detail, and fingernails.
 * - Dynamically swaps any of the 4 measured guitars, reading exact GuitarGeometrySpec
 *   so left fingers fret cleanly along the real fretboard and right hand + 3D pick hover
 *   comfortably over the pickups without clipping any body or pickguard.
 */
export class PovViewmodel {
  public readonly root = new THREE.Group();
  private readonly swayPivot = new THREE.Group();
  private readonly bodyModel: THREE.Group;
  private readonly guitarMount = new THREE.Group();
  private guitarSpec: GuitarGeometrySpec;

  private readonly lArm: THREE.Object3D | undefined;
  private readonly lFore: THREE.Object3D | undefined;
  private readonly lHand: THREE.Object3D | undefined;
  private readonly rArm: THREE.Object3D | undefined;
  private readonly rFore: THREE.Object3D | undefined;
  private readonly rHand: THREE.Object3D | undefined;

  private readonly leftGripAnchor = new THREE.Object3D();
  private readonly rightPickAnchor = new THREE.Object3D();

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
  private targetFretSlide = 0.28;
  private currentFretSlide = 0.28;
  private chordShapeIdx = 0;
  private walkTime = 0;
  private lookLagX = 0;
  private lookLagY = 0;

  constructor(assets: StageAssets) {
    this.root.visible = false;
    this.root.add(this.swayPivot);

    this.bodyModel = SkeletonUtils.clone(assets.leadTemplate) as THREE.Group;
    this.bodyModel.rotation.y = Math.PI;
    // Adult torso height below eye lens (-1.49m puts shoulders right beneath lower peripheral edge)
    this.bodyModel.position.set(0, -1.49, -0.04);

    // Filter SkinnedMesh geometry to ONLY sleeves, forearms, wrists, and hands (zero torso/head blocking lens)
    this.bodyModel.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      if (/eyelash|eyeball|teeth|head/i.test(m.name)) {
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

    this.swayPivot.add(this.bodyModel);

    this.lArm = this.bodyModel.getObjectByName('LeftArm');
    this.lFore = this.bodyModel.getObjectByName('LeftForeArm');
    this.lHand = this.bodyModel.getObjectByName('LeftHand');
    this.rArm = this.bodyModel.getObjectByName('RightArm');
    this.rFore = this.bodyModel.getObjectByName('RightForeArm');
    this.rHand = this.bodyModel.getObjectByName('RightHand');

    // Attach 3D Tortoiseshell Guitar Pick into Right Index finger/thumb pinch
    const rIdx2 = this.bodyModel.getObjectByName('RightHandIndex2');
    if (rIdx2) {
      const pick = createGuitarPickMesh();
      pick.position.set(0.004, 0.022, 0.014);
      pick.rotation.set(0.35, 0.25, -0.4);
      rIdx2.add(pick);
    }

    // Ergonomic lower-third POV slung pose:
    // rotX(-1.26) tilts fretboard & pickguard ~72 deg upward so front strings & pickups read cleanly
    // without catching full overhead specular glare; rotZ(+0.28) angles neck comfortably upward-left!
    this.guitarMount.rotation.order = 'YXZ';
    this.guitarMount.position.set(0.06, -0.23, -0.58);
    this.guitarMount.rotation.set(-1.26, Math.PI - 0.3, 0.28);
    this.guitarMount.scale.setScalar(0.92);
    this.swayPivot.add(this.guitarMount);

    this.guitarSpec = assets.initialGuitar.spec;
    this.guitarMount.add(this.leftGripAnchor, this.rightPickAnchor);
    this.setGuitar(assets.initialGuitar);
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    for (let i = this.guitarMount.children.length - 1; i >= 0; i--) {
      const c = this.guitarMount.children[i];
      if (c !== this.leftGripAnchor && c !== this.rightPickAnchor) {
        this.guitarMount.remove(c);
      }
    }
    const clone = guitar.root.clone();
    this.guitarMount.add(clone);
    this.guitarSpec = guitar.spec;
    this.updateAnchorBaseline();
  }

  private updateAnchorBaseline(): void {
    const s = this.guitarSpec;
    // Left palm heel sits tucked tightly under lower neck edge so curled fingertips land onto frets
    const fretX = THREE.MathUtils.lerp(s.nutX, s.fret12X, this.currentFretSlide);
    this.leftGripAnchor.position.set(fretX - 0.015, s.neckBottomY - 0.014, s.neckBackZ + 0.002);

    // Right wrist floats cleanly over pickups (+Z = frontZ + 0.072m) with trailing fingers clear of pickguard
    this.rightPickAnchor.position.set(s.pickupX - 0.035, 0.09, s.frontZ + 0.072);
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

    // 1. Left Arm IK: wrist enters beneath lower neck edge, knuckles arch +0.05m IN FRONT (+Z_G)
    //    and curled distal fingers press directly ONTO the front fretboard strings!
    this.leftGripAnchor.getWorldPosition(this.tmpTarget);
    this.tmpPole.set(-0.32, -1.0, 0.25).applyQuaternion(this.camWorldQ);
    solveTwoBoneArmIK(this.lArm, this.lFore, this.lHand, this.tmpTarget, this.tmpPole);

    if (this.lFore && this.lHand) {
      this.lFore.getWorldPosition(this.tmpForePos);
      this.lHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(-0.14, 0.74, -0.66).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir.set(0.16, 0.62, 0.76).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lHand, this.tmpFingerDir, this.tmpPalmNorm);
    }
    applyLeftFretHandPose(this.bodyModel, this.chordShapeIdx, 0.7 + this.strumEnergy * 0.3);

    // 2. Right Arm IK: forearm drapes comfortably over upper rear bout, wrist hangs softly over pickups
    //    with Thumb+Index (+X_hand) on headstock/top side (+X_G) holding the 3D guitar pick!
    this.rightPickAnchor.getWorldPosition(this.tmpTarget);
    this.tmpPole.set(0.75, 0.35, 0.4).applyQuaternion(this.camWorldQ);
    solveTwoBoneArmIK(this.rArm, this.rFore, this.rHand, this.tmpTarget, this.tmpPole);

    if (this.rFore && this.rHand) {
      this.rFore.getWorldPosition(this.tmpForePos);
      this.rHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(-0.1, -0.28, -0.95).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir
        .set(0.55, -0.82 - strumSweep * 2.2, -0.14)
        .normalize()
        .applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rHand, this.tmpFingerDir, this.tmpPalmNorm);
    }
    applyRightPickHandPose(this.bodyModel, this.strumEnergy);
  }
}
