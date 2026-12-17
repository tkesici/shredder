import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { aimBoneWorldDirection, applyGuitarFingerCurl, solveTwoBoneArmIK } from '../engine/HumanIK';
import type { LoadedConcertAssets } from './AssetLoader';

type AnimState = 'idle' | 'walk' | 'run';

/**
 * Realistic Rocketbox skeletal lead guitarist (TPS / Cinematic views)
 * using 2-bone analytical IK + articulated finger curling onto the PBR electric guitar.
 */
export class GuitaristCharacter {
  public readonly root = new THREE.Group();
  private readonly model: THREE.Group;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<AnimState, THREE.AnimationAction>;
  private currentState: AnimState = 'idle';

  private readonly guitarPivot = new THREE.Group();
  private readonly guitarGroup: THREE.Group;
  private readonly leftGripAnchor = new THREE.Object3D();
  private readonly leftPalmAim = new THREE.Object3D();
  private readonly rightPickAnchor = new THREE.Object3D();
  private readonly rightPalmAim = new THREE.Object3D();
  private readonly stringLines: THREE.Mesh[] = [];
  private readonly stringTimers = [0, 0, 0, 0, 0, 0];

  private readonly spine1: THREE.Object3D | undefined;
  private readonly headBone: THREE.Object3D | undefined;
  private readonly lArm: THREE.Object3D | undefined;
  private readonly lFore: THREE.Object3D | undefined;
  private readonly lHand: THREE.Object3D | undefined;
  private readonly lMid1: THREE.Object3D | undefined;
  private readonly rArm: THREE.Object3D | undefined;
  private readonly rFore: THREE.Object3D | undefined;
  private readonly rHand: THREE.Object3D | undefined;
  private readonly rMid1: THREE.Object3D | undefined;

  private readonly shadowBlob: THREE.Mesh;

  private strumEnergy = 0;
  private strumDir = 1;
  private fretSlide = 0.45;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private rockPoseTimer = 0;

  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpPole = new THREE.Vector3();

