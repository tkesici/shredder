import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createArmRig, disposeSkeletons, type ArmRig } from '../engine/HumanIK';
import type { Fingering } from '../theory/fingering';
import type { FretShape } from '../theory/tunings';
import type { GuitarGeometrySpec, LoadedCharacterAsset, NormalizedGuitarAsset, StageAssets } from './AssetLoader';
import { applyCharacterAppearance, DEFAULT_APPEARANCE, type CharacterAppearance } from './CharacterCustomizer';
import { fretWireX, stringPlaneZ } from './FretboardGeometry';
import { chordBankFingerings, fingeringOn, FrettingHand, REST_FRET } from './FrettingHand';
import { posePickingArm, strumOffsetFor } from './GuitarHoldPose';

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
 * Layout of the first-person view in eye space (metres; +X right, +Y up, -Z forward).
 *
 * The guitar is not where a strap would hang it (that is far below the 48 degree field of view): it is
 * presented higher and further out, lying back so the fretboard faces the eye, the way a player sees
 * the instrument when glancing down. Shoulders are placed to match, off screen, so only the forearms
 * and hands enter the picture.
 */
const LAYOUT = {
  /** Where the point midway between the two hands (on the string plane) sits. */
  anchor: new THREE.Vector3(-0.04, -0.185, -0.48),
  /** Radians the fretboard leans back from facing straight up, toward the eye. */
  faceTilt: 0.45,
  /** Radians the headstock swings away from the player. */
  neckYaw: 0.42,
  /** Radians the headstock rises. */
  neckRise: 0.16,
  /**
   * Midpoint between the shoulder joints. They sit low and forward so the fretting forearm rises
   * under the neck (which keeps that wrist relaxed) and the upper arms stay below the picture.
   */
  shoulders: new THREE.Vector3(0.03, -0.54, -0.31),
  /** Radians the shoulder line turns to bring the fretting shoulder forward. */
  shoulderTurn: 0.6,
  /** Radians the shoulder line banks to lift the picking shoulder, so that forearm comes in over the body's edge. */
  shoulderBank: 0.45,
  /** Elbow bend directions of the fretting and picking arm. */
  frettingElbowPole: new THREE.Vector3(-0.3, -1, -0.6),
  pickingElbowPole: new THREE.Vector3(0.8, -0.6, 0.4),
  /** Share of the look pitch the view model does not follow, so looking down reveals the guitar. */
  pitchStay: 0.45,
};

const RIGHT_AXIS = new THREE.Vector3(1, 0, 0);
const UP_AXIS = new THREE.Vector3(0, 1, 0);
const BACK_AXIS = new THREE.Vector3(0, 0, 1);
/** Guitar lying flat in eye space: headstock to the left, bass edge toward the player, strings up. */
const BASE_ATTITUDE = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), BACK_AXIS, UP_AXIS)
);
const axisTurn = new THREE.Quaternion();

/** Fret (fractional) the fretting hand is taken to be at when the guitar is laid out in the view. */
const LAYOUT_FRET = 4.5;
/** Skin weight on arm bones from which a vertex is drawn in first person. */
const ARM_WEIGHT_THRESHOLD = 0.45;
const ARM_BONE_PATTERN = /^(Left|Right)(Arm|ForeArm|Hand)/;

/** Summed skin weight of a vertex on the bones flagged in `isArmBone`. */
function armWeight(skinIndex: THREE.BufferAttribute, skinWeight: THREE.BufferAttribute, vertex: number, isArmBone: boolean[]): number {
  let weight = 0;
  for (let k = 0; k < 4; k++) {
    if (isArmBone[skinIndex.getComponent(vertex, k)]) weight += skinWeight.getComponent(vertex, k);
  }
  return weight;
}

/** Copy of a skinned geometry (attributes shared) that keeps only the triangles skinned to the arms. */
function extractArmGeometry(mesh: THREE.SkinnedMesh): THREE.BufferGeometry | null {
  const source = mesh.geometry;
  const index = source.index;
  const skinIndex = source.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
  const skinWeight = source.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
  if (!index || !skinIndex || !skinWeight) return null;

  const isArmBone = mesh.skeleton.bones.map((bone) => ARM_BONE_PATTERN.test(bone.name));
  const onArm = new Uint8Array(skinIndex.count);
  for (let v = 0; v < onArm.length; v++) {
    onArm[v] = armWeight(skinIndex, skinWeight, v, isArmBone) >= ARM_WEIGHT_THRESHOLD ? 1 : 0;
  }

  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    if (onArm[a] && onArm[b] && onArm[c]) kept.push(a, b, c);
  }
  if (kept.length === 0) return null;

  // A shallow copy: the vertex buffers stay shared with the template, only the index is new.
  const geometry = new THREE.BufferGeometry();
  for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.getAttribute(name));
  geometry.setIndex(kept);
  return geometry;
}

