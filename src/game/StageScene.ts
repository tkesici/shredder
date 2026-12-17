import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { ConcertRenderer } from '../engine/ConcertRenderer';
import { buildConcertArena } from './ArenaBuilder';
import type { LoadedConcertAssets } from './AssetLoader';
import { GuitaristCharacter } from './GuitaristCharacter';
import { PovViewmodel } from './PovViewmodel';
import { RealisticCrowd } from './RealisticCrowd';

export type CameraMode = 0 | 1 | 2 | 3;

export const CAMERA_MODE_LABELS: readonly string[] = [
  'TPS Omuz Üstü',
  'POV Birinci Şahıs',
  'Ön Sahne Sinematik',
  'Stadyum Geniş',
];

interface PyroParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface HazeSprite {
  sprite: THREE.Sprite;
  baseX: number;
  baseZ: number;
  speed: number;
  phase: number;
}

interface PedalPad {
  preset: PresetKey;
  x: number;
  z: number;
  led: THREE.Mesh;
}

interface HotspotLocation {
  name: string;
  x: number;
  z: number;
}

const STAGE_Y = 1.25;

const HOTSPOT_LOCATIONS: readonly HotspotLocation[] = [
  { name: 'Ön Sol Hayran Alanı', x: -4.6, z: 3.45 },
  { name: 'Ön Orta Mikrofon', x: 0, z: 3.65 },
  { name: 'Ön Sağ Hayran Alanı', x: 4.6, z: 3.45 },
  { name: 'Sol Amfi Önü', x: -5.2, z: 0.5 },
  { name: 'Sağ Amfi Önü', x: 5.2, z: 0.5 },
];

export interface StageSceneCallbacks {
  onPadPreset?: (preset: PresetKey) => void;
  onHotspotChange?: (inHotspot: boolean, nearFans: boolean, hotspotName: string) => void;
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * Orchestrates the 3D Concert Scene using ConcertRenderer (PBR + SSAO + Bloom),
 * architectural ArenaBuilder, full-body POV/TPS guitarist rigs, live band, and real-human crowd.
 */
export class StageScene {
  private readonly container: HTMLElement;
  private readonly engine: ConcertRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  public readonly guitarist: GuitaristCharacter;
  public readonly povViewmodel: PovViewmodel;
  public readonly crowd: RealisticCrowd;

  private readonly callbacks: StageSceneCallbacks;

  private playerX = 0;
  private playerZ = 1.9;
  private playerYaw = 0;
  private lookYaw = 0;
  private lookPitch = -0.05;
  private velocityX = 0;
  private velocityZ = 0;
  private readonly inputVec = new THREE.Vector2(0, 0);
  private isSprinting = false;

  private cameraMode: CameraMode = 0;
  private zoomOffset = 0;
  private isDraggingCam = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly camLookCurrent = new THREE.Vector3(0, STAGE_Y + 1.5, 4);
  private povWalkBob = 0;

  private bassistMixer: THREE.AnimationMixer | null = null;
  private drummerMixer: THREE.AnimationMixer | null = null;

  private readonly wooferCones: THREE.Mesh[];
  private readonly spotCones: THREE.Mesh[];
  private readonly spotLights: THREE.SpotLight[];
  private readonly pedalPads: PedalPad[];
  private activePadPreset: PresetKey | null = null;
  private readonly hazeSprites: HazeSprite[] = [];

  private hotspotIdx = 1;
  private hotspotTimer = 0;
  private readonly hotspotRing: THREE.Mesh;
  private readonly hotspotBeam: THREE.Mesh;
  private wasInHotspot = false;
  private wasNearFans = false;

  private readonly pyroGroup = new THREE.Group();
  private readonly pyroParticles: PyroParticle[] = [];
  private readonly pyroGeo = new THREE.SphereGeometry(0.12, 8, 8);
  private readonly pyroCannonsX = [-6.4, -2.4, 2.4, 6.4];

  private readonly ledCanvas: HTMLCanvasElement;
  private readonly ledCtx: CanvasRenderingContext2D;
  private readonly ledTexture: THREE.CanvasTexture;
  private ledTitle = 'SAHNE YILDIZI 3D';
  private ledChord = 'Em';
  private ledAccentHex = '#fb923c';
  private ledCombo = 0;

