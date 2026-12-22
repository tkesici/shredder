import './style.css';
import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { BandAndCrowdAudio } from './audio/BandAndCrowdAudio';
import { ConcertRenderer } from './engine/ConcertRenderer';
import {
  AssetLoadError,
  CHARACTER_CATALOG,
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
import { GameController } from './game/GameController';
import { StageScene } from './game/StageScene';
import { reportBootFailure } from './ui/fatalError';
import { GameHud } from './ui/GameHud';
import { RhythmHighway } from './ui/RhythmHighway';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * The spinning red Stratocaster of the boot screen, drawn by the game's own renderer into the
 * stage canvas behind the (temporarily see-through) boot overlay. Sharing the renderer means a
 * single WebGL context for the whole session, and the guitar's buffers and textures are already
 * on the GPU when the stage needs them.
 */
class BootSpinner {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 10);
  private readonly pivot = new THREE.Group();
  private readonly backdrop = new THREE.Color();
  private readonly slot = new THREE.Vector4();
  private finished = false;
  private rafId = 0;
  private lastMs = performance.now();

  constructor(
    private readonly engine: ConcertRenderer,
    /** Reserves the spinner's place in the boot layout; receives the final frame when the spinner stops. */
    private readonly placeholder: HTMLCanvasElement,
    private readonly overlay: HTMLElement
  ) {
    this.backdrop.setStyle(getComputedStyle(overlay).backgroundColor);
    overlay.style.backgroundColor = 'transparent';
    placeholder.style.visibility = 'hidden';

    this.camera.position.set(0, 0.02, 1.32);
    this.camera.lookAt(0, 0, 0);

    const ambient = new THREE.HemisphereLight(0xfff6eb, 0x262936, 1.65);
    const keyFront = new THREE.DirectionalLight(0xfff4e2, 2.7);
    keyFront.position.set(1.4, 2.2, 2.8);
    const keyBack = new THREE.DirectionalLight(0xffe0c4, 2.1);
    keyBack.position.set(-1.5, 1.6, -2.5);
    const rim = new THREE.DirectionalLight(0x9ec5ff, 1.6);
    rim.position.set(-2.4, 1.2, 1.4);
    this.scene.add(ambient, keyFront, keyBack, rim);

    this.pivot.rotation.order = 'YXZ';
    this.pivot.rotation.x = -0.32;
    this.pivot.rotation.z = 0.24;
    this.scene.add(this.pivot);

    this.rafId = requestAnimationFrame(this.tick);
  }

  /** Shows the guitar once its shaders are linked and textures uploaded, so its first frame costs nothing. */
  public async setStrat(strat: NormalizedGuitarAsset): Promise<void> {
    const model = strat.root.clone();
    model.scale.setScalar(1.06);
    await this.engine.renderer.compileAsync(model, this.camera, this.scene);
    await this.engine.uploadTextures([model]);
    if (this.finished) return;
    this.pivot.clear();
    this.pivot.add(model);
  }

  /**
   * Stops spinning and hands the picture back to the DOM: the last frame is copied into the
   * placeholder canvas and the overlay becomes opaque again, so it can fade out over the stage.
   */
  public finish(): void {
    if (this.finished) return;
    this.finished = true;
    cancelAnimationFrame(this.rafId);

    // Drawn in this same task: the WebGL drawing buffer is only guaranteed to be readable until the next composite
    this.layout();
    this.draw();
    const source = this.engine.getDomElement();
    const scale = source.width / source.clientWidth;
    const rect = this.placeholder.getBoundingClientRect();
    this.placeholder.width = Math.round(rect.width * scale);
    this.placeholder.height = Math.round(rect.height * scale);
    this.placeholder
      .getContext('2d')
      ?.drawImage(
        source,
        rect.left * scale,
        rect.top * scale,
        rect.width * scale,
        rect.height * scale,
        0,
        0,
        this.placeholder.width,
        this.placeholder.height
      );
    this.placeholder.style.visibility = '';
    this.overlay.style.backgroundColor = '';
  }

  /**
   * Tracks the placeholder every frame: the boot panel re-centres itself when its content changes
   * (status text, the retry button) and no event reports that. Nothing else touches layout during
   * boot, so the read is served from the browser's cached layout.
   */
  private layout(): void {
    const canvas = this.engine.getDomElement();
    const container = canvas.parentElement;
    if (container && (container.clientWidth !== canvas.clientWidth || container.clientHeight !== canvas.clientHeight)) {
      this.engine.resize(container.clientWidth, container.clientHeight);
    }
    const rect = this.placeholder.getBoundingClientRect();
    this.slot.set(rect.left, canvas.clientHeight - rect.bottom, rect.width, rect.height);
    const aspect = rect.width / Math.max(1, rect.height);
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
  }

  private readonly savedViewport = new THREE.Vector4();

  private readonly tick = (now: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.lastMs) / 1000);
    this.lastMs = now;
    this.pivot.rotation.y = (this.pivot.rotation.y + dt * 1.35) % (Math.PI * 2);
    this.pivot.rotation.x = -0.32 + Math.sin(now * 0.0016) * 0.08;
    this.layout();
    this.draw();
  };

  private draw(): void {
    const renderer = this.engine.renderer;
    const canvas = renderer.domElement;
    const stageExposure = renderer.toneMappingExposure;
    // The GPU warm-up keeps a one-pixel viewport and scissor on this shared renderer between its slices
    renderer.getViewport(this.savedViewport);
    const savedScissorTest = renderer.getScissorTest();
    renderer.setScissorTest(false);

    renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
    renderer.setClearColor(this.backdrop, 1);
    renderer.clear();

    renderer.setViewport(this.slot);
    renderer.toneMappingExposure = 1.38;
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
    renderer.toneMappingExposure = stageExposure;
    renderer.setViewport(this.savedViewport);
    renderer.setScissorTest(savedScissorTest);
  }
}

