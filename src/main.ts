import './style.css';
import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { BandAndCrowdAudio } from './audio/BandAndCrowdAudio';
import { AMP_PRESETS, type PresetKey } from './audio/AmpPresets';
import {
  GUITAR_CATALOG,
  VENUE_CATALOG,
  loadCompleteStageBundle,
  type GuitarId,
  type NormalizedGuitarAsset,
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
import { GameController, type HudSnapshot, type SongFinishStats } from './game/GameController';
import type { LaneIndex } from './game/Songs';
import { StageScene } from './game/StageScene';
import { RhythmHighway } from './ui/RhythmHighway';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * Lightweight Dedicated 3D Red Stratocaster Spinner shown exclusively during the
 * 0% -> 100% pre-game boot screen, cleanly disposed before gameplay begins.
 */
class StratBootSpinner {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pivot = new THREE.Group();
  private rafId = 0;
  private disposed = false;
  private lastMs = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    const w = canvas.clientWidth || 460;
    const h = canvas.clientHeight || 260;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    this.camera = new THREE.PerspectiveCamera(30, w / h, 0.05, 10);
    this.camera.position.set(0, 0.02, 1.32);
    this.camera.lookAt(0, 0, 0);

    const amb = new THREE.HemisphereLight(0xfff6eb, 0x262936, 1.65);
    const keyFront = new THREE.DirectionalLight(0xfff4e2, 2.7);
    keyFront.position.set(1.4, 2.2, 2.8);
    const keyBack = new THREE.DirectionalLight(0xffe0c4, 2.1);
    keyBack.position.set(-1.5, 1.6, -2.5);
    const rim = new THREE.DirectionalLight(0x9ec5ff, 1.6);
    rim.position.set(-2.4, 1.2, 1.4);
    this.scene.add(amb, keyFront, keyBack, rim);

    this.pivot.rotation.order = 'YXZ';
    this.pivot.rotation.x = -0.32;
    this.pivot.rotation.z = 0.24;
    this.scene.add(this.pivot);

    const tick = (now: number): void => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - this.lastMs) / 1000);
      this.lastMs = now;
      this.pivot.rotation.y = (this.pivot.rotation.y + dt * 1.35) % (Math.PI * 2);
      this.pivot.rotation.x = -0.32 + Math.sin(now * 0.0016) * 0.08;
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public setStrat(strat: NormalizedGuitarAsset): void {
    if (this.disposed) return;
    this.pivot.clear();
    const model = strat.root.clone();
    model.scale.setScalar(1.06);
    this.pivot.add(model);
  }

  public stopLoop(): void {
    cancelAnimationFrame(this.rafId);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
    try {
      this.renderer.forceContextLoss();
    } catch {
      // Ignore if context already released
    }
  }
}

