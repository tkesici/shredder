import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { ConcertRenderer } from '../engine/ConcertRenderer';
import { alignBoneBasisYZ, solveTwoBoneArmIK } from '../engine/HumanIK';
import { BASS_NOTE_COUNT, bassNoteFingering } from '../theory/fingering';
import type { FretShape } from '../theory/tunings';
import { buildConcertArena, type ArenaBuildResult } from './ArenaBuilder';
import {
  GUITAR_CATALOG,
  type GuitarGeometrySpec,
  type GuitarId,
  type LoadedCharacterAsset,
  type NormalizedGuitarAsset,
  type SecondaryStageAssets,
  type StageAssets,
  type VenueId,
} from './AssetLoader';
import type { CharacterAppearance } from './CharacterCustomizer';
import { buildDetailedDrumKit, type DrumKitTargets } from './DrumKitBuilder';
import { notePlayerHit, REST_FRET } from './FrettingHand';
import { createGuitarPickMesh, STRAPPED_RAISE_PER_BODY_DEPTH, StandingGuitarHold, type GuitarHoldState, type GuitarWear } from './GuitarHoldPose';
import { DynamicGuitarStrap } from './GuitarStrap';
import { GuitaristCharacter, type WatchingLens } from './GuitaristCharacter';
import { RealisticCrowd } from './RealisticCrowd';
import { STAGE_MARKS, StageLightRig } from './StageLighting';
import { mergeStaticMeshesByMaterial } from './DrumKitBuilder';

export type CameraMode = 0 | 1 | 2 | 3;
export type PreviewMode = 'off' | 'look' | 'guitar';

export const CAMERA_MODE_LABELS: readonly string[] = [
  'Over-Shoulder (TPS)',
  'First-Person (POV)',
  'Front Stage',
  'Arena Wide',
];

interface PedalPad {
  preset: PresetKey;
  x: number;
  z: number;
  led: THREE.Mesh;
}

interface DrummerBoneCache {
  spine: THREE.Object3D | undefined;
  spine1: THREE.Object3D | undefined;
  head: THREE.Object3D | undefined;
  lUpLeg: THREE.Object3D | undefined;
  lLeg: THREE.Object3D | undefined;
  lFoot: THREE.Object3D | undefined;
  rUpLeg: THREE.Object3D | undefined;
  rLeg: THREE.Object3D | undefined;
  rFoot: THREE.Object3D | undefined;
  lArm: THREE.Object3D | undefined;
  lFore: THREE.Object3D | undefined;
  lHand: THREE.Object3D | undefined;
  rArm: THREE.Object3D | undefined;
  rFore: THREE.Object3D | undefined;
  rHand: THREE.Object3D | undefined;
  fingerJ1: THREE.Object3D[];
  fingerJ2: THREE.Object3D[];
  thumbL: THREE.Object3D | undefined;
  thumbR: THREE.Object3D | undefined;
}

interface ThumbSlot {
  id: GuitarId;
  el: HTMLElement;
  pivot: THREE.Group;
  phase: number;
  /** Cached canvas-space viewport of the card (CSS px, origin bottom-left); `onScreen` is false when clipped away. */
  viewport: THREE.Vector4;
  aspect: number;
  onScreen: boolean;
}

interface CachedVenue {
  root: THREE.Group;
  arena: ArenaBuildResult;
}

/** The thumbnail cards are re-measured at least this often, to follow layout changes no event reports. */
const THUMB_REMEASURE_INTERVAL_S = 0.5;
/** Tone-curve exposure of the dock's guitar thumbnails; they keep it whatever venue is on show behind them. */
const THUMB_EXPOSURE = 0.92;
/**
 * Sphere a band member never leaves while playing on their mark: its centre above the member's
 * origin and its radius (metres), with room for a raised arm, a drum stick and a step to the side.
 */
const BAND_MEMBER_BOUND_CENTRE_M = 1.0;
const BAND_MEMBER_BOUND_RADIUS_M = 1.6;

const STAGE_Y = 1.25;

/**
 * Vertical field of view (degrees) of the launch screen as it opens and once one of its preview
 * tabs has been chosen, and of the stage's outside views; and their near plane (metres).
 */
const LAUNCH_FOV = 48;
const PREVIEW_FOV = 45;
const STAGE_FOV = 60;
const STAGE_NEAR = 0.06;
/**
 * First person is the lead's own eyes: a wide lens, so that both hands, the neck between them and
 * the front of the crowd are in one picture (the eyes are a forearm's length above a guitar that
 * spans three quarters of a metre), and a near plane short of the player's own chest, arms, guitar
 * and strap: the strap passes the chin within a few centimetres. A window too narrow to hold both
 * hands through this lens, or an instrument too long for it, gets a wider one
 * (GuitaristCharacter.watchingView).
 */
const POV_FOV = 76;
const POV_NEAR = 0.02;
/** How far the player can look down and up in first person through that lens (radians); on entering it the eyes rest on the guitar. */
const POV_PITCH_MIN = THREE.MathUtils.degToRad(-65);
const POV_PITCH_MAX = THREE.MathUtils.degToRad(25);
/**
 * A wider lens does not show more below and above than looking all the way down and up through
 * the usual one does: the player can then look that much less far. Below the lower of these two
 * edges of the picture (radians above the horizon) are the player's own chin and throat.
 */
const POV_LOWEST_EDGE = POV_PITCH_MIN - THREE.MathUtils.degToRad(POV_FOV) / 2;
const POV_HIGHEST_EDGE = POV_PITCH_MAX + THREE.MathUtils.degToRad(POV_FOV) / 2;
const POV_LENS: WatchingLens = { fov: POV_FOV, lowestEdge: POV_LOWEST_EDGE };
/**
 * Looking down, the head also turns toward the fretting hand, as a guitarist's does: not at all
 * above this pitch (radians), and as far as the eyes rest on the guitar from the pitch they rest
 * at down.
 */
const POV_HEAD_TURN_FROM_PITCH = THREE.MathUtils.degToRad(-10);
/** Rate (1/s) at which that turn takes up another guitar's, which sits differently before the eyes. */
const POV_HEAD_TURN_EASE = 6;
/** Look pitch range of the other views (radians), and where they look when the stage is entered. */
const STAGE_PITCH_LIMIT = 0.55;
const STAGE_PITCH_AT_ENTRY = -0.05;

// Drummer performance (riser-local metres). The stick is a 0.34 m rod whose tip sits 0.315 m
// from the wrist, so wrist offsets of 0.29 back / 0.13 up put the tip on the head at contact.
const DRUMMER_SEAT_Z = -0.58;
const DRUM_BEATS_PER_SECOND = 2.1;
const DRUM_WRIST_BACK = 0.29;
const DRUM_WRIST_RISE = 0.13;
const DRUM_TIP_CLEARANCE = 0.008;

/** Where the bassist's pick waits, as a share of the way from the middle of the strings to the outer bass string, and how far a beat takes it toward the treble side. */
const BASS_PICK_REST = 0.55;
const BASS_PICK_TRAVEL = 0.35;

/** How the bassist wears his bass (Euler ZYX): strings tipped up, headstock forward, neck raised a little steeper than the lead's guitar. */
const BASSIST_WEAR: GuitarWear = {
  attitude: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, -0.2, 0.42, 'ZYX')),
  lift: 0,
  raisePerBodyDepth: STRAPPED_RAISE_PER_BODY_DEPTH,
  gripsFrom: null,
};

