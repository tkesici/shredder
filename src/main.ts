import './style.css';
import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { BandAndCrowdAudio } from './audio/BandAndCrowdAudio';
import { AMP_PRESETS, type PresetKey } from './audio/AmpPresets';
import {
  GUITAR_CATALOG,
  VENUE_CATALOG,
  loadPrimaryStageAssets,
  loadSecondaryStageAssets,
  type GuitarId,
  type StageAssets,
  type VenueId,
} from './game/AssetLoader';
import {
  DEFAULT_APPEARANCE,
  HAIR_COLORS,
  OUTFIT_COLORS,
  type CharacterAppearance,
  type CharacterId,
  type HairColorId,
  type HeadwearId,
  type OutfitColorId,
} from './game/CharacterCustomizer';
import { GuitaristCharacter } from './game/GuitaristCharacter';
import { GameController, type HudSnapshot, type SongFinishStats } from './game/GameController';
import type { LaneIndex } from './game/Songs';
import { StageScene } from './game/StageScene';
import { getSpeakerGrilleTextures, getStageCurtainTextures } from './game/StageTextures';
import { RhythmHighway } from './ui/RhythmHighway';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

/**
 * Design 3 Full-Bleed Live Arena Diorama Preview:
 * Renders the smoky lit 3D concert stage immediately behind the customized guitarist
 * holding the active guitar, supporting smooth orbit drag, scroll-wheel guitar cycling,
 * venue mood lighting shifts, and instant close-up inspection.
 */
class LaunchDioramaPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly stagePivot = new THREE.Group();
  private readonly heroPivot = new THREE.Group();
  private readonly closeUpSlot = new THREE.Group();

  private readonly spotL: THREE.SpotLight;
  private readonly spotR: THREE.SpotLight;
  private readonly backWarmGlow: THREE.PointLight;
  private readonly frontFill: THREE.PointLight;
  private readonly backdropCurtainMat: THREE.MeshStandardMaterial;
  private envRt: THREE.WebGLRenderTarget | null = null;

  private assets: StageAssets | null = null;
  private heroChar: GuitaristCharacter | null = null;
  private viewMode: 'look' | 'guitar' = 'look';
  private activeGuitarId: GuitarId = 'strat';
  private appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };

  private orbitYaw = 0.08;
  private orbitPitch = 0.02;
  private autoRotateY = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private rafId = 0;
  private disposed = false;
  private lastMs = performance.now();

  private guitarSwitchSeq = 0;
  private charSwitchSeq = 0;

  private readonly desiredCamPos = new THREE.Vector3(0.18, 1.38, 3.15);
  private readonly currentLook = new THREE.Vector3(0, 1.0, 0);
  private readonly desiredLook = new THREE.Vector3(0, 1.0, 0);

  constructor(canvas: HTMLCanvasElement) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    this.scene.background = new THREE.Color(0x07080b);
    this.scene.fog = new THREE.FogExp2(0x07080b, 0.055);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 60);
    this.camera.position.copy(this.desiredCamPos);
    this.camera.lookAt(this.currentLook);

    // Atmospheric Arena Lighting
    this.scene.add(new THREE.HemisphereLight(0x5a5046, 0x111216, 0.55));
    const keyFront = new THREE.DirectionalLight(0xfff1dc, 1.45);
    keyFront.position.set(2.4, 5.2, 4.8);
    keyFront.castShadow = true;
    keyFront.shadow.mapSize.set(1024, 1024);
    keyFront.shadow.bias = -0.0004;

    this.spotL = new THREE.SpotLight(0xffba73, 44, 18, Math.PI / 5, 0.65, 1.2);
    this.spotL.position.set(-2.8, 4.8, -2.2);
    this.spotR = new THREE.SpotLight(0x9ec5ff, 36, 18, Math.PI / 5, 0.65, 1.2);
    this.spotR.position.set(2.8, 4.8, -2.2);
    this.backWarmGlow = new THREE.PointLight(0xffb56b, 16, 18, 1.1);
    this.backWarmGlow.position.set(0, 2.2, -2.6);
    this.frontFill = new THREE.PointLight(0xffe9d2, 9, 12, 1.1);
    this.frontFill.position.set(-1.4, 1.75, 2.4);
    this.scene.add(keyFront, this.spotL, this.spotL.target, this.spotR, this.spotR.target, this.backWarmGlow, this.frontFill);

    // Textured Dark Arena Stage Deck & Draped Velvet Backdrop
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1c1815, roughness: 0.78, metalness: 0.08 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.8, 0.2, 48), floorMat);
    deck.position.y = -0.1;
    deck.receiveShadow = true;

    const curtainMaps = getStageCurtainTextures();
    this.backdropCurtainMat = new THREE.MeshStandardMaterial({
      map: curtainMaps.map,
      normalMap: curtainMaps.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: curtainMaps.roughnessMap,
      color: 0x262426,
      roughness: 0.9,
    });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(20, 7), this.backdropCurtainMat);
    curtain.position.set(0, 3.2, -4.6);

    // Subtle Stage Wedge Monitors + Overhead Spotlight Canisters
    const grilleMaps = getSpeakerGrilleTextures();
    const wedgeMat = new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.85 });
    const grilleMat = new THREE.MeshStandardMaterial({
      map: grilleMaps.map,
      normalMap: grilleMaps.normalMap,
      roughness: 0.55,
      metalness: 0.7,
    });
    for (const wx of [-1.25, 1.25]) {
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.4), wedgeMat);
      wedge.position.set(wx, 0.1, 1.15);
      wedge.rotation.set(-0.42, wx > 0 ? -0.22 : 0.22, 0);
      wedge.castShadow = true;
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.02), grilleMat);
      g.position.set(0, 0.015, -0.2);
      wedge.add(g);
      this.stagePivot.add(wedge);
    }

    const podMat = new THREE.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xffb35c, emissiveIntensity: 1.8 });
    for (let sx = -3.6; sx <= 3.6; sx += 1.2) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), podMat);
      pod.position.set(sx, 3.4, -3.5);
      this.stagePivot.add(pod);
    }

    this.stagePivot.add(deck, curtain);
    this.scene.add(this.stagePivot, this.heroPivot);
    this.closeUpSlot.position.set(0, 1.38, 0.15);
    this.closeUpSlot.rotation.z = 0.2;
    this.closeUpSlot.rotation.x = -0.1;
    this.closeUpSlot.visible = false;
    this.heroPivot.add(this.closeUpSlot);

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.disposed) return;
      this.orbitYaw += (e.clientX - this.lastX) * 0.009;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + (e.clientY - this.lastY) * 0.005, -0.24, 0.38);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });
    window.addEventListener('resize', () => {
      if (this.disposed) return;
      const rw = window.innerWidth;
      const rh = window.innerHeight;
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rw, rh, false);
    });

    const tick = (now: number): void => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - this.lastMs) / 1000);
      this.lastMs = now;

      if (!this.dragging && this.viewMode === 'guitar') {
        this.autoRotateY = (this.autoRotateY + dt * 0.7) % (Math.PI * 2);
      }
      this.closeUpSlot.rotation.y = this.autoRotateY;

      this.heroPivot.rotation.y = THREE.MathUtils.lerp(this.heroPivot.rotation.y, this.orbitYaw, Math.min(1, dt * 10));
      this.heroChar?.update(dt, 0, false, 0, 0.25);

      const camZ = this.viewMode === 'guitar' ? 1.98 : 3.15;
      const camY = (this.viewMode === 'guitar' ? 1.42 : 1.38) + this.orbitPitch * 0.9;
      this.desiredCamPos.set(this.viewMode === 'guitar' ? 0 : 0.14, camY, camZ);
      this.desiredLook.set(0, this.viewMode === 'guitar' ? 1.32 : 0.98, 0);

      this.camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 7));
      this.currentLook.lerp(this.desiredLook, Math.min(1, dt * 7));
      this.camera.lookAt(this.currentLook);

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public attachStageAssets(assets: StageAssets, initialGuitar: GuitarId, style: CharacterAppearance): void {
    if (this.disposed) return;
    this.assets = assets;
    this.activeGuitarId = initialGuitar;
    this.appearance = { ...style };

    if (assets.envTexture && !this.envRt) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      this.envRt = pmrem.fromEquirectangular(assets.envTexture);
      pmrem.dispose();
      this.scene.environment = this.envRt.texture;
      this.scene.environmentIntensity = 0.72;
    }

    // Upgrade stage floor with streamed Wood PBR & Environment Reflections
    const floorMat = (this.stagePivot.children[0] as THREE.Mesh)?.material as THREE.MeshStandardMaterial | undefined;
    if (floorMat) {
      floorMat.map = assets.stageWoodPBR.map;
      floorMat.normalMap = assets.stageWoodPBR.normalMap;
      floorMat.roughnessMap = assets.stageWoodPBR.roughnessMap;
      floorMat.color.setHex(0xa8927d);
      floorMat.needsUpdate = true;
    }

    // Subtle background amp props framing the soloist
    const ab = new THREE.Box3().setFromObject(assets.ampCab);
    const sz = new THREE.Vector3();
    ab.getSize(sz);
    const ampScale = 0.72 / Math.max(sz.x, sz.y, sz.z, 0.01);
    for (const [ax, az, rot] of [
      [-1.75, -1.65, 0.35],
      [1.75, -1.65, -0.35],
    ] as const) {
      const amp = assets.ampCab.clone();
      amp.scale.setScalar(ampScale);
      const box = new THREE.Box3().setFromObject(amp);
      amp.position.set(ax, -box.min.y, az);
      amp.rotation.y = rot;
      this.stagePivot.add(amp);
    }

    this.heroChar = new GuitaristCharacter(assets, this.appearance);
    this.heroChar.root.position.set(0, 0, 0);
    this.heroPivot.add(this.heroChar.root);
    this.refreshVisibility();

    if (this.activeGuitarId !== assets.initialGuitar.id) {
      void this.showGuitar(this.activeGuitarId);
    } else {
      this.setCloseUpGuitar(assets.initialGuitar.root.clone());
    }
    if (this.appearance.charId !== assets.initialCharacter.id) {
      void this.showCharacter(this.appearance);
    }
  }

  private setCloseUpGuitar(meshGroup: THREE.Group): void {
    this.closeUpSlot.clear();
    meshGroup.scale.setScalar(1.3);
    this.closeUpSlot.add(meshGroup);
  }

  private refreshVisibility(): void {
    const isCloseUp = this.viewMode === 'guitar';
    if (this.heroChar) this.heroChar.setVisible(!isCloseUp);
    this.closeUpSlot.visible = isCloseUp;
  }

  public setViewMode(mode: 'look' | 'guitar'): void {
    this.viewMode = mode;
    this.refreshVisibility();
  }

  public setVenueMood(id: VenueId): void {
    if (id === 'club') {
      this.scene.background = new THREE.Color(0x0c0807);
      this.scene.fog = new THREE.FogExp2(0x0c0807, 0.068);
      this.spotL.color.setHex(0xff9b54);
      this.spotR.color.setHex(0xffbe7b);
      this.backWarmGlow.color.setHex(0xff8e47);
      this.backdropCurtainMat.color.setHex(0x3a201a);
    } else if (id === 'festival') {
      this.scene.background = new THREE.Color(0x070c16);
      this.scene.fog = new THREE.FogExp2(0x070c16, 0.042);
      this.spotL.color.setHex(0xfde68a);
      this.spotR.color.setHex(0x60a5fa);
      this.backWarmGlow.color.setHex(0x38bdf8);
      this.backdropCurtainMat.color.setHex(0x162032);
    } else {
      this.scene.background = new THREE.Color(0x07080b);
      this.scene.fog = new THREE.FogExp2(0x07080b, 0.055);
      this.spotL.color.setHex(0xffba73);
      this.spotR.color.setHex(0x9ec5ff);
      this.backWarmGlow.color.setHex(0xffb56b);
      this.backdropCurtainMat.color.setHex(0x262426);
    }
  }

  public async showGuitar(id: GuitarId): Promise<void> {
    this.activeGuitarId = id;
    if (!this.assets || this.disposed) return;
    const seq = ++this.guitarSwitchSeq;
    const guitarAsset = await this.assets.getGuitar(id);
    if (seq !== this.guitarSwitchSeq || this.disposed) return;
    this.heroChar?.setGuitar(guitarAsset);
    this.setCloseUpGuitar(guitarAsset.root.clone());
  }

  public async showCharacter(style: CharacterAppearance): Promise<void> {
    const prevId = this.appearance.charId;
    this.appearance = { ...style };
    if (!this.assets || !this.heroChar || this.disposed) return;
    if (prevId !== style.charId) {
      const seq = ++this.charSwitchSeq;
      const charAsset = await this.assets.getCharacter(style.charId);
      if (seq !== this.charSwitchSeq || this.disposed) return;
      this.heroChar.setCharacter(charAsset, style);
    } else {
      this.heroChar.setAppearance(style);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.envRt?.dispose();
    this.renderer.dispose();
  }
}

