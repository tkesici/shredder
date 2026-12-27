import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GuitarGeometrySpec, LoadedCharacterAsset, NormalizedGuitarAsset, StageAssets } from './AssetLoader';
import { applyCharacterAppearance, DEFAULT_APPEARANCE, removeHeadAccessories, type CharacterAppearance } from './CharacterCustomizer';
import { disposeSkeletons } from '../engine/HumanIK';
import type { FretShape } from '../theory/tunings';
import { chordBankFingerings, fingeringOn, REST_FRET } from './FrettingHand';
import { createGuitarPickMesh, STRAPPED_RAISE_PER_BODY_DEPTH, StandingGuitarHold, type GuitarHoldState, type GuitarWear } from './GuitarHoldPose';
import { DynamicGuitarStrap } from './GuitarStrap';
import { PickStroke } from './PickStroke';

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
  lift: 0,
  raisePerBodyDepth: STRAPPED_RAISE_PER_BODY_DEPTH,
  gripsFrom: null,
};

/**
 * A gaze relative to the way the body faces: radians up (down is negative) and to the player's
 * left, toward the fretting hand.
 */
export interface Gaze {
  readonly pitch: number;
  readonly turn: number;
}

/**
 * Where a player's eyes usually rest on the guitar in first person: where the search for the
 * resting gaze on one body and guitar starts from (see GuitaristCharacter.watched).
 */
const USUAL_WATCHING_GAZE: Gaze = { pitch: THREE.MathUtils.degToRad(-46), turn: THREE.MathUtils.degToRad(25) };
/**
 * Limits of where the eyes rest on a guitar. Lower than the first pitch the crowd in front of the
 * stage leaves the top of the first-person picture; the others keep the view from opening on the
 * floor ahead, on the headstock alone or on the body alone.
 */
const WATCHING_PITCH_LOWEST = THREE.MathUtils.degToRad(-54);
const WATCHING_PITCH_HIGHEST = THREE.MathUtils.degToRad(-40);
const WATCHING_TURN_LEAST = THREE.MathUtils.degToRad(10);
const WATCHING_TURN_MOST = THREE.MathUtils.degToRad(30);
/**
 * Angle below the line of sight at which the resting eyes have the pick: through the first-person
 * lens of the stage that is a tenth of the picture's height above its lower edge, so the picking
 * hand is in it whole.
 */
const PICK_BELOW_SIGHT = THREE.MathUtils.degToRad(32);
/** Metres behind the pick, toward the bridge, that the picking hand takes up: the nut is as far left of the line of sight as this is right of it. */
const PICKING_HAND_BEHIND_PICK = 0.08;
/** Halvings in the search for the pitch and for the turn of the resting gaze, and times the two are worked out in turn: each moves the eyes the other was found for. */
const WATCHING_GAZE_HALVINGS = 10;
const WATCHING_GAZE_ROUNDS = 3;
/**
 * Where the picking hand ends before the resting eyes, from the place of the pick on the middle
 * of the strings, in metres of guitar space: its outermost knuckle (toward the bridge, off the
 * top by the height of a hand that rests on its pick) and the tip of its thumb (toward the bass
 * side, where the pick waits).
 */
const PICKING_KNUCKLE_FROM_PICK = new THREE.Vector3(-0.065, 0.01, 0.065);
const PICKING_THUMB_FROM_PICK = new THREE.Vector3(0, 0.055, 0.045);
/**
 * Share of half the picture, across and down from its middle, within which the nut and those two
 * points of the picking hand are kept: the rest is for the fingers around them.
 */
const HANDS_WITHIN_PICTURE = 0.95;
/**
 * Share of half the picture's width within which the outermost knuckle of the picking hand is
 * kept: the back of the hand and the wrist lie further out beyond it, and with the knuckle at the
 * very edge only the fingers would show. A six-string in a wide window rests with it at about 0.83.
 */
const PICKING_KNUCKLE_WITHIN_PICTURE = 0.85;
/** Widest the first-person lens ever gets (degrees, top to bottom), however narrow the window. */
const WATCHING_FOV_MOST = 150;
/** Times the lens, the turn and the pitch of a narrow window's view are worked out in turn; each depends on the others. */
const WATCHING_VIEW_ROUNDS = 4;

/**
 * How the lead holds the guitar while the player looks down at it through the lead's own eyes: as a
 * guitarist does to watch the hands, the top is tipped back toward the face, the neck is raised and
 * swung in toward the fretting shoulder, and the whole instrument comes up. A strapped guitar's
 * fretboard faces the audience; seen from above it is no more than its edge.
 *
 * The top is tipped back as far as it takes for the eyes to see the fretboard at WATCHED_SIGHT,
 * between two limits: heads are not all as far forward of their bodies and guitars not all as
 * deep, and what is seen should not depend on either. The further it is tipped, the harder the
 * fretting wrist has to bend to come round the neck, which is what the upper limit is for. The
 * guitar is not held out from the body at all: every centimetre out takes more than a degree off
 * the sight of the fretboard and stretches the picking arm.
 */
