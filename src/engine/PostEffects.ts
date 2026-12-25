import * as THREE from 'three';

/** Half-resolution steps of the bloom pyramid; the last one is 1/32 of the frame. */
const BLOOM_LEVELS = 5;
/** Scene values above this (after exposure) start to glow; white paper under stage light sits just below it. */
const BLOOM_THRESHOLD = 1.0;
/** The glow fades in over this range around the threshold instead of switching on at it. */
const BLOOM_KNEE = 0.6;
/** Brightest input a single texel may feed into the bloom, so one aliased glint cannot flash a whole halo. */
const BLOOM_MAX_INPUT = 24;
/** World-space reach of ambient occlusion (metres): the scale of a guitar body or an amp sitting on the deck. */
const AO_RADIUS_M = 0.42;
/** The occlusion buffers have 1/AO_DOWNSCALE of the frame's width and height. */
const AO_DOWNSCALE = 2;
/** Occlusion is not computed for a disk wider than this many AO texels: it would only thrash the texture cache. */
const AO_MAX_RADIUS_TEXELS = 28;
/** Beyond this view distance occlusion fades out: the far arena is haze and silhouettes. */
const AO_FADE_END_M = 45;
/**
 * Close to the camera the texel limit cuts the sampling disk down to a fraction of AO_RADIUS_M, and
 * what it still finds there is cut off at the disk's rim while at full strength: a grey halo with
 * a hard, toothed edge around whatever is held up to the lens. Occlusion therefore fades out as the
 * disk loses its reach: complete from AO_FULL_REACH of the radius on, gone at AO_NO_REACH. Through
 * the play cameras' 60 degree lens and in a frame 600 pixels high that is from 0.9 m down to 0.3 m,
 * and twice as far in a frame of 1200. Contact that close is the shadow maps' part.
 */
const AO_FULL_REACH = 0.24;
const AO_NO_REACH = 0.07;
const AO_SAMPLES = 8;
/** A tap has to rise this far above the surface (metres) to count as an occluder, plus AO_BIAS_PER_M for every metre of view distance. */
const AO_BIAS_M = 0.012;
const AO_BIAS_PER_M = 0.002;
/**
 * Added to a tap's squared distance (square metres) before it divides the tap's weight. Without it
 * the weight has no bound as an occluder comes close, and thin things a few centimetres off the
 * floor (the legs of a stand) soot the deck around them; with it, anything nearer than its root
 * (14 cm) weighs as if it were that far away.
 */
const AO_NEAR_SOFTENING_M2 = 0.02;
/** The blur only averages taps whose depth is within this share of the centre's: the same surface, not what lies behind it. */
const AO_BLUR_DEPTH_TOLERANCE = 0.03;
/**
 * Where the vignette begins and where it would be complete, as squared distance from the frame's
 * centre in frame widths and heights. The corners lie at 0.5, so they stop short of the full darkening.
 */
const VIGNETTE_START = 0.12;
const VIGNETTE_END = 0.62;
/** Display code value (0..1, sRGB-encoded) of an 18 % grey card: the pivot the grade's contrast turns around. */
const DISPLAY_MID_GREY = 0.46;

/** How the linear scene is developed for the display. A venue sets it once; nothing here costs a program. */
export interface FilmLook {
  /** Exposure of the ACES tone curve. */
  exposure: number;
  /** Strength of the glow around light sources and highlights. */
  bloom: number;
  /** How strongly creases and contact areas are darkened, 0..1. */
  ambientOcclusion: number;
  /** Darkening toward the frame corners, 0..1. */
  vignette: number;
  /** Film grain amplitude in display units. */
  grain: number;
  /** Colour saturation after the tone curve; 1 leaves it untouched. */
  saturation: number;
  /**
   * Slope of the displayed tone scale at mid grey; 1 leaves it untouched. Black and white stay
   * where they are (the curve eases into both), so this is meant for values near 1.
   */
  contrast: number;
  /** Colour multipliers (hex) for the darkest and the brightest tones: split toning. */
  shadowTint: number;
  highlightTint: number;
}

export const NEUTRAL_FILM_LOOK: FilmLook = {
  exposure: 0.92,
  bloom: 0.5,
  ambientOcclusion: 0.8,
  vignette: 0.3,
  grain: 0.014,
  saturation: 1,
  contrast: 1,
  shadowTint: 0xffffff,
  highlightTint: 0xffffff,
};