/**
 * First-person guitar and arms, parented to the camera. Only the arms of the character are drawn (the
 * head, torso and legs would sit inside the near plane), and they are solved onto the guitar with the
 * same hold logic as the third-person player.
 */
export class PovViewmodel {
  public readonly root = new THREE.Group();
  private readonly swayPivot = new THREE.Group();
  private bodyModel: THREE.Group | null = null;
  private readonly armGeometries: THREE.BufferGeometry[] = [];
  private readonly guitarMount = new THREE.Group();
  private readonly pickMesh: THREE.Mesh;
  private guitarSpec: GuitarGeometrySpec;
  /** Guitar-space X of the point midway between the hands, which sits on the layout anchor. */
  private handsX = 0;

  private frettingHand: FrettingHand | null = null;
  private rightArm: ArmRig | null = null;

  private readonly pole = new THREE.Vector3();
  private readonly rootRotation = new THREE.Quaternion();
  private readonly anchorOffset = new THREE.Vector3();

  private strumEnergy = 0;
  private strumDir = 1;
  /** Chord shape the fretting hand holds (null until the first chord) and its fingering on the current guitar. */
  private heldShape: FretShape | null = null;
  private fingering: Fingering | null = null;
  private walkTime = 0;
  private lookLagX = 0;
  private lookLagY = 0;
  private lookPitch = 0;

  constructor(assets: StageAssets, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
    this.root.visible = false;
    this.root.add(this.swayPivot);

    this.pickMesh = createGuitarPickMesh();
    this.swayPivot.add(this.pickMesh);
    this.swayPivot.add(this.guitarMount);

    this.guitarSpec = assets.initialGuitar.spec;
    this.setGuitar(assets.initialGuitar);
    this.setCharacter(assets.initialCharacter, appearance);
  }