const WATCHED_NECK_FORWARD = 0.2;
const WATCHED_NECK_RISE = 0.45;
const WATCHED_LIFT = 0.09;
const WATCHED_SIGHT = THREE.MathUtils.degToRad(30);
const WATCHED_FACE_UP_LEAST = -0.75;
const WATCHED_FACE_UP_MOST = -0.95;
/** Fret at which the sight of the fretboard is judged: where the hand is for most chords. */
const WATCHED_FRET = 2.5;
/** Halvings of the range of tipping in the search for the one that gives the sight asked for. */
const WATCHED_FACE_UP_HALVINGS = 7;
/** Seconds the guitar takes from one way of being worn to the other. */
const WEAR_CHANGE_S = 0.3;

/**
 * The lens the stage is seen through in first person where the window is wide enough for it, as
 * far as resting eyes are concerned.
 */
export interface WatchingLens {
  /** Field of view from top to bottom, in degrees. */
  readonly fov: number;
  /**
   * Lowest the lower edge of the picture ever points, in radians above the horizon. Below it are
   * the player's own chin and throat, which the eyes, a little ahead of the face, must not see.
   */
  readonly lowestEdge: number;
}

/** How the eyes rest on the guitar in a window of one shape: where they look, and through how wide a lens (degrees, top to bottom). */
export interface WatchingView extends Gaze {
  readonly fov: number;
}

/** How one body holds one guitar up to be watched, and where its eyes then rest on it. */
interface WatchedHold {
  readonly wear: GuitarWear;
  /** Where the eyes rest in a window wide enough for the usual lens. */
  readonly gaze: Gaze;
  /**
   * In the root's space, on the body at rest: the joint the eyes ride on, the nut, and the two
   * points the picking hand ends at (see PICKING_KNUCKLE_FROM_PICK).
   */
  readonly joint: THREE.Vector3;
  readonly nut: THREE.Vector3;
  readonly pickingKnuckle: THREE.Vector3;
  readonly pickingThumb: THREE.Vector3;
  /** The view last worked out, and the shape of the window (width over height) it was worked out for; none yet at 0. */
  readonly view: { aspect: number; pitch: number; turn: number; fov: number };
}

/** Share of a look down or aside that the neck takes; the head takes all of it. */
const NECK_SHARE_OF_GAZE = 0.4;
/**
 * Seconds over which the eyes even out the head's bobbing in the body's animations: up and down
 * and from side to side, and forward and back. The latter hardly at all: the eyes sit just ahead
 * of the face, which would overtake them whenever the body leans into a run.
 */
const EYE_SMOOTHING_S = 0.12;
const EYE_FORWARD_SMOOTHING_S = 0.015;
/** Furthest the eyes are ever from where the head itself would have them, in metres. */
const EYE_LEASH = 0.02;
/** Metres the eyes are ahead of the foremost point of the face, so that no part of the head comes into their view. */
const EYE_AHEAD_OF_FACE = 0.015;
/** Height of the eyes above the tip of the nose, as a share of the height of the crown above it. */
const EYE_ABOVE_NOSE_SHARE = 0.3;
/** Half width of the strip down the middle of the face in which the tip of the nose is looked for, and its height above the head's joint as a share of the crown's. */
const NOSE_STRIP_HALF_WIDTH = 0.02;
const NOSE_STRIP_TOP_SHARE = 0.6;
/** Meshes that are not the face itself: they say nothing of where the nose and the crown are. */
const NOT_FACE_PATTERN = /hair|ponytail|brow|lash|beard/i;
/**
 * What the eyes have to be ahead of: anything of the head within this half width of its middle,
 * from the tip of the nose up to this far above the eyes. A fringe can stand out further than the nose.
 */
const BEFORE_EYES_HALF_WIDTH = 0.06;
const BEFORE_EYES_ABOVE = 0.035;
/** Eyes above and ahead of the head's joint for a rig whose face cannot be measured, and the height of that joint above the feet for one without it. */
const DEFAULT_EYE_OFFSET = new THREE.Vector3(0, 0.08, 0.17);
const DEFAULT_HEAD_HEIGHT = 1.5;
/** Skin weight on the head from which a vertex counts as part of it. */
const HEAD_WEIGHT_THRESHOLD = 0.5;
/** What CharacterCustomizer puts on the head is named with this, and the shades with all of that. */
const HEAD_ATTACHMENT_PREFIX = 'Custom';
const SHADES_ATTACHMENT = 'CustomShadesAttachment';
/**
 * Through the eyes under it, headwear is tipped back off the brow until nothing of it is lower
 * than this angle above the line of sight, wherever on their leash the eyes are: a cap's brim then
 * stays along the top edge of the first-person picture or just out of it. Worn as it is seen from
 * outside it would be a lid over the top quarter, and the eyes, which are ahead of the face, would
 * pass through it in a stride. Radians; the most it is tipped; and the halvings of the search for
 * how far.
 */
