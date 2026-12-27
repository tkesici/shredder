import * as THREE from 'three';
import { FrameGovernor } from './FrameGovernor';
import { PostEffects, type FilmLook, type PostEffectSwitches } from './PostEffects';
import { yieldToMain } from './yieldToMain';

/** Longest stretch of incremental GPU preparation work before the thread is handed back. */
const SLICE_BUDGET_MS = 7;
const LINK_POLL_INTERVAL_MS = 16;
/** Longest stretch of texture uploads, as the GPU takes for them, before the next slice is sized anew. */
const UPLOAD_SLICE_BUDGET_MS = 16;
/** Most textures handed over in one slice. */
const UPLOAD_BATCH_LIMIT = 16;
/** How often the GPU is asked whether it has caught up with a slice of preparation work. */
const GPU_POLL_INTERVAL_MS = 4;
/** Pixel ratio the game starts at; the governor may raise it up to MAX_PIXEL_RATIO on fast devices. */
const START_PIXEL_RATIO = 1.35;
const MAX_PIXEL_RATIO = 2;
const MIN_QUALITY_SCALE = 0.55;
/**
 * MSAA samples of every buffer lit geometry is drawn into. It is the same in all quality tiers:
 * drivers build pipeline state per sample count, so changing it would stall on every program.
 */
const SCENE_SAMPLES = 4;
/** The light-shaft buffer relative to the frame. Shafts are soft, and half the side is a quarter of the fill. */
const HAZE_SCALE = 0.5;
/** Side of the stand-in buffers that warm-up draws go to: the real formats, next to no pixels. */
const WARM_TARGET_SIZE = 4;
/** Most objects a warm-up batch draws at once. */
const WARM_BATCH_LIMIT = 32;
/**
 * Layer on which late arrivals are drawn for the first time. The camera that does it sees this
 * layer alone, so nothing has to be hidden in a scene that is on show in between batches.
 */
const LATE_WARM_LAYER = 31;

const SHADOW_PASS_SIDE: Record<THREE.Side, THREE.Side> = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

const WHITE = new THREE.Color(0xffffff);
const BLACK = new THREE.Color(0x000000);

/** Effect levels, richest first: the order the frame governor steps through them. */
export type QualityTier = 'full' | 'reduced' | 'minimal';
export const QUALITY_TIERS: readonly QualityTier[] = ['full', 'reduced', 'minimal'];

/** The screen-space effects of each tier. What a tier means for shadows is the light rig's business. */
const TIER_EFFECTS: Record<QualityTier, PostEffectSwitches> = {
  full: { ambientOcclusion: true, bloom: true, grain: true },
  reduced: { ambientOcclusion: false, bloom: true, grain: true },
  minimal: { ambientOcclusion: false, bloom: false, grain: false },
};

/**
 * Uniforms the renderer keeps current for materials drawn in the light-shaft pass (see
 * {@link ConcertRenderer.addHazeVolume}). Such a material shares these objects by reference.
 */
export interface HazeUniforms {
  /** Depth buffer of the scene the shafts are laid over. */
  uSceneDepth: THREE.IUniform<THREE.Texture | null>;
  /** 1 / size of the shaft buffer in pixels. */
  uHazeTexel: THREE.IUniform<THREE.Vector2>;
}

/**
 * Replaces three.js' soft shadow filter (sixteen taps per light, for every lit pixel) with a box
 * filter over the shadow map's texels that a light picks the width of at run time: one texel and
 * four taps when its `shadow.radius` is below 0.5, two texels and nine taps otherwise. Each tap is
 * weighted by the share of its texel the box covers, so a shadow's edge is a smooth ramp at either
 * width. The choice is a uniform: quality tiers trade softness for fill rate without a single
 * program being rebuilt, and the lit shaders shrink, which is what boot time is spent compiling.
 */
function installSelectableShadowFilter(): void {
  const SOFT_BRANCH = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
  const NEXT_BRANCH = '#elif defined( SHADOWMAP_TYPE_VSM )';
  const INSTALLED_MARK = 'shadowRadius < 0.5';
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes(INSTALLED_MARK)) return;
  const from = chunk.indexOf(SOFT_BRANCH);
  const to = chunk.indexOf(NEXT_BRANCH, from);
  if (from < 0 || to < 0) {
    // A three.js that words its shadow chunk differently still renders, with its own soft filter
    if (import.meta.env.DEV) throw new Error('three.js shadow chunk changed: selectable shadow filter not installed');
    return;
  }
  const tap = (x: number, y: number): string =>
    `texture2DCompare( shadowMap, uv + vec2( ${x.toFixed(1)}, ${y.toFixed(1)} ) * texel, shadowCoord.z )`;
  const row = (y: number): string => `( weightX.x * ${tap(-1, y)} + weightX.y * ${tap(0, y)} + weightX.z * ${tap(1, y)} )`;
  const filter = /* glsl */ `${SOFT_BRANCH}

			vec2 texel = vec2( 1.0 ) / shadowMapSize;
			vec2 position = shadowCoord.xy * shadowMapSize;

			if ( ${INSTALLED_MARK} ) {

				vec2 corner = floor( position - 0.5 );
				vec2 blend = position - 0.5 - corner;
				vec2 uv = ( corner + 0.5 ) * texel;
				shadow = mix(
					mix( ${tap(0, 0)}, ${tap(1, 0)}, blend.x ),
					mix( ${tap(0, 1)}, ${tap(1, 1)}, blend.x ),
					blend.y );

			} else {

				vec2 centre = floor( position );
				vec2 blend = position - centre;
				vec2 uv = ( centre + 0.5 ) * texel;
				vec3 weightX = vec3( 1.0 - blend.x, 1.0, blend.x );
				vec3 weightY = vec3( 1.0 - blend.y, 1.0, blend.y ) * 0.25;
				shadow = weightY.x * ${row(-1)} + weightY.y * ${row(0)} + weightY.z * ${row(1)};

			}

		`;
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, from) + filter + chunk.slice(to);
}