/**
 * Renders real-time rotating 3D GLB guitar previews into each bottom-dock card canvas
 * using a single shared offscreen WebGLRenderer with warm studio wrap lighting.
 */
class GuitarThumbSpinner {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private envRt: THREE.WebGLRenderTarget | null = null;
  private readonly slots: Array<{
    id: GuitarId;
    ctx: CanvasRenderingContext2D | null;
    pivot: THREE.Group;
    loaded: boolean;
    phase: number;
  }> = [];
  private rafId = 0;
  private lastDrawMs = 0;
  private disposed = false;

  constructor(canvases: HTMLCanvasElement[]) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(216, 104, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.45;

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.camera = new THREE.PerspectiveCamera(30, 216 / 104, 0.05, 10);
    this.camera.position.set(0, 0.015, 1.06);
    this.camera.lookAt(0, 0, 0);

    // 360-degree studio wrap lights so front, back, & dark mahogany finishes shine clearly
    const amb = new THREE.HemisphereLight(0xfff6eb, 0x383d4d, 1.7);
    const keyFront = new THREE.DirectionalLight(0xfff4e2, 2.5);
    keyFront.position.set(1.2, 2.0, 2.8);
    const keyBack = new THREE.DirectionalLight(0xffe0c4, 2.2);
    keyBack.position.set(-1.4, 1.6, -2.6);
    const rim = new THREE.DirectionalLight(0x9ec5ff, 1.65);
    rim.position.set(-2.4, 1.2, 1.4);
    const bot = new THREE.DirectionalLight(0xffbe7b, 1.05);
    bot.position.set(0.6, -1.6, 1.4);
    this.scene.add(amb, keyFront, keyBack, rim, bot);

    canvases.forEach((cv, idx) => {
      const id = cv.dataset.guitarThumb as GuitarId | undefined;
      if (!id) return;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.x = -0.45;
      pivot.rotation.z = 0.22;
      pivot.visible = false;
      this.scene.add(pivot);
      this.slots.push({
        id,
        ctx: cv.getContext('2d'),
        pivot,
        loaded: false,
        phase: 0.28 + idx * 0.16,
      });
    });

    const tick = (now: number): void => {
      if (this.disposed) return;
      if (now - this.lastDrawMs >= 33) {
        this.lastDrawMs = now;
        const t = now * 0.00085;
        for (const s of this.slots) {
          if (!s.loaded || !s.ctx) continue;
          s.pivot.visible = true;
          s.pivot.rotation.y = t + s.phase;
          s.pivot.rotation.x = -0.45 + Math.sin(t * 1.4 + s.phase) * 0.12;
          this.renderer.render(this.scene, this.camera);

          s.ctx.clearRect(0, 0, 216, 104);
          const glow = s.ctx.createRadialGradient(108, 52, 6, 108, 52, 92);
          glow.addColorStop(0, 'rgba(255, 240, 218, 0.18)');
          glow.addColorStop(1, 'rgba(255, 240, 218, 0)');
          s.ctx.fillStyle = glow;
          s.ctx.fillRect(0, 0, 216, 104);
          s.ctx.drawImage(this.renderer.domElement, 0, 0, 216, 104);
          s.pivot.visible = false;
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public attachAssets(assets: StageAssets): void {
    if (this.disposed) return;
    if (assets.envTexture && !this.envRt) {
      this.envRt = this.pmrem.fromEquirectangular(assets.envTexture);
      this.scene.environment = this.envRt.texture;
      this.scene.environmentIntensity = 0.85;
    }

    for (const s of this.slots) {
      void assets.getGuitar(s.id).then((g) => {
        if (this.disposed) return;
        s.pivot.clear();
        const model = g.root.clone();
        model.scale.setScalar(s.id === 'bass' ? 0.92 : 1.0);
        s.pivot.add(model);
        s.loaded = true;
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.envRt?.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}

async function bootstrap(): Promise<void> {
  const stageContainer = getEl<HTMLDivElement>('stage-canvas');
  const rhythmCanvas = getEl<HTMLCanvasElement>('rhythmCanvas');
  const reticleDot = getEl<HTMLDivElement>('reticleDot');
  const hudRoot = getEl<HTMLDivElement>('hudRoot');

  const launchScreen = getEl<HTMLDivElement>('launchScreen');
  const guitarPreviewCanvas = getEl<HTMLCanvasElement>('guitarPreviewCanvas');
  const btnPreviewGuitar = getEl<HTMLButtonElement>('btnPreviewGuitar');
  const btnPreviewLook = getEl<HTMLButtonElement>('btnPreviewLook');
  const launchReadyDot = getEl<HTMLSpanElement>('launchReadyDot');
  const launchStatus = getEl<HTMLSpanElement>('launchStatus');
  const launchPct = getEl<HTMLSpanElement>('launchPct');
  const launchProgressBar = getEl<HTMLDivElement>('launchProgressBar');
  const btnEnterStage = getEl<HTMLButtonElement>('btnEnterStage');

  let selectedGuitarId: GuitarId = 'strat';
  let selectedVenueId: VenueId = 'hall';
  const appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };

  const guitarPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-guitar]'));
  const venuePickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-venue]'));
  const charPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-char]'));
  const headwearButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-headwear]'));
  const btnToggleShades = getEl<HTMLButtonElement>('btnToggleShades');
  const hairColorRow = getEl<HTMLDivElement>('hairColorRow');
  const outfitColorRow = getEl<HTMLDivElement>('outfitColorRow');
  const thumbCanvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('[data-guitar-thumb]'));

  const preview = new LaunchDioramaPreview(guitarPreviewCanvas);
  const thumbSpinner = new GuitarThumbSpinner(thumbCanvases);

  const setPreviewTab = (mode: 'look' | 'guitar'): void => {
    btnPreviewLook.classList.toggle('active', mode === 'look');
    btnPreviewGuitar.classList.toggle('active', mode === 'guitar');
    preview.setViewMode(mode);
  };

  btnPreviewLook.addEventListener('click', () => setPreviewTab('look'));
  btnPreviewGuitar.addEventListener('click', () => setPreviewTab('guitar'));

  const selectLaunchGuitar = (id: GuitarId): void => {
    selectedGuitarId = id;
    for (const b of guitarPickButtons) {
      b.classList.toggle('active', b.dataset.guitar === id);
    }
    void preview.showGuitar(id);
  };

  for (const btn of guitarPickButtons) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.guitar as GuitarId | undefined;
      if (id) selectLaunchGuitar(id);
    });
  }

  let launchWheelMs = 0;
  launchScreen.addEventListener(
    'wheel',
    (e) => {
      if (launchScreen.classList.contains('hidden') || Math.abs(e.deltaY) < 4) return;
      const now = performance.now();
      if (now - launchWheelMs < 150) return;
      launchWheelMs = now;
      const idx = GUITAR_CATALOG.findIndex((g) => g.id === selectedGuitarId);
      const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + GUITAR_CATALOG.length) % GUITAR_CATALOG.length;
      selectLaunchGuitar(GUITAR_CATALOG[nextIdx].id);
    },
    { passive: true }
  );

  for (const btn of venuePickButtons) {
    btn.addEventListener('click', () => {
      const vid = btn.dataset.venue as VenueId | undefined;
      if (!vid) return;
      selectedVenueId = vid;
      for (const b of venuePickButtons) {
        b.classList.toggle('active', b.dataset.venue === vid);
      }
      preview.setVenueMood(vid);
    });
  }

  const refreshLookPreview = (): void => {
    void preview.showCharacter(appearance);
  };

  for (const btn of charPickButtons) {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.char as CharacterId | undefined;
      if (!cid) return;
      appearance.charId = cid;
      for (const b of charPickButtons) b.classList.toggle('active', b.dataset.char === cid);
      refreshLookPreview();
    });
  }

  for (const btn of headwearButtons) {
    btn.addEventListener('click', () => {
      const hw = btn.dataset.headwear as HeadwearId | undefined;
      if (!hw) return;
      appearance.headwear = hw;
      for (const b of headwearButtons) b.classList.toggle('active', b.dataset.headwear === hw);
      refreshLookPreview();
    });
  }

  btnToggleShades.addEventListener('click', () => {
    appearance.eyewear = appearance.eyewear === 'shades' ? 'none' : 'shades';
    btnToggleShades.classList.toggle('active', appearance.eyewear === 'shades');
    refreshLookPreview();
  });

  const buildSwatches = <T extends string>(
    container: HTMLElement,
    palette: readonly { id: T; label: string; hex: number }[],
    initial: T,
    onSelect: (id: T) => void
  ): void => {
    const dots: HTMLButtonElement[] = [];
    for (const c of palette) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = c.label;
      btn.className = `swatch-dot${c.id === initial ? ' active' : ''}`;
      btn.style.backgroundColor = `#${c.hex.toString(16).padStart(6, '0')}`;
      btn.addEventListener('click', () => {
        for (const d of dots) d.classList.remove('active');
        btn.classList.add('active');
        onSelect(c.id);
      });
      container.appendChild(btn);
      dots.push(btn);
    }
  };

  buildSwatches<HairColorId>(hairColorRow, HAIR_COLORS, appearance.hairColor, (id) => {
    appearance.hairColor = id;
    refreshLookPreview();
  });

  buildSwatches<OutfitColorId>(outfitColorRow, OUTFIT_COLORS, appearance.outfitColor, (id) => {
    appearance.outfitColor = id;
    refreshLookPreview();
  });

  // Stream core assets cleanly while showing live Design 3 stage canvas
  const assets: StageAssets = await loadPrimaryStageAssets(
    selectedGuitarId,
    selectedVenueId,
    appearance.charId,
    (pct, msg) => {
      launchProgressBar.style.width = `${pct}%`;
      launchPct.textContent = `%${pct}`;
      launchStatus.textContent = msg;
    }
  );

  preview.attachStageAssets(assets, selectedGuitarId, appearance);
  thumbSpinner.attachAssets(assets);
  launchReadyDot.classList.replace('bg-amber-400', 'bg-emerald-400');
  btnEnterStage.disabled = false;
  btnEnterStage.textContent = 'Enter Stage';

  const audioEngine = new AudioEngine();
  const bandAndCrowdAudio = new BandAndCrowdAudio(audioEngine);
  const highway = new RhythmHighway(rhythmCanvas);

  let controller: GameController;
  let hudHidden = false;
  let guitarSwitchSeq = 0;

  const switchActiveGuitar = async (id: GuitarId, applyTone = true): Promise<void> => {
    const seq = ++guitarSwitchSeq;
    selectedGuitarId = id;
    const item = GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0];
    controller.setGuitarId(id);
    if (applyTone) {
      controller.applyPreset(item.defaultPreset, false);
    }
    showToast(item.name);
    const guitarAsset = await assets.getGuitar(id);
    if (seq !== guitarSwitchSeq) return;
    stageScene.setGuitar(guitarAsset);
  };

  const cycleStageGuitar = (dir: 1 | -1): void => {
    if (!launchScreen.classList.contains('hidden')) return;
    const idx = GUITAR_CATALOG.findIndex((g) => g.id === selectedGuitarId);
    const nextIdx = (idx + dir + GUITAR_CATALOG.length) % GUITAR_CATALOG.length;
    void switchActiveGuitar(GUITAR_CATALOG[nextIdx].id, true);
  };

  const stageScene = new StageScene(stageContainer, assets, {
    onPadPreset: (preset) => controller.applyPreset(preset, true),
    onZoneChange: (nearCrowd) => controller.triggerZoneChange(nearCrowd),
    onPointerLockChange: (locked) => reticleDot.classList.toggle('hidden', !locked),
    onScrollGuitar: cycleStageGuitar,
  });

  const hudChord = getEl<HTMLDivElement>('hudChord');
  const hudRigSub = getEl<HTMLDivElement>('hudRigSub');
  const hudRhythmStats = getEl<HTMLDivElement>('hudRhythmStats');
  const hudRhythmScore = getEl<HTMLSpanElement>('hudRhythmScore');
  const hudRhythmCombo = getEl<HTMLSpanElement>('hudRhythmCombo');
  const btnHudMode = getEl<HTMLButtonElement>('btnHudMode');
  const btnHudView = getEl<HTMLButtonElement>('btnHudView');
  const btnHudMenu = getEl<HTMLButtonElement>('btnHudMenu');

  const freeplayHint = getEl<HTMLDivElement>('freeplayHint');
  const rhythmPanel = getEl<HTMLDivElement>('rhythmPanel');
  const rigDrawer = getEl<HTMLDivElement>('rigDrawer');
  const btnCloseDrawer = getEl<HTMLButtonElement>('btnCloseDrawer');

  const btnModeFreeplay = getEl<HTMLButtonElement>('btnModeFreeplay');
  const btnModeRhythm = getEl<HTMLButtonElement>('btnModeRhythm');
  const btnMoveScheme = getEl<HTMLButtonElement>('btnMoveScheme');
  const moveSchemeText = getEl<HTMLSpanElement>('moveSchemeText');
  const btnPalmMute = getEl<HTMLButtonElement>('btnPalmMute');
  const btnBackingBand = getEl<HTMLButtonElement>('btnBackingBand');
  const btnChordBank = getEl<HTMLButtonElement>('btnChordBank');

  const songSelect = getEl<HTMLSelectElement>('songSelect');
  const btnStartSong = getEl<HTMLButtonElement>('btnStartSong');
  const btnStopSong = getEl<HTMLButtonElement>('btnStopSong');
  const songProgressBar = getEl<HTMLDivElement>('songProgressBar');

  const toastContainer = getEl<HTMLDivElement>('toastContainer');
  const recapModal = getEl<HTMLDivElement>('recapModal');
  const recapSongTitle = getEl<HTMLHeadingElement>('recapSongTitle');
  const recapStars = getEl<HTMLDivElement>('recapStars');
  const recapScore = getEl<HTMLElement>('recapScore');
  const recapCombo = getEl<HTMLElement>('recapCombo');
  const recapAccuracy = getEl<HTMLElement>('recapAccuracy');
  const recapHype = getEl<HTMLElement>('recapHype');
  const btnRecapRetry = getEl<HTMLButtonElement>('btnRecapRetry');
  const btnRecapFreeplay = getEl<HTMLButtonElement>('btnRecapFreeplay');

  const stageGuitarBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-stage-guitar]'));
  const stageVenueBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-stage-venue]'));
  const presetBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-preset]'));
  const camBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cam]'));
  const laneButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-lane]'));

  const showToast = (msg: string): void => {
    toastContainer.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'text-xs text-zinc-200/90 text-shadow-clean transition-opacity duration-300';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 300);
    }, 1500);
  };

  const switchActiveVenue = async (id: VenueId, notify = true): Promise<void> => {
    selectedVenueId = id;
    const item = VENUE_CATALOG.find((v) => v.id === id) ?? VENUE_CATALOG[0];
    const envTex = await assets.getVenueEnv(id);
    stageScene.setVenue(id, envTex);
    controller.setVenueId(id);
    if (notify) showToast(item.name);
  };

  const renderHud = (snap: HudSnapshot): void => {
    const gEntry = GUITAR_CATALOG.find((g) => g.id === snap.guitarId) ?? GUITAR_CATALOG[0];
    const vEntry = VENUE_CATALOG.find((v) => v.id === snap.venueId) ?? VENUE_CATALOG[0];
    hudChord.textContent = snap.lastReadout;
    hudRigSub.textContent = `${gEntry.name} · ${AMP_PRESETS[snap.preset].label} · ${vEntry.name}`;

    btnHudMode.textContent = snap.mode === 'freeplay' ? 'Freeplay' : 'Rhythm';
    btnHudView.textContent = ['TPS', 'POV', 'Front', 'Arena'][stageScene.getCameraMode()] ?? 'TPS';

    hudRhythmStats.classList.toggle('hidden', snap.mode !== 'rhythm');
    hudRhythmScore.textContent = snap.score.toLocaleString('en-US');
    hudRhythmCombo.textContent = `${snap.combo}x`;

    freeplayHint.classList.toggle('hidden', snap.mode !== 'freeplay');
    freeplayHint.textContent =
      snap.moveScheme === 'wasd'
        ? 'WASD Move · Mouse Look · Y–P / J–N Chord · 1–6 String · Space Strum · Scroll Guitar · V Camera · Esc Settings'
        : 'Arrow Keys Move · Q–G Chord · 1–6 String · Space Strum · Scroll Guitar · V Camera · Esc Settings';
    rhythmPanel.classList.toggle('hidden', snap.mode !== 'rhythm');

    btnModeFreeplay.classList.toggle('active', snap.mode === 'freeplay');
    btnModeRhythm.classList.toggle('active', snap.mode === 'rhythm');
    moveSchemeText.textContent = snap.moveScheme === 'arrows' ? 'Arrow Keys' : 'WASD';

    for (const btn of stageGuitarBtns) {
      btn.classList.toggle('active', btn.dataset.stageGuitar === snap.guitarId);
    }
    for (const btn of stageVenueBtns) {
      btn.classList.toggle('active', btn.dataset.stageVenue === snap.venueId);
    }
    for (const btn of presetBtns) {
      btn.classList.toggle('active', btn.dataset.preset === snap.preset);
    }
    const camMode = String(stageScene.getCameraMode());
    for (const btn of camBtns) {
      btn.classList.toggle('active', btn.dataset.cam === camMode);
    }

    btnPalmMute.classList.toggle('active', snap.palmMute);
    btnBackingBand.classList.toggle('active', snap.backingBandOn);
    btnChordBank.classList.toggle('active', snap.chordBank === 'power');
    btnChordBank.textContent = snap.chordBank === 'open' ? 'Open Chords [Z]' : 'Power Chords [Z]';

    songProgressBar.style.width = `${snap.songProgressPct}%`;
    btnStartSong.textContent = snap.rhythmPlaying ? 'Restart' : 'Play';

    const laneKeys = snap.moveScheme === 'arrows' ? ['A', 'S', 'D', 'F'] : ['J', 'K', 'L', 'U'];
    laneButtons.forEach((btn, idx) => {
      const span = btn.querySelector('.lane-key');
      if (span) span.textContent = laneKeys[idx];
    });
  };

  const toggleDrawer = (): void => {
    const opening = rigDrawer.classList.contains('hidden');
    rigDrawer.classList.toggle('hidden', !opening);
    if (opening) document.exitPointerLock?.();
  };

  const showSongRecap = (stats: SongFinishStats): void => {
    document.exitPointerLock?.();
    recapSongTitle.textContent = stats.songTitle;
    recapStars.textContent = '★'.repeat(stats.stars) + '☆'.repeat(5 - stats.stars);
    recapScore.textContent = stats.score.toLocaleString('en-US');
    recapCombo.textContent = `${stats.maxCombo}x`;
    recapAccuracy.textContent = `%${stats.accuracyPct}`;
    recapHype.textContent = `%${stats.hypePct}`;
    recapModal.classList.remove('hidden');
  };

  controller = new GameController(audioEngine, bandAndCrowdAudio, stageScene, highway, {
    onHudUpdate: renderHud,
    onSongFinished: showSongRecap,
    onToast: showToast,
    onCycleGuitar: cycleStageGuitar,
    onToggleMinimalHud: () => {
      hudHidden = !hudHidden;
      hudRoot.style.opacity = hudHidden ? '0' : '1';
      hudRoot.style.pointerEvents = hudHidden ? 'none' : '';
    },
    onToggleRigDrawer: toggleDrawer,
  });

  for (const song of controller.songs) {
    const opt = document.createElement('option');
    opt.value = song.id;
    opt.textContent = `${song.title} (${song.bpm} BPM)`;
    songSelect.appendChild(opt);
  }

  const enterStage = async (): Promise<void> => {
    btnEnterStage.disabled = true;
    btnEnterStage.textContent = 'Entering Stage...';
    thumbSpinner.dispose();
    preview.dispose();
    audioEngine.init();
    launchScreen.classList.add('hidden');
    hudRoot.classList.remove('hidden');
    window.focus?.();

    if (appearance.charId !== assets.initialCharacter.id) {
      const charAsset = await assets.getCharacter(appearance.charId);
      stageScene.setCharacter(charAsset, appearance);
    } else {
      stageScene.setAppearance(appearance);
    }

    if (selectedGuitarId !== assets.initialGuitar.id) {
      await switchActiveGuitar(selectedGuitarId, true);
    } else {
      const item = GUITAR_CATALOG.find((g) => g.id === selectedGuitarId) ?? GUITAR_CATALOG[0];
      controller.setGuitarId(selectedGuitarId);
      controller.applyPreset(item.defaultPreset, false);
    }

    if (selectedVenueId !== assets.initialVenueId) {
      await switchActiveVenue(selectedVenueId, false);
    } else {
      controller.setVenueId(selectedVenueId);
    }

    stageScene.precompileShaders();
    stageScene.start();
    controller.start();

    setTimeout(() => {
      void loadSecondaryStageAssets(assets).then((sec) => {
        stageScene.attachSecondaryAssets(sec);
      });
    }, 450);
  };

  btnEnterStage.addEventListener('click', () => {
    void enterStage();
  });

  btnHudMode.addEventListener('click', () =>
    controller.setMode(btnHudMode.textContent === 'Freeplay' ? 'rhythm' : 'freeplay')
  );
  btnHudView.addEventListener('click', () => controller.cycleCamera());
  btnHudMenu.addEventListener('click', toggleDrawer);
  btnCloseDrawer.addEventListener('click', () => rigDrawer.classList.add('hidden'));

  for (const btn of stageGuitarBtns) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.stageGuitar as GuitarId | undefined;
      if (id) void switchActiveGuitar(id, true);
    });
  }
  for (const btn of stageVenueBtns) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.stageVenue as VenueId | undefined;
      if (id) void switchActiveVenue(id, true);
    });
  }
  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset as PresetKey | undefined;
      if (p) controller.applyPreset(p, true);
    });
  }
  for (const btn of camBtns) {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.cam) as 0 | 1 | 2 | 3;
      controller.setCameraMode(m);
    });
  }

  btnModeFreeplay.addEventListener('click', () => controller.setMode('freeplay'));
  btnModeRhythm.addEventListener('click', () => controller.setMode('rhythm'));
  btnMoveScheme.addEventListener('click', () => controller.toggleMoveScheme());
  btnPalmMute.addEventListener('click', () => controller.togglePalmMute());
  btnBackingBand.addEventListener('click', () => controller.toggleBackingBand());
  btnChordBank.addEventListener('click', () => controller.toggleChordBank());

  for (const btn of laneButtons) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      controller.hitRhythmLane(Number(btn.dataset.lane) as LaneIndex);
    });
  }

  songSelect.addEventListener('change', () => {
    controller.selectSong(songSelect.value);
    songSelect.blur();
  });
  btnStartSong.addEventListener('click', () => {
    recapModal.classList.add('hidden');
    controller.startOrRestartSong();
  });
  btnStopSong.addEventListener('click', () => controller.stopSong());

  btnRecapRetry.addEventListener('click', () => {
    recapModal.classList.add('hidden');
    controller.startOrRestartSong();
  });
  btnRecapFreeplay.addEventListener('click', () => {
    recapModal.classList.add('hidden');
    controller.setMode('freeplay');
  });

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest('button');
    if (btn) btn.blur();
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => void bootstrap());
} else {
  void bootstrap();
}
