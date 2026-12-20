import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { ConcertRenderer } from '../engine/ConcertRenderer';
import { alignBoneBasisYZ, solveTwoBoneArmIK } from '../engine/HumanIK';
import { buildConcertArena } from './ArenaBuilder';
import type { LoadedCharacterAsset, NormalizedGuitarAsset, SecondaryStageAssets, StageAssets, VenueId } from './AssetLoader';
import type { CharacterAppearance } from './CharacterCustomizer';
import { GuitaristCharacter } from './GuitaristCharacter';
import { PovViewmodel } from './PovViewmodel';
import { RealisticCrowd } from './RealisticCrowd';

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
  private bassistModel: THREE.Group | null = null;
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

    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.4, 2.25),
      new THREE.MeshStandardMaterial({ color: 0x161514, roughness: 0.78, metalness: 0.14 })
    );
    riser.position.y = 0.2;
    riser.receiveShadow = true;
    riser.castShadow = true;
    this.bandRiserGroup.add(riser);

    const yBase = 0.4;
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b0d0c,
      roughness: 0.22,
      metalness: 0.25,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.92, roughness: 0.16 });
    const cymbalMat = new THREE.MeshStandardMaterial({ color: 0xd6a54a, metalness: 0.88, roughness: 0.22 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe5e0d8, roughness: 0.7 });

    const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.54, 24), shellMat);
    kick.rotation.x = Math.PI / 2;
    kick.position.set(0, yBase + 0.45, 0.35);
    kick.castShadow = true;

    const kickHead = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
      new THREE.MeshStandardMaterial({ color: 0x121110, roughness: 0.45 })
    );
    kickHead.position.set(0, yBase + 0.45, 0.63);

    const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.15, 18), chromeMat);
    snare.position.set(-0.45, yBase + 0.7, 0.08);
    const snareHead = new THREE.Mesh(new THREE.CircleGeometry(0.2, 18), headMat);
    snareHead.rotation.x = -Math.PI / 2;
    snareHead.position.set(-0.45, yBase + 0.78, 0.08);

    const tom1 = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.21, 16), shellMat);
    tom1.position.set(-0.21, yBase + 0.96, 0.25);
    tom1.rotation.x = 0.28;
    const tom2 = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.23, 16), shellMat);
    tom2.position.set(0.21, yBase + 0.94, 0.25);
    tom2.rotation.x = 0.28;
    const floorTom = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.4, 18), shellMat);
    floorTom.position.set(0.55, yBase + 0.52, 0.02);

    this.bandRiserGroup.add(kick, kickHead, snare, snareHead, tom1, tom2, floorTom);

    for (const [cx, cy, tilt] of [
      [-0.86, 1.35, 0.22],
      [0.86, 1.4, -0.18],
      [-0.72, 1.12, 0.04],
    ] as const) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, cy, 8), chromeMat);
      stand.position.set(cx, yBase + cy / 2, 0.14);
      const cym = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.012, 24), cymbalMat);
      cym.position.set(cx, yBase + cy, 0.14);
      cym.rotation.x = 0.18;
      cym.rotation.z = tilt;
      this.bandRiserGroup.add(stand, cym);
    }

    this.scene.add(this.bandRiserGroup);
  }

  private buildMicStand(): void {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.18 });
    const darkRubber = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.78 });
    const group = new THREE.Group();
    group.position.set(0, STAGE_Y, 3.6);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.035, 20), darkRubber);
    base.position.y = 0.018;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.46, 10), chrome);
    pole.position.y = 0.73;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 8), chrome);
    boom.position.set(0, 1.46, 0.08);
    boom.rotation.x = 1.15;
    const mic = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), chrome);
    mic.position.set(0, 1.52, 0.21);
    group.add(base, pole, boom, mic);
    this.scene.add(group);
  }

  private buildMinimalBackdrop(): void {
    // Dark acoustic panel curtain with subtle vertical ribbing & rear stage truss columns behind band
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x131211, roughness: 0.9, metalness: 0.08 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x1c1b19, roughness: 0.72, metalness: 0.25 });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 5.0), panelMat);
    curtain.position.set(0, 3.8, -5.2);
    this.scene.add(curtain);

    for (let x = -7.2; x <= 7.2; x += 2.4) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.0, 0.14), ribMat);
      rib.position.set(x, 3.8, -5.12);
      this.scene.add(rib);
    }

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffd7a3,
      emissive: 0xffb35c,
      emissiveIntensity: 1.3,
      roughness: 0.3,
    });
    for (let x = -5.4; x <= 5.4; x += 1.8) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), lampMat);
      pod.position.set(x, 6.1, -4.45);
      this.scene.add(pod);
    }
  }

  /**
   * Attaches secondary bassist, drummer, and realistic audience once streamed in background.
   */
  public attachSecondaryAssets(secondary: SecondaryStageAssets): void {
    if (this.secondaryAttached) return;
    this.secondaryAttached = true;

    const drummer = SkeletonUtils.clone(secondary.drummerTemplate) as THREE.Group;
    drummer.position.set(0, 0.22, -0.58);
    this.drummerMixer = new THREE.AnimationMixer(drummer);
    const dAct = this.drummerMixer.clipAction(secondary.drummerClip);
    dAct.timeScale = 1.35;
    dAct.play();
    this.bandRiserGroup.add(drummer);

    const bassist = SkeletonUtils.clone(secondary.bassistTemplate) as THREE.Group;
    bassist.position.set(-4.6, STAGE_Y, -1.6);
    bassist.rotation.y = 0.26;
    this.bassistMixer = new THREE.AnimationMixer(bassist);
    this.bassistMixer.clipAction(secondary.bassistClip).play();

    const bassPivot = new THREE.Group();
    bassPivot.position.set(0.03, 1.1, 0.19);
    bassPivot.rotation.set(-0.08, 0.08, 0.38);
    const bassMesh = secondary.bassGuitar.root.clone();
    bassPivot.add(bassMesh);

    const bs = secondary.bassGuitar.spec;
    this.bassAnchorL.position.set(bs.nutX * 0.92, bs.neckBottomY - 0.014, bs.neckBackZ + 0.004);
    this.bassAnchorR.position.set(bs.pickupX - 0.02, 0.08, bs.frontZ + 0.064);
    bassPivot.add(this.bassAnchorL, this.bassAnchorR);
    bassist.add(bassPivot);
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
        pole.set(-0.6, 0.2, -0.3).applyQuaternion(this.bassistModel.quaternion);
        solveTwoBoneArmIK(rArm, rFore, rHand, tp, pole);
        if (rHand) {
          tp2.set(0.35, -0.9, -0.2).applyQuaternion(this.bassistModel.quaternion);
          alignBoneBasisYZ(rHand, tp2, new THREE.Vector3(-0.1, -0.28, -0.95).applyQuaternion(this.bassistModel.quaternion));
        }
      }
    }
    if (this.drummerMixer) this.drummerMixer.update(dt);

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
      const desired = new THREE.Vector3(
        this.playerX * 0.5 + Math.sin(yaw) * 2.1,
        STAGE_Y + 1.7 + this.zoomOffset * 0.25,
        this.playerZ + 4.3 + this.zoomOffset * 0.7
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
}
