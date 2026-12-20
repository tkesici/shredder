import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { ConcertRenderer } from '../engine/ConcertRenderer';
import { alignBoneBasisYZ, solveTwoBoneArmIK } from '../engine/HumanIK';
import { buildConcertArena } from './ArenaBuilder';
import type { LoadedCharacterAsset, NormalizedGuitarAsset, SecondaryStageAssets, StageAssets, VenueId } from './AssetLoader';
import type { CharacterAppearance } from './CharacterCustomizer';
import { buildDetailedDrumKit, type DrumKitTargets } from './DrumKitBuilder';
import { DynamicGuitarStrap } from './GuitarStrap';
import { GuitaristCharacter } from './GuitaristCharacter';
import { PovViewmodel } from './PovViewmodel';
import { RealisticCrowd } from './RealisticCrowd';
import { getStageCurtainTextures } from './StageTextures';

export type CameraMode = 0 | 1 | 2 | 3;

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

const STAGE_Y = 1.25;

export interface StageSceneCallbacks {
  onPadPreset?: (preset: PresetKey) => void;
  onZoneChange?: (nearCrowd: boolean) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onScrollGuitar?: (dir: 1 | -1) => void;
}

/**
 * Orchestrates the grounded photorealistic 3D Concert Stage:
 * - Warm tungsten & Poly Haven Music Hall HDRI illumination (realistic skin & wood)
 * - Swappable 4-guitar support synced across POV & TPS
 * - Non-blocking streaming attachment of bandmates and realistic concert audience
 * - Zero artificial floor rings, light cones, floating text sprites, or sphere fireworks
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

  private cameraMode: CameraMode = 0; // Start directly in Third-Person Over-Shoulder (TPS), toggle with V
  private zoomOffset = 0;
  private lastWheelSwitchMs = 0;
  private isDraggingCam = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly camLookCurrent = new THREE.Vector3(0, STAGE_Y + 1.48, 7.05);
  private povWalkBob = 0;

  private spotLights: THREE.SpotLight[] = [];
  private pedalPads: PedalPad[] = [];
  private activePadPreset: PresetKey | null = null;

  private bassistMixer: THREE.AnimationMixer | null = null;
  private drummerMixer: THREE.AnimationMixer | null = null;
  private drummerModel: THREE.Group | null = null;
  private drumTargets: DrumKitTargets | null = null;
  private bassistModel: THREE.Group | null = null;
  private bassistStrap: DynamicGuitarStrap | null = null;
  private bassAnchorL = new THREE.Object3D();
  private bassAnchorR = new THREE.Object3D();
  private secondaryAttached = false;
  private readonly bandRiserGroup = new THREE.Group();

  private wasNearCrowd = false;
  private beatPulse = 0;
  private hype = 0.3;
  private elapsed = 0;
  private animFrameId = 0;
  private lastTimeMs = performance.now();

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
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.06, 100);
    this.camera.position.set(this.playerX + 0.42, STAGE_Y + 1.93, this.playerZ - 2.6);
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

    this.povViewmodel = new PovViewmodel(assets);
    this.camera.add(this.povViewmodel.root);

    this.crowd = new RealisticCrowd();
    this.scene.add(this.crowd.root);

    this.bindPointerAndResize();
    this.applyCameraModeVisibility();
  }

  private setupLights(): void {
    // Warm realistic indoor concert light (eliminates zombie cyan skin tint!)
    const hemi = new THREE.HemisphereLight(0x52483e, 0x161412, 0.48);
    this.scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xfff0d8, 1.38);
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

    // Warm tungsten back-rim behind band + subtle soft neutral fill
    const warmRim = new THREE.DirectionalLight(0xffcb96, 0.88);
    warmRim.position.set(-5, 6.5, -8);
    const coolEdge = new THREE.DirectionalLight(0xb8c4d4, 0.28);
    coolEdge.position.set(6, 5.5, -6);
    this.scene.add(warmRim, coolEdge);

    const stageFrontWarm = new THREE.PointLight(0xffe0b5, 4.2, 18, 1.5);
    stageFrontWarm.position.set(0, STAGE_Y + 2.8, 4.8);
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
    group.position.set(0, STAGE_Y, 3.6);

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
    // Rich pleated acoustic stage velvet drape & truss towers washed by warm uplights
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

    // Subtle warm uplight canisters washing the draped backstage curtain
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

  /**
   * Attaches secondary bassist, drummer, and realistic audience once streamed in background.
   */
  public attachSecondaryAssets(secondary: SecondaryStageAssets): void {
    if (this.secondaryAttached) return;
    this.secondaryAttached = true;

    const drummer = SkeletonUtils.clone(secondary.drummerTemplate) as THREE.Group;
    drummer.position.set(0, 0.0, -0.58);
    this.drummerMixer = new THREE.AnimationMixer(drummer);
    const dAct = this.drummerMixer.clipAction(secondary.drummerClip);
    dAct.timeScale = 1.0;
    dAct.play();

    // Mount tapered wooden drumsticks forward along LeftHand / RightHand palm grip (+Y axis)
    const stickMat = new THREE.MeshStandardMaterial({ color: 0xe3c79b, roughness: 0.48, metalness: 0.04 });
    const stickGeo = new THREE.CylinderGeometry(0.0042, 0.0072, 0.34, 8);
    for (const hName of ['LeftHand', 'RightHand']) {
      const hand = drummer.getObjectByName(hName);
      if (!hand) continue;
      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.position.set(0, 0.145, 0.012);
      stick.castShadow = true;
      hand.add(stick);
    }
    this.drummerModel = drummer;
    this.bandRiserGroup.add(drummer);

    const bassist = SkeletonUtils.clone(secondary.bassistTemplate) as THREE.Group;
    bassist.position.set(-4.6, STAGE_Y, -1.6);
    bassist.rotation.y = 0.26;
    this.bassistMixer = new THREE.AnimationMixer(bassist);
    this.bassistMixer.clipAction(secondary.bassistClip).play();

    const bassPivot = new THREE.Group();
    bassPivot.position.set(0.025, 1.18, 0.20);
    bassPivot.rotation.set(-0.08, -0.16, 0.34);
    const bassMesh = secondary.bassGuitar.root.clone();
    bassPivot.add(bassMesh);

    const bs = secondary.bassGuitar.spec;
    this.bassAnchorL.position.set(bs.nutX * 0.92, bs.neckBottomY - 0.018, bs.neckBackZ + 0.002);
    this.bassAnchorR.position.set(bs.pickupX - 0.02, 0.068, bs.frontZ + 0.036);
    bassPivot.add(this.bassAnchorL, this.bassAnchorR);
    bassist.add(bassPivot);

    this.bassistStrap = new DynamicGuitarStrap(bassPivot);
    this.bassistStrap.setGuitarDimensions(bs.length, bs.upperBoutY);
    bassist.add(this.bassistStrap.group);

    this.bassistModel = bassist;
    this.scene.add(bassist);

    this.crowd.populate(secondary);
  }

  public setGuitar(guitar: NormalizedGuitarAsset): void {
    this.povViewmodel.setGuitar(guitar);
    this.guitarist.setGuitar(guitar);
  }

  public setCharacter(charAsset: LoadedCharacterAsset, appearance: CharacterAppearance): void {
    this.guitarist.setCharacter(charAsset, appearance);
    this.povViewmodel.setCharacter(charAsset, appearance);
  }

  public setAppearance(appearance: CharacterAppearance): void {
    this.guitarist.setAppearance(appearance);
    this.povViewmodel.setAppearance(appearance);
  }

  public precompileShaders(): void {
    this.engine.compile(this.camera);
  }

  public setVenue(venueId: VenueId, envTexture: THREE.Texture): void {
    this.venueRoot.clear();
    const arena = buildConcertArena(this.venueRoot, STAGE_Y, this.assets, venueId);
    this.spotLights = arena.spotLights;
    this.pedalPads = arena.pedalPads;
    this.scene.background = new THREE.Color(arena.backgroundHex);
    this.scene.fog = new THREE.FogExp2(arena.backgroundHex, arena.fogDensity);
    this.engine.setEnvironmentTexture(envTexture);
  }

  private bindPointerAndResize(): void {
    const dom = this.engine.getDomElement();

    dom.addEventListener('click', () => {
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

    dom.addEventListener('pointerdown', (e) => {
      this.isDraggingCam = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      let dx = 0;
      let dy = 0;
      if (document.pointerLockElement === dom) {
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

  public start(): void {
    this.lastTimeMs = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - this.lastTimeMs) / 1000);
      this.lastTimeMs = now;
      this.update(dt);
      this.engine.render(this.camera);
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    this.engine.dispose();
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.beatPulse = Math.max(0, this.beatPulse - dt * 3.8);

    const hasInput = this.inputVec.lengthSq() > 0.01;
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

    if (this.cameraMode === 1) {
      this.playerYaw = this.lookYaw;
    } else if (horizSpeed > 0.25) {
      const targetYaw = Math.atan2(this.velocityX, this.velocityZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 10);
    }

    this.guitarist.root.position.set(this.playerX, STAGE_Y, this.playerZ);
    this.guitarist.root.rotation.y = this.playerYaw;
    this.guitarist.update(dt, speedRatio, this.isSprinting, this.beatPulse, this.hype);
    this.povViewmodel.update(dt, speedRatio, this.beatPulse);

    if (this.bassistMixer) {
      this.bassistMixer.update(dt);
      if (this.bassistModel) {
        this.bassistModel.updateMatrixWorld(true);
        const lArm = this.bassistModel.getObjectByName('LeftArm');
        const lFore = this.bassistModel.getObjectByName('LeftForeArm');
        const lHand = this.bassistModel.getObjectByName('LeftHand');
        const rArm = this.bassistModel.getObjectByName('RightArm');
        const rFore = this.bassistModel.getObjectByName('RightForeArm');
        const rHand = this.bassistModel.getObjectByName('RightHand');
        const tp = new THREE.Vector3();
        const tp2 = new THREE.Vector3();
        const pole = new THREE.Vector3(0.4, -1, -0.2).applyQuaternion(this.bassistModel.quaternion);
        this.bassAnchorL.getWorldPosition(tp);
        solveTwoBoneArmIK(lArm, lFore, lHand, tp, pole);
        if (lHand) {
          tp2.set(0.18, 0.94, 0.28).applyQuaternion(this.bassistModel.quaternion);
          alignBoneBasisYZ(lHand, tp2, new THREE.Vector3(-0.1, 0.3, -0.94).applyQuaternion(this.bassistModel.quaternion));
        }
        this.bassAnchorR.getWorldPosition(tp);
        pole.set(-0.76, 0.34, -0.32).applyQuaternion(this.bassistModel.quaternion);
        solveTwoBoneArmIK(rArm, rFore, rHand, tp, pole);
        if (rHand) {
          tp2.set(0.35, -0.9, -0.2).applyQuaternion(this.bassistModel.quaternion);
          alignBoneBasisYZ(rHand, tp2, new THREE.Vector3(-0.1, -0.28, -0.95).applyQuaternion(this.bassistModel.quaternion));
        }
        this.bassistStrap?.update(this.bassistModel, this.bassistModel);
      }
    }
    if (this.drummerMixer && this.drummerModel && this.drumTargets) {
      this.drummerMixer.update(dt);
      this.updateDrummerPose();
    }

    // Subtle pedalboard zone check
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

    // Subtle warm spotlight tracking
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

      const desiredPos = new THREE.Vector3(
        this.playerX + backX + shoulderOffsetX,
        STAGE_Y + 1.88 + Math.max(-0.25, -this.lookPitch * 1.1),
        this.playerZ + backZ + shoulderOffsetZ
      );
      this.camera.position.lerp(desiredPos, Math.min(1, dt * 11));

      const lookTarget = new THREE.Vector3(
        this.playerX + Math.sin(yaw) * 5.2,
        STAGE_Y + 1.48 + this.lookPitch * 3.0,
        this.playerZ + Math.cos(yaw) * 5.2
      );
      this.camLookCurrent.lerp(lookTarget, Math.min(1, dt * 14));
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    if (this.cameraMode === 2) {
      // Hero three-quarter front stage angle so vocal mic stand never eclipses face
      const desired = new THREE.Vector3(
        this.playerX * 0.5 + 1.25 + Math.sin(yaw) * 2.0,
        STAGE_Y + 1.68 + this.zoomOffset * 0.25,
        this.playerZ + 4.15 + this.zoomOffset * 0.7
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 6));
      this.camLookCurrent.lerp(
        new THREE.Vector3(this.playerX * 0.6, STAGE_Y + 1.35, this.playerZ),
        Math.min(1, dt * 8)
      );
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    const desiredWide = new THREE.Vector3(
      Math.sin(yaw) * 6.5,
      STAGE_Y + 5.2 + this.zoomOffset * 0.5,
      11.8 + this.zoomOffset * 1.2
    );
    this.camera.position.lerp(desiredWide, Math.min(1, dt * 4));
    this.camLookCurrent.lerp(
      new THREE.Vector3(this.playerX * 0.35, STAGE_Y + 1.3, 0.5),
      Math.min(1, dt * 5)
    );
    this.camera.lookAt(this.camLookCurrent);
  }

  /**
   * Grounds the drummer cleanly onto the drum throne & pedals at yBase while
   * animating open-handed drumstick strikes across snare, toms, hi-hat, ride, and crash.
   */
  private updateDrummerPose(): void {
    const drummer = this.drummerModel;
    const targets = this.drumTargets;
    if (!drummer || !targets) return;

    // Seat pelvis comfortably atop drum throne (yBase + 0.48 -> hips around +0.015 so torso clears drums cleanly)
    drummer.position.y = 0.015;
    const spine = drummer.getObjectByName('Spine');
    const spine1 = drummer.getObjectByName('Spine1');
    const head = drummer.getObjectByName('Head');
    if (spine) spine.rotation.x = 0.1 + this.beatPulse * 0.04;
    if (spine1) spine1.rotation.x = 0.07;
    if (head) head.rotation.x = 0.06 + Math.sin(this.elapsed * 6.2) * 0.05;

    drummer.updateMatrixWorld(true);

    // 1. Knees bent seated onto throne with booted feet planted directly on pedals (zero tripod clip)
    const lUpLeg = drummer.getObjectByName('LeftUpLeg');
    const lLeg = drummer.getObjectByName('LeftLeg');
    const lFoot = drummer.getObjectByName('LeftFoot');
    const rUpLeg = drummer.getObjectByName('RightUpLeg');
    const rLeg = drummer.getObjectByName('RightLeg');
    const rFoot = drummer.getObjectByName('RightFoot');

    const ankleYOffset = 0.074;
    const pedalLeftWorld = targets.hiHatPedalPos.clone().setY(targets.yBase + ankleYOffset);
    this.bandRiserGroup.localToWorld(pedalLeftWorld);
    const pedalRightWorld = targets.kickPedalPos.clone().setY(targets.yBase + ankleYOffset);
    this.bandRiserGroup.localToWorld(pedalRightWorld);

    solveTwoBoneArmIK(lUpLeg, lLeg, lFoot, pedalLeftWorld, new THREE.Vector3(0.45, 0.55, 1.0));
    solveTwoBoneArmIK(rUpLeg, rLeg, rFoot, pedalRightWorld, new THREE.Vector3(-0.35, 0.55, 1.0));

    for (const foot of [lFoot, rFoot]) {
      if (foot) alignBoneBasisYZ(foot, new THREE.Vector3(0, -0.35, 0.94), new THREE.Vector3(0, 0.94, 0.35));
    }

    // 2. Rhythmic open-handed strikes with smooth forearm alignment (zero pinched wrists)
    const beatPhase = this.elapsed * 3.1;
    const leftStroke = Math.pow(Math.max(0, Math.sin(beatPhase)), 3);
    const rightStroke = Math.pow(Math.max(0, Math.sin(beatPhase * 2.0 + 0.6)), 2.5);
    const useFill = (Math.floor(this.elapsed * 0.45) % 4) === 3;

    const lDrumLocal = (useFill ? targets.tom1Pos : targets.snarePos).clone();
    const rDrumLocal = (useFill ? targets.floorTomPos : targets.ridePos).clone();

    const lWristLocal = new THREE.Vector3(lDrumLocal.x - 0.015, lDrumLocal.y + 0.14 - leftStroke * 0.11, lDrumLocal.z - 0.23);
    const rWristLocal = new THREE.Vector3(rDrumLocal.x + 0.015, rDrumLocal.y + 0.11 - rightStroke * 0.09, rDrumLocal.z - 0.25);

    const lTargetWorld = lWristLocal.clone();
    const rTargetWorld = rWristLocal.clone();
    const lDrumWorld = lDrumLocal.clone();
    const rDrumWorld = rDrumLocal.clone();
    this.bandRiserGroup.localToWorld(lTargetWorld);
    this.bandRiserGroup.localToWorld(rTargetWorld);
    this.bandRiserGroup.localToWorld(lDrumWorld);
    this.bandRiserGroup.localToWorld(rDrumWorld);

    const lArm = drummer.getObjectByName('LeftArm');
    const lFore = drummer.getObjectByName('LeftForeArm');
    const lHand = drummer.getObjectByName('LeftHand');
    const rArm = drummer.getObjectByName('RightArm');
    const rFore = drummer.getObjectByName('RightForeArm');
    const rHand = drummer.getObjectByName('RightHand');

    solveTwoBoneArmIK(lArm, lFore, lHand, lTargetWorld, new THREE.Vector3(0.68, -0.45, -0.42));
    solveTwoBoneArmIK(rArm, rFore, rHand, rTargetWorld, new THREE.Vector3(-0.68, -0.45, -0.42));

    const palmDown = new THREE.Vector3(0, -0.96, 0.28).normalize();
    const fPos = new THREE.Vector3();
    const hPos = new THREE.Vector3();
    const foreDir = new THREE.Vector3();

    if (lFore && lHand) {
      lFore.getWorldPosition(fPos);
      lHand.getWorldPosition(hPos);
      foreDir.copy(hPos).sub(fPos).normalize();
      alignBoneBasisYZ(lFore, foreDir, palmDown);

      const stickDirL = lDrumWorld.clone().sub(lTargetWorld).normalize();
      alignBoneBasisYZ(lHand, stickDirL, palmDown);
    }
    if (rFore && rHand) {
      rFore.getWorldPosition(fPos);
      rHand.getWorldPosition(hPos);
      foreDir.copy(hPos).sub(fPos).normalize();
      alignBoneBasisYZ(rFore, foreDir, palmDown);

      const stickDirR = rDrumWorld.clone().sub(rTargetWorld).normalize();
      alignBoneBasisYZ(rHand, stickDirR, palmDown);
    }

    // Wrap fingers naturally around drumstick handles
    for (const side of ['LeftHand', 'RightHand']) {
      for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
        const j1 = drummer.getObjectByName(`${side}${f}1`);
        const j2 = drummer.getObjectByName(`${side}${f}2`);
        if (j1) j1.rotation.set(0.95, 0, 0);
        if (j2) j2.rotation.set(1.12, 0, 0);
      }
      const th1 = drummer.getObjectByName(`${side}Thumb1`);
      if (th1) th1.rotation.set(0.42, 0, side === 'LeftHand' ? -0.35 : 0.35);
    }
  }
}