export interface StageSceneCallbacks {
  onPadPreset?: (preset: PresetKey) => void;
  onZoneChange?: (nearCrowd: boolean) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onScrollGuitar?: (dir: 1 | -1) => void;
}

/**
 * Orchestrates the grounded photorealistic 3D Concert Stage on a single WebGLRenderer:
 * - Serves both the pre-show Full-Bleed Arena Diorama (orbit + scissored 3D guitar dock cards)
 *   and live 60+ FPS gameplay with zero context switches or deferred loading hitches.
 */
export class StageScene {
  private readonly container: HTMLElement;
  private readonly engine: ConcertRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly assets: StageAssets;
  private readonly venueRoot = new THREE.Group();

  public readonly guitarist: GuitaristCharacter;
  public readonly crowd: RealisticCrowd;

  private readonly callbacks: StageSceneCallbacks;

  private playerX = 0;
  private playerZ = 1.85;
  private playerYaw = 0;
  private lookYaw = 0;
  private lookPitch = STAGE_PITCH_AT_ENTRY;
  private velocityX = 0;
  private velocityZ = 0;
  private readonly inputVec = new THREE.Vector2(0, 0);
  private isSprinting = false;

  private previewMode: PreviewMode = 'look';
  private previewYaw = 0.08;
  private previewPitch = 0.02;
  private previewGuitarSpin = 0;
  private readonly previewCloseUpSlot = new THREE.Group();

  private readonly thumbScene = new THREE.Scene();
  private readonly thumbCamera = new THREE.PerspectiveCamera(29, 216 / 104, 0.05, 10);
  private readonly thumbPivots = new Map<GuitarId, THREE.Group>();
  private thumbSlots: ThumbSlot[] = [];
  private thumbLayoutAgeS = Number.POSITIVE_INFINITY;

  private readonly venueCache = new Map<VenueId, CachedVenue>();
  private activeVenueId: VenueId;
  /** Aborted on dispose to drop this scene's own DOM listeners. */
  private readonly lifetime = new AbortController();

  /** World-space box around the whole audience, padded for their sway; used to skip it when off-screen. */
  private readonly crowdBounds = new THREE.Box3();
  private readonly viewFrustum = new THREE.Frustum();
  private readonly viewProjection = new THREE.Matrix4();

  private cameraMode: CameraMode = 0;
  /** Whether the stage is on show through the lead's eyes (first-person camera, outside the preview). */
  private inFirstPerson = false;
  /** The pitch at which the eyes rest on the guitar in hand, and how far the head is turned toward the fretting hand there (radians). */
  private povRestPitch = 0;
  private povHeadTurn = 0;
  /** Where the player was looking before the view went into first person: the view comes back there. */
  private pitchBeforeFirstPerson = STAGE_PITCH_AT_ENTRY;
  /** Field of view of the first-person lens in force, in degrees from top to bottom. */
  private povFov = POV_FOV;
  private zoomOffset = 0;
  private lastWheelSwitchMs = 0;
  private isDraggingCam = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly camLookCurrent = new THREE.Vector3(0, STAGE_Y + 1.05, 1.85);

  private readonly lightRig: StageLightRig;
  /** Quality tier the light rig was last set up for; the renderer may change tier at any frame. */
  private lightTier: ConcertRenderer['qualityTier'] | null = null;
  private arena: ArenaBuildResult;
  private pedalPads: PedalPad[] = [];
  private activePadPreset: PresetKey | null = null;

  private bassistMixer: THREE.AnimationMixer | null = null;
  private bassistModel: THREE.Group | null = null;
  private bassistHold: StandingGuitarHold | null = null;
  private bassistStrap: DynamicGuitarStrap | null = null;
  private bassPivot: THREE.Group | null = null;
  private bassMount: THREE.Group | null = null;
  private bassPick: THREE.Mesh | null = null;
  private bassSpec: GuitarGeometrySpec | null = null;
  private readonly bassHoldState: GuitarHoldState = { fingering: null, restFret: REST_FRET, pickAcross: 0, pickLift: 0 };

  private drummerMixer: THREE.AnimationMixer | null = null;
  private drummerModel: THREE.Group | null = null;
  private drummerBones: DrummerBoneCache | null = null;
  private drumTargets: DrumKitTargets | null = null;
  private secondaryAttached = false;
  private readonly bandRiserGroup = new THREE.Group();

  private wasNearCrowd = false;
  private beatPulse = 0;
  private hype = 0.3;
  private elapsed = 0;
  private animFrameId = 0;
  private running = false;
  private lastTimeMs = performance.now();

  // Pre-allocated scratch vectors (zero per-frame heap allocations)
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();
  private readonly tmpV4 = new THREE.Vector3();
  private readonly tmpV5 = new THREE.Vector3();
  private readonly tmpV6 = new THREE.Vector3();
  private readonly tmpCamDesired = new THREE.Vector3();
  private readonly tmpCamLook = new THREE.Vector3();
  private readonly drumFootFwd = new THREE.Vector3(0, -0.35, 0.94).normalize();
  private readonly drumFootUp = new THREE.Vector3(0, 0.94, 0.35).normalize();
  private readonly drumLegPoleL = new THREE.Vector3(0.45, 0.55, 1.0);
  private readonly drumLegPoleR = new THREE.Vector3(-0.35, 0.55, 1.0);
  private readonly drumArmPoleL = new THREE.Vector3(0.68, -0.45, -0.42);
  private readonly drumArmPoleR = new THREE.Vector3(-0.68, -0.45, -0.42);
  private readonly drumPalmDown = new THREE.Vector3(0, -0.96, 0.28).normalize();
  private readonly tmpV7 = new THREE.Vector3();
  private readonly drumHiHatEdgeOffset = new THREE.Vector3(0.02, 0.016, 0.06);
  private readonly drumCrashEdgeOffset = new THREE.Vector3(-0.12, -0.005, -0.2);
  private readonly drumLeftHit = new THREE.Vector3();
  private readonly drumRightHit = new THREE.Vector3();
  private drumLastElapsed = 0;
  private drumHitsInitialised = false;

