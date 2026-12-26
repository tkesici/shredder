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
  loadFirstScreenBundle,
  type DeferredAsset,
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
import { StagePreparation } from './game/StagePreparation';
import { StageScene } from './game/StageScene';
import { bootReport } from './ui/bootReport';
import { reportBootFailure } from './ui/fatalError';
import { GameHud, setPressed } from './ui/GameHud';
import { RhythmHighway } from './ui/RhythmHighway';
import { WheelStepper } from './ui/WheelStepper';

bootReport.mark('script-start');

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** An Enter click that has to wait shows that it is waiting after this long (milliseconds); a shorter wait would only flicker. */
const ENTER_PROGRESS_DELAY_MS = 150;
/** How long a passing note such as the name of the guitar just picked stays up (milliseconds). */
const TOAST_MS = 1500;
/** How long the note that something could not be loaded stays up (milliseconds): it is a sentence and has to be read. */
const FAILURE_NOTICE_MS = 6000;
/** How long a note takes to fade out before it is removed (milliseconds); matches its `duration-300` class. */
const NOTICE_FADE_MS = 300;

/** Something the player can pick that may still have to be downloaded and prepared. */
type PickedAsset = Exclude<DeferredAsset, { kind: 'crowd' }>;
/**
 * How readying a pick ended: it can be shown, it could not be loaded, or the player picked
 * something else of its kind meanwhile and that pick answers for what happens next.
 */
type PickOutcome = 'ready' | 'failed' | 'superseded';

/**
 * What is prepared behind the launch screen once the audience is in, in this order: what a player
 * is most likely to try first comes first.
 */
const PREPARE_AHEAD_ORDER: readonly DeferredAsset[] = [
  { kind: 'guitar', id: 'sunburst' },
  { kind: 'venue', id: 'club' },
  { kind: 'guitar', id: 'ibanez' },
  { kind: 'venue', id: 'festival' },
  { kind: 'character', id: 'devon' },
  { kind: 'guitar', id: 'acoustic' },
  { kind: 'character', id: 'chloe' },
  { kind: 'character', id: 'maya' },
  { kind: 'guitar', id: '12string' },
  { kind: 'guitar', id: 'classical' },
];

/**
 * A device that needs longer than this from one spinner frame to the next (milliseconds) draws the
 * spinner only once in {@link SPINNER_FRAME_SPACING} such intervals: what it is short of is the time
 * the warm-up behind the boot screen needs, and a guitar that turns in steps beats a longer wait.
 */
const SPINNER_SLOW_FRAME_MS = 33;
const SPINNER_FRAME_SPACING = 3;
/** No interval counts as longer than this (milliseconds): one stall must not stop the spinner for seconds. */
const SPINNER_FRAME_COST_LIMIT_MS = 250;
/** Longest step of the spin (seconds), so that a stall does not show as a jump of half a turn. */
const SPINNER_MAX_STEP_S = 0.25;