/** Which of the optional effects a frame is rendered with. */
export interface PostEffectSwitches {
  ambientOcclusion: boolean;
  bloom: boolean;
  grain: boolean;
}

const FULLSCREEN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Halves the source with five bilinear taps (centre + four diagonals a texel out). On the first
// step it also keeps only what is bright enough to glow and adds the light shafts.
const BLOOM_DOWN_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tSource;
  uniform sampler2D tHaze;
  uniform vec2 uSourceTexel;
  uniform float uPrefilter;
  uniform float uExposure;
  varying vec2 vUv;

  vec3 tap(vec2 uv) {
    return min(texture2D(tSource, uv).rgb, vec3(${BLOOM_MAX_INPUT.toFixed(1)}));
  }

  void main() {
    vec2 o = uSourceTexel;
    vec3 color = tap(vUv) * 4.0;
    color += tap(vUv + vec2(-o.x, -o.y));
    color += tap(vUv + vec2(o.x, -o.y));
    color += tap(vUv + vec2(-o.x, o.y));
    color += tap(vUv + vec2(o.x, o.y));
    color *= 0.125;
    if (uPrefilter > 0.5) {
      color += texture2D(tHaze, vUv).rgb;
      // Soft-knee threshold on display-referred brightness, so the glow follows the venue's exposure
      float brightness = max(color.r, max(color.g, color.b)) * uExposure;
      float soft = clamp(brightness - ${(BLOOM_THRESHOLD - BLOOM_KNEE).toFixed(3)}, 0.0, ${(2 * BLOOM_KNEE).toFixed(3)});
      soft = soft * soft * ${(1 / (4 * BLOOM_KNEE)).toFixed(4)};
      color *= max(soft, brightness - ${BLOOM_THRESHOLD.toFixed(3)}) / max(brightness, 1e-4);
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;

// Doubles the blurred smaller level with a four-tap tent and adds this level's own detail.
const BLOOM_UP_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tSource;
  uniform sampler2D tBase;
  uniform vec2 uSourceTexel;
  varying vec2 vUv;
  void main() {
    vec2 o = uSourceTexel * 0.5;
    vec3 wide = texture2D(tSource, vUv + vec2(-o.x, -o.y)).rgb;
    wide += texture2D(tSource, vUv + vec2(o.x, -o.y)).rgb;
    wide += texture2D(tSource, vUv + vec2(-o.x, o.y)).rgb;
    wide += texture2D(tSource, vUv + vec2(o.x, o.y)).rgb;
    gl_FragColor = vec4(texture2D(tBase, vUv).rgb + wide * 0.25, 1.0);
  }
`;

// Scalable ambient obscurance (McGuire et al. 2012) from the depth buffer alone: view-space
// positions and normals are rebuilt from depth, and a rotated spiral of taps estimates how much of
// the hemisphere above each point is blocked within AO_RADIUS_M. Writes occlusion to R and the
// point's depth to GB, which the blur uses to stay on one surface.
const AO_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDepth;
  // (1 / P[0][0], 1 / P[1][1], P[2][2], P[3][2]) of the camera projection
  uniform vec4 uProjection;
  uniform float uFar;

  const float RADIUS = ${AO_RADIUS_M.toFixed(3)};
  const float TAU = 6.28318530718;
  // Texels of the depth buffer per pixel of this pass, along each axis
  const int DOWNSCALE = ${AO_DOWNSCALE};

  // View-space position of the surface in one texel of the depth buffer. The texel is addressed by
  // its index and the position rebuilt from its own centre. The centre of a pixel of this pass lies
  // exactly on the corner between depth texels, where a filtered lookup lets rounding choose the
  // neighbour; rows that drew from different sides then seem to lie on a step in the floor, which
  // shows as a dark line across it.
  vec3 viewPosition(ivec2 texel, ivec2 size) {
    texel = clamp(texel, ivec2(0), size - 1);
    float z = -uProjection.w / (texelFetch(tDepth, texel, 0).r * 2.0 - 1.0 + uProjection.z);
    vec2 ndc = (vec2(texel) + 0.5) / vec2(size) * 2.0 - 1.0;
    return vec3(ndc * uProjection.xy * -z, z);
  }

  void main() {
    ivec2 size = textureSize(tDepth, 0);
    ivec2 centre = ivec2(gl_FragCoord.xy) * DOWNSCALE;
    vec3 p = viewPosition(centre, size);
    float depth01 = clamp(-p.z / uFar, 0.0, 1.0);
    vec2 packedDepth = fract(vec2(1.0, 255.0) * depth01);
    packedDepth.x -= packedDepth.y / 255.0;
    if (-p.z > ${AO_FADE_END_M.toFixed(1)}) {
      gl_FragColor = vec4(1.0, packedDepth, 1.0);
      return;
    }

    // Across a silhouette the nearer of the two one-sided differences stays on this surface
    vec3 right = viewPosition(centre + ivec2(DOWNSCALE, 0), size) - p;
    vec3 left = p - viewPosition(centre - ivec2(DOWNSCALE, 0), size);
    vec3 up = viewPosition(centre + ivec2(0, DOWNSCALE), size) - p;
    vec3 down = p - viewPosition(centre - ivec2(0, DOWNSCALE), size);
    vec3 dx = abs(right.z) < abs(left.z) ? right : left;
    vec3 dy = abs(up.z) < abs(down.z) ? up : down;
    vec3 normal = normalize(cross(dx, dy));

    // World radius projected to depth texels at this depth, and as much of it as is sampled
    float radiusTexels = RADIUS * float(size.y) / (uProjection.y * -p.z * 2.0);
    float diskTexels = min(${(AO_MAX_RADIUS_TEXELS * AO_DOWNSCALE).toFixed(1)}, radiusTexels);
    // Sixteen spiral rotations interleaved over 4x4 texels; the blur's 4x4 footprint averages one full period
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
    float spin = fract((cell.x * 4.0 + cell.y) * 0.4375) * TAU;

    float sum = 0.0;
    for (int i = 0; i < ${AO_SAMPLES}; i++) {
      float t = (float(i) + 0.5) / ${AO_SAMPLES.toFixed(1)};
      float angle = t * 3.0 * TAU + spin;
      ivec2 tap = centre + ivec2(floor(vec2(cos(angle), sin(angle)) * t * diskTexels + 0.5));
      vec3 v = viewPosition(tap, size) - p;
      float vv = dot(v, v);
      float f = max(RADIUS * RADIUS - vv, 0.0);
      // The bias grows with distance, where depth precision and the rebuilt normal get coarser
      sum += f * f * f * max((dot(v, normal) + p.z * ${AO_BIAS_PER_M.toFixed(4)} - ${AO_BIAS_M.toFixed(4)}) / (vv + ${AO_NEAR_SOFTENING_M2.toFixed(4)}), 0.0);
    }
    float occlusion = sum * ${(5 / (AO_SAMPLES * AO_RADIUS_M ** 6)).toFixed(2)};
    float fade = smoothstep(${AO_FADE_END_M.toFixed(1)}, ${(AO_FADE_END_M * 0.6).toFixed(1)}, -p.z);
    fade *= smoothstep(${AO_NO_REACH.toFixed(3)}, ${AO_FULL_REACH.toFixed(3)}, diskTexels / radiusTexels);
    gl_FragColor = vec4(1.0 - clamp(occlusion, 0.0, 1.0) * fade, packedDepth, 1.0);
  }
`;

// 4x4 box that only averages taps at a similar depth, which removes the interleaved sampling
// pattern without bleeding occlusion across silhouettes.
const AO_BLUR_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tOcclusion;
  uniform vec2 uTexel;
  varying vec2 vUv;

  float unpackDepth(vec2 packedDepth) {
    return dot(packedDepth, vec2(1.0, 1.0 / 255.0));
  }

  void main() {
    float centre = unpackDepth(texture2D(tOcclusion, vUv).gb);
    float sum = 0.0;
    float weightSum = 0.0;
    for (int y = -2; y < 2; y++) {
      for (int x = -2; x < 2; x++) {
        vec3 s = texture2D(tOcclusion, vUv + vec2(float(x), float(y)) * uTexel).rgb;
        float weight = max(0.0, 1.0 - abs(unpackDepth(s.gb) - centre) / (centre * ${AO_BLUR_DEPTH_TOLERANCE.toFixed(3)} + 1e-5));
        sum += s.r * weight;
        weightSum += weight;
      }
    }
    gl_FragColor = vec4(vec3(weightSum > 0.0 ? sum / weightSum : 1.0), 1.0);
  }
`;

// The ACES fit three.js applies to everything drawn straight to a canvas, so a frame developed here
// matches one rendered without the pipeline.
const ACES_FILMIC_GLSL = /* glsl */ `
  uniform float uExposure;

  vec3 RRTAndODTFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }

  vec3 acesFilmic(vec3 color) {
    const mat3 ACES_INPUT = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 ACES_OUTPUT = mat3(
      vec3(1.60475, -0.10208, -0.00327),
      vec3(-0.53108, 1.10813, -0.07276),
      vec3(-0.07367, -0.00605, 1.07602)
    );
    color *= uExposure / 0.6;
    return clamp(ACES_OUTPUT * RRTAndODTFit(ACES_INPUT * color), 0.0, 1.0);
  }
`;

// Develops the linear scene for the display: occlusion, light shafts and glow are combined, the
// ACES curve compresses the range, and a gentle grade, vignette and grain finish the frame. The
// grain is also what keeps dark haze gradients from banding in an 8-bit canvas.
const OUTPUT_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tOcclusion;
  uniform sampler2D tHaze;
  uniform sampler2D tBloom;
  uniform float uOcclusion;
  uniform float uBloom;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uSaturation;
  uniform float uContrast;
  uniform vec3 uShadowTint;
  uniform vec3 uHighlightTint;
  uniform float uSeed;
  varying vec2 vUv;
  ${ACES_FILMIC_GLSL}

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  // Contrast as an S-curve over display code values. Its slope is uContrast at mid grey and eases
  // back to 1 toward black and toward white, so the curve has a toe and a shoulder where a straight
  // line through mid grey would cut off: whatever detail the tone curve left in the shadows and
  // the highlights is still there afterwards.
  vec3 applyContrast(vec3 code) {
    const float MID_GREY = ${DISPLAY_MID_GREY.toFixed(2)};
    // 1 at mid grey; its square reaches 0 at black and at white with no slope left
    vec3 weight = code * (1.0 - code) * ${(1 / (DISPLAY_MID_GREY * (1 - DISPLAY_MID_GREY))).toFixed(4)};
    return code + (uContrast - 1.0) * weight * weight * (code - MID_GREY);
  }

  void main() {
    vec3 color = texture2D(tScene, vUv).rgb;
    // An effect that is switched off costs no texture read
    if (uOcclusion > 0.0) color *= 1.0 - uOcclusion * (1.0 - texture2D(tOcclusion, vUv).r);
    color += texture2D(tHaze, vUv).rgb;
    if (uBloom > 0.0) color += texture2D(tBloom, vUv).rgb * uBloom;

    vec2 fromCentre = vUv - 0.5;
    color *= 1.0 - uVignette * smoothstep(${VIGNETTE_START.toFixed(2)}, ${VIGNETTE_END.toFixed(2)}, dot(fromCentre, fromCentre));

    color = acesFilmic(color);
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luma), color, uSaturation);
    color *= mix(uShadowTint, uHighlightTint, smoothstep(0.0, 0.6, luma));

    gl_FragColor = vec4(max(color, 0.0), 1.0);
    #include <colorspace_fragment>
    // Contrast is a property of the picture as displayed, so it is applied to the encoded values
    gl_FragColor.rgb = applyContrast(gl_FragColor.rgb);
    // Triangular noise: at least one code value of dither, plus the grain, strongest in the mid tones
    float noise = hash(gl_FragCoord.xy + uSeed) + hash(gl_FragCoord.yx + uSeed * 1.7 + 11.0) - 1.0;
    gl_FragColor.rgb += noise * (1.0 / 255.0 + uGrain * (1.0 - luma * 0.6));
  }
`;

// Lays a small multisampled scene over the canvas. Its edge texels arrive premultiplied by their
// coverage, and the tone curve must see the surface's own colour, so coverage is divided out
// before the curve and multiplied back for the blend.
const INSET_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tInset;
  varying vec2 vUv;
  ${ACES_FILMIC_GLSL}

  void main() {
    vec4 texel = texture2D(tInset, vUv);
    gl_FragColor = vec4(acesFilmic(texel.rgb / max(texel.a, 1e-4)), 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * texel.a, texel.a);
  }
`;

interface WarmUnit {
  object: THREE.Object3D;
  camera: THREE.Camera;
  /** What the pass draws into when the game runs: an off-screen buffer or the canvas (null). */
  target: THREE.WebGLRenderTarget | null;
}

function createFullscreenTriangle(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return geometry;
}

function createPassMaterial(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FULLSCREEN_VERTEX_SHADER,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

function createSolidTexture(r: number, g: number, b: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

/**
 * The screen-space half of the pipeline: ambient occlusion from the scene's depth, a bloom pyramid
 * and the final develop pass that tone-maps the linear frame onto the canvas.
 *
 * Every pass is a single program whose behaviour is steered by uniforms, so switching effects on
 * or off (quality tiers) never compiles anything: a disabled effect simply is not rendered and the
 * develop pass reads a neutral 1x1 texture in its place.
 */
export class PostEffects {
  private look: FilmLook = NEUTRAL_FILM_LOOK;
  private readonly shadowTint = new THREE.Color(1, 1, 1);
  private readonly highlightTint = new THREE.Color(1, 1, 1);

  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly triangle = createFullscreenTriangle();
  private readonly white = createSolidTexture(255, 255, 255);
  private readonly black = createSolidTexture(0, 0, 0);

  private readonly bloomDown: THREE.WebGLRenderTarget[] = [];
  private readonly bloomUp: THREE.WebGLRenderTarget[] = [];
  private readonly occlusionRaw: THREE.WebGLRenderTarget;
  private readonly occlusionBlurred: THREE.WebGLRenderTarget;

  private readonly bloomDownMaterial: THREE.ShaderMaterial;
  private readonly bloomUpMaterial: THREE.ShaderMaterial;
  private readonly occlusionMaterial: THREE.ShaderMaterial;
  private readonly occlusionBlurMaterial: THREE.ShaderMaterial;
  private readonly outputMaterial: THREE.ShaderMaterial;
  private readonly insetMaterial: THREE.ShaderMaterial;
  private readonly bloomDownPass: THREE.Mesh;
  private readonly bloomUpPass: THREE.Mesh;
  private readonly occlusionPass: THREE.Mesh;
  private readonly occlusionBlurPass: THREE.Mesh;
  private readonly outputPass: THREE.Mesh;
  private readonly insetPass: THREE.Mesh;

  private frame = 0;

  /**
   * @param colorOptions Texel layout of the linear colour buffers: a float format where the device
   *   can render to one, 8-bit otherwise (the glow then has only clipped highlights to start from).
   */
  constructor(colorOptions: THREE.RenderTargetOptions) {
    const createTarget = (options: THREE.RenderTargetOptions, filter: THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget =>
      new THREE.WebGLRenderTarget(1, 1, { ...options, depthBuffer: false, magFilter: filter, minFilter: filter });

    for (let level = 0; level < BLOOM_LEVELS; level++) {
      this.bloomDown.push(createTarget(colorOptions, THREE.LinearFilter));
      if (level < BLOOM_LEVELS - 1) this.bloomUp.push(createTarget(colorOptions, THREE.LinearFilter));
    }
    this.occlusionRaw = createTarget({ type: THREE.UnsignedByteType }, THREE.NearestFilter);
    this.occlusionBlurred = createTarget({ type: THREE.UnsignedByteType }, THREE.LinearFilter);

    this.bloomDownMaterial = createPassMaterial(BLOOM_DOWN_FRAGMENT_SHADER, {
      tSource: { value: null },
      tHaze: { value: this.black },
      uSourceTexel: { value: new THREE.Vector2() },
      uPrefilter: { value: 0 },
      uExposure: { value: 1 },
    });
    this.bloomUpMaterial = createPassMaterial(BLOOM_UP_FRAGMENT_SHADER, {
      tSource: { value: null },
      tBase: { value: null },
      uSourceTexel: { value: new THREE.Vector2() },
    });
    this.occlusionMaterial = createPassMaterial(AO_FRAGMENT_SHADER, {
      tDepth: { value: null },
      uProjection: { value: new THREE.Vector4() },
      uFar: { value: 100 },
    });
    this.occlusionBlurMaterial = createPassMaterial(AO_BLUR_FRAGMENT_SHADER, {
      tOcclusion: { value: this.occlusionRaw.texture },
      uTexel: { value: new THREE.Vector2() },
    });
    this.outputMaterial = createPassMaterial(OUTPUT_FRAGMENT_SHADER, {
      tScene: { value: null },
      tOcclusion: { value: this.white },
      tHaze: { value: this.black },
      tBloom: { value: this.black },
      uOcclusion: { value: 0 },
      uBloom: { value: 0 },
      uExposure: { value: 1 },
      uVignette: { value: 0 },
      uGrain: { value: 0 },
      uSaturation: { value: 1 },
      uContrast: { value: 1 },
      uShadowTint: { value: this.shadowTint },
      uHighlightTint: { value: this.highlightTint },
      uSeed: { value: 0 },
    });
    this.insetMaterial = createPassMaterial(INSET_FRAGMENT_SHADER, {
      tInset: { value: null },
      uExposure: { value: 1 },
    });
    this.insetMaterial.blending = THREE.CustomBlending;
    this.insetMaterial.blendSrc = THREE.OneFactor;
    this.insetMaterial.blendDst = THREE.OneMinusSrcAlphaFactor;

    const pass = (material: THREE.ShaderMaterial): THREE.Mesh => {
      const mesh = new THREE.Mesh(this.triangle, material);
      mesh.frustumCulled = false;
      return mesh;
    };
    this.bloomDownPass = pass(this.bloomDownMaterial);
    this.bloomUpPass = pass(this.bloomUpMaterial);
    this.occlusionPass = pass(this.occlusionMaterial);
    this.occlusionBlurPass = pass(this.occlusionBlurMaterial);
    this.outputPass = pass(this.outputMaterial);
    this.insetPass = pass(this.insetMaterial);
  }

  public setLook(look: FilmLook): void {
    this.look = look;
    this.shadowTint.setHex(look.shadowTint);
    this.highlightTint.setHex(look.highlightTint);
  }

  /** The passes of a stage frame with the kind of target each draws into, for creating their programs ahead of use. */
  public get frameWarmUnits(): WarmUnit[] {
    return [
      { object: this.bloomDownPass, camera: this.camera, target: this.bloomDown[0] },
      { object: this.bloomUpPass, camera: this.camera, target: this.bloomUp[0] },
      { object: this.occlusionPass, camera: this.camera, target: this.occlusionRaw },
      { object: this.occlusionBlurPass, camera: this.camera, target: this.occlusionBlurred },
      { object: this.outputPass, camera: this.camera, target: null },
    ];
  }

  /** The pass that develops an inset onto the canvas, likewise. */
  public get insetWarmUnit(): WarmUnit {
    return { object: this.insetPass, camera: this.camera, target: null };
  }

  /** Sizes the effect buffers for a frame of `width` x `height` device pixels. */
  public setSize(width: number, height: number): void {
    let w = width;
    let h = height;
    for (let level = 0; level < BLOOM_LEVELS; level++) {
      w = Math.max(1, Math.ceil(w / 2));
      h = Math.max(1, Math.ceil(h / 2));
      this.bloomDown[level].setSize(w, h);
      if (level < BLOOM_LEVELS - 1) this.bloomUp[level].setSize(w, h);
    }
    const occlusionW = Math.max(1, Math.ceil(width / AO_DOWNSCALE));
    const occlusionH = Math.max(1, Math.ceil(height / AO_DOWNSCALE));
    this.occlusionRaw.setSize(occlusionW, occlusionH);
    this.occlusionBlurred.setSize(occlusionW, occlusionH);
  }

  private draw(renderer: THREE.WebGLRenderer, pass: THREE.Mesh, target: THREE.WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(pass, this.camera);
  }

  private renderOcclusion(renderer: THREE.WebGLRenderer, camera: THREE.Camera, depth: THREE.Texture): void {
    const projection = camera.projectionMatrix.elements;
    const raw = this.occlusionRaw;
    const uniforms = this.occlusionMaterial.uniforms;
    uniforms.tDepth.value = depth;
    (uniforms.uProjection.value as THREE.Vector4).set(1 / projection[0], 1 / projection[5], projection[10], projection[14]);
    // Far plane recovered from the projection; only used to scale the depth key of the blur
    uniforms.uFar.value = projection[14] / (projection[10] + 1);
    this.draw(renderer, this.occlusionPass, raw);

    (this.occlusionBlurMaterial.uniforms.uTexel.value as THREE.Vector2).set(1 / raw.width, 1 / raw.height);
    this.draw(renderer, this.occlusionBlurPass, this.occlusionBlurred);
  }

  private renderBloom(renderer: THREE.WebGLRenderer, scene: THREE.Texture, sceneWidth: number, sceneHeight: number, haze: THREE.Texture): void {
    const down = this.bloomDownMaterial.uniforms;
    let source = scene;
    let sourceW = sceneWidth;
    let sourceH = sceneHeight;
    for (let level = 0; level < BLOOM_LEVELS; level++) {
      const target = this.bloomDown[level];
      down.tSource.value = source;
      down.tHaze.value = level === 0 ? haze : this.black;
      (down.uSourceTexel.value as THREE.Vector2).set(1 / sourceW, 1 / sourceH);
      down.uPrefilter.value = level === 0 ? 1 : 0;
      down.uExposure.value = this.look.exposure;
      this.draw(renderer, this.bloomDownPass, target);
      source = target.texture;
      sourceW = target.width;
      sourceH = target.height;
    }

    const up = this.bloomUpMaterial.uniforms;
    let blurred = this.bloomDown[BLOOM_LEVELS - 1];
    for (let level = BLOOM_LEVELS - 2; level >= 0; level--) {
      up.tSource.value = blurred.texture;
      up.tBase.value = this.bloomDown[level].texture;
      (up.uSourceTexel.value as THREE.Vector2).set(1 / blurred.width, 1 / blurred.height);
      this.draw(renderer, this.bloomUpPass, this.bloomUp[level]);
      blurred = this.bloomUp[level];
    }
  }

  /**
   * Runs the enabled effects over the rendered scene and draws the finished frame to the canvas.
   * `scene` must carry a depth texture; `haze` holds the light shafts to add on top.
   */
  public render(
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.WebGLRenderTarget,
    haze: THREE.Texture,
    switches: PostEffectSwitches
  ): void {
    const look = this.look;
    const occlusionOn = switches.ambientOcclusion && look.ambientOcclusion > 0 && scene.depthTexture !== null;
    const bloomOn = switches.bloom && look.bloom > 0;
    if (occlusionOn) this.renderOcclusion(renderer, camera, scene.depthTexture!);
    if (bloomOn) this.renderBloom(renderer, scene.texture, scene.width, scene.height, haze);

    const out = this.outputMaterial.uniforms;
    out.tScene.value = scene.texture;
    out.tOcclusion.value = occlusionOn ? this.occlusionBlurred.texture : this.white;
    out.tHaze.value = haze;
    out.tBloom.value = bloomOn ? this.bloomUp[0].texture : this.black;
    out.uOcclusion.value = occlusionOn ? look.ambientOcclusion : 0;
    // Each pyramid level adds its own copy of the highlights, so the sum is normalised by their number
    out.uBloom.value = bloomOn ? look.bloom / BLOOM_LEVELS : 0;
    out.uExposure.value = look.exposure;
    out.uVignette.value = look.vignette;
    out.uGrain.value = switches.grain ? look.grain : 0;
    out.uSaturation.value = look.saturation;
    out.uContrast.value = look.contrast;
    // A new pattern every frame, so the grain reads as film noise rather than a dirty lens
    this.frame = (this.frame + 1) % 251;
    out.uSeed.value = this.frame * 7.31;
    this.draw(renderer, this.outputPass, null);
  }

  /**
   * Develops `inset` (a resolved multisampled buffer with coverage in alpha) and blends it over the
   * canvas, inside the renderer's current viewport.
   */
  public renderInset(renderer: THREE.WebGLRenderer, inset: THREE.Texture, exposure: number): void {
    this.insetMaterial.uniforms.tInset.value = inset;
    this.insetMaterial.uniforms.uExposure.value = exposure;
    this.draw(renderer, this.insetPass, null);
  }

  public dispose(): void {
    for (const target of [...this.bloomDown, ...this.bloomUp, this.occlusionRaw, this.occlusionBlurred]) target.dispose();
    for (const material of [
      this.bloomDownMaterial,
      this.bloomUpMaterial,
      this.occlusionMaterial,
      this.occlusionBlurMaterial,
      this.outputMaterial,
      this.insetMaterial,
    ]) {
      material.dispose();
    }
    this.triangle.dispose();
    this.white.dispose();
    this.black.dispose();
  }
}
