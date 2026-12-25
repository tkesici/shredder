import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createArmRig, disposeSkeletons, type ArmRig } from '../engine/HumanIK';
import type { Fingering } from '../theory/fingering';
import type { FretShape } from '../theory/tunings';
import type { GuitarGeometrySpec, LoadedCharacterAsset, NormalizedGuitarAsset, StageAssets } from './AssetLoader';
import { applyCharacterAppearance, DEFAULT_APPEARANCE, type CharacterAppearance } from './CharacterCustomizer';
import { fretboardZ, fretWireX, neckHalfWidth, stringPlaneZ } from './FretboardGeometry';
import { chordBankFingerings, fingeringOn, FrettingHand, REST_FRET, type FrettingStance } from './FrettingHand';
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
/**
 * Furthest the first fret may be from the fretting arm's shoulder, as a share of the arm's length.
 * The hand works below the neck there, a little nearer the shoulder than the fret itself, which
 * leaves it inside the reach fingerings are worked out for (see FrettingHand).
 */
const FIRST_FRET_REACH = 0.86;
/** How far behind its wire a finger presses in the first fret space, as a share of that space. */
const FIRST_FRET_PRESS = 0.3;
/**
 * Angle the fretting shoulder is kept below the bottom edge of the picture, in radians: the arm
 * is drawn from a little below the shoulder on, and its open end must not come into view.
 */
const SHOULDER_BELOW_PICTURE = THREE.MathUtils.degToRad(5);
/** Skin weight on arm bones from which a vertex is drawn in first person. */
const ARM_WEIGHT_THRESHOLD = 0.45;
const ARM_BONE_PATTERN = /^(Left|Right)(Arm|ForeArm|Hand)/;
/**
 * Distance from the shoulder joint, along the upper arm, from which the arm is drawn. Skin and
 * cloth nearer the joint belong as much to the armpit and the side of the chest as to the arm,
 * and would trail from it as a torn flap wherever the upper arm comes into the picture.
 */
const ARM_STARTS_FROM_SHOULDER = 0.03;

/** Summed skin weight of a vertex on the bones flagged in `isArmBone`. */
function armWeight(skinIndex: THREE.BufferAttribute, skinWeight: THREE.BufferAttribute, vertex: number, isArmBone: boolean[]): number {
  let weight = 0;
  for (let k = 0; k < 4; k++) {
    if (isArmBone[skinIndex.getComponent(vertex, k)]) weight += skinWeight.getComponent(vertex, k);
  }
  return weight;
}

/** The upper arm of one side as the skeleton has it now: its shoulder joint and the unit direction to its elbow (world space). */
interface UpperArmAxis {
  readonly shoulder: THREE.Vector3;
  readonly toElbow: THREE.Vector3;
}

function upperArmAxis(skeleton: THREE.Skeleton, side: 'Left' | 'Right'): UpperArmAxis | null {
  const upper = skeleton.bones.find((bone) => bone.name === `${side}Arm`);
  const fore = skeleton.bones.find((bone) => bone.name === `${side}ForeArm`);
  if (!upper || !fore) return null;
  const shoulder = upper.getWorldPosition(new THREE.Vector3());
  return { shoulder, toElbow: fore.getWorldPosition(new THREE.Vector3()).sub(shoulder).normalize() };
}

const vertexPosition = new THREE.Vector3();

/**
 * Copy of a skinned geometry (attributes shared) that keeps only the triangles skinned to the arms,
 * from a little way down the upper arm on. The mesh's skeleton must have current world matrices.
 */