  constructor(
    container: HTMLElement,
    assets: StageAssets,
    engine: ConcertRenderer,
    callbacks: StageSceneCallbacks = {}
  ) {
    this.container = container;
    this.assets = assets;
    this.callbacks = callbacks;
    this.activeVenueId = assets.initialVenueId;

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(LAUNCH_FOV, width / height, STAGE_NEAR, 100);
    this.camera.position.set(0.22, STAGE_Y + 1.28, this.playerZ + 2.95);
    this.camera.lookAt(this.camLookCurrent);
    this.scene.add(this.camera);

    this.engine = engine;
    engine.attachScene(this.scene);
    engine.setEnvironmentTexture(assets.envTexture);

    this.lightRig = new StageLightRig(STAGE_Y, engine.hazeUniforms);
    this.setupLights();
    this.scene.add(this.venueRoot);
    const arena = buildConcertArena(this.venueRoot, STAGE_Y, assets, assets.initialVenueId, this.lightRig);
    this.arena = arena;
    this.pedalPads = arena.pedalPads;
    this.scene.background = new THREE.Color(arena.backgroundHex);
    this.scene.fog = new THREE.FogExp2(arena.backgroundHex, arena.fogDensity);
    this.scene.environmentIntensity = arena.environmentIntensity;
    engine.setFilmLook(arena.film);

    this.buildDrumKitRiser();
    this.buildMicStand();

    this.guitarist = new GuitaristCharacter(assets);
    this.guitarist.root.position.set(this.playerX, STAGE_Y, this.playerZ);
    this.scene.add(this.guitarist.root);

    this.previewCloseUpSlot.position.set(this.playerX, STAGE_Y + 1.26, this.playerZ + 0.55);
    this.previewCloseUpSlot.rotation.order = 'YXZ';
    this.previewCloseUpSlot.rotation.x = -0.1;
    this.previewCloseUpSlot.rotation.z = 0.2;
    this.previewCloseUpSlot.visible = false;
    this.setCloseUpGuitarMesh(assets.initialGuitar);
    this.scene.add(this.previewCloseUpSlot);

    this.crowd = new RealisticCrowd();
    this.scene.add(this.crowd.root);

    this.attachSecondaryAssets(assets.secondary);
    this.initThumbScene();
    this.bindPointerAndResize();
    this.applyCameraModeVisibility();
  }

  private initThumbScene(): void {
    this.thumbCamera.position.set(0, 0.015, 1.06);
    this.thumbCamera.lookAt(0, 0, 0);

    this.thumbScene.environment = this.engine.getEnvironmentMap(this.assets.envTexture);
    this.thumbScene.environmentIntensity = 0.85;

    const amb = new THREE.HemisphereLight(0xfff6eb, 0x383d4d, 1.75);
    const keyFront = new THREE.DirectionalLight(0xfff4e2, 2.5);
    keyFront.position.set(1.2, 2.0, 2.8);
    const keyBack = new THREE.DirectionalLight(0xffe0c4, 2.2);
    keyBack.position.set(-1.4, 1.6, -2.6);
    const rim = new THREE.DirectionalLight(0x9ec5ff, 1.65);
    rim.position.set(-2.4, 1.2, 1.4);
    const bot = new THREE.DirectionalLight(0xffbe7b, 1.05);
    bot.position.set(0.6, -1.6, 1.4);
    this.thumbScene.add(amb, keyFront, keyBack, rim, bot);

    for (const item of GUITAR_CATALOG) {
      const g = this.assets.getGuitarSync(item.id);
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.x = -0.45;
      pivot.rotation.z = 0.22;
      pivot.visible = false;

      const clone = g.root.clone();
      clone.scale.setScalar(item.id === 'bass' ? 0.92 : 1.0);
      clone.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
      pivot.add(clone);
      this.thumbScene.add(pivot);
      this.thumbPivots.set(item.id, pivot);
    }
  }

  public bindThumbElements(elements: HTMLElement[]): void {
    this.thumbSlots = [];
    elements.forEach((el, idx) => {
      const id = el.dataset.guitarThumb as GuitarId | undefined;
      if (!id) return;
      const pivot = this.thumbPivots.get(id);
      if (!pivot) return;
      this.thumbSlots.push({
        id,
        el,
        pivot,
        phase: 0.28 + idx * 0.16,
        viewport: new THREE.Vector4(),
        aspect: 1,
        onScreen: false,
      });
    });
    this.thumbLayoutAgeS = Number.POSITIVE_INFINITY;
    // Scrolling the guitar strip moves the cards without resizing anything
    document.addEventListener('scroll', this.invalidateThumbLayout, {
      capture: true,
      passive: true,
      signal: this.lifetime.signal,
    });
  }

  private setupLights(): void {
    this.lightRig.setVenue(this.assets.initialVenueId);
    this.scene.add(this.lightRig.root);
    this.engine.addHazeVolume(this.lightRig.haze);
  }

  private buildDrumKitRiser(): void {
    this.bandRiserGroup.position.set(0, STAGE_Y, STAGE_MARKS.drumRiserZ);
    this.drumTargets = buildDetailedDrumKit(this.bandRiserGroup);
    this.scene.add(this.bandRiserGroup);
  }