const HEADWEAR_ABOVE_SIGHT = THREE.MathUtils.degToRad(36);
const HEADWEAR_TIP_MOST = 0.7;
const HEADWEAR_TIP_HALVINGS = 8;
/** Half the angle of the cone ahead of the eyes in which headwear is looked for: the picture's corners are this far from its middle. */
const HEADWEAR_SEEN_WITHIN = THREE.MathUtils.degToRad(62);

const IDENTITY_ROTATION = new THREE.Quaternion();
const gazeEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const wearEuler = new THREE.Euler(0, 0, 0, 'ZYX');
const gazeRotation = new THREE.Quaternion();
const neckGaze = new THREE.Quaternion();
const rootRotation = new THREE.Quaternion();
const parentRotation = new THREE.Quaternion();
const headPosition = new THREE.Vector3();
const eyeAhead = new THREE.Vector3();
const restingEyes = new THREE.Vector3();
const sightForward = new THREE.Vector3();
const sightRight = new THREE.Vector3();
const sightUp = new THREE.Vector3();
const fromEyes = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Sets the frame of eyes that look along `pitch` and `turn` (see Gaze) in the space of a body that
 * faces +Z with its left toward +X: the line of sight, and the picture's right and up.
 */
function setSightFrame(pitch: number, turn: number): void {
  const level = Math.cos(pitch);
  sightForward.set(Math.sin(turn) * level, Math.sin(pitch), Math.cos(turn) * level);
  sightRight.crossVectors(sightForward, WORLD_UP).normalize();
  sightUp.crossVectors(sightRight, sightForward);
}

/**
 * Tangents of the angles at which eyes at `eyes`, looking along the frame setSightFrame last set,
 * have `point` above and to the right of their line of sight. A point behind them counts as far
 * below and far to the left.
 */
function aboveSight(eyes: THREE.Vector3, point: THREE.Vector3): number {
  const ahead = fromEyes.subVectors(point, eyes).dot(sightForward);
  return ahead > 1e-4 ? fromEyes.dot(sightUp) / ahead : -Infinity;
}
function rightOfSight(eyes: THREE.Vector3, point: THREE.Vector3): number {
  const ahead = fromEyes.subVectors(point, eyes).dot(sightForward);
  return ahead > 1e-4 ? fromEyes.dot(sightRight) / ahead : -Infinity;
}

/** Turns `bone` so that its world rotation is `rotation`; its parent's world matrix must be current. */
function setWorldRotation(bone: THREE.Object3D, rotation: THREE.Quaternion): void {
  if (bone.parent) bone.parent.getWorldQuaternion(parentRotation).invert();
  else parentRotation.identity();
  bone.quaternion.copy(parentRotation).multiply(rotation);
}

/**
 * Where the eyes are from the head's joint with the head upright, in the space of `root` (which
 * the rig faces +Z in, in its bind pose): level with the eyes, just ahead of the tip of the nose.
 */
function measureEyeOffset(root: THREE.Object3D, model: THREE.Object3D, head: THREE.Object3D): THREE.Vector3 {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const headInRoot = head.getWorldPosition(new THREE.Vector3()).applyMatrix4(toRoot);
  /** Vertices of the face's middle strip, and of everything on the head near its middle: x, y, z from the head's joint. */
  const face: number[] = [];
  const all: number[] = [];
  const vertex = new THREE.Vector3();
  let crown = 0;
  model.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const skinIndex = mesh.geometry.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
    const skinWeight = mesh.geometry.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
    if (!skinIndex || !skinWeight) return;
    const isFace = !NOT_FACE_PATTERN.test(mesh.name);
    const onHead = mesh.skeleton.bones.map((bone) => {
      for (let b: THREE.Object3D | null = bone; b; b = b.parent) if (b === head) return true;
      return false;
    });
    for (let v = 0; v < skinIndex.count; v++) {
      let weight = 0;
      for (let k = 0; k < 4; k++) if (onHead[skinIndex.getComponent(v, k)]) weight += skinWeight.getComponent(v, k);
      if (weight < HEAD_WEIGHT_THRESHOLD) continue;
      mesh.getVertexPosition(v, vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(toRoot).sub(headInRoot);
      if (Math.abs(vertex.x) < BEFORE_EYES_HALF_WIDTH) all.push(vertex.y, vertex.z);
      if (!isFace) continue;
      crown = Math.max(crown, vertex.y);
      if (Math.abs(vertex.x) < NOSE_STRIP_HALF_WIDTH) face.push(vertex.y, vertex.z);
    }
  });
  let noseY = 0;
  let noseZ = -Infinity;
  for (let i = 0; i < face.length; i += 2) {
    if (face[i] < 0 || face[i] > crown * NOSE_STRIP_TOP_SHARE || face[i + 1] <= noseZ) continue;
    noseY = face[i];
    noseZ = face[i + 1];
  }
  if (noseZ === -Infinity) return DEFAULT_EYE_OFFSET.clone();
  const eyeY = noseY + (crown - noseY) * EYE_ABOVE_NOSE_SHARE;
  let foremost = noseZ;
  for (let i = 0; i < all.length; i += 2) {
    if (all[i] >= noseY && all[i] <= eyeY + BEFORE_EYES_ABOVE) foremost = Math.max(foremost, all[i + 1]);
  }
  return new THREE.Vector3(0, eyeY, foremost + EYE_AHEAD_OF_FACE);
}