function extractArmGeometry(mesh: THREE.SkinnedMesh): THREE.BufferGeometry | null {
  const source = mesh.geometry;
  const index = source.index;
  const skinIndex = source.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
  const skinWeight = source.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
  if (!index || !skinIndex || !skinWeight) return null;

  const isArmBone = mesh.skeleton.bones.map((bone) => ARM_BONE_PATTERN.test(bone.name));
  const arms = [upperArmAxis(mesh.skeleton, 'Left'), upperArmAxis(mesh.skeleton, 'Right')];
  const onArm = new Uint8Array(skinIndex.count);
  for (let v = 0; v < onArm.length; v++) {
    if (armWeight(skinIndex, skinWeight, v, isArmBone) < ARM_WEIGHT_THRESHOLD) continue;
    // How far down its own arm the vertex is: its own is the one whose shoulder is nearer.
    mesh.getVertexPosition(v, vertexPosition).applyMatrix4(mesh.matrixWorld);
    let downArm = Infinity;
    let nearest = Infinity;
    for (const arm of arms) {
      if (!arm) continue;
      const distance = vertexPosition.distanceToSquared(arm.shoulder);
      if (distance >= nearest) continue;
      nearest = distance;
      downArm = (vertexPosition.x - arm.shoulder.x) * arm.toElbow.x + (vertexPosition.y - arm.shoulder.y) * arm.toElbow.y + (vertexPosition.z - arm.shoulder.z) * arm.toElbow.z;
    }
    onArm[v] = downArm >= ARM_STARTS_FROM_SHOULDER ? 1 : 0;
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
  /** Radians the fretting shoulder lies below the view axis while the view model is not turned (see placeBody). */
  private shoulderDrop = Math.PI / 2;

  private frettingHand: FrettingHand | null = null;
  private leftArm: ArmRig | null = null;
  private rightArm: ArmRig | null = null;
  /** Where the fretting arm starts from on the guitar in use; measured on first use. */
  private stance: FrettingStance | null = null;

  private readonly pole = new THREE.Vector3();
  private readonly rootRotation = new THREE.Quaternion();
  private readonly anchorOffset = new THREE.Vector3();
  private readonly frettingShoulder = new THREE.Vector3();
  private readonly pickingShoulder = new THREE.Vector3();
  private readonly firstFret = new THREE.Vector3();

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
    body.updateMatrixWorld(true);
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
    this.leftArm = leftArm;
    this.stance = null;
    this.frettingHand = leftArm ? new FrettingHand(body, leftArm) : null;
    this.frettingHand?.prepare(chordBankFingerings(this.guitarSpec));
    this.rightArm = createArmRig(body, 'Right');

    applyCharacterAppearance(body, appearance, { skipHeadAccessories: true });
  }

  /**
   * Turns and banks the (invisible) torso and puts the midpoint of the shoulder joints on the layout
   * point, then brings the fretting shoulder as much nearer to the neck as its arm needs to reach
   * the first fret: arms differ in length from character to character, and necks from guitar to guitar.
   */
  private placeBody(): void {
    const body = this.bodyModel;
    const leftShoulder = body?.getObjectByName('LeftArm');
    const rightShoulder = body?.getObjectByName('RightArm');
    const leftElbow = body?.getObjectByName('LeftForeArm');
    const leftWrist = body?.getObjectByName('LeftHand');
    if (!body || !leftShoulder || !rightShoulder || !leftElbow || !leftWrist) return;

    // The character faces +Z; the eye looks along -Z.
    body.quaternion
      .setFromAxisAngle(UP_AXIS, Math.PI - LAYOUT.shoulderTurn)
      .premultiply(axisTurn.setFromAxisAngle(BACK_AXIS, LAYOUT.shoulderBank));
    body.updateWorldMatrix(true, true);
    // Bone lengths are the same in any pose.
    const armLength =
      leftShoulder.getWorldPosition(this.pole).distanceTo(leftElbow.getWorldPosition(this.anchorOffset)) +
      this.anchorOffset.distanceTo(leftWrist.getWorldPosition(this.pole));
    const fretting = body.worldToLocal(leftShoulder.getWorldPosition(this.frettingShoulder)).applyQuaternion(body.quaternion);
    const picking = body.worldToLocal(rightShoulder.getWorldPosition(this.pickingShoulder)).applyQuaternion(body.quaternion);
    body.position.copy(LAYOUT.shoulders).addScaledVector(fretting, -0.5).addScaledVector(picking, -0.5);

    // From here on in eye space, which the body and the guitar share: where the shoulders are, and
    // where a finger presses in the first fret space, at the treble edge the hand comes round.
    fretting.add(body.position);
    picking.add(body.position);
    const spec = this.guitarSpec;
    const mount = this.guitarMount;
    const wire = fretWireX(spec, 1);
    const firstFret = this.firstFret
      .set(wire + (spec.nutX - wire) * FIRST_FRET_PRESS, spec.neckCenterY - neckHalfWidth(spec, wire), fretboardZ(spec, wire, spec.neckCenterY))
      .applyQuaternion(mount.quaternion)
      .add(mount.position);
    const reach = armLength * FIRST_FRET_REACH;
    this.shoulderDrop = Math.atan2(-fretting.y, -fretting.z);
    if (fretting.distanceTo(firstFret) <= reach) return;

    // The shoulder goes half toward the fret and half along the neck toward the headstock, which
    // raises it less into the picture than the straight way would and keeps the forearm coming up
    // to the neck from below, as the hand needs it.
    const offset = this.anchorOffset.copy(fretting).sub(firstFret);
    const way = this.pole.set(1, 0, 0).applyQuaternion(mount.quaternion).addScaledVector(offset, -1 / offset.length()).normalize();
    // How far along `way` the shoulder comes to within `reach` of the fret: the nearer root of a quadratic.
    const along = offset.dot(way);
    const travel = -along - Math.sqrt(Math.max(0, along * along - offset.lengthSq() + reach * reach));
    const goal = way.multiplyScalar(travel).add(fretting);

    // The torso turns about the fretting shoulder so that the picking shoulder stays as near as it
    // can to where the layout put it: the picking arm has no need to move.
    const shoulderLine = this.anchorOffset.copy(picking).sub(fretting).normalize();
    axisTurn.setFromUnitVectors(shoulderLine, picking.sub(goal).normalize());
    body.quaternion.premultiply(axisTurn);
    body.position.sub(fretting).applyQuaternion(axisTurn).add(goal);
    this.shoulderDrop = Math.atan2(-goal.y, -goal.z);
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
    this.placeBody();
    this.stance = null;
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
    if (visible && !this.root.visible) this.frettingHand?.settle();
    this.root.visible = visible;
  }

  /**
   * Where the fretting arm starts from, as the guitar sees it: the view model's shoulders and
   * guitar are fixed to each other, so this is measured once per guitar. The rig's world matrices
   * must be current.
   */
  private frettingStance(): FrettingStance | null {
    const arm = this.leftArm;
    if (this.stance || !arm) return this.stance;
    const mount = this.guitarMount;
    const scale = mount.getWorldScale(new THREE.Vector3()).x;
    const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
    const elbow = arm.fore.getWorldPosition(new THREE.Vector3());
    const wrist = arm.hand.getWorldPosition(new THREE.Vector3());
    const toGuitar = new THREE.Matrix4().copy(mount.matrixWorld).invert();
    const guitarRotation = mount.getWorldQuaternion(new THREE.Quaternion());
    this.stance = {
      spec: this.guitarSpec,
      shoulder: shoulder.clone().applyMatrix4(toGuitar),
      sway: [],
      pole: LAYOUT.frettingElbowPole.clone().applyQuaternion(this.root.getWorldQuaternion(this.rootRotation)).applyQuaternion(guitarRotation.invert()).normalize(),
      upperArmLength: shoulder.distanceTo(elbow) / scale,
      forearmLength: elbow.distanceTo(wrist) / scale,
      handUnit: arm.hand.getWorldScale(new THREE.Vector3()).x / scale,
    };
    return this.stance;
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
    if (!hand) return;
    // Nothing keeps a hidden rig's matrices current; the guitar and the shoulders are still where update left them.
    if (!this.stance) this.root.updateWorldMatrix(true, true);
    const stance = this.frettingStance();
    if (stance) hand.prepareAhead(stance, REST_FRET);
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

    // The hands belong to the body, not to the head: they only partly follow the look pitch. They
    // stop rising in the picture before the fretting shoulder would come into it from below.
    let rise = -this.lookPitch * LAYOUT.pitchStay;
    const camera = this.root.parent as THREE.PerspectiveCamera | null;
    if (camera?.isPerspectiveCamera) {
      const pictureEdge = THREE.MathUtils.degToRad(camera.fov / 2);
      rise = Math.min(rise, Math.max(0, this.shoulderDrop - pictureEdge - SHOULDER_BELOW_PICTURE));
    }
    this.root.rotation.x = rise;
    this.swayPivot.position.set(swayX - this.lookLagX, -swayY + this.lookLagY - strumKick * 0.003, 0);
    this.swayPivot.rotation.set(0, this.lookLagX * 0.25, swayX * 0.4 - strumKick * 0.006);

    this.root.updateWorldMatrix(true, true);
    this.root.getWorldQuaternion(this.rootRotation);
    const spec = this.guitarSpec;

    const stance = this.frettingStance();
    if (this.frettingHand && stance) {
      this.pole.copy(LAYOUT.frettingElbowPole).applyQuaternion(this.rootRotation);
      this.frettingHand.update(this.guitarMount.matrixWorld, stance, this.fingering, REST_FRET, this.pole, dt);
    }

    if (this.rightArm) {
      const strumOffset = strumOffsetFor(this.strumEnergy, this.strumDir);
      this.pole.copy(LAYOUT.pickingElbowPole).applyQuaternion(this.rootRotation);
      posePickingArm(this.rightArm, this.guitarMount.matrixWorld, spec, strumOffset, this.pole, this.pickMesh);
    }
  }
}