  constructor(assets: LoadedConcertAssets) {
    const shadowGeo = new THREE.CircleGeometry(0.45, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.015;
    this.root.add(this.shadowBlob);

    this.model = SkeletonUtils.clone(assets.guitaristTemplate) as THREE.Group;
    this.root.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {
      idle: this.mixer.clipAction(assets.guitaristClips.idle),
      walk: this.mixer.clipAction(assets.guitaristClips.walk),
      run: this.mixer.clipAction(assets.guitaristClips.run),
    };
    this.actions.idle.play();

    this.spine1 = this.model.getObjectByName('Spine1');
    this.headBone = this.model.getObjectByName('Head');
    this.lArm = this.model.getObjectByName('LeftArm');
    this.lFore = this.model.getObjectByName('LeftForeArm');
    this.lHand = this.model.getObjectByName('LeftHand');
    this.lMid1 = this.model.getObjectByName('LeftHandMiddle1');
    this.rArm = this.model.getObjectByName('RightArm');
    this.rFore = this.model.getObjectByName('RightForeArm');
    this.rHand = this.model.getObjectByName('RightHand');
    this.rMid1 = this.model.getObjectByName('RightHandMiddle1');

    // Right-handed strap pose: Body at -X, Neck angling up-left (+X, +Y), FrontFace +Z
    this.guitarGroup = assets.electricGuitar.clone();
    this.guitarGroup.rotation.order = 'ZYX';
    this.guitarGroup.rotation.set(0.06, 0.1, Math.PI - 0.36);
    this.guitarPivot.add(this.guitarGroup);

    // IK Hand Targets in guitar local space (Body = +X, Neck = -X before Z=PI flip)
    this.leftGripAnchor.position.set(-0.22, 0.015, 0.01);
    this.leftPalmAim.position.set(-0.22, -0.07, 0.04);
    this.rightPickAnchor.position.set(0.18, 0.03, 0.055);
    this.rightPalmAim.position.set(0.18, 0.12, 0.045);
    this.guitarGroup.add(
      this.leftGripAnchor,
      this.leftPalmAim,
      this.rightPickAnchor,
      this.rightPalmAim
    );

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.5,
      });
      const str = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.004, 0.004), mat);
      str.position.set(-0.04, -0.02 + i * 0.0075, 0.032);
      this.guitarGroup.add(str);
      this.stringLines.push(str);
    }

    this.root.add(this.guitarPivot);
  }

  public setVisible(visible: boolean): void {
    this.model.visible = visible;
    this.guitarPivot.visible = visible;
  }

  public triggerStrum(direction: 'down' | 'up' = 'down', fretRatio = 0.45): void {
    this.strumEnergy = 1.0;
    this.strumDir = direction === 'down' ? 1 : -1;
    this.fretSlide = fretRatio;
    for (let i = 0; i < 6; i++) {
      this.stringTimers[i] = 0.35;
    }
  }

  public triggerStringPluck(stringIdx: number, fretRatio = 0.5): void {
    this.strumEnergy = Math.max(this.strumEnergy, 0.7);
    this.fretSlide = fretRatio;
    if (stringIdx >= 0 && stringIdx < 6) {
      this.stringTimers[stringIdx] = 0.42;
    }
  }

  public triggerRockJump(): boolean {
    if (this.jumpHeight > 0.05) return false;
    this.jumpVelocity = 6.5;
    this.rockPoseTimer = 0.85;
    this.triggerStrum('down', 0.7);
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
      this.jumpVelocity -= 18.0 * dt;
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
      this.actions.run.timeScale = 0.85 + moveSpeedRatio * 0.35;
    } else if (moveSpeedRatio > 0.08) {
      this.setAnimState('walk');
      this.actions.walk.timeScale = 0.75 + moveSpeedRatio * 0.65;
    } else {
      this.setAnimState('idle');
    }

    this.mixer.update(dt);

    this.model.position.y = this.jumpHeight;
    const shadowScale = Math.max(0.45, 1 - this.jumpHeight * 0.35);
    this.shadowBlob.scale.setScalar(shadowScale);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.48 * shadowScale;

    this.strumEnergy = Math.max(0, this.strumEnergy - dt * 3.4);

    if (this.model.visible) {
      this.model.updateMatrixWorld(true);

      if (this.headBone) {
        const nod = beatPulse * 0.14 + this.strumEnergy * 0.12 + (this.rockPoseTimer > 0 ? -0.16 : 0);
        this.headBone.rotation.z += nod * (0.5 + hype * 0.5);
      }

      if (this.spine1) {
        this.spine1.getWorldPosition(this.tmpV1);
        this.root.worldToLocal(this.tmpV1);
        this.guitarPivot.position.set(
          this.tmpV1.x + 0.04,
          this.tmpV1.y + 0.02,
          this.tmpV1.z + 0.24
        );
        this.guitarPivot.rotation.set(
          -0.08 + this.strumEnergy * 0.05,
          -0.06,
          this.rockPoseTimer > 0 ? 0.24 : this.strumEnergy * 0.06
        );
      }

      // Slide fret target & strum pick target
      this.leftGripAnchor.position.x = -0.14 - this.fretSlide * 0.2;
      this.leftPalmAim.position.x = this.leftGripAnchor.position.x;

      const strumY =
        Math.sin((1 - this.strumEnergy) * Math.PI * 1.5) * 0.08 * this.strumEnergy * this.strumDir;
      this.rightPickAnchor.position.y = 0.04 + strumY;
      this.rightPalmAim.position.y = 0.12 + strumY;

      this.guitarPivot.updateMatrixWorld(true);

      // Analytical 2-Bone IK for Left & Right arms
      this.leftGripAnchor.getWorldPosition(this.tmpV1);
      this.tmpPole.set(0.45, -1.0, -0.15).applyQuaternion(this.root.quaternion);
      solveTwoBoneArmIK(this.lArm, this.lFore, this.lHand, this.tmpV1, this.tmpPole);

      this.leftPalmAim.getWorldPosition(this.tmpV2);
      aimBoneWorldDirection(this.lHand, this.lMid1, this.tmpV2.sub(this.tmpV1), 0.9);
      applyGuitarFingerCurl(this.model, 'Left', 0.65, 0.08);

      this.rightPickAnchor.getWorldPosition(this.tmpV1);
      this.tmpPole.set(-0.55, -0.9, -0.15).applyQuaternion(this.root.quaternion);
      solveTwoBoneArmIK(this.rArm, this.rFore, this.rHand, this.tmpV1, this.tmpPole);

      this.rightPalmAim.getWorldPosition(this.tmpV2);
      aimBoneWorldDirection(this.rHand, this.rMid1, this.tmpV2.sub(this.tmpV1), 0.9);
      applyGuitarFingerCurl(this.model, 'Right', 0.55);

      for (let i = 0; i < 6; i++) {
        this.stringTimers[i] = Math.max(0, this.stringTimers[i] - dt);
        const t = this.stringTimers[i];
        const mat = this.stringLines[i].material as THREE.MeshBasicMaterial;
        if (t > 0) {
          mat.color.setHex(0xfde68a);
          mat.opacity = 0.95;
          this.stringLines[i].scale.y = 1 + t * 2.2;
        } else {
          mat.color.setHex(0xcbd5e1);
          mat.opacity = 0.45;
          this.stringLines[i].scale.y = 1;
        }
      }
    }
  }
}