  private beatPulse = 0;
  private strumFlash = 0;
  private hype = 0.3;
  private elapsed = 0;
  private animFrameId = 0;
  private lastTimeMs = performance.now();

  constructor(
    container: HTMLElement,
    assets: LoadedConcertAssets,
    callbacks: StageSceneCallbacks = {}
  ) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060d);
    this.scene.fog = new THREE.FogExp2(0x04060d, 0.011);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.08, 120);
    this.scene.add(this.camera);

    this.engine = new ConcertRenderer(container, this.scene, this.camera);

    this.ledCanvas = document.createElement('canvas');
    this.ledCanvas.width = 512;
    this.ledCanvas.height = 256;
    const ctx = this.ledCanvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas for LED backdrop');
    this.ledCtx = ctx;
    this.ledTexture = new THREE.CanvasTexture(this.ledCanvas);
    this.ledTexture.colorSpace = THREE.SRGBColorSpace;

    this.setupLights();
    const arena = buildConcertArena(this.scene, STAGE_Y);
    this.wooferCones = arena.wooferCones;
    this.spotCones = arena.spotCones;
    this.spotLights = arena.spotLights;
    this.pedalPads = arena.pedalPads;

    this.buildDrumKitAndBand(assets);
    this.buildMicAndPyroProps();
    this.buildLedScreen();
    this.buildStageHaze();

    const hsRingGeo = new THREE.RingGeometry(1.36, 1.5, 48);
    const hsRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.68,
    });
    this.hotspotRing = new THREE.Mesh(hsRingGeo, hsRingMat);
    this.hotspotRing.rotation.x = -Math.PI / 2;
    this.hotspotRing.position.set(HOTSPOT_LOCATIONS[1].x, STAGE_Y + 0.025, HOTSPOT_LOCATIONS[1].z);

    const hsBeamGeo = new THREE.CylinderGeometry(1.05, 1.48, 7.2, 24, 1, true);
    const hsBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.hotspotBeam = new THREE.Mesh(hsBeamGeo, hsBeamMat);
    this.hotspotBeam.position.set(HOTSPOT_LOCATIONS[1].x, STAGE_Y + 3.6, HOTSPOT_LOCATIONS[1].z);
    this.scene.add(this.hotspotRing, this.hotspotBeam);

    this.guitarist = new GuitaristCharacter(assets);
    this.guitarist.root.position.set(this.playerX, STAGE_Y, this.playerZ);
    this.scene.add(this.guitarist.root);

    this.povViewmodel = new PovViewmodel(assets);
    this.camera.add(this.povViewmodel.root);

    this.crowd = new RealisticCrowd(assets);
    this.scene.add(this.crowd.root);
    this.scene.add(this.pyroGroup);

    this.bindPointerAndResize();
    this.applyCameraModeVisibility();
    this.updateLedCanvas();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0x64748b, 0x05070e, 0.58);
    this.scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xfff1dc, 1.55);
    keyDir.position.set(6, 15, 8);
    keyDir.castShadow = true;
    keyDir.shadow.mapSize.set(2048, 2048);
    keyDir.shadow.camera.near = 2;
    keyDir.shadow.camera.far = 42;
    keyDir.shadow.camera.left = -15;
    keyDir.shadow.camera.right = 15;
    keyDir.shadow.camera.top = 15;
    keyDir.shadow.camera.bottom = -15;
    keyDir.shadow.bias = -0.0005;
    this.scene.add(keyDir);

    const rimBack = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rimBack.position.set(-6, 7, -10);
    this.scene.add(rimBack);

    const stageFill = new THREE.PointLight(0xfde68a, 8, 20, 1.5);
    stageFill.position.set(0, STAGE_Y + 3.2, 5.2);
    this.scene.add(stageFill);

    const crowdRim = new THREE.PointLight(0x60a5fa, 12, 30, 1.4);
    crowdRim.position.set(0, 7.5, 14);
    this.scene.add(crowdRim);
  }

  private buildDrumKitAndBand(assets: LoadedConcertAssets): void {
    const riserGroup = new THREE.Group();
    riserGroup.position.set(0, STAGE_Y, -3.35);

    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 0.42, 2.3),
      new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.72, metalness: 0.2 })
    );
    riser.position.y = 0.21;
    riser.receiveShadow = true;
    riser.castShadow = true;
    riserGroup.add(riser);

    const yBase = 0.42;
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x450a0a,
      roughness: 0.2,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.14 });
    const cymbalMat = new THREE.MeshStandardMaterial({ color: 0xd9a84e, metalness: 0.9, roughness: 0.2 });
    const drumHeadMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 });

    const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.56, 24), shellMat);
    kick.rotation.x = Math.PI / 2;
    kick.position.set(0, yBase + 0.46, 0.36);
    kick.castShadow = true;
    riserGroup.add(kick);

    const kickHead = new THREE.Mesh(
      new THREE.CircleGeometry(0.43, 24),
      new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.4 })
    );
    kickHead.position.set(0, yBase + 0.46, 0.65);
    riserGroup.add(kickHead);

    const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 18), chromeMat);
    snare.position.set(-0.46, yBase + 0.72, 0.08);
    const snareHead = new THREE.Mesh(new THREE.CircleGeometry(0.21, 18), drumHeadMat);
    snareHead.rotation.x = -Math.PI / 2;
    snareHead.position.set(-0.46, yBase + 0.805, 0.08);

    const tom1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 16), shellMat);
    tom1.position.set(-0.22, yBase + 0.98, 0.26);
    tom1.rotation.x = 0.28;
    const tom2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 16), shellMat);
    tom2.position.set(0.22, yBase + 0.96, 0.26);
    tom2.rotation.x = 0.28;
    const floorTom = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 18), shellMat);
    floorTom.position.set(0.56, yBase + 0.54, 0.02);

    riserGroup.add(snare, snareHead, tom1, tom2, floorTom);

    for (const [cx, cy, tilt] of [
      [-0.88, 1.38, 0.22],
      [0.88, 1.44, -0.18],
      [-0.75, 1.15, 0.04],
    ] as const) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, cy, 8), chromeMat);
      stand.position.set(cx, yBase + cy / 2, 0.14);
      const cym = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.014, 24), cymbalMat);
      cym.position.set(cx, yBase + cy, 0.14);
      cym.rotation.x = 0.18;
      cym.rotation.z = tilt;
      riserGroup.add(stand, cym);
    }

    const drummer = SkeletonUtils.clone(assets.drummerTemplate) as THREE.Group;
    drummer.position.set(0, yBase - 0.16, -0.58);
    this.drummerMixer = new THREE.AnimationMixer(drummer);
    const dAct = this.drummerMixer.clipAction(assets.drummerClip);
    dAct.timeScale = 1.45;
    dAct.play();
    riserGroup.add(drummer);
    this.scene.add(riserGroup);

    const bassist = SkeletonUtils.clone(assets.bassistTemplate) as THREE.Group;
    bassist.position.set(-5.0, STAGE_Y, -1.65);
    bassist.rotation.y = 0.28;
    this.bassistMixer = new THREE.AnimationMixer(bassist);
    this.bassistMixer.clipAction(assets.bassistClip).play();

    const bass = assets.bassGuitar.clone();
    bass.position.set(0.06, 1.06, 0.24);
    bass.rotation.set(-0.06, -0.06, 0.38);
    bassist.add(bass);
    this.scene.add(bassist);

    const acoustic = assets.acousticGuitar.clone();
    acoustic.position.set(5.45, STAGE_Y + 0.56, -1.45);
    acoustic.rotation.set(-0.22, -0.45, 0);
    this.scene.add(acoustic);
  }

  private buildMicAndPyroProps(): void {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });
    const darkRubber = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.72 });
    const group = new THREE.Group();
    group.position.set(0, STAGE_Y, 3.65);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.04, 20), darkRubber);
    base.position.y = 0.02;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.48, 10), chrome);
    pole.position.y = 0.74;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 8), chrome);
    boom.position.set(0, 1.48, 0.08);
    boom.rotation.x = 1.15;
    const mic = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), chrome);
    mic.position.set(0, 1.54, 0.22);
    group.add(base, pole, boom, mic);
    this.scene.add(group);

    const cannonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 });
    for (const px of this.pyroCannonsX) {
      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.28, 12), cannonMat);
      box.position.set(px, STAGE_Y + 0.14, 5.08);
      this.scene.add(box);
    }
  }

  private buildLedScreen(): void {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(13.6, 5.4, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x090d14, metalness: 0.85, roughness: 0.25 })
    );
    frame.position.set(0, 4.95, -5.25);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(13.0, 4.9),
      new THREE.MeshBasicMaterial({ map: this.ledTexture })
    );
    screen.position.set(0, 4.95, -5.06);
    this.scene.add(frame, screen);
  }

  private buildStageHaze(): void {
    const hCanvas = document.createElement('canvas');
    hCanvas.width = 128;
    hCanvas.height = 128;
    const hCtx = hCanvas.getContext('2d')!;
    const grad = hCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(160, 180, 210, 0.11)');
    grad.addColorStop(0.55, 'rgba(120, 140, 175, 0.04)');
    grad.addColorStop(1, 'rgba(120, 140, 175, 0)');
    hCtx.fillStyle = grad;
    hCtx.fillRect(0, 0, 128, 128);
    const hazeTex = new THREE.CanvasTexture(hCanvas);

    for (let i = 0; i < 18; i++) {
      const mat = new THREE.SpriteMaterial({
        map: hazeTex,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const bx = (Math.random() - 0.5) * 14;
      const bz = -2.2 + Math.random() * 6.8;
      sprite.position.set(bx, STAGE_Y + 0.45 + Math.random() * 0.7, bz);
      const s = 3.0 + Math.random() * 2.2;
      sprite.scale.set(s, s * 0.5, 1);
      this.scene.add(sprite);
      this.hazeSprites.push({
        sprite,
        baseX: bx,
        baseZ: bz,
        speed: 0.22 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private bindPointerAndResize(): void {
    const dom = this.engine.getDomElement();

    dom.addEventListener('click', () => {
      if ((this.cameraMode === 0 || this.cameraMode === 1) && document.pointerLockElement !== dom) {
        dom.requestPointerLock?.();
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

      const sens = 0.0028;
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
        this.zoomOffset = THREE.MathUtils.clamp(this.zoomOffset + e.deltaY * 0.003, -1.0, 4.2);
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

  public setThemeAndDisplay(title: string, chordLabel: string, accentHex: string, combo: number): void {
    this.ledTitle = title;
    this.ledChord = chordLabel;
    this.ledAccentHex = accentHex;
    this.ledCombo = combo;
  }

  public triggerBeat(isDownbeat: boolean): void {
    this.beatPulse = isDownbeat ? 1.0 : 0.72;
  }

  public triggerGuitarHit(direction: 'down' | 'up' = 'down', stringIdx?: number, fretRatio = 0.45): void {
    if (stringIdx !== undefined) {
      this.guitarist.triggerStringPluck(stringIdx, fretRatio);
      this.povViewmodel.triggerStringPluck(stringIdx, fretRatio);
    } else {
      this.guitarist.triggerStrum(direction, fretRatio);
      this.povViewmodel.triggerStrum(direction, fretRatio);
    }
    this.strumFlash = 1.0;
    this.crowd.spawnCheerBurst(this.playerX, this.playerZ, 4 + Math.floor(this.hype * 5));
  }

  public triggerPyroBurst(intensity = 1): void {
    const countPerCannon = Math.round(9 * intensity);
    const colors = [0xf97316, 0xfacc15, 0xef4444, 0xfb923c];
    for (const cx of this.pyroCannonsX) {
      for (let i = 0; i < countPerCannon; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: colors[i % colors.length],
          transparent: true,
          opacity: 0.9,
        });
        const mesh = new THREE.Mesh(this.pyroGeo, mat);
        mesh.position.set(cx + (Math.random() - 0.5) * 0.2, STAGE_Y + 0.3, 5.08);
        this.pyroGroup.add(mesh);
        this.pyroParticles.push({
          mesh,
          vx: (Math.random() - 0.5) * 1.1,
          vy: 5.5 + Math.random() * 5.0 * intensity,
          vz: (Math.random() - 0.5) * 0.9,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.4,
        });
      }
    }
    this.crowd.spawnCheerBurst(this.playerX, this.playerZ, 10, 0xfacc15);
  }

  public triggerRockJump(): boolean {
    const jumped = this.guitarist.triggerRockJump();
    if (jumped) {
      this.povViewmodel.triggerStrum('down', 0.75);
      this.triggerPyroBurst(1.1);
    }
    return jumped;
  }

  public start(): void {
    this.lastTimeMs = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - this.lastTimeMs) / 1000);
      this.lastTimeMs = now;
      this.update(dt);
      this.engine.render();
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
    this.beatPulse = Math.max(0, this.beatPulse - dt * 4.2);
    this.strumFlash = Math.max(0, this.strumFlash - dt * 3.5);

    this.bassistMixer?.update(dt);
    this.drummerMixer?.update(dt);

    this.updatePlayerMovement(dt);
    this.updateInteractiveStageZones(dt);
    this.updateStageVisuals(dt);
    this.updatePyro(dt);
    this.updateCamera(dt);
    this.updateLedCanvas();

    const speed = Math.hypot(this.velocityX, this.velocityZ);
    const maxSpeed = this.isSprinting ? 6.8 : 4.2;
    const speedRatio = Math.min(1, speed / maxSpeed);

    this.guitarist.update(dt, speedRatio, this.isSprinting, this.beatPulse, this.hype);
    this.povViewmodel.update(dt, speedRatio, this.beatPulse);
    this.crowd.update(dt, this.elapsed, this.playerX, this.playerZ, this.hype, this.beatPulse);
  }

  private updatePlayerMovement(dt: number): void {
    const sinY = Math.sin(this.lookYaw);
    const cosY = Math.cos(this.lookYaw);
    const forwardX = sinY;
    const forwardZ = cosY;
    const rightX = -cosY;
    const rightZ = sinY;

    const moveX = rightX * this.inputVec.x + forwardX * -this.inputVec.y;
    const moveZ = rightZ * this.inputVec.x + forwardZ * -this.inputVec.y;
    const moveLen = Math.hypot(moveX, moveZ);

    const targetSpeed = this.isSprinting ? 6.8 : 4.2;
    if (moveLen > 0.01) {
      const nx = moveX / moveLen;
      const nz = moveZ / moveLen;
      this.velocityX = THREE.MathUtils.lerp(this.velocityX, nx * targetSpeed, Math.min(1, dt * 11));
      this.velocityZ = THREE.MathUtils.lerp(this.velocityZ, nz * targetSpeed, Math.min(1, dt * 11));

      const targetYaw = this.cameraMode === 0 || this.cameraMode === 1 ? this.lookYaw : Math.atan2(nx, nz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
    } else {
      this.velocityX = THREE.MathUtils.lerp(this.velocityX, 0, Math.min(1, dt * 10));
      this.velocityZ = THREE.MathUtils.lerp(this.velocityZ, 0, Math.min(1, dt * 10));

      if (this.cameraMode === 0 || this.cameraMode === 1) {
        let diff = this.lookYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 10);
      }
    }

    let nextX = this.playerX + this.velocityX * dt;
    let nextZ = this.playerZ + this.velocityZ * dt;

    nextX = THREE.MathUtils.clamp(nextX, -8.1, 8.1);
    nextZ = THREE.MathUtils.clamp(nextZ, -4.3, 4.45);

    if (nextZ < -1.85 && Math.abs(nextX) < 2.25) {
      if (this.playerZ >= -1.85) nextZ = -1.85;
      else nextX = nextX < 0 ? -2.25 : 2.25;
    }

    if (nextZ < -1.15 && Math.abs(nextX) > 6.1) {
      if (this.playerZ >= -1.15) nextZ = -1.15;
      else nextX = nextX < 0 ? -6.1 : 6.1;
    }

    const distBass = Math.hypot(nextX - -5.0, nextZ - -1.65);
    if (distBass < 0.95 && distBass > 0.001) {
      nextX = -5.0 + ((nextX - -5.0) / distBass) * 0.95;
      nextZ = -1.65 + ((nextZ - -1.65) / distBass) * 0.95;
    }

    this.playerX = nextX;
    this.playerZ = nextZ;

    this.guitarist.root.position.set(this.playerX, STAGE_Y, this.playerZ);
    this.guitarist.root.rotation.y = this.playerYaw;
  }

  private updateInteractiveStageZones(dt: number): void {
    this.hotspotTimer += dt;
    if (this.hotspotTimer >= 13) {
      this.hotspotTimer = 0;
      this.hotspotIdx = (this.hotspotIdx + 1) % HOTSPOT_LOCATIONS.length;
    }

    const hs = HOTSPOT_LOCATIONS[this.hotspotIdx];
    this.hotspotRing.position.set(hs.x, STAGE_Y + 0.025, hs.z);
    this.hotspotBeam.position.set(hs.x, STAGE_Y + 3.6, hs.z);

    const pulseScale = 1 + Math.sin(this.elapsed * 4.0) * 0.04;
    this.hotspotRing.scale.setScalar(pulseScale);

    const distToHs = Math.hypot(this.playerX - hs.x, this.playerZ - hs.z);
    const inHotspot = distToHs < 1.75;
    const nearFans = this.playerZ > 2.7;

    const hsBeamMat = this.hotspotBeam.material as THREE.MeshBasicMaterial;
    hsBeamMat.opacity = inHotspot ? 0.14 + this.beatPulse * 0.05 : 0.045;
    (this.hotspotRing.material as THREE.MeshBasicMaterial).color.setHex(inHotspot ? 0x38bdf8 : 0xf59e0b);

    if (inHotspot !== this.wasInHotspot || nearFans !== this.wasNearFans) {
      this.wasInHotspot = inHotspot;
      this.wasNearFans = nearFans;
      this.callbacks.onHotspotChange?.(inHotspot, nearFans, hs.name);
    }

    let steppedPad: PresetKey | null = null;
    for (const pad of this.pedalPads) {
      const dist = Math.hypot(this.playerX - pad.x, this.playerZ - pad.z);
      if (dist < 0.72) steppedPad = pad.preset;
      pad.led.scale.setScalar(steppedPad === pad.preset ? 1.6 : 1.0);
    }

    if (steppedPad !== null && steppedPad !== this.activePadPreset) {
      this.activePadPreset = steppedPad;
      this.callbacks.onPadPreset?.(steppedPad);
    } else if (steppedPad === null) {
      this.activePadPreset = null;
    }
  }

  private updateStageVisuals(dt: number): void {
    const coneScale = 1 + (this.beatPulse * 0.1 + this.strumFlash * 0.12);
    for (const cone of this.wooferCones) {
      cone.scale.set(coneScale, 1, coneScale);
    }

    for (let i = 0; i < this.spotCones.length; i++) {
      const cone = this.spotCones[i];
      cone.rotation.z = Math.sin(this.elapsed * (0.75 + this.hype * 0.9) + i * 1.1) * 0.35;
      cone.rotation.x = 0.28 + Math.cos(this.elapsed * 0.65 + i) * 0.14;
      const mat = cone.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.024 + this.hype * 0.045 + this.beatPulse * 0.022;
    }

    for (let i = 0; i < this.spotLights.length; i++) {
      const light = this.spotLights[i];
      light.target.position.x = Math.sin(this.elapsed * 0.8 + i * 2) * 5.0;
      light.intensity = 18 + this.hype * 22 + this.beatPulse * 14;
    }

    for (const h of this.hazeSprites) {
      h.sprite.position.x = h.baseX + Math.sin(this.elapsed * h.speed + h.phase) * 1.4;
      h.sprite.position.z = h.baseZ + Math.cos(this.elapsed * h.speed * 0.7 + h.phase) * 0.8;
      h.sprite.material.opacity = 0.14 + this.hype * 0.12 + dt * 0;
    }
  }

  private updatePyro(dt: number): void {
    for (let i = this.pyroParticles.length - 1; i >= 0; i--) {
      const p = this.pyroParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.pyroGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.pyroParticles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 6.5 * dt;
      const fade = 1 - p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      p.mesh.scale.setScalar(0.6 + fade * 1.1);
    }
  }

  private updateCamera(dt: number): void {
    const sinY = Math.sin(this.lookYaw);
    const cosY = Math.cos(this.lookYaw);
    const rightX = -cosY;
    const rightZ = sinY;

    if (this.cameraMode === 1) {
      const speed = Math.hypot(this.velocityX, this.velocityZ);
      this.povWalkBob += dt * (speed > 0.3 ? 10 : 1.5);
      const bobY = speed > 0.3 ? Math.abs(Math.sin(this.povWalkBob)) * 0.04 : 0;

      const eyeX = this.playerX;
      const eyeY = STAGE_Y + 1.6 + bobY;
      const eyeZ = this.playerZ;

      const lookDist = 10;
      const horiz = Math.cos(this.lookPitch) * lookDist;
      const targetX = eyeX + sinY * horiz;
      const targetY = eyeY + Math.sin(this.lookPitch) * lookDist;
      const targetZ = eyeZ + cosY * horiz;

      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(targetX, targetY, targetZ);
      return;
    }

    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (this.cameraMode === 0) {
      const distBack = 2.38 + this.zoomOffset * 0.5;
      const shoulderOffset = 0.72;
      const camHeight = STAGE_Y + 1.62 - Math.sin(this.lookPitch) * 1.4;

      desiredPos.set(
        this.playerX - sinY * distBack + rightX * shoulderOffset,
        Math.max(STAGE_Y + 0.55, camHeight),
        this.playerZ - cosY * distBack + rightZ * shoulderOffset
      );

      const lookAhead = 7.2;
      desiredLook.set(
        this.playerX + sinY * lookAhead + rightX * (shoulderOffset * 0.25),
        STAGE_Y + 1.42 + Math.sin(this.lookPitch) * 4.5,
        this.playerZ + cosY * lookAhead + rightZ * (shoulderOffset * 0.25)
      );
    } else if (this.cameraMode === 2) {
      desiredPos.set(this.playerX * 0.4 + 3.6, 4.6, 12.6 + this.zoomOffset);
      desiredLook.set(this.playerX * 0.7, STAGE_Y + 1.25, this.playerZ);
    } else {
      desiredPos.set(0, 7.6, 17.5 + this.zoomOffset);
      desiredLook.set(0, STAGE_Y + 1.4, 0.8);
    }

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 12));
    this.camLookCurrent.lerp(desiredLook, Math.min(1, dt * 14));
    this.camera.lookAt(this.camLookCurrent);
  }

  private updateLedCanvas(): void {
    const ctx = this.ledCtx;
    const w = this.ledCanvas.width;
    const h = this.ledCanvas.height;

    ctx.fillStyle = '#04060c';
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.6);
    grad.addColorStop(0, `${this.ledAccentHex}33`);
    grad.addColorStop(1, 'rgba(4,6,12,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const bars = 32;
    const barW = w / bars;
    const energy = 0.22 + this.hype * 0.45 + this.beatPulse * 0.35 + this.strumFlash * 0.45;
    for (let i = 0; i < bars; i++) {
      const wave = 0.4 + 0.6 * Math.abs(Math.sin(this.elapsed * 5.0 + i * 0.48));
      const bh = Math.min(h * 0.8, wave * energy * h * 0.65);
      ctx.fillStyle = i % 2 === 0 ? this.ledAccentHex : '#38bdf8';
      ctx.globalAlpha = 0.4;
      ctx.fillRect(i * barW + 3, h - bh, barW - 6, bh);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.ledTitle.toUpperCase(), w / 2, 50);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 74px JetBrains Mono, monospace';
    ctx.fillText(this.ledChord, w / 2, 144);

    ctx.fillStyle = this.ledCombo >= 3 ? '#facc15' : '#64748b';
    ctx.font = 'bold 22px Inter, system-ui, sans-serif';
    ctx.fillText(
      this.ledCombo >= 3 ? `${this.ledCombo}x KOMBO` : `CANLI SAHNE • %${Math.round(this.hype * 100)}`,
      w / 2,
      204
    );

    this.ledTexture.needsUpdate = true;
  }
}
