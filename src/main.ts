import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AudioEngine } from './audio/AudioEngine';
import { BandAndCrowdAudio } from './audio/BandAndCrowdAudio';
import { AMP_PRESETS, type PresetKey } from './audio/AmpPresets';
import {
  CHARACTER_CATALOG,
  GUITAR_CATALOG,
  VENUE_CATALOG,
  loadPrimaryStageAssets,
  loadSecondaryStageAssets,
  normalizeGuitar,
  type GuitarId,
  type StageAssets,
  type VenueId,
} from './game/AssetLoader';
import {
  DEFAULT_APPEARANCE,
  HAIR_COLORS,
  OUTFIT_COLORS,
  applyCharacterAppearance,
  type CharacterAppearance,
  type CharacterId,
  type HairColorId,
  type HeadwearId,
  type OutfitColorId,
} from './game/CharacterCustomizer';
import { GameController, type HudSnapshot, type SongFinishStats } from './game/GameController';
import type { LaneIndex } from './game/Songs';
import { StageScene } from './game/StageScene';
import { RhythmHighway } from './ui/RhythmHighway';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

/**
 * Interactive 3D Launch Preview supporting both close-up Guitar inspection and
 * live Character customization (look, hair, outfit, headwear, shades).
 */
class LaunchPreviewStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pivot = new THREE.Group();
  private readonly loader = new GLTFLoader();
  private readonly guitarCache = new Map<GuitarId, THREE.Group>();
  private readonly charRawCache = new Map<CharacterId, THREE.Group>();

  private viewMode: 'guitar' | 'look' = 'guitar';
  private activeGuitarId: GuitarId = 'strat';
  private appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };
  private charPreviewModel: THREE.Group | null = null;
  private spinYaw = 0.25;
  private dragging = false;
  private lastX = 0;
  private rafId = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    const w = canvas.clientWidth || 720;
    const h = canvas.clientHeight || 220;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 20);
    this.camera.position.set(0, 0.04, 2.25);

    const key = new THREE.DirectionalLight(0xfff0db, 2.4);
    key.position.set(2.2, 2.8, 4.5);
    const fill = new THREE.DirectionalLight(0xfef3c7, 1.0);
    fill.position.set(-2.5, -1.0, 3.0);
    const rim = new THREE.DirectionalLight(0xdbeafe, 0.85);
    rim.position.set(-3, 2, -2);
    this.scene.add(key, fill, rim, new THREE.AmbientLight(0xffffff, 0.72), this.pivot);

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.disposed) return;
      this.spinYaw += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });

    let elapsed = 0;
    const tick = (): void => {
      if (this.disposed) return;
      elapsed += 0.016;
      if (!this.dragging) {
        this.spinYaw =
          this.viewMode === 'guitar'
            ? -0.18 + Math.sin(elapsed * 0.7) * 0.42
            : Math.sin(elapsed * 0.55) * 0.45;
      }
      this.pivot.rotation.y = this.spinYaw;
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public setViewMode(mode: 'guitar' | 'look'): void {
    this.viewMode = mode;
    if (mode === 'guitar') {
      this.camera.fov = 34;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(0, 0.04, 2.25);
      this.camera.lookAt(0, 0, 0);
      void this.showGuitar(this.activeGuitarId);
    } else {
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(0, 0.12, 2.75);
      this.camera.lookAt(0, 0.05, 0);
      void this.showCharacter(this.appearance);
    }
  }

  public async showGuitar(id: GuitarId): Promise<void> {
    this.activeGuitarId = id;
    if (this.viewMode !== 'guitar') return;

    let model = this.guitarCache.get(id);
    if (!model) {
      const entry = GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0];
      const url = `${import.meta.env.BASE_URL}models/${entry.modelFile}`;
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) =>
        this.loader.load(url, resolve, undefined, reject)
      );
      if (this.disposed || this.viewMode !== 'guitar') return;

      const normalized = normalizeGuitar(id, gltf.scene, 1.35);
      const grp = new THREE.Group();
      grp.add(normalized.root);
      grp.rotation.z = 0.24;
      model = grp;
      this.guitarCache.set(id, model);
    }

    if (this.viewMode !== 'guitar') return;
    this.pivot.clear();
    this.pivot.add(model);
  }

  public async showCharacter(style: CharacterAppearance): Promise<void> {
    const prevCharId = this.appearance.charId;
    this.appearance = { ...style };
    if (this.viewMode !== 'look') return;

    let baseTemplate = this.charRawCache.get(style.charId);
    if (!baseTemplate) {
      const entry = CHARACTER_CATALOG.find((c) => c.id === style.charId) ?? CHARACTER_CATALOG[0];
      const url = `${import.meta.env.BASE_URL}models/${entry.modelFile}`;
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) =>
        this.loader.load(url, resolve, undefined, reject)
      );
      if (this.disposed || this.viewMode !== 'look') return;
      baseTemplate = gltf.scene;
      this.charRawCache.set(style.charId, baseTemplate);
    }

    if (!this.charPreviewModel || prevCharId !== style.charId) {
      const cloned = SkeletonUtils.clone(baseTemplate) as THREE.Group;
      cloned.position.set(0, -0.84, 0);
      this.charPreviewModel = cloned;
    }

    applyCharacterAppearance(this.charPreviewModel, style);

    if (this.viewMode !== 'look') return;
    this.pivot.clear();
    this.pivot.add(this.charPreviewModel);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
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

  const preview = new LaunchPreviewStage(guitarPreviewCanvas);
  void preview.showGuitar(selectedGuitarId);

  const setPreviewTab = (mode: 'guitar' | 'look'): void => {
    btnPreviewGuitar.classList.toggle('active', mode === 'guitar');
    btnPreviewLook.classList.toggle('active', mode === 'look');
    preview.setViewMode(mode);
  };

  btnPreviewGuitar.addEventListener('click', () => setPreviewTab('guitar'));
  btnPreviewLook.addEventListener('click', () => setPreviewTab('look'));

  const selectLaunchGuitar = (id: GuitarId): void => {
    selectedGuitarId = id;
    for (const b of guitarPickButtons) {
      b.classList.toggle('active', b.dataset.guitar === id);
    }
    setPreviewTab('guitar');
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
    });
  }

  // Character customizer bindings
  const refreshLookPreview = (): void => {
    setPreviewTab('look');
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

  // Build color swatch dots for Hair & Outfit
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

  // Load critical Tier-1 stage assets smoothly while user picks gear/look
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
    preview.dispose();
    audioEngine.init();
    launchScreen.classList.add('hidden');
    hudRoot.classList.remove('hidden');
    window.focus?.();

    // Apply selected character look & outfit immediately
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

    // Precompile WebGL shaders up-front to eliminate first-frame stutter
    stageScene.precompileShaders();
    stageScene.start();
    controller.start();

    // Wait slightly so first interactive walk frames run smoothly before streaming band & staggered crowd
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
  btnHudView.addEventListener('click', () => controller.togglePovTps());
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
