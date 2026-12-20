import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  alignBoneBasisYZ,
  applyLeftFretHandPose,
  applyRightPickPinchPose,
  resetFingerRotations,
  solveTwoBoneArmIK,
} from '../engine/HumanIK';
import type { GuitarGeometrySpec, NormalizedGuitarAsset, StageAssets } from './AssetLoader';
import { createGuitarPickMesh } from './PovViewmodel';

type AnimState = 'idle' | 'walk' | 'run';

/**
 * Full-Body Photorealistic Lead Guitarist (TPS & Cinematic views):
 * - Shares exact analytical Left fretboard finger contact & Right Thumb-Index pick pinch with POV
 * - Flush leather strap connecting upper horn button over left shoulder around waist to tail pin
 */
export class GuitaristCharacter {
  public readonly root = new THREE.Group();
  private readonly model: THREE.Group;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<AnimState, THREE.AnimationAction>;
  private currentState: AnimState = 'idle';

  private readonly guitarPivot = new THREE.Group();
  private readonly guitarMount = new THREE.Group();
  private readonly pickMesh: THREE.Mesh;
  private guitarSpec: GuitarGeometrySpec;

  private readonly leftGripAnchor = new THREE.Object3D();
  private readonly rightPickAnchor = new THREE.Object3D();

  private readonly spine1: THREE.Object3D | undefined;
  private readonly headBone: THREE.Object3D | undefined;
  private readonly lArm: THREE.Object3D | undefined;
  private readonly lFore: THREE.Object3D | undefined;
  private readonly lHand: THREE.Object3D | undefined;
  private readonly rArm: THREE.Object3D | undefined;
  private readonly rFore: THREE.Object3D | undefined;
  private readonly rHand: THREE.Object3D | undefined;

  private strumEnergy = 0;
  private strumDir = 1;
  private targetFretSlide = 0.28;
  private fretSlide = 0.28;
  private chordShapeIdx = 0;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private rockPoseTimer = 0;

  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpForePos = new THREE.Vector3();
  private readonly tmpHandPos = new THREE.Vector3();
  private readonly tmpForeDir = new THREE.Vector3();
  private readonly tmpPalmNorm = new THREE.Vector3();
  private readonly tmpFingerDir = new THREE.Vector3();
  private readonly tmpPole = new THREE.Vector3();
  private readonly tmpThumbBack = new THREE.Vector3();
  private readonly guitarWorldQ = new THREE.Quaternion();