type Renderable = THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;

function isRenderable(obj: THREE.Object3D): obj is Renderable {
  const o = obj as Partial<THREE.Mesh & THREE.Points & THREE.Line & THREE.Sprite>;
  return o.isMesh === true || o.isPoints === true || o.isLine === true || o.isSprite === true;
}

function forEachMaterial(obj: THREE.Object3D, visit: (material: THREE.Material) => void): void {
  if (!isRenderable(obj) || !obj.material) return;
  if (Array.isArray(obj.material)) {
    for (const m of obj.material) visit(m);
  } else {
    visit(obj.material);
  }
}

/** A program to create ahead of use, with the buffer it will draw into (null is the canvas). */
interface CompileUnit {
  object: THREE.Object3D;
  camera: THREE.Camera;
  lightScene: THREE.Scene | null;
  target: THREE.WebGLRenderTarget | null;
  asShadowCaster: boolean;
}

/**
 * Single-context HDR renderer for the whole game (boot spinner, launch diorama and gameplay).
 *
 * Nothing lit is drawn straight to the canvas. The stage goes into a multisampled linear buffer,
 * light shafts into a half-size buffer of their own, and {@link PostEffects} develops the result
 * (ambient occlusion, bloom, ACES tone curve, grade) onto the canvas, which therefore needs no
 * antialiasing of its own. Small lit scenes shown on top (spinning guitars) take the same route
 * through {@link renderInset}. Which effects run is decided by a {@link QualityTier}; the frame
 * governor lowers resolution first and tiers second when the device cannot keep up.
 *
 * All GPU preparation is incremental: shader programs are linked by the driver in parallel
 * (KHR_parallel_shader_compile) and textures, geometry and first-use program state are pushed
 * in slices of a few milliseconds, so the main thread never stalls while a scene is being prepared.
 */