/** Tone-curve exposure of the boot spinner: brighter than the stage, the guitar sits on a plain backdrop. */
const BOOT_SPINNER_EXPOSURE = 1.38;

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
  private lastDrawnMs = 0;
  private frameCostMs = 0;
  private measuringFrameCost = false;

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
    // No light of the boot screen casts a shadow; a caster would only have a depth program built that nothing draws with
    model.traverse((obj) => {
      obj.castShadow = false;
    });
    await this.engine.createPrograms([model], this.camera, this.scene);
    await this.engine.whenProgramsLinked();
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

  private readonly tick = (now: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    if (this.measuringFrameCost) {
      this.measuringFrameCost = false;
      this.frameCostMs = Math.min(SPINNER_FRAME_COST_LIMIT_MS, now - this.lastDrawnMs);
    }
    if (this.frameCostMs > SPINNER_SLOW_FRAME_MS && now - this.lastDrawnMs < this.frameCostMs * SPINNER_FRAME_SPACING) return;
    this.lastDrawnMs = now;
    this.measuringFrameCost = true;

    const dt = Math.min(SPINNER_MAX_STEP_S, (now - this.lastMs) / 1000);
    this.lastMs = now;
    this.pivot.rotation.y = (this.pivot.rotation.y + dt * 1.35) % (Math.PI * 2);
    this.pivot.rotation.x = -0.32 + Math.sin(now * 0.0016) * 0.08;
    this.layout();
    this.draw();
  };

  private draw(): void {
    const renderer = this.engine.renderer;
    const canvas = renderer.domElement;
    renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
    renderer.setClearColor(this.backdrop, 1);
    renderer.clear();
    // Until the guitar has arrived there is nothing to lay over the backdrop, and the programs that would do it are not linked yet
    if (this.pivot.children.length > 0) this.engine.renderInset(this.scene, this.camera, this.slot, BOOT_SPINNER_EXPOSURE);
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
  bootReport.attachRenderer(engine.renderer);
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
        return await loadFirstScreenBundle(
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
  bootReport.mark('first-screen-prepared');

  setBootProgress(ASSETS_DONE_PCT, 'Building the stage...');
  await delay(0);
  // The venue's reflections are filtered here, in a task of their own: with the stage's construction they would make one long one
  engine.getEnvironmentMap(assets.envTexture);
  await delay(0);

  const audioEngine = new AudioEngine();
  const bandAndCrowdAudio = new BandAndCrowdAudio(audioEngine);
  const highway = new RhythmHighway(rhythmCanvas);

  let controller!: GameController;

  const guitarPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-guitar]'));
  const venuePickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-venue]'));
  // A dock picture that cannot be loaded would show the browser's broken-image box; the card's name says enough
  for (const thumb of document.querySelectorAll<HTMLImageElement>('img[data-guitar-thumb]')) {
    const hide = (): void => {
      thumb.style.visibility = 'hidden';
    };
    if (thumb.complete && thumb.naturalWidth === 0) hide();
    else thumb.addEventListener('error', hide, { once: true });
  }
  const charPickButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-char]'));
  const headwearButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-headwear]'));
  const btnToggleShades = getEl<HTMLButtonElement>('btnToggleShades');
  const hairColorRow = getEl<HTMLDivElement>('hairColorRow');
  const outfitColorRow = getEl<HTMLDivElement>('outfitColorRow');
  const stageReadyDot = getEl<HTMLSpanElement>('stageReadyDot');
  const stageReadyText = getEl<HTMLSpanElement>('stageReadyText');

  const onStage = (): boolean => launchScreen.classList.contains('hidden');
  const toastContainer = getEl<HTMLDivElement>('toastContainer');
  /** Puts a line into the notice area, which shows on the launch screen and on the stage alike, and returns what takes it away. */
  const addNotice = (msg: string, failure = false): ((fade?: boolean) => void) => {
    const el = document.createElement('div');
    // Over the stage a line of text with a shadow reads well; over the launch screen's banner and controls it needs a ground of its own
    el.className = onStage()
      ? 'text-xs text-zinc-200/90 text-shadow-clean transition-opacity duration-300'
      : 'text-[11px] text-zinc-100 bg-zinc-950/80 backdrop-blur-md border border-white/15 rounded-full px-3 py-1 transition-opacity duration-300';
    // A failure still shows while the HUD is hidden with H
    if (failure) el.classList.add('notice-failure');
    el.textContent = msg;
    toastContainer.appendChild(el);
    return (fade = true) => {
      if (!fade) {
        el.remove();
      } else if (el.style.opacity !== '0') {
        el.style.opacity = '0';
        setTimeout(() => el.remove(), NOTICE_FADE_MS);
      }
    };
  };
  let dismissToast: ((fade?: boolean) => void) | null = null;
  /** Shows a passing note; a newer one takes the place of an older one at once. */
  const showToast = (msg: string): void => {
    dismissToast?.(false);
    const dismiss = addNotice(msg);
    dismissToast = dismiss;
    setTimeout(dismiss, TOAST_MS);
  };
  /** Tells the player that something they asked for is not coming; several such notes stand below each other. */
  const showFailure = (msg: string): void => {
    setTimeout(addNotice(msg, true), FAILURE_NOTICE_MS);
  };

  const cycleStageGuitar = (dir: 1 | -1): void => {
    if (!onStage()) return;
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
  bootReport.mark('stage-built');

  if (import.meta.env.DEV) {
    // Dev-only inspection handle used by the visual regression harness (stripped from production builds)
    (window as unknown as Record<string, unknown>).__shredder = { stageScene, assets, THREE };
  }
  await delay(0);

  await stageScene.warmupFullPipeline((fraction) =>
    setBootProgress(STAGE_BUILT_PCT + fraction * (100 - STAGE_BUILT_PCT), 'Preparing shaders & textures...')
  );
  setBootProgress(100, 'Ready to shred');

  // Hand the canvas over from the boot spinner to the stage and reveal the launch screen
  bootSpinner.finish();
  stageScene.start();
  launchScreen.classList.remove('hidden');
  bootReport.mark('reveal');
  bootLoaderScreen.style.opacity = '0';
  bootLoaderScreen.style.pointerEvents = 'none';
  setTimeout(() => bootLoaderScreen.remove(), 320);

  // What the first screen does not show is prepared behind it: the audience first, because the
  // stage cannot be entered without it, then the other guitars, venues and characters. Whatever
  // the player picks before its turn jumps the queue and shows a busy state until it is ready.
  let entering = false;
  const preparation = new StagePreparation((busy) => {
    stageScene.setBackgroundWork(busy, entering);
    if (!busy && preparation.idle) bootReport.mark('background-idle');
  });
  const assetKey = (asset: DeferredAsset): string => (asset.kind === 'crowd' ? 'crowd' : `${asset.kind}:${asset.id}`);
  const prepare = async (asset: DeferredAsset): Promise<void> => {
    if (asset.kind === 'crowd') await stageScene.attachCrowd(await assets.getCrowdTemplates());
    else if (asset.kind === 'guitar') await stageScene.prewarmAsset((await assets.getGuitar(asset.id)).root);
    else if (asset.kind === 'character') await stageScene.prewarmAsset((await assets.getCharacter(asset.id)).template);
    else await stageScene.prewarmVenue(asset.id, await assets.getVenueEnv(asset.id));
  };
  const ensure = (asset: DeferredAsset, urgent: boolean): Promise<void> =>
    preparation.request(assetKey(asset), () => prepare(asset), urgent);

  for (const id of assets.allGuitars.keys()) preparation.markReady(assetKey({ kind: 'guitar', id }));
  preparation.markReady(assetKey({ kind: 'character', id: appearance.charId }));
  preparation.markReady(assetKey({ kind: 'venue', id: selectedVenueId }));

  /** Marks controls as waiting for an asset; they stay clickable, so the player can change their mind. */
  const setBusy = (selector: string, busy: boolean): void => {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      el.classList.toggle('is-loading', busy);
      el.setAttribute('aria-busy', String(busy));
    }
  };
  /** The pick that is being readied, per kind of asset, and what ends its busy state when another pick takes its place. */
  const busyPicks = new Map<PickedAsset['kind'], { key: string; supersede: () => void }>();
  /** Told whenever a pick starts or stops being readied (the launch screen's readiness pill listens). */
  let onBusyPicksChange: () => void = () => undefined;
  /**
   * Readies what the player picked, with a busy state on its controls and, on the stage, a note
   * that stays until it is there. A pick of the same kind made meanwhile takes over: the earlier
   * one stops showing busy and no longer holds anything up. When the pick cannot be loaded the
   * player is told and `revertSelection` runs, which puts the selection back to what is on show.
   */
  const ensurePicked = async (
    asset: PickedAsset,
    selector: string,
    name: string,
    revertSelection: () => void
  ): Promise<PickOutcome> => {
    const key = assetKey(asset);
    const earlier = busyPicks.get(asset.kind);
    // Picked twice in a row: the first pick is still at it and answers for both
    if (earlier?.key === key) return 'superseded';
    earlier?.supersede();
    if (preparation.isReady(key)) return 'ready';

    setBusy(selector, true);
    const dismissNotice = onStage() ? addNotice(`Loading ${name}...`) : null;
    let superseded = false;
    const endBusy = (): void => {
      setBusy(selector, false);
      dismissNotice?.();
      busyPicks.delete(asset.kind);
      onBusyPicksChange();
    };
    busyPicks.set(asset.kind, {
      key,
      supersede: () => {
        superseded = true;
        endBusy();
        preparation.release(key);
      },
    });
    onBusyPicksChange();
    try {
      await ensure(asset, true);
      if (superseded) return 'superseded';
      endBusy();
      return 'ready';
    } catch (err) {
      // Being dropped in favour of a later pick is no failure
      if (superseded) return 'superseded';
      endBusy();
      console.error(err);
      // Before anything else hears of the failure, so that whoever waits for the selection sees the one that is on show
      revertSelection();
      showFailure(`${name} could not be loaded. Pick it again to retry.`);
      return 'failed';
    }
  };

  /** What the scene shows, which lags behind the selection while a pick is being readied. */
  let shownGuitarId: GuitarId = selectedGuitarId;
  let shownVenueId: VenueId = selectedVenueId;

  const selectGuitar = (id: GuitarId): void => {
    selectedGuitarId = id;
    for (const b of guitarPickButtons) {
      setPressed(b, b.dataset.guitar === id);
    }
  };
  const showGuitar = (id: GuitarId): void => {
    if (id === shownGuitarId) return;
    shownGuitarId = id;
    stageScene.setGuitar(assets.getGuitarSync(id));
    stageScene.drawNextFrame();
  };

  const switchActiveGuitar = async (id: GuitarId, applyTone = true, notify = true): Promise<void> => {
    selectGuitar(id);
    const item = GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0];
    const outcome = await ensurePicked(
      { kind: 'guitar', id },
      `[data-guitar="${id}"], [data-stage-guitar="${id}"]`,
      item.name,
      () => {
        if (selectedGuitarId === id) selectGuitar(shownGuitarId);
      }
    );
    // A later pick has taken over while this one was loading
    if (outcome !== 'ready' || selectedGuitarId !== id) return;
    showGuitar(id);
    if (controller) {
      controller.setGuitarId(id);
      if (applyTone) {
        controller.applyPreset(item.defaultPreset, false);
      }
    }
    if (notify && onStage()) {
      showToast(item.name);
    }
  };

  // Wire Launch Customization Controls
  const setPreviewTab = (mode: 'look' | 'guitar'): void => {
    setPressed(btnPreviewLook, mode === 'look');
    setPressed(btnPreviewGuitar, mode === 'guitar');
    stageScene.setPreviewMode(mode);
    stageScene.drawNextFrame();
  };

  btnPreviewLook.addEventListener('click', () => setPreviewTab('look'));
  btnPreviewGuitar.addEventListener('click', () => setPreviewTab('guitar'));

  for (const btn of guitarPickButtons) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.guitar as GuitarId | undefined;
      if (id) void switchActiveGuitar(id, true, false);
    });
  }

  const launchWheel = new WheelStepper();
  window.addEventListener(
    'wheel',
    (e) => {
      if (onStage()) return;
      const step = launchWheel.push(e, performance.now());
      if (step === 0) return;
      const idx = GUITAR_CATALOG.findIndex((g) => g.id === selectedGuitarId);
      const nextIdx = (idx + step + GUITAR_CATALOG.length) % GUITAR_CATALOG.length;
      void switchActiveGuitar(GUITAR_CATALOG[nextIdx].id, true, false);
    },
    { passive: true }
  );

  const selectVenue = (id: VenueId): void => {
    selectedVenueId = id;
    for (const b of venuePickButtons) {
      setPressed(b, b.dataset.venue === id);
    }
  };
  const showVenue = (id: VenueId): void => {
    if (id === shownVenueId) return;
    shownVenueId = id;
    stageScene.setVenue(id, assets.getVenueEnvSync(id));
    stageScene.drawNextFrame();
  };

  const switchActiveVenue = async (id: VenueId, notify = true): Promise<void> => {
    selectVenue(id);
    const item = VENUE_CATALOG.find((v) => v.id === id) ?? VENUE_CATALOG[0];
    const outcome = await ensurePicked(
      { kind: 'venue', id },
      `[data-venue="${id}"], [data-stage-venue="${id}"]`,
      item.name,
      () => {
        if (selectedVenueId === id) selectVenue(shownVenueId);
      }
    );
    if (outcome !== 'ready' || selectedVenueId !== id) return;
    showVenue(id);
    controller?.setVenueId(id);
    if (notify && onStage()) {
      showToast(item.name);
    }
  };

  for (const btn of venuePickButtons) {
    btn.addEventListener('click', () => {
      const vid = btn.dataset.venue as VenueId | undefined;
      if (vid) void switchActiveVenue(vid, false);
    });
  }

  /** The character the scene shows, which lags behind `appearance.charId` while a pick is being readied. */
  let activeCharId: CharacterId = appearance.charId;
  const selectCharacter = (id: CharacterId): void => {
    appearance.charId = id;
    for (const b of charPickButtons) setPressed(b, b.dataset.char === id);
  };
  /** Brings the lead in line with `appearance`, whose character must be resident. */
  const showAppearance = (): void => {
    if (appearance.charId !== activeCharId) {
      activeCharId = appearance.charId;
      stageScene.setCharacter(assets.getCharacterSync(activeCharId), appearance);
    } else {
      stageScene.setAppearance(appearance);
    }
    stageScene.drawNextFrame();
  };
  const refreshLookPreview = async (): Promise<void> => {
    const charId = appearance.charId;
    const name = CHARACTER_CATALOG.find((c) => c.id === charId)?.name ?? charId;
    // Asked for the character on show too: going back to it takes over from a pick that is still being readied
    const outcome = await ensurePicked({ kind: 'character', id: charId }, `[data-char="${charId}"]`, name, () => {
      if (appearance.charId === charId) selectCharacter(activeCharId);
    });
    if (outcome === 'superseded') return;
    // Also after a failure: the selection is back on the character on show, whose styling may have been changed meanwhile
    if (assets.allCharacters.has(appearance.charId)) showAppearance();
  };

  for (const btn of charPickButtons) {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.char as CharacterId | undefined;
      if (!cid) return;
      selectCharacter(cid);
      void refreshLookPreview();
    });
  }

  for (const btn of headwearButtons) {
    btn.addEventListener('click', () => {
      const hw = btn.dataset.headwear as HeadwearId | undefined;
      if (!hw) return;
      appearance.headwear = hw;
      for (const b of headwearButtons) setPressed(b, b.dataset.headwear === hw);
      void refreshLookPreview();
    });
  }

  btnToggleShades.addEventListener('click', () => {
    appearance.eyewear = appearance.eyewear === 'shades' ? 'none' : 'shades';
    setPressed(btnToggleShades, appearance.eyewear === 'shades');
    void refreshLookPreview();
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
      btn.className = 'swatch-dot';
      setPressed(btn, c.id === initial);
      btn.style.backgroundColor = `#${c.hex.toString(16).padStart(6, '0')}`;
      btn.addEventListener('click', () => {
        for (const d of dots) setPressed(d, d === btn);
        onSelect(c.id);
      });
      container.appendChild(btn);
      dots.push(btn);
    }
  };

  buildSwatches<HairColorId>(hairColorRow, HAIR_COLORS, appearance.hairColor, (id) => {
    appearance.hairColor = id;
    void refreshLookPreview();
  });

  buildSwatches<OutfitColorId>(outfitColorRow, OUTFIT_COLORS, appearance.outfitColor, (id) => {
    appearance.outfitColor = id;
    void refreshLookPreview();
  });

  // The markup marks the starting choices with the class alone; assistive technology hears them as pressed too
  for (const b of [...guitarPickButtons, ...venuePickButtons, ...charPickButtons, ...headwearButtons, btnToggleShades, btnPreviewLook, btnPreviewGuitar]) {
    setPressed(b, b.classList.contains('active'));
  }

  // In-game HUD and controller wiring
  const hud = new GameHud();

  controller = new GameController(audioEngine, bandAndCrowdAudio, stageScene, highway, {
    onHudUpdate: (snap) => hud.render(snap),
    onSongFinished: (stats) => hud.showRecap(stats),
    onToast: showToast,
    onCycleGuitar: cycleStageGuitar,
    onToggleMinimalHud: () => hud.toggleMinimal(),
    onToggleRigDrawer: () => hud.toggleDrawer(),
    onPauseSong: () => hud.openDrawer(),
  });

  if (import.meta.env.DEV) {
    // Extends the dev-only inspection handle so automated checks can observe game state
    const devWindow = window as unknown as { __shredder?: object };
    devWindow.__shredder = { ...devWindow.__shredder, controller, audioEngine };
  }

  hud.bindControls(controller, {
    onSelectGuitar: (id) => void switchActiveGuitar(id, true, true),
    onSelectVenue: (id) => void switchActiveVenue(id, true),
  });

  /** Readies the audience and whatever is selected right now, following the selection if it changes meanwhile. */
  const ensureStageEnterable = async (): Promise<void> => {
    for (;;) {
      const guitarId = selectedGuitarId;
      const venueId = selectedVenueId;
      const charId = appearance.charId;
      const stillSelected = (): boolean =>
        guitarId === selectedGuitarId && venueId === selectedVenueId && charId === appearance.charId;
      try {
        await Promise.all([
          ensure({ kind: 'crowd' }, true),
          ensure({ kind: 'guitar', id: guitarId }, true),
          ensure({ kind: 'venue', id: venueId }, true),
          ensure({ kind: 'character', id: charId }, true),
        ]);
      } catch (err) {
        // A pick that was replaced, or that failed and was put back to what is on show, is not what the stage waits for any more
        if (stillSelected()) throw err;
      }
      if (stillSelected()) return;
    }
  };

  const enterStage = (): void => {
    launchScreen.classList.add('hidden');
    // The notice area moves up from below the launch screen's top bar to where the stage shows its notes
    toastContainer.classList.replace('top-16', 'top-6');
    hud.show();
    stageContainer.classList.remove('cursor-grab', 'active:cursor-grabbing');
    stageContainer.classList.add('cursor-crosshair');

    // The scene follows the selection as each pick becomes ready; whatever has not caught up does so
    // here, so that the stage, its labels and its sound can never name different things
    showGuitar(selectedGuitarId);
    showVenue(selectedVenueId);
    if (appearance.charId !== activeCharId) showAppearance();
    controller.setGuitarId(selectedGuitarId);
    controller.setVenueId(selectedVenueId);

    stageScene.setPreviewMode('off');
    controller.start();
    window.focus();
    bootReport.mark('stage-entered');
  };

  /** The pill beside the title: whether the stage can be entered at once, is still being set up, or could not be. */
  let stageStatus: 'preparing' | 'ready' | 'failed' = 'preparing';
  const showStageStatus = (status: typeof stageStatus): void => {
    stageStatus = status;
    stageReadyDot.classList.remove('bg-amber-400', 'bg-emerald-400', 'bg-rose-500');
    stageReadyDot.classList.add(status === 'ready' ? 'bg-emerald-400' : status === 'failed' ? 'bg-rose-500' : 'bg-amber-400');
    stageReadyText.textContent =
      status === 'ready' ? 'Stage Ready · 100%' : status === 'failed' ? 'Stage not loaded' : 'Setting the stage...';
  };
  let stageReady = false;
  /** Enter waits for the audience and for any pick still being readied, so the pill only says ready when neither is outstanding. */
  const refreshStageStatus = (): void => {
    // While entering, or after a failure, the Enter button's own outcome sets the pill
    if (entering || stageStatus === 'failed' || !stageReady) return;
    showStageStatus(busyPicks.size === 0 ? 'ready' : 'preparing');
  };
  onBusyPicksChange = refreshStageStatus;

  const enterLabel = btnEnterStage.textContent ?? '';
  /** Set once the player heads for the stage: from then on nothing is downloaded that was not asked for. */
  let stopPrefetching = false;
  btnEnterStage.addEventListener('click', () => {
    // This click is the user gesture that unlocks audio, however long the stage still needs
    audioEngine.init();
    audioEngine.prewarmCommonNotes();
    if (entering) return;
    entering = true;
    // A retry after a failed attempt is loading again, whatever was ready before
    if (!stageReady || stageStatus === 'failed') showStageStatus('preparing');
    stageScene.setBackgroundWork(!preparation.idle, true);
    const showProgress = setTimeout(() => {
      btnEnterStage.textContent = 'Setting the stage...';
      setBusy('#btnEnterStage', true);
    }, ENTER_PROGRESS_DELAY_MS);
    // What the stage needs is asked for first, which keeps it in the queue; everything else that was
    // being prepared ahead is dropped at once, so that the wait is for nothing the player did not choose
    // and nothing is left compiling behind the first frames of play
    const enterable = ensureStageEnterable();
    const aheadStopped = preparation.stopPreparingAhead();
    stopPrefetching = true;
    Promise.all([enterable, aheadStopped])
      .then(
        () => {
          showStageStatus('ready');
          enterStage();
        },
        (err: unknown) => {
          console.error(err);
          entering = false;
          btnEnterStage.textContent = 'Could not load the stage. Try again';
          showStageStatus('failed');
        }
      )
      .finally(() => {
        clearTimeout(showProgress);
        setBusy('#btnEnterStage', false);
        if (entering) btnEnterStage.textContent = enterLabel;
      });
  });

  // Preparing ahead starts only now that every control answers: nothing here is needed to use the launch screen
  const preparedAhead: DeferredAsset[] = [
    { kind: 'crowd' },
    ...PREPARE_AHEAD_ORDER.filter((asset) => !preparation.isReady(assetKey(asset))),
  ];
  for (const asset of preparedAhead) void ensure(asset, false);
  void ensure({ kind: 'crowd' }, false).then(
    () => {
      stageReady = true;
      refreshStageStatus();
      bootReport.mark('enter-ready');
    },
    () => showStageStatus('failed')
  );
  // Their files are fetched one after another in the same order, so that the network never holds the queue up
  void (async () => {
    for (const asset of preparedAhead) {
      if (stopPrefetching) return;
      await assets.prefetch(asset);
    }
  })();

  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('thumbs')) {
    void import('./dev/guitarThumbs').then((studio) => studio.showGuitarThumbs(engine, assets));
  }
}

// Module scripts run after the document is parsed, so the DOM is ready here.
bootstrap().catch(reportBootFailure);