  constructor(assets: StageAssets) {
    this.model = SkeletonUtils.clone(assets.leadTemplate) as THREE.Group;
    this.root.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {
      idle: this.mixer.clipAction(assets.leadClips.idle),
      walk: this.mixer.clipAction(assets.leadClips.walk),
      run: this.mixer.clipAction(assets.leadClips.run),
    };
    this.actions.idle.play();

    this.spine1 = this.model.getObjectByName('Spine1');
    this.headBone = this.model.getObjectByName('Head');
    this.lArm = this.model.getObjectByName('LeftArm');
    this.lFore = this.model.getObjectByName('LeftForeArm');
    this.lHand = this.model.getObjectByName('LeftHand');
    this.rArm = this.model.getObjectByName('RightArm');
    this.rFore = this.model.getObjectByName('RightForeArm');
    this.rHand = this.model.getObjectByName('RightHand');

    this.guitarMount.rotation.order = 'ZYX';
    this.guitarMount.rotation.set(-0.08, 0.08, 0.34);
    this.guitarPivot.add(this.guitarMount);

    // Contoured leather guitar strap hugging chest/shoulder cleanly
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.8, metalness: 0.06 });
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06, 0.14, -0.015),
      new THREE.Vector3(0.11, 0.27, -0.07),
      new THREE.Vector3(0.09, 0.29, -0.19),
      new THREE.Vector3(-0.08, 0.14, -0.25),
      new THREE.Vector3(-0.28, -0.05, -0.17),
      new THREE.Vector3(-0.42, -0.09, -0.025),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 28, 0.011, 6, false), strapMat);
    strap.castShadow = true;
    this.guitarPivot.add(strap);

    this.pickMesh = createGuitarPickMesh();
    this.guitarPivot.add(this.pickMesh);

    this.guitarSpec = assets.initialGuitar.spec;
    this.guitarMount.add(this.leftGripAnchor, this.rightPickAnchor);
    this.setGuitar(assets.initialGuitar);
    this.root.add(this.guitarPivot);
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
  }

  public setVisible(visible: boolean): void {
    this.model.visible = visible;
    this.guitarPivot.visible = visible;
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

  public triggerRockJump(): boolean {
    if (this.jumpHeight > 0.05) return false;
    this.jumpVelocity = 5.6;
    this.rockPoseTimer = 0.8;
    this.triggerStrum('down', 0.45, this.chordShapeIdx);
    return true;
  }

  private setAnimState(next: AnimState): void {
    if (next === this.currentState) return;
    const prevAct = this.actions[this.currentState];
    const nextAct = this.actions[next];
    nextAct.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    prevAct.crossFadeTo(nextAct, 0.2, false);
    this.currentState = next;
  }

  public update(dt: number, moveSpeedRatio: number, isSprinting: boolean, beatPulse: number, hype: number): void {
    if (this.jumpHeight > 0 || this.jumpVelocity > 0) {
      this.jumpHeight += this.jumpVelocity * dt;
      this.jumpVelocity -= 17.5 * dt;
      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
      }
    }
    if (this.rockPoseTimer > 0) {
      this.rockPoseTimer = Math.max(0, this.rockPoseTimer - dt);
    }

    if (moveSpeedRatio > 0.65 && isSprinting) {
      this.setAnimState('run');
      this.actions.run.timeScale = 0.9 + moveSpeedRatio * 0.3;
    } else if (moveSpeedRatio > 0.08) {
      this.setAnimState('walk');
      this.actions.walk.timeScale = 0.78 + moveSpeedRatio * 0.55;
    } else {
      this.setAnimState('idle');
    }

    this.mixer.update(dt);
    this.model.position.y = this.jumpHeight;

    this.strumEnergy = Math.max(0, this.strumEnergy - dt * 3.4);
    this.fretSlide = THREE.MathUtils.lerp(this.fretSlide, this.targetFretSlide, Math.min(1, dt * 12));

    if (!this.model.visible) return;

    this.model.updateMatrixWorld(true);
    resetFingerRotations(this.model);

    if (this.headBone) {
      const nod = beatPulse * 0.1 + this.strumEnergy * 0.08 + (this.rockPoseTimer > 0 ? -0.14 : 0);
      this.headBone.rotation.x += nod * (0.5 + hype * 0.5);
    }

    if (this.spine1) {
      this.spine1.getWorldPosition(this.tmpV1);
      this.root.worldToLocal(this.tmpV1);
      this.guitarPivot.position.set(this.tmpV1.x + 0.03, this.tmpV1.y - 0.05, this.tmpV1.z + 0.175);
      this.guitarPivot.rotation.set(
        -0.06 + this.strumEnergy * 0.03,
        0,
        this.rockPoseTimer > 0 ? 0.18 : this.strumEnergy * 0.04
      );
    }

    const s = this.guitarSpec;
    const fretX = THREE.MathUtils.lerp(s.nutX, s.fret12X, this.fretSlide);
    this.leftGripAnchor.position.set(fretX - 0.015, s.neckBottomY - 0.048, s.neckBackZ + 0.004);

    const strumSweep =
      Math.sin((1 - this.strumEnergy) * Math.PI * 1.45) * 0.04 * this.strumEnergy * this.strumDir;
    this.rightPickAnchor.position.set(s.pickupX - 0.035, 0.095 - strumSweep, s.frontZ + 0.08);

    this.guitarMount.updateMatrixWorld(true);
    this.guitarMount.getWorldQuaternion(this.guitarWorldQ);

    // Left Arm IK
    this.leftGripAnchor.getWorldPosition(this.tmpV1);
    this.tmpPole.set(0.42, -1.0, -0.2).applyQuaternion(this.root.quaternion);
    solveTwoBoneArmIK(this.lArm, this.lFore, this.lHand, this.tmpV1, this.tmpPole);

    if (this.lFore && this.lHand) {
      this.lFore.getWorldPosition(this.tmpForePos);
      this.lHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(-0.08, 0.24, -0.97).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir.set(-0.04, 0.32, 0.94).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.lHand, this.tmpFingerDir, this.tmpPalmNorm);
    }

    this.tmpThumbBack.set(fretX + 0.01, 0.004, s.neckBackZ - 0.008);
    applyLeftFretHandPose(
      this.model,
      this.chordShapeIdx,
      0.7 + this.strumEnergy * 0.3,
      this.guitarMount.matrixWorld,
      this.tmpThumbBack
    );

    // Right Arm IK + Locked Pinch
    this.rightPickAnchor.getWorldPosition(this.tmpV1);
    this.tmpPole.set(-0.68, 0.25, -0.35).applyQuaternion(this.root.quaternion);
    solveTwoBoneArmIK(this.rArm, this.rFore, this.rHand, this.tmpV1, this.tmpPole);

    if (this.rFore && this.rHand) {
      this.rFore.getWorldPosition(this.tmpForePos);
      this.rHand.getWorldPosition(this.tmpHandPos);
      this.tmpForeDir.copy(this.tmpHandPos).sub(this.tmpForePos).normalize();
      this.tmpPalmNorm.set(-0.1, -0.25, -0.96).normalize().applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rFore, this.tmpForeDir, this.tmpPalmNorm);

      this.tmpFingerDir
        .set(0.55, -0.82 - strumSweep * 2.2, -0.14)
        .normalize()
        .applyQuaternion(this.guitarWorldQ);
      alignBoneBasisYZ(this.rHand, this.tmpFingerDir, this.tmpPalmNorm);
    }
    applyRightPickPinchPose(this.model, this.pickMesh, this.strumEnergy, this.guitarWorldQ);
  }
}
