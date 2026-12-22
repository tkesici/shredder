import * as THREE from 'three';
import { FrameGovernor } from './FrameGovernor';

/** Longest stretch of incremental GPU preparation work before the thread is handed back. */
const SLICE_BUDGET_MS = 7;
const LINK_POLL_INTERVAL_MS = 16;
/** Pixel ratio the game starts at; the governor may raise it up to MAX_PIXEL_RATIO on fast devices. */
const START_PIXEL_RATIO = 1.35;
const MAX_PIXEL_RATIO = 2;
const MIN_QUALITY_SCALE = 0.55;
/** Below this quality scale the shadow map is refreshed every other frame. */
const HALF_RATE_SHADOW_SCALE = 0.75;

const SHADOW_PASS_SIDE: Record<THREE.Side, THREE.Side> = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

const WHITE = new THREE.Color(0xffffff);

type Renderable = THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;

function isRenderable(obj: THREE.Object3D): obj is Renderable {
  const o = obj as Partial<THREE.Mesh & THREE.Points & THREE.Line & THREE.Sprite>;
  return o.isMesh === true || o.isPoints === true || o.isLine === true || o.isSprite === true;
}

/**
 * Hands the thread back to the browser between slices of preparation work. A zero timeout lets a
 * due frame, input and timers run without waiting for the next vsync, and still fires in a
 * background tab, where animation frames are suspended.
 */
function yieldToMain(delayMs = 0): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

function forEachMaterial(obj: THREE.Object3D, visit: (material: THREE.Material) => void): void {
  if (!isRenderable(obj) || !obj.material) return;
  if (Array.isArray(obj.material)) {
    for (const m of obj.material) visit(m);
  } else {
    visit(obj.material);
  }
}

/**
 * Single-context PBR renderer for the whole game (boot spinner, launch diorama and gameplay):
 * hardware MSAA, ACES filmic tone mapping, soft PCF shadows and PMREM-filtered HDRI reflections.
 *
 * All GPU preparation is incremental: shader programs are linked by the driver in parallel
 * (KHR_parallel_shader_compile) and textures, geometry and first-use program state are pushed
 * in slices of a few milliseconds, so the main thread never stalls while a scene is being prepared.
 */