async function bootstrap(): Promise<void> {
  const stageContainer = getEl<HTMLDivElement>('stage-canvas');
  const rhythmCanvas = getEl<HTMLCanvasElement>('rhythmCanvas');
  const reticleDot = getEl<HTMLDivElement>('reticleDot');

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

  let bootPct = 0;
  const setBootProgress = (pct: number, status: string): void => {
    bootPct = Math.max(bootPct, Math.min(100, Math.round(pct)));
    bootLoaderPct.textContent = `Loading ${bootPct}%`;
    bootLoaderStatus.textContent = status;
    bootLoaderBar.style.width = `${bootPct}%`;
  };

  // Boot progress bar: asset download + preparation, then stage construction, then GPU warm-up
  const ASSETS_DONE_PCT = 60;
  const STAGE_BUILT_PCT = 64;

  const engine = new ConcertRenderer(stageContainer);
  const bootSpinner = new BootSpinner(engine, stratLoaderCanvas, bootLoaderScreen);

  /** Shows a failed download on the boot screen and resolves when the player asks to try again. */
  const waitForRetry = (failure: AssetLoadError): Promise<void> =>
    new Promise((resolve) => {
      console.error(failure);
      bootLoaderPct.textContent = 'Download failed';
      bootLoaderStatus.textContent = `Could not download ${failure.file}`;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.className =
        'self-center mt-2 px-4 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-medium rounded-sm transition';
      retry.addEventListener('click', () => {
        retry.remove();
        resolve();
      });
      bootLoaderBar.parentElement?.after(retry);
      retry.focus();
    });

  const loadAssets = async (): Promise<StageAssets> => {
    for (;;) {
      // Downloads that outlive a failed attempt keep reporting; they must not overwrite the error message
      let attemptFailed = false;
      try {
        return await loadCompleteStageBundle(
          selectedGuitarId,
          selectedVenueId,
          appearance.charId,
          (strat) => void bootSpinner.setStrat(strat),
          (pct, status) => {
            if (!attemptFailed) setBootProgress((pct / 100) * ASSETS_DONE_PCT, status);
          }
        );
      } catch (err) {
        if (!(err instanceof AssetLoadError)) throw err;
        attemptFailed = true;
        await waitForRetry(err);
      }
    }
  };
  const assets = await loadAssets();

  setBootProgress(ASSETS_DONE_PCT, 'Building the stage...');
  await delay(0);

  const audioEngine = new AudioEngine();
  const bandAndCrowdAudio = new BandAndCrowdAudio(audioEngine);
  const highway = new RhythmHighway(rhythmCanvas);

  let controller!: GameController;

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

  const stageScene = new StageScene(stageContainer, assets, engine, {
    onPadPreset: (preset) => controller?.applyPreset(preset, true),
    onZoneChange: (nearCrowd) => controller?.triggerZoneChange(nearCrowd),
    onPointerLockChange: (locked) => reticleDot.classList.toggle('hidden', !locked),
    onScrollGuitar: cycleStageGuitar,
  });
  stageScene.bindThumbElements(thumbElements);

  if (import.meta.env.DEV) {
    // Dev-only inspection handle used by the visual regression harness (stripped from production builds)
    (window as unknown as Record<string, unknown>).__shredder = { stageScene, assets, THREE };
  }

  await stageScene.warmupFullPipeline((fraction) =>
    setBootProgress(STAGE_BUILT_PCT + fraction * (100 - STAGE_BUILT_PCT), 'Preparing shaders & textures...')
  );
  setBootProgress(100, 'Ready to shred');

  // Hand the canvas over from the boot spinner to the stage and reveal the launch screen
  bootSpinner.finish();
  stageScene.start();
  launchScreen.classList.remove('hidden');
  bootLoaderScreen.style.opacity = '0';
  bootLoaderScreen.style.pointerEvents = 'none';
  setTimeout(() => bootLoaderScreen.remove(), 320);

  // The other characters and venues stream in behind the launch screen. Their buttons stay
  // disabled until the asset is resident and GPU-ready, so every switch remains instantaneous.
  let streamQueue: Promise<void> = Promise.resolve();
  const inTurn = (job: () => Promise<void>): Promise<void> => {
    const run = streamQueue.then(job);
    streamQueue = run.catch(() => undefined);
    return run;
  };

  const streamIn = async (selector: string, prepare: () => Promise<void>): Promise<void> => {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
    for (const btn of buttons) {
      btn.disabled = true;
      btn.style.opacity = '0.45';
      btn.style.cursor = 'progress';
    }
    for (let attempt = 1; ; attempt++) {
      try {
        await inTurn(prepare);
        break;
      } catch (err) {
        if (attempt === 3) {
          console.error(err);
          for (const btn of buttons) btn.title = 'Could not be downloaded. Reload to try again.';
          return;
        }
        await delay(2000 * attempt);
      }
    }
    for (const btn of buttons) {
      btn.disabled = false;
      btn.style.opacity = '';
      btn.style.cursor = '';
    }
  };

  // The dock already shows every guitar; this readies them under the stage lighting as well.
  // No button waits for it: a guitar picked before its turn simply prepares itself on the spot.
  for (const guitar of assets.allGuitars.values()) {
    if (guitar !== assets.initialGuitar) void inTurn(() => stageScene.prewarmAsset(guitar.root));
  }
  for (const { id } of CHARACTER_CATALOG) {
    if (assets.allCharacters.has(id)) continue;
    void streamIn(`[data-char="${id}"]`, async () =>
      stageScene.prewarmAsset((await assets.getCharacter(id)).template)
    );
  }
  for (const { id } of VENUE_CATALOG) {
    if (assets.allVenueEnvs.has(id)) continue;
    void streamIn(`[data-venue="${id}"], [data-stage-venue="${id}"]`, async () =>
      stageScene.prewarmVenue(id, await assets.getVenueEnv(id))
    );
  }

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

  // In-game HUD and controller wiring
  const hud = new GameHud();

  controller = new GameController(audioEngine, bandAndCrowdAudio, stageScene, highway, {
    onHudUpdate: (snap) => hud.render(snap),
    onSongFinished: (stats) => hud.showRecap(stats),
    onToast: showToast,
    onCycleGuitar: cycleStageGuitar,
    onToggleMinimalHud: () => hud.toggleMinimal(),
    onToggleRigDrawer: () => hud.toggleDrawer(),
  });

  if (import.meta.env.DEV) {
    // Extends the dev-only inspection handle so automated checks can observe game state
    const devWindow = window as unknown as { __shredder?: object };
    devWindow.__shredder = { ...devWindow.__shredder, controller, audioEngine };
  }

  hud.bindControls(controller, {
    onSelectGuitar: (id) => switchActiveGuitar(id, true, true),
    onSelectVenue: (id) => switchActiveVenue(id, true),
  });

  btnEnterStage.addEventListener('click', () => {
    launchScreen.classList.add('hidden');
    hud.show();
    stageContainer.classList.remove('cursor-grab', 'active:cursor-grabbing');
    stageContainer.classList.add('cursor-crosshair');

    controller.setGuitarId(selectedGuitarId);
    controller.setVenueId(selectedVenueId);

    stageScene.setPreviewMode('off');
    // This click is the user gesture that unlocks audio
    audioEngine.init();
    audioEngine.prewarmCommonNotes();
    controller.start();
    window.focus();
  });
}

// Module scripts run after the document is parsed, so the DOM is ready here.
bootstrap().catch(reportBootFailure);