export class ConcertRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  /** Automatic resolution and tier changes; switched off for automated browsers, which need deterministic output. */
  public adaptiveQuality = !navigator.webdriver;
  public readonly hazeUniforms: HazeUniforms = {
    uSceneDepth: { value: null },
    uHazeTexel: { value: new THREE.Vector2(1, 1) },
  };

  private scene: THREE.Scene | null = null;
  private readonly hazeScene = new THREE.Scene();
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envTargets = new Map<THREE.Texture, THREE.WebGLRenderTarget>();
  private basePixelRatio: number;
  /** Highest resolution scale the governor may reach: the display's own pixel ratio, within MAX_PIXEL_RATIO. */
  private maxQualityScale: number;
  /** The display's pixel ratio the two above were derived from. */
  private deviceRatio: number;
  private governor: FrameGovernor;
  private readonly depthProbeTarget = new THREE.WebGLRenderTarget(1, 1);
  /**
   * Stand-ins for the shadow pass' depth material, by the caster properties that select its program.
   * They are kept for good: each holds its depth programs in the cache until the pass adopts them,
   * and none owns a GPU resource.
   */
  private readonly shadowStandIns = new Map<string, THREE.MeshDepthMaterial>();
  private readonly standInTextures = new Map<number, THREE.Texture>();
  private readonly parallelCompile: boolean;
  /** The pass that lays insets over the canvas serves the boot screen, so its program is created with the first batch of any kind. */
  private insetProgramCreated = false;
  /**
   * What has been drawn at least once, by program and kind of mesh (see {@link firstUses}). Many
   * drivers finish a program only when it first draws, so warm-up batches are cut to hold one
   * first use each: the stall is then one program long at worst.
   */
  private readonly drawnOnce = new Set<string>();
  private readonly lateWarmCamera = new THREE.PerspectiveCamera();

  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private readonly hazeTarget: THREE.WebGLRenderTarget;
  private readonly insetTarget: THREE.WebGLRenderTarget;
  /** Tiny twins of the scene and inset buffers: same formats and sample count, so drawing into them readies the same pipeline state. */
  private readonly sceneWarmTarget: THREE.WebGLRenderTarget;
  private readonly insetWarmTarget: THREE.WebGLRenderTarget;
  private readonly post: PostEffects;

  private tier: QualityTier;
  /** While a tier is pinned (by the URL, for an automated browser or through {@link setQualityTier}) the governor only adapts the resolution. */
  private tierPinned: boolean;

  private readonly scratchViewport = new THREE.Vector4();
  private readonly scratchScissor = new THREE.Vector4();
  private readonly insetRect = new THREE.Vector4();
  private readonly scratchSize = new THREE.Vector2();
  private readonly scratchColor = new THREE.Color();

  constructor(container: HTMLElement) {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const deviceRatio = window.devicePixelRatio || 1;

    installSelectableShadowFilter();
    // The canvas only ever receives finished frames, so it carries no multisampling of its own
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.deviceRatio = deviceRatio;
    this.basePixelRatio = Math.min(deviceRatio, START_PIXEL_RATIO);

    this.maxQualityScale = Math.min(deviceRatio, MAX_PIXEL_RATIO) / this.basePixelRatio;

    const requestedTier = new URLSearchParams(window.location.search).get('quality');
    const urlTier = QUALITY_TIERS.find((tier) => tier === requestedTier);
    this.tierPinned = urlTier !== undefined || navigator.webdriver;
    this.tier = urlTier ?? 'full';
    this.governor = this.createGovernor(1);

    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Only reached by a render straight to the canvas (developer tooling); frames of the game are
    // tone-mapped by the develop pass with the same curve.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    // Info-log queries stall on the driver for every program; they are only useful while developing
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    container.appendChild(this.renderer.domElement);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.parallelCompile = this.renderer.extensions.has('KHR_parallel_shader_compile');

    const hdr = this.supportsMultisampledFloat();
    this.sceneTarget = this.createLitTarget(hdr, false);
    this.sceneWarmTarget = this.createLitTarget(hdr, false);
    this.insetTarget = this.createLitTarget(hdr, true);
    this.insetWarmTarget = this.createLitTarget(hdr, true);
    this.hazeTarget = new THREE.WebGLRenderTarget(1, 1, { ...this.linearColorOptions(hdr), depthBuffer: false });
    this.post = new PostEffects(this.linearColorOptions(hdr));
    this.hazeScene.background = BLACK;
    this.hazeUniforms.uSceneDepth.value = this.sceneTarget.depthTexture;
  }

  /**
   * Float colour buffers are an extension, and multisampling them is optional even where it
   * exists. Without both the scene falls back to 8-bit sRGB buffers: still antialiased and blended
   * in linear light, but highlights clip at white before the tone curve and no longer feed a glow.
   */
  private supportsMultisampledFloat(): boolean {
    if (!this.renderer.extensions.has('EXT_color_buffer_float')) return false;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const counts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) as Int32Array | null;
    return counts !== null && counts.length > 0 && counts[0] >= SCENE_SAMPLES;
  }

  /**
   * Texel layout of the linear colour buffers. Packed 11/11/10-bit floats hold stage light as well
   * as 16-bit ones at half the memory traffic, which is what integrated GPUs run out of first.
   */
  private linearColorOptions(hdr: boolean): THREE.RenderTargetOptions {
    return hdr
      ? { format: THREE.RGBFormat, type: THREE.HalfFloatType, internalFormat: 'R11F_G11F_B10F' }
      : { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace };
  }

  /** A multisampled buffer for lit geometry; `withAlpha` keeps coverage so the result can be laid over the canvas. */
  private createLitTarget(hdr: boolean, withAlpha: boolean): THREE.WebGLRenderTarget {
    const color: THREE.RenderTargetOptions = hdr && withAlpha ? { type: THREE.HalfFloatType } : this.linearColorOptions(hdr);
    const size = WARM_TARGET_SIZE;
    return new THREE.WebGLRenderTarget(size, size, {
      ...color,
      samples: SCENE_SAMPLES,
      depthTexture: withAlpha ? null : new THREE.DepthTexture(size, size),
    });
  }

  public attachScene(scene: THREE.Scene): void {
    this.scene = scene;
  }

  /** A governor for the tiers it may currently choose from, starting at `scale` and the tier in use. */
  private createGovernor(scale: number): FrameGovernor {
    return this.tierPinned
      ? new FrameGovernor(MIN_QUALITY_SCALE, this.maxQualityScale, scale)
      : new FrameGovernor(MIN_QUALITY_SCALE, this.maxQualityScale, scale, QUALITY_TIERS.length, QUALITY_TIERS.indexOf(this.tier));
  }

  /** The effect level frames are currently rendered with. */
  public get qualityTier(): QualityTier {
    return this.tier;
  }

  /**
   * Pins the effect level from the next frame on, or with `null` hands the choice back to the frame
   * governor, which carries on from the level in use. Switching costs no shader compilation; a tier
   * with other shadow-map sizes reallocates those maps once.
   */
  public setQualityTier(tier: QualityTier | null): void {
    if (tier !== null) this.tier = tier;
    this.tierPinned = tier !== null;
    // The governor plans its descents around the tiers it may use, so it starts afresh at the resolution it has reached
    this.governor = this.createGovernor(this.governor.scale);
  }

  /** Sets exposure, glow and grade of the stage picture, typically once per venue. */
  public setFilmLook(look: FilmLook): void {
    this.post.setLook(look);
  }

  /**
   * Registers an object that is drawn after the scene into the half-resolution light-shaft buffer
   * and added to the frame. It gets no depth buffer: its material tests against
   * {@link hazeUniforms}.uSceneDepth itself, which is also what lets it fade softly into surfaces.
   */
  public addHazeVolume(object: THREE.Object3D): void {
    this.hazeScene.add(object);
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
   * Preparing the attached stage scene also prepares the light shafts and the post-processing
   * passes that frame it.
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
    const units: CompileUnit[] = [];
    const shadowCasters: CompileUnit[] = [];
    const seen = new Set<string>();

    const collect = (obj: THREE.Object3D, scene: THREE.Scene): boolean => {
      let ownsLight = (obj as THREE.Light).isLight === true;
      for (const child of obj.children) {
        if (collect(child, scene)) ownsLight = true;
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
          const depth = this.getShadowStandInMaterial(material);
          let standIn: THREE.Mesh;
          if (instanced) {
            const instancedStandIn = new THREE.InstancedMesh(obj.geometry, depth, 1);
            if ((obj as THREE.InstancedMesh).instanceColor) instancedStandIn.setColorAt(0, WHITE);
            standIn = instancedStandIn;
          } else {
            standIn = skinned ? new THREE.SkinnedMesh(obj.geometry, depth) : new THREE.Mesh(obj.geometry, depth);
          }
          shadowCasters.push({ object: standIn, camera, lightScene: scene, target: this.depthProbeTarget, asShadowCaster: true });
        }
      });
      // Every lit program is built for a linear off-screen buffer: none ever draws to the canvas
      if (isNewVariant) units.push({ object: obj, camera, lightScene: scene, target: this.sceneWarmTarget, asShadowCaster: false });
      return false;
    };
    for (const root of roots) collect(root, lightScene);

    if (!this.insetProgramCreated) {
      this.insetProgramCreated = true;
      units.push({ ...this.post.insetWarmUnit, lightScene: null, asShadowCaster: false });
    }
    if (this.scene !== null && roots.includes(this.scene)) {
      collect(this.hazeScene, this.hazeScene);
      for (const pass of this.post.frameWarmUnits) units.push({ ...pass, lightScene: null, asShadowCaster: false });
    }
    units.push(...shadowCasters);

    const renderer = this.renderer;
    const programs = renderer.info.programs ?? [];
    const total = units.length;
    let done = 0;
    let sliceStart = performance.now();

    // The cache key of a program depends on the kind of buffer bound while it is built (linear
    // off-screen or the display-encoded canvas), so each unit is compiled under the one it will be
    // drawn to. The shadow pass additionally draws casters with the renderer's internal depth
    // material, whose programs compile() never sees: stand-in meshes with an equivalent material,
    // compiled under the same pipeline state as that pass (off-screen target, no fog), produce
    // identical keys. All of that state is confined to the synchronous call.
    const compile = (unit: CompileUnit): void => {
      const previousTarget = renderer.getRenderTarget();
      const fog = unit.lightScene?.fog ?? null;
      if (unit.asShadowCaster && unit.lightScene) unit.lightScene.fog = null;
      renderer.setRenderTarget(unit.target);
      renderer.compile(unit.object, unit.camera, unit.lightScene);
      renderer.setRenderTarget(previousTarget);
      if (unit.asShadowCaster && unit.lightScene) unit.lightScene.fog = fog;
    };

    for (const unit of units) {
      const programsBefore = programs.length;
      compile(unit);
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
    onProgress?.(total, total);
  }

  /**
   * The depth material a shadow pass would draw a caster with, as far as its shader program goes.
   * three.js keeps that material to itself and re-dresses it for every caster: the shadow side,
   * colour map, alpha map and alpha test of the caster's own material are copied onto it, and all
   * four are part of the program's cache key. A stand-in dressed the same way therefore yields the
   * very program the pass will ask for, whichever caster it happens to meet first.
   */
  private getShadowStandInMaterial(source: THREE.Material): THREE.MeshDepthMaterial {
    const textured = source as THREE.MeshStandardMaterial;
    const key = this.shadowStandInKey(source);
    let depth = this.shadowStandIns.get(key);
    if (!depth) {
      depth = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        side: source.shadowSide ?? SHADOW_PASS_SIDE[source.side],
        map: this.getStandInTexture(textured.map ? textured.map.channel : -1),
        alphaMap: this.getStandInTexture(textured.alphaMap ? textured.alphaMap.channel : -1),
        alphaTest: source.alphaTest,
      });
      this.shadowStandIns.set(key, depth);
    }
    return depth;
  }

  /** The caster properties that select a depth program, as one string. */
  private shadowStandInKey(source: THREE.Material): string {
    const textured = source as THREE.MeshStandardMaterial;
    const side = source.shadowSide ?? SHADOW_PASS_SIDE[source.side];
    const mapChannel = textured.map ? textured.map.channel : -1;
    const alphaMapChannel = textured.alphaMap ? textured.alphaMap.channel : -1;
    return `${side}:${mapChannel}:${alphaMapChannel}:${source.alphaTest > 0}`;
  }

  /** A program only records that a texture slot is taken and which UV set addresses it, so stand-ins carry empty textures. */
  private getStandInTexture(channel: number): THREE.Texture | null {
    if (channel < 0) return null;
    let texture = this.standInTextures.get(channel);
    if (!texture) {
      texture = new THREE.Texture();
      texture.channel = channel;
      this.standInTextures.set(channel, texture);
    }
    return texture;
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

  /**
   * Hands the thread back until the GPU has executed everything issued so far.
   *
   * WebGL calls return before the GPU has done the work. Preparation that only yields between
   * slices therefore runs ahead of it: seconds of draws and first-use shader work pile up unseen,
   * and whatever next needs an answer from the GPU (the copy of the boot spinner's last frame, a
   * frame of the launch screen) stalls the page for all of it at once. Waiting for a fence after
   * each slice keeps the two in step without ever blocking, and makes a slice's duration the time
   * it really took. A hidden tab shows nobody a stall and holds timers back, so it does not wait.
   */
  private async whenGpuCaughtUp(): Promise<void> {
    if (document.hidden) return yieldToMain();
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence === null) return yieldToMain();
    gl.flush();
    try {
      // A fence's state only changes between tasks, so it is asked after a yield, never in a loop of its own
      do {
        await yieldToMain(document.hidden ? 0 : GPU_POLL_INTERVAL_MS);
      } while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED);
    } finally {
      gl.deleteSync(fence);
    }
  }

  /** Uploads every texture referenced by the roots' materials, a few milliseconds at a time. */
  public async uploadTextures(
    roots: readonly THREE.Object3D[],
    onProgress?: (done: number, total: number) => void
  ): Promise<void> {
    const pending = new Set<THREE.Texture>();
    const gather = (root: THREE.Object3D): void => {
      root.traverse((obj) => {
        forEachMaterial(obj, (material) => {
          for (const value of Object.values(material)) {
            const tex = value as THREE.Texture | null;
            if (tex && tex.isTexture && !tex.isRenderTargetTexture) pending.add(tex);
          }
          // Textures of a shader material live in its uniforms rather than in fields of their own
          const uniforms = (material as THREE.ShaderMaterial).uniforms as Record<string, THREE.IUniform> | undefined;
          if (!uniforms) return;
          for (const uniform of Object.values(uniforms)) {
            const tex = uniform.value as THREE.Texture | null;
            if (tex && tex.isTexture && !tex.isRenderTargetTexture && !(tex as THREE.DepthTexture).isDepthTexture) pending.add(tex);
          }
        });
      });
    };
    for (const root of roots) gather(root);
    if (this.scene !== null && roots.includes(this.scene)) gather(this.hazeScene);

    // The call that hands a texture over returns at once; decoding, copying and building its mip
    // chain are the GPU's work. Slices are therefore sized by how long the GPU took for the last one.
    const textures = [...pending];
    let batchSize = 1;
    let done = 0;
    while (done < textures.length) {
      const start = performance.now();
      const end = Math.min(textures.length, done + batchSize);
      for (; done < end; done++) this.renderer.initTexture(textures[done]);
      await this.whenGpuCaughtUp();
      const took = performance.now() - start;
      if (took < UPLOAD_SLICE_BUDGET_MS * 0.5) batchSize = Math.min(UPLOAD_BATCH_LIMIT, batchSize + 1);
      else if (took > UPLOAD_SLICE_BUDGET_MS) batchSize = Math.max(1, batchSize >> 1);
      onProgress?.(done, textures.length);
    }
    onProgress?.(pending.size, pending.size);
  }

  /**
   * Draws every object of a scene once into a few off-screen pixels, a small batch at a time, so
   * vertex buffers, skeleton textures, the shadow pass and first-use program state are all resident
   * before the scene is shown. Objects that are currently hidden (alternate props, the POV rig) are
   * included, which is what makes later mode and prop switches free of first-use hitches. For the
   * attached stage scene the light shafts and every post-processing pass are run once as well.
   */
  public async warmDraw(
    scene: THREE.Scene,
    camera: THREE.Camera,
    onProgress?: (done: number, total: number) => void
  ): Promise<void> {
    const savedVisible: Array<[THREE.Object3D, boolean]> = [];
    const savedDrawState: Array<{ obj: Renderable; culled: boolean; layerMask: number }> = [];
    const shadows: THREE.LightShadow[] = [];

    // A hidden subtree that owns lights must stay hidden: revealing it would change the light
    // counts and with them every lit program's cache key.
    const reveal = (obj: THREE.Object3D): boolean => {
      const light = obj as THREE.Light;
      if (light.isLight) {
        if (light.castShadow && light.shadow) shadows.push(light.shadow);
        return true;
      }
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

    // Every batch redraws the shadow maps, and clearing them at their real size each time would
    // outweigh the draws being warmed; a few texels ready the same pipeline state.
    const shadowMapSizes = shadows.map((shadow) => shadow.mapSize.clone());
    const resizeShadowMaps = (sizeOf: (index: number) => THREE.Vector2): void => {
      shadows.forEach((shadow, index) => {
        shadow.mapSize.copy(sizeOf(index));
        shadow.map?.dispose();
        shadow.map = null;
        shadow.needsUpdate = true;
      });
    };
    const warmShadowMapSize = new THREE.Vector2(WARM_TARGET_SIZE, WARM_TARGET_SIZE);
    resizeShadowMaps(() => warmShadowMapSize);

    const renderer = this.renderer;
    const isStage = scene === this.scene;
    const target = isStage ? this.sceneWarmTarget : this.insetWarmTarget;
    const drawBatch = (): void => {
      // Shadow maps that are refreshed on demand must take part in every batch, or casters would
      // meet the shadow pass for the first time during play
      for (const shadow of shadows) shadow.needsUpdate = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    };

    try {
      // An empty pass measures the fixed cost of a render call (state setup, shadow-map clear).
      // Where that alone is expensive, as on software rasterisers, tiny batches would multiply
      // it, so the slice budget stretches to keep the fixed cost a minor share of each slice.
      const emptyPassStart = performance.now();
      drawBatch();
      await this.whenGpuCaughtUp();
      const sliceBudget = Math.max(SLICE_BUDGET_MS, (performance.now() - emptyPassStart) * 4);

      let batchSize = 1;
      let done = 0;
      while (done < savedDrawState.length) {
        const start = performance.now();
        const batch = this.nextWarmBatch(savedDrawState, done, batchSize);
        for (let i = done; i < batch.end; i++) savedDrawState[i].obj.layers.mask = savedDrawState[i].layerMask;
        drawBatch();
        for (let i = done; i < batch.end; i++) savedDrawState[i].obj.layers.mask = 0;
        done = batch.end;
        await this.whenGpuCaughtUp();

        batchSize = this.adaptWarmBatchSize(batchSize, batch.hasFirstUse, performance.now() - start, sliceBudget);
        onProgress?.(done, savedDrawState.length);
      }
    } finally {
      for (const [obj, visible] of savedVisible) obj.visible = visible;
      for (const { obj, culled, layerMask } of savedDrawState) {
        obj.frustumCulled = culled;
        obj.layers.mask = layerMask;
      }
      resizeShadowMaps((index) => shadowMapSizes[index]);
    }

    // Finally the passes that bring such a scene to the canvas. Something else may be on show
    // there (the boot spinner), so only a single pixel of it is touched.
    if (isStage) {
      // One complete frame with every effect on: buffers get their real size and each pass its
      // first-use state, whatever tier the game then starts in. The scene and its light shafts are
      // clipped to a pixel as well; nobody sees this frame, and its fill would only cost time.
      this.syncBufferSizes();
      const clipped = [this.sceneTarget, this.hazeTarget];
      for (const buffer of clipped) {
        buffer.scissor.set(0, 0, 1, 1);
        buffer.scissorTest = true;
      }
      renderer.getScissor(this.scratchScissor);
      const scissorTest = renderer.getScissorTest();
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      this.renderFrame(camera, TIER_EFFECTS.full);
      renderer.setScissor(this.scratchScissor);
      renderer.setScissorTest(scissorTest);
      for (const buffer of clipped) {
        buffer.scissor.set(0, 0, buffer.width, buffer.height);
        buffer.scissorTest = false;
      }
    } else {
      this.drawInset(scene, camera, this.insetRect.set(0, 0, 1, 1), 1, this.insetWarmTarget);
    }
    await this.whenGpuCaughtUp();
  }

  /**
   * Draws roots that arrive after their scene was warmed (a guitar, a character, a venue, the
   * crowd) once into a few off-screen pixels, so that showing them later costs no first-use work.
   * A root may hang in the scene, hidden or not, or be a template outside it.
   *
   * The scene may be on show while this runs, so nothing in it is touched across a yield: each
   * batch attaches, reveals, draws and restores within one task, and a camera that sees only
   * {@link LATE_WARM_LAYER} keeps everything else out of the batch. Lights join that layer for the
   * draw, because a light the camera cannot see would not be counted and lit programs are built
   * per light count.
   */
  public async warmDrawLate(roots: readonly THREE.Object3D[], scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
    const pending: Array<{ obj: Renderable }> = [];
    for (const root of roots) {
      root.traverse((obj) => {
        if (isRenderable(obj)) pending.push({ obj });
      });
    }
    if (pending.length === 0) return;

    const lights: THREE.Light[] = [];
    scene.traverse((obj) => {
      if ((obj as THREE.Light).isLight) lights.push(obj as THREE.Light);
    });

    const warmCamera = this.lateWarmCamera;
    const renderer = this.renderer;
    const hidden: THREE.Object3D[] = [];
    const unculled: Renderable[] = [];
    const drawBatch = (from: number, to: number): void => {
      warmCamera.copy(camera as THREE.PerspectiveCamera, false);
      warmCamera.layers.set(LATE_WARM_LAYER);
      const attached = roots.filter((root) => root.parent === null);
      for (const root of attached) scene.add(root);
      for (const light of lights) {
        light.layers.enable(LATE_WARM_LAYER);
        // The shadow pass has to meet the batch, and the frame that follows has to draw its maps afresh
        if (light.castShadow && light.shadow) light.shadow.needsUpdate = true;
      }
      for (let i = from; i < to; i++) {
        const obj = pending[i].obj;
        obj.layers.enable(LATE_WARM_LAYER);
        if (obj.frustumCulled) {
          obj.frustumCulled = false;
          unculled.push(obj);
        }
        for (let node: THREE.Object3D | null = obj; node !== null && node !== scene; node = node.parent) {
          if (node.visible) continue;
          node.visible = true;
          hidden.push(node);
        }
      }

      renderer.setRenderTarget(this.sceneWarmTarget);
      renderer.render(scene, warmCamera);
      renderer.setRenderTarget(null);

      for (let i = from; i < to; i++) pending[i].obj.layers.disable(LATE_WARM_LAYER);
      for (const node of hidden) node.visible = false;
      for (const obj of unculled) obj.frustumCulled = true;
      hidden.length = 0;
      unculled.length = 0;
      for (const light of lights) {
        light.layers.disable(LATE_WARM_LAYER);
        if (light.castShadow && light.shadow) light.shadow.needsUpdate = true;
      }
      for (const root of attached) scene.remove(root);
    };

    // As in warmDraw, an empty pass measures what every batch costs whatever it holds (here also two
    // shadow maps cleared at their real size), and the slice budget keeps that a minor share
    const emptyPassStart = performance.now();
    drawBatch(0, 0);
    await this.whenGpuCaughtUp();
    const sliceBudget = Math.max(SLICE_BUDGET_MS, (performance.now() - emptyPassStart) * 4);

    let batchSize = 1;
    let done = 0;
    while (done < pending.length) {
      const start = performance.now();
      const batch = this.nextWarmBatch(pending, done, batchSize);
      drawBatch(done, batch.end);
      done = batch.end;
      await this.whenGpuCaughtUp();
      batchSize = this.adaptWarmBatchSize(batchSize, batch.hasFirstUse, performance.now() - start, sliceBudget);
    }
  }

  /**
   * The warm-up batch that starts at `from`: it ends after `limit` objects, or just before the
   * object that would bring a second first use into it.
   */
  private nextWarmBatch(objects: ReadonlyArray<{ obj: Renderable }>, from: number, limit: number): { end: number; hasFirstUse: boolean } {
    let end = from;
    let hasFirstUse = false;
    const last = Math.min(objects.length, from + limit);
    while (end < last) {
      const uses = this.firstUses(objects[end].obj);
      if (uses.length > 0) {
        if (hasFirstUse) break;
        hasFirstUse = true;
        for (const use of uses) this.drawnOnce.add(use);
      }
      end++;
    }
    return { end, hasFirstUse };
  }

  /**
   * The size of the next warm-up batch after one that took `tookMs`. A batch with a first use says
   * nothing about what its objects cost to draw, so it leaves the size alone; the others grow it
   * gently while they stay well inside the budget and halve it when they exceed it.
   */
  private adaptWarmBatchSize(size: number, hadFirstUse: boolean, tookMs: number, budgetMs: number): number {
    if (hadFirstUse) return size;
    if (tookMs < budgetMs * 0.5) return Math.min(WARM_BATCH_LIMIT, size + 1);
    if (tookMs > budgetMs) return Math.max(1, size >> 1);
    return size;
  }

  /**
   * The first uses drawing `obj` would be: its materials' programs and, for a shadow caster, the
   * depth program of the shadow pass, each together with the kind of mesh, which selects a variant
   * of the program. A material that has no program yet counts as a first use every time.
   */
  private firstUses(obj: Renderable): string[] {
    const mesh = obj as THREE.Mesh & Partial<THREE.InstancedMesh>;
    const kind = `${(obj as THREE.SkinnedMesh).isSkinnedMesh === true}:${mesh.isInstancedMesh === true}:${Boolean(mesh.instanceColor)}`;
    const uses: string[] = [];
    forEachMaterial(obj, (material) => {
      const cached = this.renderer.properties.get(material) as { currentProgram?: { id: number } };
      const program = cached.currentProgram ? String(cached.currentProgram.id) : material.uuid;
      const use = `${program}:${kind}`;
      if (!this.drawnOnce.has(use)) uses.push(use);
      if (mesh.isMesh && obj.castShadow) {
        const depthUse = `depth:${this.shadowStandInKey(material)}:${kind}`;
        if (!this.drawnOnce.has(depthUse)) uses.push(depthUse);
      }
    });
    return uses;
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(width: number, height: number): void {
    this.followDevicePixelRatio();
    this.renderer.setSize(width, height);
    this.governor.reset();
  }

  /**
   * The starting resolution and the governor's ceiling derive from the display's pixel ratio,
   * which changes when the window moves to another display or the page is zoomed, often without
   * any resize: checked every frame, or the picture would stay at the old ratio, blurred on a
   * denser display.
   */
  private followDevicePixelRatio(): void {
    const deviceRatio = window.devicePixelRatio || 1;
    if (deviceRatio === this.deviceRatio) return;
    this.deviceRatio = deviceRatio;
    const base = Math.min(deviceRatio, START_PIXEL_RATIO);
    const maxScale = Math.min(deviceRatio, MAX_PIXEL_RATIO) / base;
    if (base === this.basePixelRatio && maxScale === this.maxQualityScale) return;
    this.basePixelRatio = base;
    this.maxQualityScale = maxScale;
    this.governor = this.createGovernor(Math.min(this.governor.scale, maxScale));
    this.renderer.setPixelRatio(base * this.governor.scale);
  }

  /** Call after the render loop was paused so the gap is not mistaken for a slow frame. */
  public resetFrameTiming(): void {
    this.governor.reset();
  }

  /** Current render-resolution scale: 1 at the starting resolution, lower when the device struggles. */
  public get qualityScale(): number {
    return this.governor.scale;
  }

  /** Buffers follow the canvas: a resize or a resolution step of the governor reallocates them once. */
  private syncBufferSizes(): void {
    const size = this.renderer.getDrawingBufferSize(this.scratchSize);
    if (size.x === this.sceneTarget.width && size.y === this.sceneTarget.height) return;
    this.sceneTarget.setSize(size.x, size.y);
    const hazeWidth = Math.max(1, Math.ceil(size.x * HAZE_SCALE));
    const hazeHeight = Math.max(1, Math.ceil(size.y * HAZE_SCALE));
    this.hazeTarget.setSize(hazeWidth, hazeHeight);
    this.hazeUniforms.uHazeTexel.value.set(1 / hazeWidth, 1 / hazeHeight);
    this.post.setSize(size.x, size.y);
  }

  private renderFrame(camera: THREE.Camera, effects: PostEffectSwitches): void {
    const scene = this.scene;
    if (!scene) return;
    this.syncBufferSizes();

    const renderer = this.renderer;
    // One frame is several render calls; the statistics should describe all of them together
    const info = renderer.info;
    const infoAutoReset = info.autoReset;
    info.autoReset = false;
    info.reset();

    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(this.hazeTarget);
    renderer.render(this.hazeScene, camera);
    this.post.render(renderer, camera, this.sceneTarget, this.hazeTarget.texture, effects);
    renderer.setRenderTarget(null);

    info.autoReset = infoAutoReset;
  }

  /** Renders one frame of the attached scene and lets the governor adapt resolution and effects to the frame rate. */
  public render(camera: THREE.Camera, nowMs: number): void {
    this.followDevicePixelRatio();
    if (this.adaptiveQuality && this.governor.sample(nowMs)) {
      this.renderer.setPixelRatio(this.basePixelRatio * this.governor.scale);
      if (!this.tierPinned) this.tier = QUALITY_TIERS[this.governor.tier];
    }
    this.renderFrame(camera, TIER_EFFECTS[this.tier]);
  }

  /**
   * Draws a small lit scene into a rectangle of the canvas, over whatever is there: antialiased,
   * and developed with the same tone curve as the stage at the given exposure. `rect` is in CSS
   * pixels with the origin at the canvas' bottom-left corner and may reach past the canvas edge.
   */
  public renderInset(scene: THREE.Scene, camera: THREE.Camera, rect: THREE.Vector4, exposure: number): void {
    this.drawInset(scene, camera, rect, exposure, this.insetTarget);
  }

  private drawInset(
    scene: THREE.Scene,
    camera: THREE.Camera,
    rect: THREE.Vector4,
    exposure: number,
    target: THREE.WebGLRenderTarget
  ): void {
    const renderer = this.renderer;
    if (target === this.insetTarget) {
      const ratio = renderer.getPixelRatio();
      const width = Math.max(1, Math.round(rect.z * ratio));
      const height = Math.max(1, Math.round(rect.w * ratio));
      if (target.width !== width || target.height !== height) target.setSize(width, height);
    }

    // Cleared to nothing, so that after the multisample resolve alpha is the scene's coverage
    renderer.getClearColor(this.scratchColor);
    const clearAlpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    renderer.setClearColor(BLACK, 0);
    renderer.autoClear = true;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setClearColor(this.scratchColor, clearAlpha);

    renderer.getViewport(this.scratchViewport);
    renderer.setViewport(rect);
    renderer.autoClear = false;
    this.post.renderInset(renderer, target.texture, exposure);
    renderer.autoClear = autoClear;
    renderer.setViewport(this.scratchViewport);
  }

  public dispose(): void {
    for (const target of this.envTargets.values()) target.dispose();
    this.envTargets.clear();
    this.pmrem.dispose();
    this.depthProbeTarget.dispose();
    for (const standIn of this.shadowStandIns.values()) standIn.dispose();
    this.shadowStandIns.clear();
    for (const target of [this.sceneTarget, this.sceneWarmTarget, this.insetTarget, this.insetWarmTarget, this.hazeTarget]) {
      target.depthTexture?.dispose();
      target.dispose();
    }
    this.post.dispose();
    this.renderer.dispose();
    // Dropping the context frees whatever is still on the GPU (shared asset templates, cached programs)
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