export class ConcertRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  /** Dynamic resolution; switched off for automated browsers, which need deterministic output. */
  public adaptiveQuality = !navigator.webdriver;

  private scene: THREE.Scene | null = null;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envTargets = new Map<THREE.Texture, THREE.WebGLRenderTarget>();
  private readonly basePixelRatio: number;
  private readonly governor: FrameGovernor;
  private readonly depthProbeTarget = new THREE.WebGLRenderTarget(1, 1);
  private readonly parallelCompile: boolean;
  private readonly scratchViewport = new THREE.Vector4();
  private frameIndex = 0;

  constructor(container: HTMLElement) {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const deviceRatio = window.devicePixelRatio || 1;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.basePixelRatio = Math.min(deviceRatio, START_PIXEL_RATIO);
    this.governor = new FrameGovernor(
      MIN_QUALITY_SCALE,
      Math.min(deviceRatio, MAX_PIXEL_RATIO) / this.basePixelRatio,
      1
    );
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    // Info-log queries stall on the driver for every program; they are only useful while developing
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    container.appendChild(this.renderer.domElement);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.parallelCompile = this.renderer.extensions.has('KHR_parallel_shader_compile');
  }

  public attachScene(scene: THREE.Scene): void {
    this.scene = scene;
  }

  /** Returns the PMREM-filtered reflection map for an equirectangular HDRI, generating it on first use. */
  public getEnvironmentMap(envTexture: THREE.Texture): THREE.Texture {
    let target = this.envTargets.get(envTexture);
    if (!target) {
      target = this.pmrem.fromEquirectangular(envTexture);
      this.envTargets.set(envTexture, target);
    }
    return target.texture;
  }

  public setEnvironmentTexture(envTexture: THREE.Texture, intensity = 0.58): void {
    if (!this.scene) return;
    this.scene.environment = this.getEnvironmentMap(envTexture);
    this.scene.environmentIntensity = intensity;
  }

  /**
   * Creates every shader program the roots need. `lightScene` supplies lights, fog and
   * environment; a root is either `lightScene` itself or an asset template not yet on stage.
   *
   * With KHR_parallel_shader_compile the driver links the programs on its own threads and this
   * returns without waiting (see {@link whenProgramsLinked}). Without it, a program stalls the
   * thread when first used no matter how early it was created, so each one is finished right
   * away, one per task: the same total cost, but never more than a single program at a time.
   */
  public async createPrograms(
    roots: readonly THREE.Object3D[],
    camera: THREE.Camera,
    lightScene: THREE.Scene,
    onProgress?: (done: number, total: number) => void
  ): Promise<void> {
    const drawn: Renderable[] = [];
    const shadowCasters = new THREE.Group();
    const depthMaterials = new Map<string, THREE.MeshDepthMaterial>();
    const seen = new Set<string>();

    const collect = (obj: THREE.Object3D): boolean => {
      let ownsLight = (obj as THREE.Light).isLight === true;
      for (const child of obj.children) {
        if (collect(child)) ownsLight = true;
      }
      // compile() would count a light below the compiled object twice; such (rare) objects are
      // left to their first draw instead.
      if (ownsLight || !isRenderable(obj)) return ownsLight;

      const skinned = (obj as THREE.SkinnedMesh).isSkinnedMesh === true;
      const instanced = (obj as THREE.InstancedMesh).isInstancedMesh === true;
      let isNewVariant = false;
      forEachMaterial(obj, (material) => {
        const variant = `${material.uuid}:${obj.geometry.uuid}:${skinned}:${instanced}`;
        if (seen.has(variant)) return;
        seen.add(variant);
        isNewVariant = true;
        if ((obj as THREE.Mesh).isMesh && obj.castShadow) {
          const depth = this.getShadowStandInMaterial(material, depthMaterials);
          if (instanced) {
            const standIn = new THREE.InstancedMesh(obj.geometry, depth, 1);
            if ((obj as THREE.InstancedMesh).instanceColor) standIn.setColorAt(0, WHITE);
            shadowCasters.add(standIn);
          } else {
            shadowCasters.add(
              skinned ? new THREE.SkinnedMesh(obj.geometry, depth) : new THREE.Mesh(obj.geometry, depth)
            );
          }
        }
      });
      if (isNewVariant) drawn.push(obj);
      return false;
    };
    for (const root of roots) collect(root);

    const programs = this.renderer.info.programs ?? [];
    const total = drawn.length + shadowCasters.children.length;
    let done = 0;
    let sliceStart = performance.now();
    // The shadow pass draws casters with the renderer's internal depth material, whose programs
    // compile() never sees. Stand-in meshes with an equivalent material, compiled under the same
    // pipeline state as that pass (off-screen target, no fog), produce identical program cache
    // keys. That state is confined to the synchronous call so nothing else ever renders with it.
    const compileAsShadowCaster = (standIn: THREE.Object3D): void => {
      const fog = lightScene.fog;
      const previousTarget = this.renderer.getRenderTarget();
      lightScene.fog = null;
      this.renderer.setRenderTarget(this.depthProbeTarget);
      this.renderer.compile(standIn, camera, lightScene);
      this.renderer.setRenderTarget(previousTarget);
      lightScene.fog = fog;
    };

    const compileEach = async (objects: readonly THREE.Object3D[], asShadowCasters: boolean): Promise<void> => {
      for (const obj of objects) {
        const programsBefore = programs.length;
        if (asShadowCasters) compileAsShadowCaster(obj);
        else this.renderer.compile(obj, camera, lightScene);
        done++;
        const finishNow = !this.parallelCompile && programs.length > programsBefore;
        if (finishNow) {
          for (let i = programsBefore; i < programs.length; i++) programs[i].getUniforms();
        }
        if (finishNow || performance.now() - sliceStart > SLICE_BUDGET_MS) {
          onProgress?.(done, total);
          await yieldToMain();
          sliceStart = performance.now();
        }
      }
    };

    await compileEach(drawn, false);
    // The stand-in materials are deliberately left undisposed: they keep the depth programs
    // referenced until the real shadow pass adopts them, and own no GPU resources themselves.
    await compileEach(shadowCasters.children, true);
    onProgress?.(total, total);
  }

  private getShadowStandInMaterial(
    source: THREE.Material,
    cache: Map<string, THREE.MeshDepthMaterial>
  ): THREE.MeshDepthMaterial {
    const std = source as THREE.MeshStandardMaterial;
    const cutout = std.alphaTest > 0 && (std.map || std.alphaMap) ? std : null;
    const side = source.shadowSide ?? SHADOW_PASS_SIDE[source.side];
    const key = `${side}:${cutout ? cutout.uuid : ''}`;
    let depth = cache.get(key);
    if (!depth) {
      depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
      if (cutout) {
        depth.map = cutout.map;
        depth.alphaMap = cutout.alphaMap;
        depth.alphaTest = cutout.alphaTest;
      }
      cache.set(key, depth);
    }
    return depth;
  }

  /** Resolves once the driver has finished linking every program created so far. */
  public async whenProgramsLinked(onProgress?: (linked: number, total: number) => void): Promise<void> {
    for (;;) {
      const programs = this.renderer.info.programs ?? [];
      let linked = 0;
      for (const program of programs) {
        if ((program as unknown as { isReady(): boolean }).isReady()) linked++;
      }
      onProgress?.(linked, programs.length);
      if (linked === programs.length) return;
      await yieldToMain(LINK_POLL_INTERVAL_MS);
    }
  }

  /** Uploads every texture referenced by the roots' materials, a few milliseconds at a time. */
  public async uploadTextures(
    roots: readonly THREE.Object3D[],
    onProgress?: (done: number, total: number) => void
  ): Promise<void> {
    const pending = new Set<THREE.Texture>();
    for (const root of roots) {
      root.traverse((obj) => {
        forEachMaterial(obj, (material) => {
          for (const value of Object.values(material)) {
            const tex = value as THREE.Texture | null;
            if (tex && tex.isTexture && !tex.isRenderTargetTexture) pending.add(tex);
          }
        });
      });
    }

    let done = 0;
    let sliceStart = performance.now();
    for (const tex of pending) {
      this.renderer.initTexture(tex);
      done++;
      if (performance.now() - sliceStart > SLICE_BUDGET_MS) {
        onProgress?.(done, pending.size);
        await yieldToMain();
        sliceStart = performance.now();
      }
    }
    onProgress?.(pending.size, pending.size);
  }

  /**
   * Draws every object of a scene once into a single off-view pixel, a small batch at a time, so
   * vertex buffers, skeleton textures, the shadow pass and first-use program state are all resident
   * before the scene is shown. Objects that are currently hidden (alternate props, the POV rig) are
   * included, which is what makes later mode and prop switches free of first-use hitches.
   */
  public async warmDraw(
    scene: THREE.Scene,
    camera: THREE.Camera,
    onProgress?: (done: number, total: number) => void
  ): Promise<void> {
    const savedVisible: Array<[THREE.Object3D, boolean]> = [];
    const savedDrawState: Array<{ obj: Renderable; culled: boolean; layerMask: number }> = [];

    // A hidden subtree that owns lights must stay hidden: revealing it would change the light
    // counts and with them every lit program's cache key.
    const reveal = (obj: THREE.Object3D): boolean => {
      const light = obj as THREE.Light;
      if (light.isLight) return true;
      let containsLight = false;
      for (const child of obj.children) {
        if (reveal(child)) containsLight = true;
      }
      if (!obj.visible && containsLight) return true;
      savedVisible.push([obj, obj.visible]);
      obj.visible = true;
      if (isRenderable(obj)) {
        // Batches are selected through layers rather than visibility so that hiding one mesh
        // never hides the meshes parented to it.
        savedDrawState.push({ obj, culled: obj.frustumCulled, layerMask: obj.layers.mask });
        obj.frustumCulled = false;
        obj.layers.mask = 0;
      }
      return containsLight;
    };
    for (const child of scene.children) reveal(child);

    const renderer = this.renderer;
    renderer.getViewport(this.scratchViewport);
    const hadScissorTest = renderer.getScissorTest();
    renderer.setViewport(0, 0, 1, 1);
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);

    try {
      // An empty pass measures the fixed cost of a render call (state setup, shadow-map clear).
      // Where that alone is expensive, as on software rasterisers, tiny batches would multiply
      // it, so the slice budget stretches to keep the fixed cost a minor share of each slice.
      const emptyPassStart = performance.now();
      renderer.render(scene, camera);
      const sliceBudget = Math.max(SLICE_BUDGET_MS, (performance.now() - emptyPassStart) * 4);

      let batchSize = 1;
      let done = 0;
      while (done < savedDrawState.length) {
        const start = performance.now();
        const end = Math.min(savedDrawState.length, done + batchSize);
        for (let i = done; i < end; i++) savedDrawState[i].obj.layers.mask = savedDrawState[i].layerMask;
        renderer.render(scene, camera);
        for (let i = done; i < end; i++) savedDrawState[i].obj.layers.mask = 0;
        done = end;

        const took = performance.now() - start;
        // Grow gently: a batch of objects that each need first-use driver work must not land in one slice
        if (took < sliceBudget * 0.5) batchSize = Math.min(32, batchSize + 1);
        else if (took > sliceBudget) batchSize = Math.max(1, batchSize >> 1);
        onProgress?.(done, savedDrawState.length);
        await yieldToMain();
      }
    } finally {
      for (const [obj, visible] of savedVisible) obj.visible = visible;
      for (const { obj, culled, layerMask } of savedDrawState) {
        obj.frustumCulled = culled;
        obj.layers.mask = layerMask;
      }
      renderer.setScissorTest(hadScissorTest);
      renderer.setViewport(this.scratchViewport);
    }
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.governor.reset();
  }

  /** Call after the render loop was paused so the gap is not mistaken for a slow frame. */
  public resetFrameTiming(): void {
    this.governor.reset();
  }

  /** Current render-quality scale: 1 at the starting resolution, lower when the device struggles. */
  public get qualityScale(): number {
    return this.governor.scale;
  }

  /** Renders one frame of the attached scene and lets the governor adapt resolution to the frame rate. */
  public render(camera: THREE.Camera, nowMs: number): void {
    if (!this.scene) return;
    if (this.adaptiveQuality && this.governor.sample(nowMs)) {
      this.renderer.setPixelRatio(this.basePixelRatio * this.governor.scale);
    }
    const halfRateShadows = this.governor.scale < HALF_RATE_SHADOW_SCALE;
    this.renderer.shadowMap.autoUpdate = !halfRateShadows;
    if (halfRateShadows && (this.frameIndex++ & 1) === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, camera);
  }

  public dispose(): void {
    for (const target of this.envTargets.values()) target.dispose();
    this.envTargets.clear();
    this.pmrem.dispose();
    this.depthProbeTarget.dispose();
    this.renderer.dispose();
    // Dropping the context frees whatever is still on the GPU (shared asset templates, cached programs)
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
