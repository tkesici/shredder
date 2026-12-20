import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { AudioEngine } from './audio/AudioEngine';
import { BandAndCrowdAudio } from './audio/BandAndCrowdAudio';
import { AMP_PRESETS, type PresetKey } from './audio/AmpPresets';
import {
  GUITAR_CATALOG,
  VENUE_CATALOG,
  loadPrimaryStageAssets,
  loadSecondaryStageAssets,
  normalizeGuitar,
  type GuitarId,
  type VenueId,
} from './game/AssetLoader';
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
 * Lightweight spinning 3D Guitar Preview embedded inside the Launch/Loading Screen
 * so users inspect & pick their guitar immediately at t=0 before entering the concert stage.
 */
class LaunchGuitarPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pivot = new THREE.Group();
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<GuitarId, THREE.Group>();
  private spinYaw = 0.25;
  private dragging = false;
  private lastX = 0;
  private rafId = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    const w = canvas.clientWidth || 680;
    const h = canvas.clientHeight || 260;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 20);
    this.camera.position.set(0, 0.04, 2.25);

    const key = new THREE.DirectionalLight(0xfff0db, 2.6);
    key.position.set(2.2, 2.8, 4.5);
    const fill = new THREE.DirectionalLight(0xfef3c7, 1.1);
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
        this.spinYaw = -0.18 + Math.sin(elapsed * 0.7) * 0.42;
      }
      this.pivot.rotation.y = this.spinYaw;
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public async showGuitar(id: GuitarId): Promise<void> {
    let model = this.cache.get(id);
    if (!model) {
      const entry = GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0];
      const url = `${import.meta.env.BASE_URL}models/${entry.modelFile}`;
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) =>
        this.loader.load(url, resolve, undefined, reject)
      );
      if (this.disposed) return;

      const normalized = normalizeGuitar(id, gltf.scene, 1.35);
      const grp = new THREE.Group();
      grp.add(normalized.root);
      grp.rotation.z = 0.24;
      model = grp;
      this.cache.set(id, model);
    }

    this.pivot.clear();
    this.pivot.add(model);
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
  const launchStatus = getEl<HTMLSpanElement>('launchStatus');
  const launchPct = getEl<HTMLSpanElement>('launchPct');
  const launchProgressBar = getEl<HTMLDivElement>('launchProgressBar');
  const btnEnterStage = getEl<HTMLButtonElement>('btnEnterStage');

  let selectedGuitarId: GuitarId = 'strat';
  let selectedVenueId: VenueId = 'hall';
  const guitarPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-guitar]'));
  const venuePickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-venue]'));
  const preview = new LaunchGuitarPreview(guitarPreviewCanvas);
  void preview.showGuitar(selectedGuitarId);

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
    });
  }

  // Load critical Tier-1 stage assets fast while user picks guitar & venue
  const assets = await loadPrimaryStageAssets(selectedGuitarId, selectedVenueId, (pct, msg) => {
    launchProgressBar.style.width = `${pct}%`;
    launchPct.textContent = `%${pct}`;
    launchStatus.textContent = msg;
  });

  btnEnterStage.disabled = false;
  btnEnterStage.textContent = 'Sahneye Çık';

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

    btnHudMode.textContent = snap.mode === 'freeplay' ? 'Serbest' : 'Ritim';
    btnHudView.textContent = ['TPS', 'POV', 'Sahne', 'Salon'][stageScene.getCameraMode()] ?? 'TPS';

    hudRhythmStats.classList.toggle('hidden', snap.mode !== 'rhythm');
    hudRhythmScore.textContent = snap.score.toLocaleString('tr-TR');
    hudRhythmCombo.textContent = `${snap.combo}x`;

    freeplayHint.classList.toggle('hidden', snap.mode !== 'freeplay');
    freeplayHint.textContent =
      snap.moveScheme === 'wasd'
        ? 'WASD Yürü · Fare Bak · Y–P / J–N Akor · 1–6 Tel · Space Vuruş · Scroll Gitar · V Kamera · Esc Ayarlar'
        : 'Ok Tuşları Yürü · Q–G Akor · 1–6 Tel · Space Vuruş · Scroll Gitar · V Kamera · Esc Ayarlar';
    rhythmPanel.classList.toggle('hidden', snap.mode !== 'rhythm');

    btnModeFreeplay.classList.toggle('active', snap.mode === 'freeplay');
    btnModeRhythm.classList.toggle('active', snap.mode === 'rhythm');
    moveSchemeText.textContent = snap.moveScheme === 'arrows' ? 'Ok Tuşları' : 'WASD';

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
    btnChordBank.textContent = snap.chordBank === 'open' ? 'Açık Akor [Z]' : 'Power [Z]';

    songProgressBar.style.width = `${snap.songProgressPct}%`;
    btnStartSong.textContent = snap.rhythmPlaying ? 'Yeniden' : 'Başlat';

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
    recapScore.textContent = stats.score.toLocaleString('tr-TR');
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
    preview.dispose();
    audioEngine.init();
    launchScreen.classList.add('hidden');
    hudRoot.classList.remove('hidden');

    // Sync final chosen guitar & venue if user changed picker while loading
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

    stageScene.start();
    controller.start();

    // Stream bandmates & realistic crowd smoothly without stalling startup
    void loadSecondaryStageAssets(assets).then((sec) => {
      stageScene.attachSecondaryAssets(sec);
    });
  };

  btnEnterStage.addEventListener('click', () => {
    void enterStage();
  });

  btnHudMode.addEventListener('click', () =>
    controller.setMode(btnHudMode.textContent === 'Serbest' ? 'rhythm' : 'freeplay')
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