  private buildMicStand(): void {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dce3, metalness: 0.92, roughness: 0.16 });
    const darkRubber = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.8 });
    const meshGrilleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.85, roughness: 0.45 });
    const group = new THREE.Group();
    // Offset slightly stage-right so front & launch cameras have an unobstructed hero view of the lead guitarist
    group.position.set(STAGE_MARKS.micStand.x, STAGE_Y, STAGE_MARKS.micStand.z);
    group.rotation.y = 0.22;

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.08, 12), darkRubber);
    hub.position.y = 0.08;
    group.add(hub);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 8), darkRubber);
      leg.position.set(Math.cos(a) * 0.14, 0.045, Math.sin(a) * 0.14);
      leg.lookAt(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
      leg.rotateX(Math.PI / 2);
      group.add(leg);
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 1.46, 10), chrome);
    pole.position.y = 0.76;
    const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10), darkRubber);
    clutch.position.y = 1.45;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.44, 8), chrome);
    boom.position.set(0, 1.46, 0.08);
    boom.rotation.x = 1.15;
    const micHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.12, 10), darkRubber);
    micHandle.position.set(0, 1.5, 0.19);
    micHandle.rotation.x = 1.28;
    const micBall = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 14), meshGrilleMat);
    micBall.position.set(0, 1.53, 0.25);
    group.add(pole, clutch, boom, micHandle, micBall);
    // Nothing on the deck stands closer to the lead, and a stand without a shadow floats. Merged per
    // material, its nine parts are three draw calls in the picture and in each shadow map.
    for (const part of group.children) part.castShadow = true;
    const stand = new THREE.Group();
    mergeStaticMeshesByMaterial(group, stand);
    this.scene.add(stand);
  }

  public attachSecondaryAssets(secondary: SecondaryStageAssets): void {
    if (this.secondaryAttached) return;
    this.secondaryAttached = true;

    const drummer = SkeletonUtils.clone(secondary.drummerTemplate) as THREE.Group;
    drummer.position.set(0, 0.0, -0.58);
    this.drummerMixer = new THREE.AnimationMixer(drummer);
    const dAct = this.drummerMixer.clipAction(secondary.drummerClip);
    dAct.timeScale = 1.0;
    dAct.play();

    const stickMat = new THREE.MeshStandardMaterial({ color: 0xe3c79b, roughness: 0.48, metalness: 0.04 });
    const stickGeo = new THREE.CylinderGeometry(0.0042, 0.0072, 0.34, 8);
    for (const hName of ['LeftHand', 'RightHand']) {
      const hand = drummer.getObjectByName(hName);
      if (!hand) continue;
      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.position.set(0, 0.145, 0.012);
      stick.castShadow = false;
      hand.add(stick);
    }

    const fingerJ1: THREE.Object3D[] = [];
    const fingerJ2: THREE.Object3D[] = [];
    for (const side of ['LeftHand', 'RightHand']) {
      for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
        const j1 = drummer.getObjectByName(`${side}${f}1`);
        const j2 = drummer.getObjectByName(`${side}${f}2`);
        if (j1) fingerJ1.push(j1);
        if (j2) fingerJ2.push(j2);
      }
    }

    this.drummerBones = {
      spine: drummer.getObjectByName('Spine'),
      spine1: drummer.getObjectByName('Spine1'),
      head: drummer.getObjectByName('Head'),
      lUpLeg: drummer.getObjectByName('LeftUpLeg'),
      lLeg: drummer.getObjectByName('LeftLeg'),
      lFoot: drummer.getObjectByName('LeftFoot'),
      rUpLeg: drummer.getObjectByName('RightUpLeg'),
      rLeg: drummer.getObjectByName('RightLeg'),
      rFoot: drummer.getObjectByName('RightFoot'),
      lArm: drummer.getObjectByName('LeftArm'),
      lFore: drummer.getObjectByName('LeftForeArm'),
      lHand: drummer.getObjectByName('LeftHand'),
      rArm: drummer.getObjectByName('RightArm'),
      rFore: drummer.getObjectByName('RightForeArm'),
      rHand: drummer.getObjectByName('RightHand'),
      fingerJ1,
      fingerJ2,
      thumbL: drummer.getObjectByName('LeftHandThumb1'),
      thumbR: drummer.getObjectByName('RightHandThumb1'),
    };
    this.drummerModel = drummer;
    this.bandRiserGroup.add(drummer);

    const bassist = SkeletonUtils.clone(secondary.bassistTemplate) as THREE.Group;
    bassist.position.set(STAGE_MARKS.bassist.x, STAGE_Y, STAGE_MARKS.bassist.z);
    bassist.rotation.y = 0.26;
    this.bassistMixer = new THREE.AnimationMixer(bassist);
    this.bassistMixer.clipAction(secondary.bassistClip).play();

    // Measured before the mixer first runs, while the clone is still in its bind pose.
    this.bassistHold = new StandingGuitarHold(bassist, [secondary.bassistClip], true);
    this.bassistHold.prepareFingerings([Array.from({ length: BASS_NOTE_COUNT }, (_, pitchClass) => bassNoteFingering(pitchClass))]);

    const bassPivot = new THREE.Group();
    const bassMount = new THREE.Group();
    bassMount.add(secondary.bassGuitar.root.clone());
    bassPivot.add(bassMount);
    bassist.add(bassPivot);

    const bs = secondary.bassGuitar.spec;
    this.bassPivot = bassPivot;
    this.bassMount = bassMount;
    this.bassSpec = bs;
    const bassPick = createGuitarPickMesh();
    bassist.add(bassPick);
    this.bassPick = bassPick;

    this.bassistStrap = new DynamicGuitarStrap();
    bassist.add(this.bassistStrap.group);

    this.bassistModel = bassist;
    this.scene.add(bassist);
    this.boundBandMember(drummer);
    this.boundBandMember(bassist);

    this.crowd.populate(secondary);
  }

  /**
   * Prepares the GPU for everything the stage can show, without ever blocking the main thread:
   * shader programs are created up front and linked by the driver in parallel while textures are
   * uploaded in slices, then every object (including the hidden POV rig, close-up guitar and dock
   * thumbnails) is drawn once off-view so the first real frame of any mode has nothing left to set up.
   * `onProgress` receives a 0..1 fraction that only ever increases.
   */
  public async warmupFullPipeline(onProgress: (fraction: number) => void = () => {}): Promise<void> {
    this.update(0.016);

    const engine = this.engine;
    await engine.createPrograms([this.scene], this.camera, this.scene, (done, total) =>
      onProgress(0.3 * (done / total))
    );
    await engine.createPrograms([this.thumbScene], this.thumbCamera, this.thumbScene, (done, total) =>
      onProgress(0.3 + 0.1 * (done / total))
    );
    await engine.uploadTextures([this.scene, this.thumbScene], (done, total) =>
      onProgress(0.4 + 0.15 * (done / total))
    );
    await engine.whenProgramsLinked((linked, total) => onProgress(0.55 + 0.15 * (linked / total)));
    await engine.warmDraw(this.scene, this.camera, (done, total) => onProgress(0.7 + 0.25 * (done / total)));
    await engine.warmDraw(this.thumbScene, this.thumbCamera, (done, total) =>
      onProgress(0.95 + 0.05 * (done / total))
    );
  }

  /**
   * Readies a character or guitar template that is not on stage (programs linked, textures
   * uploaded), so that switching to it later does not compile or upload anything on the spot.
   */
  public async prewarmAsset(template: THREE.Object3D): Promise<void> {
    await this.engine.createPrograms([template], this.camera, this.scene);
    await this.engine.uploadTextures([template]);
    await this.engine.whenProgramsLinked();
  }

  /** Builds a venue off-stage and readies its reflections, programs and textures for an instant switch. */
  public async prewarmVenue(venueId: VenueId, envTexture: THREE.Texture): Promise<void> {
    const venue = this.getOrBuildVenue(venueId);
    this.engine.getEnvironmentMap(envTexture);
    if (venueId !== this.activeVenueId) await this.prewarmAsset(venue.root);
  }

  private setCloseUpGuitarMesh(guitar: NormalizedGuitarAsset): void {
    this.previewCloseUpSlot.clear();
    const clone = guitar.root.clone();
    clone.scale.setScalar(1.26);
    this.previewCloseUpSlot.add(clone);
  }

  public setPreviewMode(mode: PreviewMode): void {
    this.previewMode = mode;
    this.applyCameraModeVisibility();
    this.applyLens();
  }

  public getPreviewMode(): PreviewMode {
    return this.previewMode;
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    this.guitarist.setGuitar(guitar);
    this.setCloseUpGuitarMesh(guitar);
    this.followWatchedGuitar();
  }

  public setCharacter(charAsset: LoadedCharacterAsset, appearance: CharacterAppearance): void {
    this.guitarist.setCharacter(charAsset, appearance);
    this.applyCameraModeVisibility();
    this.followWatchedGuitar();
  }

  /**
   * Another guitar, another body or a window of another shape puts the guitar differently before
   * the eyes. In first person the lens becomes the one that holds both hands now, and a player who
   * is looking down at the guitar keeps looking at it: the look moves by as much as the place the
   * eyes rest at does, the less the higher they are looking.
   */
  private followWatchedGuitar(): void {
    if (!this.inFirstPerson) return;
    const view = this.guitarist.watchingView(this.camera.aspect, POV_LENS);
    this.povFov = view.fov;
    this.applyLens();
    const watching = THREE.MathUtils.smoothstep(-this.lookPitch, -POV_HEAD_TURN_FROM_PITCH, -this.povRestPitch);
    this.lookPitch = this.withinPovPitch(this.lookPitch + (view.pitch - this.povRestPitch) * watching);
    this.povRestPitch = view.pitch;
  }

  /** `pitch` kept within how far down and up the player can look through the first-person lens in force. */
  private withinPovPitch(pitch: number): number {
    const halfFov = THREE.MathUtils.degToRad(this.povFov) / 2;
    const lowest = POV_LOWEST_EDGE + halfFov;
    return THREE.MathUtils.clamp(pitch, lowest, Math.max(lowest, POV_HIGHEST_EDGE - halfFov));
  }

  public setAppearance(appearance: CharacterAppearance): void {
    this.guitarist.setAppearance(appearance);
  }

  /**
   * Venues are built once and kept, so switching back and forth is a scene-graph swap: nothing is
   * rebuilt, re-uploaded or recompiled. Only the active venue is attached (and therefore updated).
   */
  private getOrBuildVenue(venueId: VenueId): CachedVenue {
    if (this.venueCache.size === 0) {
      // Adopt the arena the constructor built straight into the venue root
      const root = new THREE.Group();
      root.add(...this.venueRoot.children);
      this.venueRoot.add(root);
      this.venueCache.set(this.activeVenueId, { root, arena: this.arena });
    }
    let venue = this.venueCache.get(venueId);
    if (!venue) {
      const root = new THREE.Group();
      venue = { root, arena: buildConcertArena(root, STAGE_Y, this.assets, venueId, this.lightRig) };
      this.venueCache.set(venueId, venue);
    }
    return venue;
  }

  public setVenue(venueId: VenueId, envTexture: THREE.Texture): void {
    const venue = this.getOrBuildVenue(venueId);
    this.activeVenueId = venueId;
    this.venueRoot.clear();
    this.venueRoot.add(venue.root);
    this.arena = venue.arena;
    this.lightRig.setVenue(venueId);
    this.pedalPads = venue.arena.pedalPads;
    (this.scene.background as THREE.Color).setHex(venue.arena.backgroundHex);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setHex(venue.arena.backgroundHex);
    fog.density = venue.arena.fogDensity;
    this.engine.setEnvironmentTexture(envTexture, venue.arena.environmentIntensity);
    this.engine.setFilmLook(venue.arena.film);
    this.thumbScene.environment = this.engine.getEnvironmentMap(envTexture);
  }

  private bindPointerAndResize(): void {
    const dom = this.engine.getDomElement();
    const listenerOptions = { signal: this.lifetime.signal };

    dom.addEventListener('click', () => {
      if (this.previewMode !== 'off') return;
      if ((this.cameraMode === 0 || this.cameraMode === 1) && document.pointerLockElement !== dom) {
        try {
          Promise.resolve(dom.requestPointerLock?.()).catch(() => {});
        } catch {
          // Ignore pointer lock blocks in embedded contexts
        }
      }
    }, listenerOptions);

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === dom;
      this.callbacks.onPointerLockChange?.(locked);
    }, listenerOptions);

    window.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, select, input, a, #rigDrawer, #recapModal')) return;
      if (this.previewMode === 'off' && target !== dom) return;
      this.isDraggingCam = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }, listenerOptions);

    window.addEventListener('pointermove', (e) => {
      let dx = 0;
      let dy = 0;
      if (this.previewMode === 'off' && document.pointerLockElement === dom) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (this.isDraggingCam) {
        dx = e.clientX - this.lastPointerX;
        dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      } else {
        return;
      }

      if (this.previewMode !== 'off') {
        this.previewYaw -= dx * 0.0085;
        this.previewPitch = THREE.MathUtils.clamp(this.previewPitch + dy * 0.005, -0.24, 0.38);
        return;
      }

      const sens = 0.0026;
      this.lookYaw -= dx * sens;
      const pitch = this.lookPitch - dy * sens;
      this.lookPitch = this.cameraMode === 1 ? this.withinPovPitch(pitch) : THREE.MathUtils.clamp(pitch, -STAGE_PITCH_LIMIT, STAGE_PITCH_LIMIT);
    }, listenerOptions);

    window.addEventListener('pointerup', () => {
      this.isDraggingCam = false;
    }, listenerOptions);

    dom.addEventListener(
      'wheel',
      (e) => {
        if (this.previewMode !== 'off') return;
        e.preventDefault();
        if (Math.abs(e.deltaY) < 4) return;
        const now = performance.now();
        if (now - this.lastWheelSwitchMs < 150) return;
        this.lastWheelSwitchMs = now;
        this.callbacks.onScrollGuitar?.(e.deltaY > 0 ? 1 : -1);
      },
      { passive: false, signal: this.lifetime.signal }
    );

    window.addEventListener(
      'resize',
      () => {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.engine.resize(w, h);
        this.invalidateThumbLayout();
        this.followWatchedGuitar();
      },
      listenerOptions
    );
  }

  /** Shows what the preview or camera mode in force shows. */
  private applyCameraModeVisibility(): void {
    const inPreview = this.previewMode !== 'off';
    const closeUp = this.previewMode === 'guitar';
    const firstPerson = !inPreview && this.cameraMode === 1;
    this.guitarist.setVisible(!closeUp);
    this.previewCloseUpSlot.visible = closeUp;

    // Going into first person the eyes drop to the guitar; coming out of it the view looks where it did before.
    if (firstPerson && !this.inFirstPerson) {
      const view = this.guitarist.watchingView(this.camera.aspect, POV_LENS);
      this.pitchBeforeFirstPerson = this.lookPitch;
      this.lookPitch = view.pitch;
      this.povRestPitch = view.pitch;
      this.povHeadTurn = view.turn;
      this.povFov = view.fov;
    } else if (!firstPerson && this.inFirstPerson) this.lookPitch = this.pitchBeforeFirstPerson;
    this.inFirstPerson = firstPerson;
    this.guitarist.setFirstPerson(firstPerson);
  }

  /** Sets the lens that goes with the preview or camera mode in force. */
  private applyLens(): void {
    const fov = this.previewMode !== 'off' ? PREVIEW_FOV : this.inFirstPerson ? this.povFov : STAGE_FOV;
    const near = this.inFirstPerson ? POV_NEAR : STAGE_NEAR;
    if (this.camera.fov !== fov || this.camera.near !== near) {
      this.camera.fov = fov;
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  /** What a change of camera mode on the stage brings with it. */
  private applyCameraMode(): void {
    this.applyCameraModeVisibility();
    if (this.previewMode === 'off') this.applyLens();
  }

  /** Radians the head is turned toward the fretting hand for the pitch the player looks at in first person. */
  private headTurn(): number {
    if (!this.inFirstPerson) return 0;
    return this.povHeadTurn * THREE.MathUtils.smoothstep(-this.lookPitch, -POV_HEAD_TURN_FROM_PITCH, -this.povRestPitch);
  }

  public setMoveInput(x: number, y: number, sprinting: boolean): void {
    this.inputVec.set(x, y);
    this.isSprinting = sprinting;
  }

  public togglePovTps(): CameraMode {
    this.cameraMode = this.cameraMode === 1 ? 0 : 1;
    this.applyCameraMode();
    return this.cameraMode;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.zoomOffset = 0;
    this.applyCameraMode();
  }

  public cycleCameraMode(): CameraMode {
    this.cameraMode = ((this.cameraMode + 1) % 4) as CameraMode;
    this.zoomOffset = 0;
    this.applyCameraMode();
    return this.cameraMode;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setHype(hype01: number): void {
    this.hype = THREE.MathUtils.clamp(hype01, 0, 1);
  }

  /**
   * The lead plays the chord shape `frets`: a strum, or one string of it when `pluckedString`
   * (0 is the high E) is given.
   */
  public triggerGuitarHit(direction: 'down' | 'up', frets: FretShape, pluckedString: number | null = null): void {
    notePlayerHit();
    if (pluckedString !== null) this.guitarist.triggerStringPluck(frets, pluckedString);
    else this.guitarist.triggerStrum(direction, frets);
  }

  /** The bassist frets the note (MIDI number, any octave) the backing track sounds now. */
  public triggerBassNote(midi: number): void {
    this.bassHoldState.fingering = bassNoteFingering(midi);
  }

  public triggerBeat(isDownbeat = false): void {
    this.beatPulse = Math.max(this.beatPulse, isDownbeat ? 1.0 : 0.6);
  }

  /** Starts the lead's rock jump with a strum of `frets`; false while a jump is still in the air. */
  public triggerRockJump(frets: FretShape): boolean {
    if (!this.guitarist.triggerRockJump(frets)) return false;
    notePlayerHit();
    return true;
  }

  private readonly invalidateThumbLayout = (): void => {
    this.thumbLayoutAgeS = Number.POSITIVE_INFINITY;
  };

  /** Reads the dock cards' positions once, so the per-frame overlay never forces a layout. */
  private measureThumbSlots(canvasW: number, canvasH: number): void {
    this.thumbLayoutAgeS = 0;
    for (const slot of this.thumbSlots) {
      const rect = slot.el.getBoundingClientRect();
      const x = Math.max(0, rect.left);
      const y = Math.max(0, canvasH - rect.bottom);
      const w = Math.min(rect.right, canvasW) - x;
      const h = Math.min(canvasH - rect.top, canvasH) - y;
      slot.onScreen = rect.width >= 6 && rect.height >= 6 && w >= 4 && h >= 4;
      if (!slot.onScreen) continue;
      // The viewport keeps the card's full size even when the card is partly scrolled out of the
      // canvas, so the guitar slides out of view instead of being squeezed; the canvas edge clips it.
      slot.viewport.set(rect.left, canvasH - rect.bottom, rect.width, rect.height);
      slot.aspect = rect.width / rect.height;
    }
  }

  /** Draws the spinning guitar of every visible dock card into the stage canvas, over the finished frame. */
  private renderThumbOverlay(dt: number): void {
    if (this.previewMode === 'off' || this.thumbSlots.length === 0) return;

    const dom = this.engine.getDomElement();
    const fullW = dom.clientWidth;
    const fullH = dom.clientHeight;
    if (fullW < 10 || fullH < 10) return;

    this.thumbLayoutAgeS += dt;
    if (this.thumbLayoutAgeS > THUMB_REMEASURE_INTERVAL_S) this.measureThumbSlots(fullW, fullH);

    const t = this.elapsed * 0.85;
    for (let i = 0; i < this.thumbSlots.length; i++) {
      const slot = this.thumbSlots[i];
      if (!slot.onScreen) continue;

      if (this.thumbCamera.aspect !== slot.aspect) {
        this.thumbCamera.aspect = slot.aspect;
        this.thumbCamera.updateProjectionMatrix();
      }

      slot.pivot.visible = true;
      slot.pivot.rotation.y = t + slot.phase;
      slot.pivot.rotation.x = -0.45 + Math.sin(t * 1.4 + slot.phase) * 0.12;
      this.engine.renderInset(this.thumbScene, this.thumbCamera, slot.viewport, THUMB_EXPOSURE);
      slot.pivot.visible = false;
    }
  }

  private readonly renderFrame = (now: number): void => {
    this.animFrameId = requestAnimationFrame(this.renderFrame);
    const dt = Math.min(0.05, Math.max(0, now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    this.update(dt);
    this.cullCrowd();
    this.engine.render(this.camera, now);
    this.renderThumbOverlay(dt);
  };

  /**
   * The audience is a third of the scene's triangles, drawn as instanced batches that cannot be
   * culled individually (their instances move), so the whole crowd is skipped whenever its bounds
   * fall outside the view, e.g. on the launch screen and the front camera, which face the stage.
   */
  /**
   * Lets the renderer skip a band member who is out of view. Skinned meshes are exempt from
   * culling when loaded, because a bound that follows the skeleton costs a pass over every vertex.
   * A musician who stays on a mark does not need one that follows: a fixed sphere around the mark
   * keeps them out of the picture's draw calls when the camera looks away, as it does from both
   * views the game is played in, and out of the lead's shadow map while the follow spot is elsewhere.
   */
  private boundBandMember(member: THREE.Object3D): void {
    member.updateMatrixWorld(true);
    const centre = member.getWorldPosition(new THREE.Vector3());
    centre.y += BAND_MEMBER_BOUND_CENTRE_M;
    member.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      // The sphere is kept in the mesh's own space, which the armature may scale
      const radius = BAND_MEMBER_BOUND_RADIUS_M / mesh.matrixWorld.getMaxScaleOnAxis();
      mesh.boundingSphere = new THREE.Sphere(mesh.worldToLocal(centre.clone()), radius);
      mesh.frustumCulled = true;
    });
  }

  private cullCrowd(): void {
    this.camera.updateWorldMatrix(true, false);
    this.viewProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.viewFrustum.setFromProjectionMatrix(this.viewProjection);
    this.crowd.root.visible = this.viewFrustum.intersectsBox(this.crowdBounds);
  }

  /** A hidden tab gets no animation frames anyway; stopping cleanly keeps the gap out of the frame timing. */
  private readonly handleVisibilityChange = (): void => {
    if (!this.running) return;
    cancelAnimationFrame(this.animFrameId);
    if (document.hidden) return;
    this.lastTimeMs = performance.now();
    this.engine.resetFrameTiming();
    this.animFrameId = requestAnimationFrame(this.renderFrame);
  };

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    this.engine.resetFrameTiming();
    this.crowd.root.updateWorldMatrix(true, true);
    this.crowdBounds.setFromObject(this.crowd.root).expandByScalar(0.75);
    document.addEventListener('visibilitychange', this.handleVisibilityChange, { signal: this.lifetime.signal });
    this.animFrameId = requestAnimationFrame(this.renderFrame);
  }

  /** Stops rendering and releases every GPU resource and listener owned by the stage. */
  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.animFrameId);
    this.lifetime.abort();

    this.getOrBuildVenue(this.activeVenueId);
    for (const venue of this.venueCache.values()) venue.arena.dispose();
    this.venueCache.clear();

    this.lightRig.dispose();
    for (const root of [this.scene, this.thumbScene, this.lightRig.haze]) {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          for (const value of Object.values(material)) {
            if ((value as THREE.Texture | null)?.isTexture) (value as THREE.Texture).dispose();
          }
          material.dispose();
        }
      });
    }
    this.engine.dispose();
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.beatPulse = Math.max(0, this.beatPulse - dt * 3.8);

    const inPreview = this.previewMode !== 'off';
    const hasInput = !inPreview && this.inputVec.lengthSq() > 0.01;
    let moveWorldX = 0;
    let moveWorldZ = 0;

    if (hasInput) {
      const angle = this.cameraMode === 0 || this.cameraMode === 1 ? this.lookYaw : Math.PI;
      const forwardX = Math.sin(angle);
      const forwardZ = Math.cos(angle);
      const rightX = -Math.cos(angle);
      const rightZ = Math.sin(angle);

      moveWorldX = rightX * this.inputVec.x + forwardX * this.inputVec.y;
      moveWorldZ = rightZ * this.inputVec.x + forwardZ * this.inputVec.y;
      const len = Math.hypot(moveWorldX, moveWorldZ);
      if (len > 0.001) {
        moveWorldX /= len;
        moveWorldZ /= len;
      }
    }

    const maxSpeed = this.isSprinting ? 6.0 : 3.8;
    this.velocityX = THREE.MathUtils.lerp(this.velocityX, moveWorldX * maxSpeed, Math.min(1, dt * 11));
    this.velocityZ = THREE.MathUtils.lerp(this.velocityZ, moveWorldZ * maxSpeed, Math.min(1, dt * 11));

    this.playerX = THREE.MathUtils.clamp(this.playerX + this.velocityX * dt, -8.0, 8.0);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ + this.velocityZ * dt, -2.4, 4.6);

    const horizSpeed = Math.hypot(this.velocityX, this.velocityZ);
    const speedRatio = Math.min(1, horizSpeed / 6.0);

    if (!inPreview) {
      if (this.cameraMode === 1) {
        this.playerYaw = this.lookYaw;
      } else if (horizSpeed > 0.25) {
        const targetYaw = Math.atan2(this.velocityX, this.velocityZ);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 10);
      }
    } else {
      this.playerYaw = 0;
      if (this.previewMode === 'guitar' && !this.isDraggingCam) {
        this.previewGuitarSpin = (this.previewGuitarSpin + dt * 0.72) % (Math.PI * 2);
      }
      this.previewCloseUpSlot.rotation.y = this.previewGuitarSpin - this.previewYaw;
    }

    this.guitarist.root.position.set(this.playerX, STAGE_Y, this.playerZ);
    this.guitarist.root.rotation.y = this.playerYaw;
    if (this.inFirstPerson) {
      this.povHeadTurn = THREE.MathUtils.damp(this.povHeadTurn, this.guitarist.watchingView(this.camera.aspect, POV_LENS).turn, POV_HEAD_TURN_EASE, dt);
    }
    this.guitarist.setGaze(this.lookPitch, this.headTurn());
    this.guitarist.update(dt, speedRatio, this.isSprinting, this.beatPulse, this.hype);
    if (this.bassistMixer && this.bassistModel && this.bassistHold && this.bassPivot && this.bassMount && this.bassSpec) {
      this.bassistMixer.update(dt);
      this.bassistModel.updateMatrixWorld(true);
      const spec = this.bassSpec;
      const stance = this.bassistHold.frettingStance(this.bassistModel, spec, BASSIST_WEAR);
      this.bassistHold.hangGuitar(this.bassistModel, this.bassPivot, this.bassMount, spec, BASSIST_WEAR);

      // Frets whatever note the backing track last sounded (see triggerBassNote) and picks on the beat.
      const hold = this.bassHoldState;
      hold.pickAcross = (BASS_PICK_REST - this.beatPulse * BASS_PICK_TRAVEL) * spec.stringSpanBridge * 0.5;
      this.bassistHold.poseArms(this.bassistModel, this.bassMount, spec, stance, hold, dt, this.bassPick ?? undefined);

      this.bassistStrap?.update(this.bassistModel, this.bassistModel, this.bassMount, spec);
    }

    if (this.drummerMixer && this.drummerModel && this.drumTargets) {
      this.drummerMixer.update(dt);
      this.updateDrummerPose();
    }

    if (!inPreview) {
      let matchedPad: PresetKey | null = null;
      for (const pad of this.pedalPads) {
        const dist = Math.hypot(this.playerX - pad.x, this.playerZ - pad.z);
        if (dist < 0.72) matchedPad = pad.preset;
        const mat = pad.led.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = dist < 0.72 ? 3.0 : 1.4;
      }
      if (matchedPad && matchedPad !== this.activePadPreset) {
        this.activePadPreset = matchedPad;
        this.callbacks.onPadPreset?.(matchedPad);
      } else if (!matchedPad) {
        this.activePadPreset = null;
      }

      const nearCrowd = this.playerZ > 3.1;
      if (nearCrowd !== this.wasNearCrowd) {
        this.wasNearCrowd = nearCrowd;
        this.callbacks.onZoneChange?.(nearCrowd);
      }
    }

    const tier = this.engine.qualityTier;
    if (tier !== this.lightTier) {
      this.lightTier = tier;
      this.lightRig.setQuality(tier);
    }
    this.lightRig.update(dt, this.elapsed, this.beatPulse, this.hype, this.playerX, this.playerZ, this.camera);
    // The haze glows with the show's light, so distance fades into a lit room instead of into black
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setHex(this.arena.backgroundHex).add(this.lightRig.hazeGlow);
    (this.scene.background as THREE.Color).copy(fog.color);
    this.arena.update(this.elapsed, this.beatPulse, this.hype);

    this.crowd.update(dt, this.elapsed, this.playerX, this.playerZ, this.hype, this.beatPulse);
    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    if (this.previewMode !== 'off') {
      if (this.previewMode === 'guitar') {
        this.tmpCamDesired.set(
          this.playerX,
          STAGE_Y + 1.32 + this.previewPitch * 0.55,
          this.playerZ + 2.38
        );
        this.tmpCamLook.set(this.playerX, STAGE_Y + 1.24, this.playerZ + 0.55);
      } else {
        const radius = 2.95;
        this.tmpCamDesired.set(
          this.playerX + Math.sin(this.previewYaw) * radius,
          STAGE_Y + 1.32 + this.previewPitch * 0.9,
          this.playerZ + Math.cos(this.previewYaw) * radius
        );
        this.tmpCamLook.set(this.playerX, STAGE_Y + 1.02, this.playerZ);
      }
      this.camera.position.lerp(this.tmpCamDesired, Math.min(1, dt * 8));
      this.camLookCurrent.lerp(this.tmpCamLook, Math.min(1, dt * 10));
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    const yaw = this.lookYaw;

    if (this.cameraMode === 1) {
      // The lead was posed for this gaze earlier in the frame; the camera is its eyes.
      const heading = yaw + this.headTurn();
      const cosPitch = Math.cos(this.lookPitch);
      this.camera.position.copy(this.guitarist.eye);
      this.camera.lookAt(
        this.camera.position.x + Math.sin(heading) * cosPitch,
        this.camera.position.y + Math.sin(this.lookPitch),
        this.camera.position.z + Math.cos(heading) * cosPitch
      );
      return;
    }

    if (this.cameraMode === 0) {
      const camDist = 2.6 + this.zoomOffset * 0.6;
      const backX = -Math.sin(yaw) * camDist;
      const backZ = -Math.cos(yaw) * camDist;
      const shoulderOffsetX = Math.cos(yaw) * 0.42;
      const shoulderOffsetZ = -Math.sin(yaw) * 0.42;

      this.tmpCamDesired.set(
        this.playerX + backX + shoulderOffsetX,
        STAGE_Y + 1.88 + Math.max(-0.25, -this.lookPitch * 1.1),
        this.playerZ + backZ + shoulderOffsetZ
      );
      this.camera.position.lerp(this.tmpCamDesired, Math.min(1, dt * 11));

      this.tmpCamLook.set(
        this.playerX + Math.sin(yaw) * 5.2,
        STAGE_Y + 1.48 + this.lookPitch * 3.0,
        this.playerZ + Math.cos(yaw) * 5.2
      );
      this.camLookCurrent.lerp(this.tmpCamLook, Math.min(1, dt * 14));
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    if (this.cameraMode === 2) {
      this.tmpCamDesired.set(
        this.playerX * 0.5 + 1.25 + Math.sin(yaw) * 2.0,
        STAGE_Y + 1.68 + this.zoomOffset * 0.25,
        this.playerZ + 4.15 + this.zoomOffset * 0.7
      );
      this.camera.position.lerp(this.tmpCamDesired, Math.min(1, dt * 6));
      this.tmpCamLook.set(this.playerX * 0.6, STAGE_Y + 1.35, this.playerZ);
      this.camLookCurrent.lerp(this.tmpCamLook, Math.min(1, dt * 8));
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    this.tmpCamDesired.set(
      Math.sin(yaw) * 6.5,
      STAGE_Y + 5.2 + this.zoomOffset * 0.5,
      11.8 + this.zoomOffset * 1.2
    );
    this.camera.position.lerp(this.tmpCamDesired, Math.min(1, dt * 4));
    this.tmpCamLook.set(this.playerX * 0.35, STAGE_Y + 1.3, 0.5);
    this.camLookCurrent.lerp(this.tmpCamLook, Math.min(1, dt * 5));
    this.camera.lookAt(this.camLookCurrent);
  }

  /**
   * Places one drumstick hand so the stick tip lands exactly on `hit` at the bottom of the stroke.
   * `stroke` is 0 (stick raised) .. 1 (contact); all positions are riser-local.
   */
  private poseDrummerHand(
    hit: THREE.Vector3,
    shoulderX: number,
    stroke: number,
    arm: THREE.Object3D | undefined,
    fore: THREE.Object3D | undefined,
    hand: THREE.Object3D | undefined,
    pole: THREE.Vector3
  ): void {
    if (!arm || !fore || !hand) return;
    const lift = 1 - stroke;
    // Horizontal direction from the contact point back toward the player's shoulder
    const back = this.tmpV3.set(shoulderX - hit.x, 0, DRUMMER_SEAT_Z - hit.z).normalize();
    const wrist = this.tmpV1
      .copy(hit)
      .addScaledVector(back, DRUM_WRIST_BACK)
      .setY(hit.y + DRUM_WRIST_RISE + lift * 0.05);
    const aim = this.tmpV2.copy(hit).setY(hit.y + lift * 0.2);
    this.bandRiserGroup.localToWorld(wrist);
    this.bandRiserGroup.localToWorld(aim);

    solveTwoBoneArmIK(arm, fore, hand, wrist, pole);

    fore.getWorldPosition(this.tmpV5);
    hand.getWorldPosition(this.tmpV6);
    alignBoneBasisYZ(fore, this.tmpV6.sub(this.tmpV5).normalize(), this.drumPalmDown);
    // The stick runs along the hand's +Y, so aiming the hand aims the stick
    hand.getWorldPosition(this.tmpV6);
    alignBoneBasisYZ(hand, aim.sub(this.tmpV6).normalize(), this.drumPalmDown);
  }

  private updateDrummerPose(): void {
    const drummer = this.drummerModel;
    const targets = this.drumTargets;
    const db = this.drummerBones;
    if (!drummer || !targets || !db) return;

    const beat = this.elapsed * DRUM_BEATS_PER_SECOND;
    const beatFrac = beat - Math.floor(beat);
    const isFillBar = Math.floor(beat / 4) % 4 === 3;
    // The left stick lands on whole beats, so half a beat earlier it already heads for the next target.
    const leftBeat = Math.floor(beat + 0.5);
    const leftInFill = Math.floor(leftBeat / 4) % 4 === 3;

    drummer.position.y = 0.015;
    if (db.spine) db.spine.rotation.x = 0.1 + this.beatPulse * 0.04;
    if (db.spine1) db.spine1.rotation.x = 0.07;
    if (db.head) db.head.rotation.x = 0.06 + Math.sin(beat * Math.PI) * 0.05;

    drummer.updateMatrixWorld(true);

    const ankleYOffset = 0.074;
    this.tmpV1.copy(targets.hiHatPedalPos).setY(targets.yBase + ankleYOffset);
    this.bandRiserGroup.localToWorld(this.tmpV1);
    this.tmpV2.copy(targets.kickPedalPos).setY(targets.yBase + ankleYOffset);
    this.bandRiserGroup.localToWorld(this.tmpV2);

    solveTwoBoneArmIK(db.lUpLeg, db.lLeg, db.lFoot, this.tmpV1, this.drumLegPoleL);
    solveTwoBoneArmIK(db.rUpLeg, db.rLeg, db.rFoot, this.tmpV2, this.drumLegPoleR);

    if (db.lFoot) alignBoneBasisYZ(db.lFoot, this.drumFootFwd, this.drumFootUp);
    if (db.rFoot) alignBoneBasisYZ(db.rFoot, this.drumFootFwd, this.drumFootUp);

    // Open-handed groove (arms never cross): left hand rides the hi-hat on every beat, right hand
    // plays the snare backbeat. Every fourth bar is a tom fill, and bar starts get a crash.
    const leftStroke = Math.pow(0.5 + 0.5 * Math.cos(beatFrac * Math.PI * 2), 3);
    const rightPhase = isFillBar ? beatFrac + 0.5 : beat * 0.5 + 0.5;
    const rightStroke = Math.pow(0.5 + 0.5 * Math.cos(rightPhase * Math.PI * 2), 3);

    const leftHit = this.tmpV4;
    if (leftInFill) {
      leftHit.copy(targets.tom1Pos).y += DRUM_TIP_CLEARANCE;
    } else if (leftBeat % 4 === 0) {
      // Near edge of the crash, on top of the bow
      leftHit.copy(targets.crashLPos).add(this.drumCrashEdgeOffset);
    } else {
      leftHit.copy(targets.hiHatPos).add(this.drumHiHatEdgeOffset);
    }
    const rightHit = this.tmpV7;
    rightHit.copy(isFillBar ? targets.floorTomPos : targets.snarePos).y += DRUM_TIP_CLEARANCE;

    // Glide between drums instead of teleporting when the pattern changes target
    const dt = Math.min(0.05, Math.max(0, this.elapsed - this.drumLastElapsed));
    this.drumLastElapsed = this.elapsed;
    const glide = this.drumHitsInitialised ? Math.min(1, dt * 16) : 1;
    this.drumHitsInitialised = true;
    this.drumLeftHit.lerp(leftHit, glide);
    this.drumRightHit.lerp(rightHit, glide);

    this.poseDrummerHand(this.drumLeftHit, 0.19, leftStroke, db.lArm, db.lFore, db.lHand, this.drumArmPoleL);
    this.poseDrummerHand(this.drumRightHit, -0.19, rightStroke, db.rArm, db.rFore, db.rHand, this.drumArmPoleR);

    for (let i = 0; i < db.fingerJ1.length; i++) {
      db.fingerJ1[i].rotation.set(0.95, 0, 0);
    }
    for (let i = 0; i < db.fingerJ2.length; i++) {
      db.fingerJ2[i].rotation.set(1.12, 0, 0);
    }
    if (db.thumbL) db.thumbL.rotation.set(0.42, 0, -0.35);
    if (db.thumbR) db.thumbR.rotation.set(0.42, 0, 0.35);
  }
}
