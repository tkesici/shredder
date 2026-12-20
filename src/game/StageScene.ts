import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { ConcertRenderer } from '../engine/ConcertRenderer';
import { alignBoneBasisYZ, solveTwoBoneArmIK } from '../engine/HumanIK';
import { buildConcertArena } from './ArenaBuilder';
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
import { DynamicGuitarStrap } from './GuitarStrap';
import { GuitaristCharacter } from './GuitaristCharacter';
import { PovViewmodel } from './PovViewmodel';
import { RealisticCrowd } from './RealisticCrowd';
import { getStageCurtainTextures } from './StageTextures';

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

interface BassistBoneCache {
  lArm: THREE.Object3D | undefined;
  lFore: THREE.Object3D | undefined;
  lHand: THREE.Object3D | undefined;
  rArm: THREE.Object3D | undefined;
  rFore: THREE.Object3D | undefined;
  rHand: THREE.Object3D | undefined;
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
}

const STAGE_Y = 1.25;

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
  public readonly povViewmodel: PovViewmodel;
  public readonly crowd: RealisticCrowd;

  private readonly callbacks: StageSceneCallbacks;

  private playerX = 0;
  private playerZ = 1.85;
  private playerYaw = 0;
  private lookYaw = 0;
  private lookPitch = -0.05;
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

  private cameraMode: CameraMode = 0;
  private zoomOffset = 0;
  private lastWheelSwitchMs = 0;
  private isDraggingCam = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly camLookCurrent = new THREE.Vector3(0, STAGE_Y + 1.05, 1.85);
  private povWalkBob = 0;

  private spotLights: THREE.SpotLight[] = [];
  private pedalPads: PedalPad[] = [];
  private activePadPreset: PresetKey | null = null;

  private bassistMixer: THREE.AnimationMixer | null = null;
  private bassistModel: THREE.Group | null = null;
  private bassistBones: BassistBoneCache | null = null;
  private bassistStrap: DynamicGuitarStrap | null = null;
  private bassPivot: THREE.Group | null = null;
  private bassSpec: GuitarGeometrySpec | null = null;
  private readonly bassAnchorL = new THREE.Object3D();
  private readonly bassAnchorR = new THREE.Object3D();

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
  private readonly tmpPoleL = new THREE.Vector3();
  private readonly tmpPoleR = new THREE.Vector3();
  private readonly tmpCamDesired = new THREE.Vector3();
  private readonly tmpCamLook = new THREE.Vector3();
  private readonly drumFootFwd = new THREE.Vector3(0, -0.35, 0.94).normalize();
  private readonly drumFootUp = new THREE.Vector3(0, 0.94, 0.35).normalize();
  private readonly drumLegPoleL = new THREE.Vector3(0.45, 0.55, 1.0);
  private readonly drumLegPoleR = new THREE.Vector3(-0.35, 0.55, 1.0);
  private readonly drumArmPoleL = new THREE.Vector3(0.68, -0.45, -0.42);
  private readonly drumArmPoleR = new THREE.Vector3(-0.68, -0.45, -0.42);
  private readonly drumPalmDown = new THREE.Vector3(0, -0.96, 0.28).normalize();

  constructor(
    container: HTMLElement,
    assets: StageAssets,
    callbacks: StageSceneCallbacks = {}
  ) {
    this.container = container;
    this.assets = assets;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.06, 100);
    this.camera.position.set(0.22, STAGE_Y + 1.28, this.playerZ + 2.95);
    this.camera.lookAt(this.camLookCurrent);
    this.scene.add(this.camera);

    this.engine = new ConcertRenderer(container, this.scene, assets.envTexture);

    this.setupLights();
    this.scene.add(this.venueRoot);
    const arena = buildConcertArena(this.venueRoot, STAGE_Y, assets, assets.initialVenueId);
    this.spotLights = arena.spotLights;
    this.pedalPads = arena.pedalPads;
    this.scene.background = new THREE.Color(arena.backgroundHex);
    this.scene.fog = new THREE.FogExp2(arena.backgroundHex, arena.fogDensity);

    this.buildDrumKitRiser();
    this.buildMicStand();
    this.buildMinimalBackdrop();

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

    this.povViewmodel = new PovViewmodel(assets);
    this.camera.add(this.povViewmodel.root);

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
      });
    });
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0x52483e, 0x161412, 0.5);
    this.scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xfff0d8, 1.42);
    keyDir.position.set(4.5, 13, 7);
    keyDir.castShadow = true;
    keyDir.shadow.mapSize.set(1024, 1024);
    keyDir.shadow.camera.near = 2;
    keyDir.shadow.camera.far = 36;
    keyDir.shadow.camera.left = -12;
    keyDir.shadow.camera.right = 12;
    keyDir.shadow.camera.top = 12;
    keyDir.shadow.camera.bottom = -12;
    keyDir.shadow.bias = -0.0004;
    this.scene.add(keyDir);

    const warmRim = new THREE.DirectionalLight(0xffcb96, 0.9);
    warmRim.position.set(-5, 6.5, -8);
    const coolEdge = new THREE.DirectionalLight(0xb8c4d4, 0.28);
    coolEdge.position.set(6, 5.5, -6);
    this.scene.add(warmRim, coolEdge);

    const stageFrontWarm = new THREE.PointLight(0xffe0b5, 4.4, 18, 1.45);
    stageFrontWarm.position.set(0, STAGE_Y + 2.6, 4.8);
    this.scene.add(stageFrontWarm);
  }

  private buildDrumKitRiser(): void {
    this.bandRiserGroup.position.set(0, STAGE_Y, -3.35);
    this.drumTargets = buildDetailedDrumKit(this.bandRiserGroup);
    this.scene.add(this.bandRiserGroup);
  }

  private buildMicStand(): void {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dce3, metalness: 0.92, roughness: 0.16 });
    const darkRubber = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.8 });
    const meshGrilleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.85, roughness: 0.45 });
    const group = new THREE.Group();
    // Offset slightly stage-right so front & launch cameras have an unobstructed hero view of the lead guitarist
    group.position.set(-1.35, STAGE_Y, 3.45);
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
    this.scene.add(group);
  }

  private buildMinimalBackdrop(): void {
    const curtainMaps = getStageCurtainTextures();
    const curtainMat = new THREE.MeshStandardMaterial({
      map: curtainMaps.map,
      normalMap: curtainMaps.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: curtainMaps.roughnessMap,
      color: 0x262321,
      roughness: 0.9,
      metalness: 0.04,
    });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.48, metalness: 0.65 });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 5.0), curtainMat);
    curtain.position.set(0, 3.8, -5.2);
    curtain.receiveShadow = true;
    this.scene.add(curtain);

    for (let x = -7.2; x <= 7.2; x += 2.4) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.0, 0.16), ribMat);
      rib.position.set(x, 3.8, -5.12);
      this.scene.add(rib);
    }

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffa64d,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    });
    for (let x = -5.4; x <= 5.4; x += 1.8) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), lampMat);
      pod.position.set(x, 6.1, -4.45);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.14), ribMat);
      housing.position.set(x, STAGE_Y + 0.035, -4.96);
      housing.rotation.x = -0.25;
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.04), lampMat);
      lens.position.set(x, STAGE_Y + 0.055, -4.9);
      lens.rotation.x = -Math.PI / 3;
      this.scene.add(pod, housing, lens);
    }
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
    bassist.position.set(-4.6, STAGE_Y, -1.6);
    bassist.rotation.y = 0.26;
    this.bassistMixer = new THREE.AnimationMixer(bassist);
    this.bassistMixer.clipAction(secondary.bassistClip).play();

    const bassPivot = new THREE.Group();
    bassPivot.position.set(0.025, 1.18, 0.22);
    bassPivot.rotation.set(-0.08, -0.16, 0.34);
    const bassMesh = secondary.bassGuitar.root.clone();
    bassPivot.add(bassMesh);

    const bs = secondary.bassGuitar.spec;
    this.bassPivot = bassPivot;
    this.bassSpec = bs;
    this.bassAnchorL.position.set(bs.nutX * 0.92, bs.neckBottomY - 0.018, bs.neckBackZ + 0.002);
    this.bassAnchorR.position.set(bs.pickupX - 0.02, 0.068, bs.frontZ + 0.036);
    bassPivot.add(this.bassAnchorL, this.bassAnchorR);
    bassist.add(bassPivot);

    this.bassistStrap = new DynamicGuitarStrap(bassPivot);
    this.bassistStrap.setGuitarSpec(bs);
    bassist.add(this.bassistStrap.group);

    this.bassistBones = {
      lArm: bassist.getObjectByName('LeftArm'),
      lFore: bassist.getObjectByName('LeftForeArm'),
      lHand: bassist.getObjectByName('LeftHand'),
      rArm: bassist.getObjectByName('RightArm'),
      rFore: bassist.getObjectByName('RightForeArm'),
      rHand: bassist.getObjectByName('RightHand'),
    };
    this.bassistModel = bassist;
    this.scene.add(bassist);

    this.crowd.populate(secondary);
  }

  /**
   * Pre-compiles all 3 venue HDRI PMREM maps, uploads every GPU texture, and compiles + renders
   * both stage-facing and crowd-facing views during the loading screen so gameplay has 0ms first-turn lag.
   */
  public warmupFullPipeline(): void {
    this.engine.precompileEnvironments(this.assets.allVenueEnvs.values());
    this.update(0.016);

    for (const p of this.thumbPivots.values()) p.visible = true;

    const stageViewPos = new THREE.Vector3(0, STAGE_Y + 1.5, 5.2);
    const stageViewTarget = new THREE.Vector3(0, STAGE_Y + 1.1, -2.0);
    const crowdViewPos = new THREE.Vector3(0, STAGE_Y + 1.85, -1.2);
    const crowdViewTarget = new THREE.Vector3(0, STAGE_Y + 1.3, 7.5);

    this.engine.warmupScene(
      this.camera,
      stageViewPos,
      stageViewTarget,
      crowdViewPos,
      crowdViewTarget,
      [{ scene: this.thumbScene, camera: this.thumbCamera }]
    );

    for (const p of this.thumbPivots.values()) p.visible = false;
  }

  private setCloseUpGuitarMesh(guitar: NormalizedGuitarAsset): void {
    this.previewCloseUpSlot.clear();
    const clone = guitar.root.clone();
    clone.scale.setScalar(1.26);
    this.previewCloseUpSlot.add(clone);
  }

  public setPreviewMode(mode: PreviewMode): void {
    this.previewMode = mode;
    const targetFov = mode === 'off' ? 60 : 45;
    if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.applyCameraModeVisibility();
  }

  public getPreviewMode(): PreviewMode {
    return this.previewMode;
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    this.povViewmodel.setGuitar(guitar);
    this.guitarist.setGuitar(guitar);
    this.setCloseUpGuitarMesh(guitar);
  }

  public setCharacter(charAsset: LoadedCharacterAsset, appearance: CharacterAppearance): void {
    this.guitarist.setCharacter(charAsset, appearance);
    this.povViewmodel.setCharacter(charAsset, appearance);
    this.applyCameraModeVisibility();
  }

  public setAppearance(appearance: CharacterAppearance): void {
    this.guitarist.setAppearance(appearance);
    this.povViewmodel.setAppearance(appearance);
  }

  public setVenue(venueId: VenueId, envTexture: THREE.Texture): void {
    this.venueRoot.clear();
    const arena = buildConcertArena(this.venueRoot, STAGE_Y, this.assets, venueId);
    this.spotLights = arena.spotLights;
    this.pedalPads = arena.pedalPads;
    this.scene.background = new THREE.Color(arena.backgroundHex);
    this.scene.fog = new THREE.FogExp2(arena.backgroundHex, arena.fogDensity);
    this.engine.setEnvironmentTexture(envTexture);
    this.thumbScene.environment = this.engine.getEnvironmentMap(envTexture);
  }

  private bindPointerAndResize(): void {
    const dom = this.engine.getDomElement();

    dom.addEventListener('click', () => {
      if (this.previewMode !== 'off') return;
      if ((this.cameraMode === 0 || this.cameraMode === 1) && document.pointerLockElement !== dom) {
        try {
          Promise.resolve(dom.requestPointerLock?.()).catch(() => {});
        } catch {
          // Ignore pointer lock blocks in embedded contexts
        }
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === dom;
      this.callbacks.onPointerLockChange?.(locked);
    });

    window.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, select, input, a, #rigDrawer, #recapModal')) return;
      if (this.previewMode === 'off' && target !== dom) return;
      this.isDraggingCam = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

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
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - dy * sens, -0.55, 0.55);
      if (this.cameraMode === 1) {
        this.povViewmodel.addLookInertia(-dx * sens, -dy * sens);
      }
    });

    window.addEventListener('pointerup', () => {
      this.isDraggingCam = false;
    });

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
      { passive: false }
    );

    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.engine.resize(w, h);
    });
  }

  private applyCameraModeVisibility(): void {
    if (this.previewMode !== 'off') {
      const closeUp = this.previewMode === 'guitar';
      this.guitarist.setVisible(!closeUp);
      this.previewCloseUpSlot.visible = closeUp;
      this.povViewmodel.setVisible(false);
      return;
    }

    this.previewCloseUpSlot.visible = false;
    const isPov = this.cameraMode === 1;
    this.guitarist.setVisible(!isPov);
    this.povViewmodel.setVisible(isPov);
  }

  public setMoveInput(x: number, y: number, sprinting: boolean): void {
    this.inputVec.set(x, y);
    this.isSprinting = sprinting;
  }

  public togglePovTps(): CameraMode {
    this.cameraMode = this.cameraMode === 1 ? 0 : 1;
    this.applyCameraModeVisibility();
    return this.cameraMode;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.zoomOffset = 0;
    this.applyCameraModeVisibility();
  }

  public cycleCameraMode(): CameraMode {
    this.cameraMode = ((this.cameraMode + 1) % 4) as CameraMode;
    this.zoomOffset = 0;
    this.applyCameraModeVisibility();
    return this.cameraMode;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setHype(hype01: number): void {
    this.hype = THREE.MathUtils.clamp(hype01, 0, 1);
  }

  public triggerGuitarHit(
    direction: 'down' | 'up' = 'down',
    stringIdx?: number,
    fretRatio = 0.28,
    chordIdx = 0
  ): void {
    if (stringIdx !== undefined) {
      this.triggerStringPluck(stringIdx, fretRatio, chordIdx);
    } else {
      this.triggerStrum(direction, fretRatio, chordIdx);
    }
  }

  public triggerStrum(direction: 'down' | 'up' = 'down', fretRatio = 0.28, chordIdx = 0): void {
    this.guitarist.triggerStrum(direction, fretRatio, chordIdx);
    this.povViewmodel.triggerStrum(direction, fretRatio, chordIdx);
  }

  public triggerStringPluck(stringIdx: number, fretRatio = 0.35, chordIdx = 0): void {
    this.guitarist.triggerStringPluck(stringIdx, fretRatio, chordIdx);
    this.povViewmodel.triggerStringPluck(stringIdx, fretRatio, chordIdx);
  }

  public triggerBeat(isDownbeat = false): void {
    this.beatPulse = Math.max(this.beatPulse, isDownbeat ? 1.0 : 0.6);
  }

  public triggerRockJump(): boolean {
    return this.guitarist.triggerRockJump();
  }

  private renderThumbOverlay(): void {
    if (this.previewMode === 'off' || this.thumbSlots.length === 0) return;

    const renderer = this.engine.renderer;
    const dom = renderer.domElement;
    const fullW = dom.clientWidth || window.innerWidth;
    const fullH = dom.clientHeight || window.innerHeight;
    if (fullW < 10 || fullH < 10) return;

    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setScissorTest(true);

    const t = this.elapsed * 0.85;
    for (let i = 0; i < this.thumbSlots.length; i++) {
      const slot = this.thumbSlots[i];
      const rect = slot.el.getBoundingClientRect();
      if (rect.width < 6 || rect.height < 6 || rect.right <= 0 || rect.left >= fullW) continue;

      const vx = Math.max(0, rect.left);
      const vy = Math.max(0, fullH - rect.bottom);
      const vw = Math.min(rect.width, fullW - vx);
      const vh = Math.min(rect.height, fullH - vy);
      if (vw < 4 || vh < 4) continue;

      this.thumbCamera.aspect = rect.width / rect.height;
      this.thumbCamera.updateProjectionMatrix();

      slot.pivot.visible = true;
      slot.pivot.rotation.y = t + slot.phase;
      slot.pivot.rotation.x = -0.45 + Math.sin(t * 1.4 + slot.phase) * 0.12;

      renderer.setViewport(vx, vy, vw, vh);
      renderer.setScissor(vx, vy, vw, vh);
      renderer.clearDepth();
      renderer.render(this.thumbScene, this.thumbCamera);

      slot.pivot.visible = false;
    }

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, fullW, fullH);
    renderer.autoClear = prevAutoClear;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - this.lastTimeMs) / 1000);
      this.lastTimeMs = now;
      this.update(dt);
      this.engine.render(this.camera);
      this.renderThumbOverlay();
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.animFrameId);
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
    this.guitarist.update(dt, speedRatio, this.isSprinting, this.beatPulse, this.hype);
    if (!inPreview && this.cameraMode === 1) {
      this.povViewmodel.update(dt, speedRatio, this.beatPulse);
    }

    if (this.bassistMixer && this.bassistModel && this.bassistBones) {
      this.bassistMixer.update(dt);
      this.bassistModel.updateMatrixWorld(true);
      const b = this.bassistBones;
      const q = this.bassistModel.quaternion;

      this.bassAnchorL.getWorldPosition(this.tmpV1);
      this.tmpPoleL.set(0.4, -1, -0.2).applyQuaternion(q);
      solveTwoBoneArmIK(b.lArm, b.lFore, b.lHand, this.tmpV1, this.tmpPoleL);
      if (b.lHand) {
        this.tmpV2.set(0.18, 0.94, 0.28).applyQuaternion(q);
        this.tmpV3.set(-0.1, 0.3, -0.94).applyQuaternion(q);
        alignBoneBasisYZ(b.lHand, this.tmpV2, this.tmpV3);
      }

      this.bassAnchorR.getWorldPosition(this.tmpV1);
      this.tmpPoleR.set(-0.76, 0.34, -0.32).applyQuaternion(q);
      solveTwoBoneArmIK(b.rArm, b.rFore, b.rHand, this.tmpV1, this.tmpPoleR);
      if (b.rHand) {
        this.tmpV2.set(0.35, -0.9, -0.2).applyQuaternion(q);
        this.tmpV3.set(-0.1, -0.28, -0.95).applyQuaternion(q);
        alignBoneBasisYZ(b.rHand, this.tmpV2, this.tmpV3);
      }
      this.bassistStrap?.update(this.bassistModel, this.bassistModel, this.bassPivot ?? undefined, this.bassSpec ?? undefined);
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

    for (let i = 0; i < this.spotLights.length; i++) {
      const s = this.spotLights[i];
      if (i === 1) {
        s.target.position.set(this.playerX * 0.7, STAGE_Y + 0.5, this.playerZ * 0.7);
      }
      s.intensity = 26 + this.beatPulse * 5;
    }

    this.crowd.update(dt, this.elapsed, this.playerX, this.playerZ, this.hype, this.beatPulse);
    this.updateCamera(dt, speedRatio);
  }

  private updateCamera(dt: number, speedRatio: number): void {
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
      this.povWalkBob += dt * (speedRatio > 0.05 ? 9.0 : 1.6);
      const bobY = speedRatio > 0.05 ? Math.sin(this.povWalkBob * 2) * 0.025 * speedRatio : 0;
      this.camera.position.set(this.playerX, STAGE_Y + 1.63 + bobY, this.playerZ + 0.04);

      const lookDist = 8.0;
      const lx = this.camera.position.x + Math.sin(yaw) * Math.cos(this.lookPitch) * lookDist;
      const ly = this.camera.position.y + Math.sin(this.lookPitch) * lookDist;
      const lz = this.camera.position.z + Math.cos(yaw) * Math.cos(this.lookPitch) * lookDist;
      this.camera.lookAt(lx, ly, lz);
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

  private updateDrummerPose(): void {
    const drummer = this.drummerModel;
    const targets = this.drumTargets;
    const db = this.drummerBones;
    if (!drummer || !targets || !db) return;

    drummer.position.y = 0.015;
    if (db.spine) db.spine.rotation.x = 0.1 + this.beatPulse * 0.04;
    if (db.spine1) db.spine1.rotation.x = 0.07;
    if (db.head) db.head.rotation.x = 0.06 + Math.sin(this.elapsed * 6.2) * 0.05;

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

    const beatPhase = this.elapsed * 3.1;
    const leftStroke = Math.pow(Math.max(0, Math.sin(beatPhase)), 3);
    const rightStroke = Math.pow(Math.max(0, Math.sin(beatPhase * 2.0 + 0.6)), 2.5);
    const useFill = (Math.floor(this.elapsed * 0.45) % 4) === 3;

    const lDrumSrc = useFill ? targets.tom1Pos : targets.snarePos;
    const rDrumSrc = useFill ? targets.floorTomPos : targets.ridePos;

    // tmpV1 = lTargetWorld, tmpV2 = rTargetWorld, tmpV3 = lDrumWorld, tmpV4 = rDrumWorld
    this.tmpV1.set(lDrumSrc.x - 0.015, lDrumSrc.y + 0.14 - leftStroke * 0.11, lDrumSrc.z - 0.23);
    this.tmpV2.set(rDrumSrc.x + 0.015, rDrumSrc.y + 0.11 - rightStroke * 0.09, rDrumSrc.z - 0.25);
    this.tmpV3.copy(lDrumSrc);
    this.tmpV4.copy(rDrumSrc);

    this.bandRiserGroup.localToWorld(this.tmpV1);
    this.bandRiserGroup.localToWorld(this.tmpV2);
    this.bandRiserGroup.localToWorld(this.tmpV3);
    this.bandRiserGroup.localToWorld(this.tmpV4);

    solveTwoBoneArmIK(db.lArm, db.lFore, db.lHand, this.tmpV1, this.drumArmPoleL);
    solveTwoBoneArmIK(db.rArm, db.rFore, db.rHand, this.tmpV2, this.drumArmPoleR);

    if (db.lFore && db.lHand) {
      db.lFore.getWorldPosition(this.tmpV5);
      db.lHand.getWorldPosition(this.tmpV6);
      this.tmpV6.sub(this.tmpV5).normalize();
      alignBoneBasisYZ(db.lFore, this.tmpV6, this.drumPalmDown);

      this.tmpV3.sub(this.tmpV1).normalize();
      alignBoneBasisYZ(db.lHand, this.tmpV3, this.drumPalmDown);
    }
    if (db.rFore && db.rHand) {
      db.rFore.getWorldPosition(this.tmpV5);
      db.rHand.getWorldPosition(this.tmpV6);
      this.tmpV6.sub(this.tmpV5).normalize();
      alignBoneBasisYZ(db.rFore, this.tmpV6, this.drumPalmDown);

      this.tmpV4.sub(this.tmpV2).normalize();
      alignBoneBasisYZ(db.rHand, this.tmpV4, this.drumPalmDown);
    }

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
