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
import { DynamicGuitarStrap, measureTorsoFit, type TorsoFit } from './GuitarStrap';
import { createGuitarPickMesh } from './PovViewmodel';

type AnimState = 'idle' | 'walk' | 'run';

/**
 * Full-Body Photorealistic Lead Guitarist (TPS, Front, & Launch Preview views):
 * - Swappable character rigs with real hair/outfit tinting, headwear & shades
 * - Analytical Left fretboard finger contact & Right Thumb-Index pick pinch
 */
export class GuitaristCharacter {
  public readonly root = new THREE.Group();
  private model!: THREE.Group;
  private mixer!: THREE.AnimationMixer;
  private actions!: Record<AnimState, THREE.AnimationAction>;
  private currentState: AnimState = 'idle';

  private readonly guitarPivot = new THREE.Group();
  private readonly guitarMount = new THREE.Group();
  private readonly guitarModelSlot = new THREE.Group();
  private readonly strapRig: DynamicGuitarStrap;
  private readonly pickMesh: THREE.Mesh;
  private guitarSpec: GuitarGeometrySpec;

  private readonly leftGripAnchor = new THREE.Object3D();
  private readonly rightPickAnchor = new THREE.Object3D();

  private spine1: THREE.Object3D | undefined;
  private headBone: THREE.Object3D | undefined;
  private lArm: THREE.Object3D | undefined;
  private lFore: THREE.Object3D | undefined;
  private lHand: THREE.Object3D | undefined;
  private rArm: THREE.Object3D | undefined;
  private rFore: THREE.Object3D | undefined;
  private rHand: THREE.Object3D | undefined;

  private strumEnergy = 0;
  private strumDir = 1;
  private targetFretSlide = 0.28;
  private fretSlide = 0.28;
  private chordShapeIdx = 0;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private rockPoseTimer = 0;

  private torsoFit: TorsoFit | null = null;

  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpForePos = new THREE.Vector3();
  private readonly tmpHandPos = new THREE.Vector3();
  private readonly tmpForeDir = new THREE.Vector3();
  private readonly tmpPalmNorm = new THREE.Vector3();
  private readonly tmpFingerDir = new THREE.Vector3();
  private readonly tmpPole = new THREE.Vector3();
  private readonly tmpThumbBack = new THREE.Vector3();
  private readonly guitarWorldQ = new THREE.Quaternion();

  constructor(assets: StageAssets, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
    this.guitarMount.rotation.order = 'ZYX';
    this.guitarMount.rotation.set(-0.08, -0.16, 0.34);
    this.guitarPivot.add(this.guitarMount);

    this.strapRig = new DynamicGuitarStrap(this.guitarMount);
    this.root.add(this.strapRig.group);

    this.pickMesh = createGuitarPickMesh();
    this.guitarPivot.add(this.pickMesh);

    this.guitarSpec = assets.initialGuitar.spec;
    this.guitarMount.add(this.guitarModelSlot, this.leftGripAnchor, this.rightPickAnchor);
    this.setGuitar(assets.initialGuitar);
    this.setCharacter(assets.initialCharacter, appearance);
    this.root.add(this.guitarPivot);
  }

  public setCharacter(charAsset: LoadedCharacterAsset, appearance: CharacterAppearance): void {
    const wasVisible = this.model ? this.model.visible : true;
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.model);
    }
    if (this.model) {
      this.root.remove(this.model);
    }

    this.model = SkeletonUtils.clone(charAsset.template) as THREE.Group;
    this.model.visible = wasVisible;
    this.root.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {
      idle: this.mixer.clipAction(charAsset.clips.idle),
      walk: this.mixer.clipAction(charAsset.clips.walk),
      run: this.mixer.clipAction(charAsset.clips.run),
    };
    this.currentState = 'idle';
    this.actions.idle.play();

    this.spine1 = this.model.getObjectByName('Spine1');
    this.headBone = this.model.getObjectByName('Head');
    this.lArm = this.model.getObjectByName('LeftArm');
    this.lFore = this.model.getObjectByName('LeftForeArm');
    this.lHand = this.model.getObjectByName('LeftHand');
    this.rArm = this.model.getObjectByName('RightArm');
    this.rFore = this.model.getObjectByName('RightForeArm');
    this.rHand = this.model.getObjectByName('RightHand');

    applyCharacterAppearance(this.model, appearance);
    this.torsoFit = measureTorsoFit(this.model);
  }

  public setAppearance(appearance: CharacterAppearance): void {
    if (this.model) {
      applyCharacterAppearance(this.model, appearance);
    }
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    this.guitarModelSlot.clear();
    this.guitarModelSlot.add(guitar.root.clone());
    this.guitarSpec = guitar.spec;
    this.strapRig.setGuitarDimensions(guitar.spec.length, guitar.spec.upperBoutY);
  }

  public setVisible(visible: boolean): void {
    this.model.visible = visible;
    this.guitarPivot.visible = visible;
    this.strapRig.group.visible = visible;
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
    nextAct.enabled = true;
    nextAct.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.16).play();
    prevAct.fadeOut(0.16);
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
      this.actions.run.timeScale = 0.95 + moveSpeedRatio * 0.3;
    } else if (moveSpeedRatio > 0.06) {
      this.setAnimState('walk');
      this.actions.walk.timeScale = 0.82 + moveSpeedRatio * 0.55;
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

    const s = this.guitarSpec;
    if (this.spine1) {
      this.spine1.getWorldPosition(this.tmpV1);
      this.root.worldToLocal(this.tmpV1);
      const sp1FrontOff = this.torsoFit ? this.torsoFit.sp1FrontOffset : 0.115;
      const bodyBackClearance = Math.max(0.052, s.frontZ + 0.015);
      this.guitarPivot.position.set(
        this.tmpV1.x + 0.025,
        this.tmpV1.y - 0.075,
        this.tmpV1.z + sp1FrontOff + bodyBackClearance
      );
      this.guitarPivot.rotation.set(
        -0.06 + this.strumEnergy * 0.03,
        0,
        this.rockPoseTimer > 0 ? 0.18 : this.strumEnergy * 0.04
      );
    }

    const fretX = THREE.MathUtils.lerp(s.nutX, s.fret12X, this.fretSlide);
    this.leftGripAnchor.position.set(fretX - 0.015, s.neckBottomY - 0.044, s.neckBackZ + 0.002);

    const strumSweep =
      Math.sin((1 - this.strumEnergy) * Math.PI * 1.45) * 0.038 * this.strumEnergy * this.strumDir;
    this.rightPickAnchor.position.set(s.pickupX - 0.025, 0.072 - strumSweep, s.frontZ + 0.036);

    this.guitarMount.updateMatrixWorld(true);
    this.guitarMount.getWorldQuaternion(this.guitarWorldQ);

    // Left Arm IK + Analytical Fretboard Touch
    this.leftGripAnchor.getWorldPosition(this.tmpV1);
    this.tmpPole.set(0.45, -0.95, -0.18).applyQuaternion(this.root.quaternion);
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

    // Right Arm IK + Locked Pinch (clears upper body bevel without jutting forward)
    this.rightPickAnchor.getWorldPosition(this.tmpV1);
    this.tmpPole.set(-0.78, 0.36, -0.34).applyQuaternion(this.root.quaternion);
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
    this.strapRig.update(this.root, this.model);
  }
}
