import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GuitarGeometrySpec, LoadedCharacterAsset, NormalizedGuitarAsset, StageAssets } from './AssetLoader';
import { applyCharacterAppearance, DEFAULT_APPEARANCE, removeHeadAccessories, type CharacterAppearance } from './CharacterCustomizer';
import { disposeSkeletons } from '../engine/HumanIK';
import type { FretShape } from '../theory/tunings';
import { chordBankFingerings, fingeringOn, REST_FRET } from './FrettingHand';
import { StandingGuitarHold, strumOffsetFor, type GuitarHoldState, type GuitarWear } from './GuitarHoldPose';
import { DynamicGuitarStrap } from './GuitarStrap';
import { createGuitarPickMesh } from './PovViewmodel';

type AnimState = 'idle' | 'walk' | 'run';

/** Guitar attitude relative to the player (Euler ZYX): strings tipped up, headstock forward, neck raised. */
const MOUNT_FACE_UP = -0.1;
const MOUNT_NECK_FORWARD = -0.2;
const MOUNT_NECK_RISE = 0.36;
/** Extra neck rise while the rock-jump pose is held. */
const ROCK_POSE_TILT = 0.18;
/** How the lead wears the guitar. */
const STRAPPED: GuitarWear = {
  attitude: new THREE.Quaternion().setFromEuler(new THREE.Euler(MOUNT_FACE_UP, MOUNT_NECK_FORWARD, MOUNT_NECK_RISE, 'ZYX')),
};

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

  private hold!: StandingGuitarHold;
  private readonly holdState: GuitarHoldState = { fingering: null, restFret: REST_FRET, strumOffset: 0 };
  /** Chord shape the fretting hand holds; null until the first chord is played. */
  private heldShape: FretShape | null = null;
  private headBone: THREE.Object3D | undefined;

  private strumEnergy = 0;
  private strumDir = 1;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private rockPoseTimer = 0;
  private rockTilt = 0;

  constructor(assets: StageAssets, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
    this.guitarMount.quaternion.copy(STRAPPED.attitude);
    this.guitarPivot.add(this.guitarMount);

    this.strapRig = new DynamicGuitarStrap();
    this.root.add(this.strapRig.group);

    this.pickMesh = createGuitarPickMesh();
    this.guitarPivot.add(this.pickMesh);

    this.guitarSpec = assets.initialGuitar.spec;
    this.guitarMount.add(this.guitarModelSlot);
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
      disposeSkeletons(this.model);
      if (this.headBone) removeHeadAccessories(this.headBone);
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

    this.headBone = this.model.getObjectByName('Head');
    // Measured now, while the fresh clone is still in its bind pose.
    this.hold = new StandingGuitarHold(this.model, [charAsset.clips.idle, charAsset.clips.walk, charAsset.clips.run]);
    this.hold.prepareFingerings(chordBankFingerings(this.guitarSpec));

    applyCharacterAppearance(this.model, appearance);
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
    // The first guitar is set before there is a character to hold it; setCharacter announces for that one.
    if (this.model) this.hold.prepareFingerings(chordBankFingerings(guitar.spec));
    // The same shape is fingered differently on a bass.
    if (this.heldShape) this.holdShape(this.heldShape);
  }

  public setVisible(visible: boolean): void {
    // Hidden, the arms are not posed: the fretting hand takes up what is held then without a move from what it last showed.
    if (visible && !this.model.visible) this.hold.settleFrettingHand();
    this.model.visible = visible;
    this.guitarPivot.visible = visible;
    this.strapRig.group.visible = visible;
  }

  /** Strums the chord shape `frets`, which the fretting hand moves to. */
  public triggerStrum(direction: 'down' | 'up', frets: FretShape): void {
    this.strumEnergy = 1.0;
    this.strumDir = direction === 'down' ? 1 : -1;
    this.holdShape(frets);
  }

  /** Picks one string of the chord shape `frets`. */
  public triggerStringPluck(frets: FretShape): void {
    this.strumEnergy = Math.max(this.strumEnergy, 0.72);
    this.holdShape(frets);
  }

  public triggerRockJump(frets: FretShape): boolean {
    if (this.jumpHeight > 0.05) return false;
    this.jumpVelocity = 5.6;
    this.rockPoseTimer = 0.8;
    this.triggerStrum('down', frets);
    return true;
  }

  private holdShape(frets: FretShape): void {
    this.heldShape = frets;
    this.holdState.fingering = fingeringOn(this.guitarSpec, frets);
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

    if (!this.model.visible) return;

    if (this.headBone) {
      const nod = beatPulse * 0.1 + this.strumEnergy * 0.08 + (this.rockPoseTimer > 0 ? -0.14 : 0);
      this.headBone.rotation.x += nod * (0.5 + hype * 0.5);
    }

    const spec = this.guitarSpec;
    this.rockTilt = THREE.MathUtils.damp(this.rockTilt, this.rockPoseTimer > 0 ? ROCK_POSE_TILT : 0, 9, dt);
    // The strum kick swells and fades (zero at the instant of the strum) so the guitar never snaps.
    const strumKick = 4 * this.strumEnergy * (1 - this.strumEnergy);
    this.guitarPivot.rotation.set(strumKick * 0.02, 0, this.rockTilt + strumKick * 0.03);

    this.root.updateMatrixWorld(true);
    const stance = this.hold.frettingStance(this.root, spec, STRAPPED);
    this.hold.hangGuitar(this.root, this.guitarPivot, this.guitarMount, spec);

    this.holdState.strumOffset = strumOffsetFor(this.strumEnergy, this.strumDir);
    this.hold.poseArms(this.root, this.guitarMount, spec, stance, this.holdState, dt, this.pickMesh);

    this.strapRig.update(this.root, this.model, this.guitarMount, spec);
  }
}