/**
 * Full-Body Photorealistic Lead Guitarist (every view; in first person the camera is its eyes):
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
  private readonly holdState: GuitarHoldState = { fingering: null, restFret: REST_FRET, pickAcross: 0, pickLift: 0 };
  private readonly pickStroke = new PickStroke();
  /** Chord shape the fretting hand holds; null until the first chord is played. */
  private heldShape: FretShape | null = null;
  private headBone: THREE.Object3D | undefined;
  private neckBone: THREE.Object3D | undefined;
  /** Rotations of the head and neck joints in the root's space with the head upright and facing ahead. */
  private readonly headUpright = new THREE.Quaternion();
  private readonly neckUpright = new THREE.Quaternion();
  /** The eyes from the head's joint, in the head's own upright frame (see measureEyeOffset). */
  private readonly eyeOffset = new THREE.Vector3();
  /** The head's joint from the neck's with both upright, in the root's space. */
  private readonly headFromNeck = new THREE.Vector3();
  /** What the head wears (not the shades), if anything, and how far back it is tipped in first person (radians; see HEADWEAR_ABOVE_SIGHT). */
  private headwear: THREE.Object3D | null = null;
  private headwearTip = 0;
  /** How this body holds each guitar up to be watched (see watched). */
  private readonly watchedHolds = new Map<GuitarGeometrySpec, WatchedHold>();

  /**
   * Where the player's eyes are while the stage is seen through them (world space; see setFirstPerson).
   * Current after update.
   */
  public readonly eye = new THREE.Vector3();
  private firstPerson = false;
  /** Share of the way from the strapped guitar to the watched one. */
  private wearShare = 0;
  /** Where the eyes look, relative to the way the body faces: radians up (down is negative) and to the player's left. */
  private gazePitch = 0;
  private gazeTurn = 0;
  /** The head's joint in the root's space, less the height of a jump, with its bobbing evened out. */
  private readonly steadyHead = new THREE.Vector3();
  private headIsSteady = false;

  private strumEnergy = 0;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private rockPoseTimer = 0;
  private rockTilt = 0;

  constructor(assets: StageAssets, appearance: CharacterAppearance = DEFAULT_APPEARANCE) {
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
      this.headwear = null;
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
    this.neckBone = this.model.getObjectByName('Neck');
    // Measured now, while the fresh clone is still in its bind pose.
    this.hold = new StandingGuitarHold(this.model, [charAsset.clips.idle, charAsset.clips.walk, charAsset.clips.run]);
    this.hold.prepareFingerings(chordBankFingerings(this.guitarSpec));
    this.measureHead();

    applyCharacterAppearance(this.model, appearance);
    this.measureHeadwear();
  }

  public setAppearance(appearance: CharacterAppearance): void {
    if (this.model) {
      applyCharacterAppearance(this.model, appearance);
      this.measureHeadwear();
    }
  }

  /**
   * Finds what the head wears and how far it has to be tipped back for the eyes to look out under
   * it (see HEADWEAR_ABOVE_SIGHT). Measured in the head's own space, so in whatever pose the body is.
   */
  private measureHeadwear(): void {
    this.headwear = null;
    this.headwearTip = 0;
    const head = this.headBone;
    if (!head) return;
    const worn = head.children.find((child) => child.name.startsWith(HEAD_ATTACHMENT_PREFIX) && child.name !== SHADES_ATTACHMENT);
    if (!worn) return;
    this.headwear = worn;

    // The eyes, and the way they look with the head upright, in the head's own space.
    head.updateWorldMatrix(true, false);
    const toHead = new THREE.Quaternion().copy(this.headUpright).invert();
    const headScale = new THREE.Vector3().setFromMatrixScale(head.matrixWorld).x / new THREE.Vector3().setFromMatrixScale(this.root.matrixWorld).x;
    const eyes = new THREE.Vector3().copy(this.eyeOffset).applyQuaternion(toHead).divideScalar(headScale);
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(toHead);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(toHead);
    // The eyes can be this much nearer the headwear than the head has them (see EYE_LEASH).
    eyes.addScaledVector(up, EYE_LEASH / headScale);

    // Its vertices in its own space, about the point it is tipped round.
    const vertices: THREE.Vector3[] = [];
    const toWorn = new THREE.Matrix4();
    worn.updateWorldMatrix(false, true);
    toWorn.copy(worn.matrixWorld).invert();
    worn.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const position = mesh.geometry.getAttribute('position');
      const toOwn = new THREE.Matrix4().multiplyMatrices(toWorn, mesh.matrixWorld);
      for (let v = 0; v < position.count; v++) vertices.push(new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(toOwn));
    });

    const tipped = new THREE.Vector3();
    const tipAxis = new THREE.Vector3(1, 0, 0);
    const lowest = Math.tan(HEADWEAR_ABOVE_SIGHT);
    const widest = Math.tan(HEADWEAR_SEEN_WITHIN);
    const inSight = (tip: number): boolean => {
      for (const vertex of vertices) {
        tipped.copy(vertex).applyAxisAngle(tipAxis, -tip).add(worn.position).sub(eyes);
        const before = tipped.dot(ahead);
        if (before <= 0) continue;
        const above = tipped.dot(up);
        if (above < before * lowest && tipped.lengthSq() - above * above < before * before * (1 + widest * widest)) return true;
      }
      return false;
    };
    if (!inSight(0)) return;
    let low = 0;
    let high = HEADWEAR_TIP_MOST;
    for (let halving = 0; halving < HEADWEAR_TIP_HALVINGS; halving++) {
      const middle = (low + high) / 2;
      if (inSight(middle)) low = middle;
      else high = middle;
    }
    this.headwearTip = high;
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    this.guitarModelSlot.clear();
    this.guitarModelSlot.add(guitar.root.clone());
    this.guitarSpec = guitar.spec;
    this.pickStroke.rest(guitar.spec);
    // The first guitar is set before there is a character to hold it; setCharacter announces for that one.
    if (this.model) this.hold.prepareFingerings(chordBankFingerings(guitar.spec));
    // The same shape is fingered differently on a bass.
    if (this.heldShape) this.holdShape(this.heldShape);
  }

  /** Reads, from the rig in its bind pose, how its head and neck sit when upright and where its eyes are. */
  private measureHead(): void {
    this.headIsSteady = false;
    this.watchedHolds.clear();
    this.headFromNeck.set(0, 0, 0);
    const head = this.headBone;
    if (!head) {
      this.eyeOffset.copy(DEFAULT_EYE_OFFSET);
      return;
    }
    this.eyeOffset.copy(measureEyeOffset(this.root, this.model, head));
    this.root.getWorldQuaternion(rootRotation).invert();
    head.getWorldQuaternion(this.headUpright).premultiply(rootRotation);
    const neck = this.neckBone;
    if (neck) {
      neck.getWorldQuaternion(this.neckUpright).premultiply(rootRotation);
      this.root.worldToLocal(head.getWorldPosition(this.headFromNeck)).sub(this.root.worldToLocal(neck.getWorldPosition(headPosition)));
    }
  }

  /**
   * Where the eyes of a body whose neck joint (or head joint, without one) is at `joint` in the
   * root's space are, in that space, when they look along `pitch` and `turn`: as poseGaze puts
   * them, without the head being turned for it.
   */
  private eyesFor(joint: THREE.Vector3, pitch: number, turn: number, out: THREE.Vector3): THREE.Vector3 {
    gazeRotation.setFromEuler(gazeEuler.set(-pitch, turn, 0));
    neckGaze.slerpQuaternions(IDENTITY_ROTATION, gazeRotation, NECK_SHARE_OF_GAZE);
    return out.copy(joint).add(eyeAhead.copy(this.headFromNeck).applyQuaternion(neckGaze)).add(eyeAhead.copy(this.eyeOffset).applyQuaternion(gazeRotation));
  }

  /**
   * How this body holds guitar `spec` up to be watched, and where its eyes rest on it then. The
   * eyes rest so that the pick is PICK_BELOW_SIGHT under the line of sight and the nut as far to
   * its left as the picking hand reaches to its right: both hands and the neck between them are in
   * the picture, on whatever body and guitar. The guitar is tipped back as far as eyes that rest
   * on it so need to see the fretboard at WATCHED_SIGHT. Worked out once per guitar, on the body
   * at rest, when it is first watched. The root's world matrix must be current.
   */
  private watched(spec: GuitarGeometrySpec): WatchedHold {
    let held = this.watchedHolds.get(spec);
    if (held) return held;
    const attitude = new THREE.Quaternion();
    const place = { attitude, lift: WATCHED_LIFT, raisePerBodyDepth: 0 };
    const tip = (faceUp: number): void => {
      attitude.setFromEuler(wearEuler.set(faceUp, WATCHED_NECK_FORWARD, WATCHED_NECK_RISE));
    };
    let pitch = USUAL_WATCHING_GAZE.pitch;
    let turn = USUAL_WATCHING_GAZE.turn;
    const jointBone = this.neckBone ?? this.headBone;
    const joint = new THREE.Vector3();
    const nut = new THREE.Vector3();
    const pickingKnuckle = new THREE.Vector3();
    const pickingThumb = new THREE.Vector3();
    tip((WATCHED_FACE_UP_LEAST + WATCHED_FACE_UP_MOST) / 2);
    if (jointBone) {
      this.hold.atRest(() => {
        const eyes = restingEyes;
        const pickBelow = Math.tan(PICK_BELOW_SIGHT);
        const pick = new THREE.Vector3();
        const pickingHand = new THREE.Vector3();
        this.root.worldToLocal(jointBone.getWorldPosition(joint));
        // Where the eyes rest on the guitar tipped as it is, and where they are then. Looking
        // further down or aside moves the eyes, hence the rounds.
        const rest = (): void => {
          this.hold.pointOnBody(this.root, spec, place, spec.nutX, spec.neckCenterY, spec.stringZNut, nut);
          this.hold.pointOnBody(this.root, spec, place, spec.pickupX, spec.neckCenterY, spec.stringZ, pick);
          this.hold.pointOnBody(this.root, spec, place, spec.pickupX - PICKING_HAND_BEHIND_PICK, spec.neckCenterY, spec.stringZ, pickingHand);
          for (let round = 0; round < WATCHING_GAZE_ROUNDS; round++) {
            this.eyesFor(joint, pitch, turn, eyes);
            // The further down the eyes look, the higher the pick is in what they see.
            let low = WATCHING_PITCH_LOWEST;
            let high = WATCHING_PITCH_HIGHEST;
            for (let halving = 0; halving < WATCHING_GAZE_HALVINGS; halving++) {
              pitch = (low + high) / 2;
              setSightFrame(pitch, turn);
              if (aboveSight(eyes, pick) < -pickBelow) high = pitch;
              else low = pitch;
            }
            // The further left they look, the further right both hands are.
            low = WATCHING_TURN_LEAST;
            high = WATCHING_TURN_MOST;
            for (let halving = 0; halving < WATCHING_GAZE_HALVINGS; halving++) {
              turn = (low + high) / 2;
              setSightFrame(pitch, turn);
              if (rightOfSight(eyes, nut) + rightOfSight(eyes, pickingHand) > 0) high = turn;
              else low = turn;
            }
          }
          this.eyesFor(joint, pitch, turn, eyes);
        };
        // The sight of the fretboard is judged from where the eyes rest on the guitar tipped that far.
        const sight = (faceUp: number): number => {
          tip(faceUp);
          rest();
          return this.hold.fretboardSight(this.root, spec, place, eyes, WATCHED_FRET);
        };
        let least = WATCHED_FACE_UP_LEAST;
        let most = WATCHED_FACE_UP_MOST;
        if (sight(least) >= WATCHED_SIGHT) most = least;
        else if (sight(most) <= WATCHED_SIGHT) least = most;
        for (let halving = 0; halving < WATCHED_FACE_UP_HALVINGS && least !== most; halving++) {
          const middle = (least + most) / 2;
          if (sight(middle) < WATCHED_SIGHT) least = middle;
          else most = middle;
        }
        tip(most);
        rest();
        const onGuitar = (fromPick: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 =>
          this.hold.pointOnBody(this.root, spec, place, spec.pickupX + fromPick.x, spec.neckCenterY + fromPick.y, spec.stringZ + fromPick.z, out);
        onGuitar(PICKING_KNUCKLE_FROM_PICK, pickingKnuckle);
        onGuitar(PICKING_THUMB_FROM_PICK, pickingThumb);
      });
    }
    held = {
      wear: { ...place, gripsFrom: STRAPPED },
      gaze: { pitch, turn },
      joint,
      nut,
      pickingKnuckle,
      pickingThumb,
      view: { aspect: 0, pitch, turn, fov: 0 },
    };
    this.watchedHolds.set(spec, held);
    return held;
  }

  /**
   * How the player's eyes rest on the guitar in hand in first person, in a window `aspect` times
   * as wide as it is high: the gaze that view opens with, the turn of the head toward the fretting
   * hand that goes with looking down at it, and the lens.
   *
   * Both hands are to be in the picture. Through the usual lens `lens` they are in a wide window,
   * where the eyes rest as watched() finds. In a window too narrow for that, and with an
   * instrument too long for it, the head first turns until the nut is as far from the left edge
   * as the picking hand is from the right one, and then the lens opens as far as it takes; the
   * taller picture is given to the stage ahead rather than to the player's own chest, by the eyes
   * looking up as far as the lower edge of the picture would otherwise go under `lens.lowestEdge`.
   * The object returned is reused: it holds the view until this is next asked with another shape.
   */
  public watchingView(aspect: number, lens: WatchingLens): WatchingView {
    const held = this.watched(this.guitarSpec);
    const view = held.view;
    if (view.aspect === aspect) return view;
    view.aspect = aspect;
    view.pitch = held.gaze.pitch;
    view.turn = held.gaze.turn;
    view.fov = lens.fov;
    // A rig without a head has no eyes to rest anywhere in particular.
    if (!(this.neckBone ?? this.headBone)) return view;
    const usual = Math.tan(THREE.MathUtils.degToRad(lens.fov) / 2);
    const most = Math.tan(THREE.MathUtils.degToRad(WATCHING_FOV_MOST) / 2);
    const across = aspect > 0 ? usual * aspect : Infinity;
    const eyes = restingEyes;
    let pitch = held.gaze.pitch;
    let turn = held.gaze.turn;
    let down = usual;
    /**
     * How far left of the line of sight the nut is and how far right of it the picking hand ends,
     * looking `turned` to the left: tangents, each over the share of the picture it is kept within.
     */
    let left = 0;
    let right = 0;
    const look = (turned: number): void => {
      this.eyesFor(held.joint, pitch, turned, eyes);
      setSightFrame(pitch, turned);
      left = -rightOfSight(eyes, held.nut) / HANDS_WITHIN_PICTURE;
      right = rightOfSight(eyes, held.pickingKnuckle) / PICKING_KNUCKLE_WITHIN_PICTURE;
    };
    const fits = (): boolean => Math.max(left, right) <= across;
    for (let round = 0; round < WATCHING_VIEW_ROUNDS; round++) {
      turn = held.gaze.turn;
      look(turn);
      if (!fits()) {
        // The further left the eyes look, the further right both hands are.
        let low = WATCHING_TURN_LEAST;
        let high = WATCHING_TURN_MOST;
        for (let halving = 0; halving < WATCHING_GAZE_HALVINGS; halving++) {
          const even = (low + high) / 2;
          look(even);
          if (right > left) high = even;
          else low = even;
        }
        const even = (low + high) / 2;
        look(even);
        if (fits()) {
          // No further from where the eyes usually rest than it takes.
          let short = 0;
          let far = 1;
          for (let halving = 0; halving < WATCHING_GAZE_HALVINGS; halving++) {
            const share = (short + far) / 2;
            look(THREE.MathUtils.lerp(held.gaze.turn, even, share));
            if (fits()) far = share;
            else short = share;
          }
          turn = THREE.MathUtils.lerp(held.gaze.turn, even, far);
          look(turn);
        } else {
          turn = even;
        }
      }
      const below = -aboveSight(eyes, held.pickingThumb);
      down = Math.min(most, Math.max(usual, Math.max(left, right) / aspect, below / HANDS_WITHIN_PICTURE));
      pitch = Math.max(held.gaze.pitch, lens.lowestEdge + Math.atan(down));
    }
    view.pitch = pitch;
    view.turn = turn;
    if (down > usual) view.fov = THREE.MathUtils.radToDeg(2 * Math.atan(down));
    return view;
  }

  /**
   * Whether the stage is seen through the lead's own eyes. The lead then holds the guitar up to be
   * watched and turns the head the way the eyes look (see setGaze); `eye` is where they are.
   */
  public setFirstPerson(firstPerson: boolean): void {
    if (firstPerson && !this.firstPerson) this.headIsSteady = false;
    this.firstPerson = firstPerson;
  }

  /** Where the eyes look in first person, relative to the way the body faces: radians up (down is negative) and to the player's left. */
  public setGaze(pitch: number, turn: number): void {
    this.gazePitch = pitch;
    this.gazeTurn = turn;
  }

  /**
   * Turns the head and neck the way the eyes look and finds the eyes. They ride on the head's
   * joint with its bobbing evened out and never take its rotation from an animation, so walking
   * and running do not shake the view; a jump they follow at once, and they never fall behind
   * the face.
   */
  private poseGaze(dt: number): void {
    const head = this.headBone;
    if (!head) {
      this.eye.copy(DEFAULT_EYE_OFFSET).setY(DEFAULT_EYE_OFFSET.y + DEFAULT_HEAD_HEIGHT + this.jumpHeight);
      this.root.localToWorld(this.eye);
      return;
    }
    this.root.getWorldQuaternion(rootRotation);
    gazeRotation.setFromEuler(gazeEuler.set(-this.gazePitch, this.gazeTurn, 0));
    const neck = this.neckBone;
    if (neck) {
      neckGaze.slerpQuaternions(IDENTITY_ROTATION, gazeRotation, NECK_SHARE_OF_GAZE).premultiply(rootRotation).multiply(this.neckUpright);
      setWorldRotation(neck, neckGaze);
      neck.updateWorldMatrix(false, false);
    }
    setWorldRotation(head, neckGaze.copy(rootRotation).multiply(gazeRotation).multiply(this.headUpright));
    (neck ?? head).updateWorldMatrix(false, true);

    this.root.worldToLocal(head.getWorldPosition(headPosition));
    headPosition.y -= this.jumpHeight;
    const steady = this.steadyHead;
    if (this.headIsSteady) {
      const follow = 1 - Math.exp(-dt / EYE_SMOOTHING_S);
      steady.x += (headPosition.x - steady.x) * follow;
      steady.y += (headPosition.y - steady.y) * follow;
      steady.z += (headPosition.z - steady.z) * (1 - Math.exp(-dt / EYE_FORWARD_SMOOTHING_S));
      const lag = steady.distanceTo(headPosition);
      if (lag > EYE_LEASH) steady.lerp(headPosition, 1 - EYE_LEASH / lag);
    } else {
      steady.copy(headPosition);
    }
    this.headIsSteady = true;
    this.eye.copy(this.steadyHead).add(eyeAhead.copy(this.eyeOffset).applyQuaternion(gazeRotation));
    this.eye.y += this.jumpHeight;
    this.root.localToWorld(this.eye);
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
    this.pickStroke.strum(this.guitarSpec, frets, direction);
    this.holdShape(frets);
  }

  /** Picks string `stringIdx` (0 is the high E) of the chord shape `frets`. */
  public triggerStringPluck(frets: FretShape, stringIdx: number): void {
    this.strumEnergy = Math.max(this.strumEnergy, 0.72);
    this.pickStroke.pluck(this.guitarSpec, stringIdx);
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
    this.pickStroke.update(dt);
    const wearStep = dt / WEAR_CHANGE_S;
    this.wearShare = THREE.MathUtils.clamp(this.wearShare + (this.firstPerson ? wearStep : -wearStep), 0, 1);

    if (!this.model.visible) return;

    if (this.headBone && !this.firstPerson) {
      const nod = beatPulse * 0.1 + this.strumEnergy * 0.08 + (this.rockPoseTimer > 0 ? -0.14 : 0);
      this.headBone.rotation.x += nod * (0.5 + hype * 0.5);
    }

    const spec = this.guitarSpec;
    this.rockTilt = THREE.MathUtils.damp(this.rockTilt, this.rockPoseTimer > 0 ? ROCK_POSE_TILT : 0, 9, dt);
    // The strum kick swells and fades (zero at the instant of the strum) so the guitar never snaps.
    const strumKick = 4 * this.strumEnergy * (1 - this.strumEnergy);
    this.guitarPivot.rotation.set(strumKick * 0.02, 0, this.rockTilt + strumKick * 0.03);

    const share = THREE.MathUtils.smoothstep(this.wearShare, 0, 1);
    if (this.headwear) this.headwear.rotation.x = -this.headwearTip * share;

    this.root.updateMatrixWorld(true);
    if (this.firstPerson) this.poseGaze(dt);

    // Only a guitar that is or was just being watched is held any other way than strapped; how
    // this body holds it up is not worked out before the player first looks through its eyes.
    const watched = share > 0 ? this.watched(spec).wear : null;
    // The fretting hand holds what it has worked out for the nearer of the two ways of wearing the
    // guitar. Watched, it uses its spare moments on the strapped one, which it takes its grips from.
    const worn = watched && share >= 0.5 ? watched : STRAPPED;
    const stance = this.hold.frettingStance(this.root, spec, worn);
    this.hold.hangGuitar(this.root, this.guitarPivot, this.guitarMount, spec, STRAPPED, watched ?? STRAPPED, share);

    this.holdState.pickAcross = this.pickStroke.across;
    this.holdState.pickLift = this.pickStroke.lift;
    this.hold.poseArms(this.root, this.guitarMount, spec, stance, this.holdState, dt, this.pickMesh);
    if (worn !== STRAPPED) this.hold.prepareFrettingStance(this.root, spec, STRAPPED, this.holdState.restFret);

    this.strapRig.update(this.root, this.model, this.guitarMount, spec);
  }
}