async function bootstrap(): Promise<void> {
  const stageContainer = getEl<HTMLDivElement>('stage-canvas');
  const rhythmCanvas = getEl<HTMLCanvasElement>('rhythmCanvas');
  const reticleDot = getEl<HTMLDivElement>('reticleDot');
  const hudRoot = getEl<HTMLDivElement>('hudRoot');

  const bootLoaderScreen = getEl<HTMLDivElement>('bootLoaderScreen');
  const stratLoaderCanvas = getEl<HTMLCanvasElement>('stratLoaderCanvas');
  const bootLoaderPct = getEl<HTMLSpanElement>('bootLoaderPct');
  const bootLoaderStatus = getEl<HTMLSpanElement>('bootLoaderStatus');
  const bootLoaderBar = getEl<HTMLDivElement>('bootLoaderBar');

  const launchScreen = getEl<HTMLDivElement>('launchScreen');
  const btnPreviewGuitar = getEl<HTMLButtonElement>('btnPreviewGuitar');
  const btnPreviewLook = getEl<HTMLButtonElement>('btnPreviewLook');
  const btnEnterStage = getEl<HTMLButtonElement>('btnEnterStage');

  let selectedGuitarId: GuitarId = 'strat';
  let selectedVenueId: VenueId = 'hall';
  const appearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };

  const setBootProgress = (pct: number, status: string): void => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    bootLoaderPct.textContent = `Loading ${clamped}%`;
    bootLoaderStatus.textContent = status;
    bootLoaderBar.style.width = `${clamped}%`;
  };

  // 1. Run dedicated 0% -> 100% pre-game loader with spinning 3D Red Stratocaster
  const stratSpinner = new StratBootSpinner(stratLoaderCanvas);

  const assets: StageAssets = await loadCompleteStageBundle(
    selectedGuitarId,
    selectedVenueId,
    appearance.charId,
    (strat) => stratSpinner.setStrat(strat),
    (pct, status) => setBootProgress(pct, status)
  );

  setBootProgress(91, 'Initializing 3D concert stage...');
  await nextFrame();

  const audioEngine = new AudioEngine();
  const bandAndCrowdAudio = new BandAndCrowdAudio(audioEngine);
  const highway = new RhythmHighway(rhythmCanvas);

  let controller!: GameController;
  let hudHidden = false;

  const guitarPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-guitar]'));
  const venuePickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-venue]'));
  const charPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-char]'));
  const headwearButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-headwear]'));
  const btnToggleShades = getEl<HTMLButtonElement>('btnToggleShades');
  const hairColorRow = getEl<HTMLDivElement>('hairColorRow');
  const outfitColorRow = getEl<HTMLDivElement>('outfitColorRow');
  const thumbElements = Array.from(document.querySelectorAll<HTMLElement>('[data-guitar-thumb]'));

  const toastContainer = getEl<HTMLDivElement>('toastContainer');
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

  const switchActiveGuitar = (id: GuitarId, applyTone = true, notify = true): void => {
    selectedGuitarId = id;
    const item = GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0];
    for (const b of guitarPickButtons) {
      b.classList.toggle('active', b.dataset.guitar === id);
    }
    stageScene.setGuitar(assets.getGuitarSync(id));
    if (controller) {
      controller.setGuitarId(id);
      if (applyTone) {
        controller.applyPreset(item.defaultPreset, false);
      }
    }
    if (notify && launchScreen.classList.contains('hidden')) {
      showToast(item.name);
    }
  };

  const cycleStageGuitar = (dir: 1 | -1): void => {
    if (!launchScreen.classList.contains('hidden')) return;
    const idx = GUITAR_CATALOG.findIndex((g) => g.id === selectedGuitarId);
    const nextIdx = (idx + dir + GUITAR_CATALOG.length) % GUITAR_CATALOG.length;
    switchActiveGuitar(GUITAR_CATALOG[nextIdx].id, true, true);
  };

  const stageScene = new StageScene(stageContainer, assets, {
    onPadPreset: (preset) => controller?.applyPreset(preset, true),
    onZoneChange: (nearCrowd) => controller?.triggerZoneChange(nearCrowd),
    onPointerLockChange: (locked) => reticleDot.classList.toggle('hidden', !locked),
    onScrollGuitar: cycleStageGuitar,
  });
  stageScene.bindThumbElements(thumbElements);

  setBootProgress(96, 'Compiling GPU shaders & textures...');
  await nextFrame();

  stageScene.warmupFullPipeline();

  setBootProgress(100, 'Ready to shred');
  await nextFrame();

  // Start the single unified stage renderer & reveal customization overlay cleanly
  stageScene.start();
  launchScreen.classList.remove('hidden');

  stratSpinner.stopLoop();
  bootLoaderScreen.style.opacity = '0';
  bootLoaderScreen.style.pointerEvents = 'none';
  setTimeout(() => {
    stratSpinner.dispose();
    bootLoaderScreen.remove();
  }, 320);

  // Wire Launch Customization Controls (0ms synchronous updates on the single preloaded StageScene)
  const setPreviewTab = (mode: 'look' | 'guitar'): void => {
    btnPreviewLook.classList.toggle('active', mode === 'look');
    btnPreviewGuitar.classList.toggle('active', mode === 'guitar');
    stageScene.setPreviewMode(mode);
  };

  btnPreviewLook.addEventListener('click', () => setPreviewTab('look'));
  btnPreviewGuitar.addEventListener('click', () => setPreviewTab('guitar'));

  for (const btn of guitarPickButtons) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.guitar as GuitarId | undefined;
      if (id) switchActiveGuitar(id, true, false);
    });
  }

  let launchWheelMs = 0;
  window.addEventListener(
    'wheel',
    (e) => {
      if (launchScreen.classList.contains('hidden') || Math.abs(e.deltaY) < 4) return;
      const now = performance.now();
      if (now - launchWheelMs < 150) return;
      launchWheelMs = now;
      const idx = GUITAR_CATALOG.findIndex((g) => g.id === selectedGuitarId);
      const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + GUITAR_CATALOG.length) % GUITAR_CATALOG.length;
      switchActiveGuitar(GUITAR_CATALOG[nextIdx].id, true, false);
    },
    { passive: true }
  );

  const switchActiveVenue = (id: VenueId, notify = true): void => {
    selectedVenueId = id;
    for (const b of venuePickButtons) {
      b.classList.toggle('active', b.dataset.venue === id);
    }
    const item = VENUE_CATALOG.find((v) => v.id === id) ?? VENUE_CATALOG[0];
    stageScene.setVenue(id, assets.getVenueEnvSync(id));
    controller?.setVenueId(id);
    if (notify && launchScreen.classList.contains('hidden')) {
      showToast(item.name);
    }
  };

  for (const btn of venuePickButtons) {
    btn.addEventListener('click', () => {
      const vid = btn.dataset.venue as VenueId | undefined;
      if (vid) switchActiveVenue(vid, false);
    });
  }

  let activeCharId: CharacterId = appearance.charId;
  const refreshLookPreview = (): void => {
    if (appearance.charId !== activeCharId) {
      activeCharId = appearance.charId;
      stageScene.setCharacter(assets.getCharacterSync(appearance.charId), appearance);
    } else {
      stageScene.setAppearance(appearance);
    }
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

  // In-Game HUD & Controller Wiring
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

  // Zero-lag transition into live TPS gameplay — 100% of assets & shaders are already resident
  btnEnterStage.addEventListener('click', () => {
    launchScreen.classList.add('hidden');
    hudRoot.classList.remove('hidden');
    stageContainer.classList.remove('cursor-grab', 'active:cursor-grabbing');
    stageContainer.classList.add('cursor-crosshair');

    const item = GUITAR_CATALOG.find((g) => g.id === selectedGuitarId) ?? GUITAR_CATALOG[0];
    controller.setGuitarId(selectedGuitarId);
    controller.setVenueId(selectedVenueId);
    controller.applyPreset(item.defaultPreset, false);

    stageScene.setPreviewMode('off');
    audioEngine.init();
    audioEngine.prewarmCommonNotes();
    controller.start();
    window.focus?.();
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
      if (id) switchActiveGuitar(id, true, true);
    });
  }
  for (const btn of stageVenueBtns) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.stageVenue as VenueId | undefined;
      if (id) switchActiveVenue(id, true);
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