  public setCharacter(charAsset: LoadedCharacterAsset, appearance: CharacterAppearance): void {
    if (this.bodyModel) {
      this.swayPivot.remove(this.bodyModel);
      disposeSkeletons(this.bodyModel);
    }
    for (const geometry of this.armGeometries) geometry.dispose();
    this.armGeometries.length = 0;

    const body = SkeletonUtils.clone(charAsset.template) as THREE.Group;
    body.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      const armGeometry = mesh.isSkinnedMesh ? extractArmGeometry(mesh) : null;
      if (!armGeometry) {
        mesh.visible = false;
        return;
      }
      mesh.geometry = armGeometry;
      this.armGeometries.push(armGeometry);
      mesh.castShadow = false;
      // The bounding volume belongs to the bind pose, not to the posed arms.
      mesh.frustumCulled = false;
    });

    this.bodyModel = body;
    this.swayPivot.add(body);
    this.placeBody();

    // Measured now, while the fresh clone is still in its bind pose.
    const leftArm = createArmRig(body, 'Left');
    this.frettingHand = leftArm ? new FrettingHand(body, leftArm) : null;
    this.frettingHand?.prepare(chordBankFingerings(this.guitarSpec));
    this.rightArm = createArmRig(body, 'Right');

    applyCharacterAppearance(body, appearance, { skipHeadAccessories: true });
  }

  /** Turns and banks the (invisible) torso and puts the midpoint of the shoulder joints on the layout point. */
  private placeBody(): void {
    const body = this.bodyModel;
    const leftShoulder = body?.getObjectByName('LeftArm');
    const rightShoulder = body?.getObjectByName('RightArm');
    if (!body || !leftShoulder || !rightShoulder) return;

    // The character faces +Z; the eye looks along -Z.
    body.quaternion
      .setFromAxisAngle(UP_AXIS, Math.PI - LAYOUT.shoulderTurn)
      .premultiply(axisTurn.setFromAxisAngle(BACK_AXIS, LAYOUT.shoulderBank));
    body.updateWorldMatrix(true, true);
    body.worldToLocal(leftShoulder.getWorldPosition(this.pole));
    body.worldToLocal(rightShoulder.getWorldPosition(this.anchorOffset));
    this.pole.add(this.anchorOffset).multiplyScalar(0.5).applyQuaternion(body.quaternion);
    body.position.copy(LAYOUT.shoulders).sub(this.pole);
  }

  public setAppearance(appearance: CharacterAppearance): void {
    if (this.bodyModel) {
      applyCharacterAppearance(this.bodyModel, appearance, { skipHeadAccessories: true });
    }
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    this.guitarMount.clear();
    this.guitarMount.add(guitar.root.clone());
    this.guitarSpec = guitar.spec;
    this.layoutGuitar();
    this.frettingHand?.prepare(chordBankFingerings(guitar.spec));
    // The same shape is fingered differently on a bass.
    if (this.heldShape) this.holdShape(this.heldShape);
  }

  /** Orients the guitar for the eye and puts the point midway between the two hands on the layout anchor. */
  private layoutGuitar(): void {
    const spec = this.guitarSpec;
    const mount = this.guitarMount;
    mount.quaternion
      .copy(BASE_ATTITUDE)
      .premultiply(axisTurn.setFromAxisAngle(RIGHT_AXIS, LAYOUT.faceTilt))
      .premultiply(axisTurn.setFromAxisAngle(UP_AXIS, -LAYOUT.neckYaw))
      .premultiply(axisTurn.setFromAxisAngle(BACK_AXIS, -LAYOUT.neckRise));

    this.handsX = (fretWireX(spec, LAYOUT_FRET) + spec.pickupX) / 2;
    this.anchorOffset.set(this.handsX, spec.neckCenterY, stringPlaneZ(spec, this.handsX)).applyQuaternion(mount.quaternion);
    mount.position.copy(LAYOUT.anchor).sub(this.anchorOffset);
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /** Current look pitch of the camera in radians (negative looks down). */
  public setLookPitch(pitch: number): void {
    this.lookPitch = pitch;
  }

  public addLookInertia(deltaYaw: number, deltaPitch: number): void {
    this.lookLagX = THREE.MathUtils.clamp(this.lookLagX + deltaYaw * 0.14, -0.025, 0.025);
    this.lookLagY = THREE.MathUtils.clamp(this.lookLagY + deltaPitch * 0.14, -0.02, 0.02);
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

  private holdShape(frets: FretShape): void {
    this.heldShape = frets;
    this.fingering = fingeringOn(this.guitarSpec, frets);
  }

  /**
   * Call once per frame in place of update while another view is shown: the fretting hand works
   * out its fingerings then, a little at a time, and entering first person finds them ready.
   */
  public prepareWhileHidden(): void {
    const hand = this.frettingHand;
    if (!hand?.hasAnnounced) return;
    // Nothing keeps a hidden rig's matrices current; the guitar and the shoulders are still where update left them.
    this.root.updateWorldMatrix(true, true);
    this.root.getWorldQuaternion(this.rootRotation);
    this.pole.copy(LAYOUT.frettingElbowPole).applyQuaternion(this.rootRotation);
    hand.prepareAhead(this.guitarMount.matrixWorld, this.guitarSpec, REST_FRET, this.pole);
  }

  /** Call once per frame after the camera has been placed; the arms are solved in world space. */
  public update(dt: number, moveSpeedRatio: number, beatPulse: number): void {
    if (!this.root.visible) return;

    const walking = moveSpeedRatio > 0.05;
    this.walkTime += dt * (walking ? 9.0 : 1.6);
    const bobAmp = walking ? 0.01 * moveSpeedRatio : 0.002;
    const swayX = Math.cos(this.walkTime * 0.5) * bobAmp;
    const swayY = Math.abs(Math.sin(this.walkTime)) * bobAmp + beatPulse * 0.003;

    const settle = Math.min(1, dt * 10);
    this.lookLagX = THREE.MathUtils.lerp(this.lookLagX, 0, settle);
    this.lookLagY = THREE.MathUtils.lerp(this.lookLagY, 0, settle);

    this.strumEnergy = Math.max(0, this.strumEnergy - dt * 3.8);
    // Swells and fades (zero at the instant of the strum) so the guitar never snaps.
    const strumKick = 4 * this.strumEnergy * (1 - this.strumEnergy);

    // The hands belong to the body, not to the head: they only partly follow the look pitch.
    this.root.rotation.x = -this.lookPitch * LAYOUT.pitchStay;
    this.swayPivot.position.set(swayX - this.lookLagX, -swayY + this.lookLagY - strumKick * 0.003, 0);
    this.swayPivot.rotation.set(0, this.lookLagX * 0.25, swayX * 0.4 - strumKick * 0.006);

    this.root.updateWorldMatrix(true, true);
    this.root.getWorldQuaternion(this.rootRotation);
    const spec = this.guitarSpec;

    if (this.frettingHand) {
      this.pole.copy(LAYOUT.frettingElbowPole).applyQuaternion(this.rootRotation);
      this.frettingHand.update(this.guitarMount.matrixWorld, spec, this.fingering, REST_FRET, this.pole, dt);
    }

    if (this.rightArm) {
      const strumOffset = strumOffsetFor(this.strumEnergy, this.strumDir);
      this.pole.copy(LAYOUT.pickingElbowPole).applyQuaternion(this.rootRotation);
      posePickingArm(this.rightArm, this.guitarMount.matrixWorld, spec, strumOffset, this.pole, this.pickMesh);
    }
  }
}
