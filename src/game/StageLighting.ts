import * as THREE from 'three';
import type { HazeUniforms, QualityTier } from '../engine/ConcertRenderer';
import type { VenueId } from './AssetLoader';
import { getHazeNoiseTexture, getSoftGlowTexture } from './StageTextures';

/** Shared stage-rig layout so the arena truss and the light fixtures always line up. */
export const STAGE_RIG = {
  halfWidth: 8.4,
  frontZ: 4.4,
  midZ: -0.5,
  backZ: -4.4,
} as const;

/** Height of the overhead truss above the stage deck for each venue. */
export function getTrussClearance(venueId: VenueId): number {
  return venueId === 'club' ? 5.2 : 7.0;
}

interface VenueMood {
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  followIntensity: number;
  rimLeft: number;
  rimRight: number;
  rimIntensity: number;
  washIntensity: number;
  /** Colours the moving heads, washes and audience blinders cycle through on every downbeat. */
  palette: readonly number[];
  beamGain: number;
  houseColor: number;
  houseIntensity: number;
  /** Follow-spot position (front of house), kept inside the venue shell. */
  followY: number;
  followZ: number;
}

const VENUE_MOODS: Record<VenueId, VenueMood> = {
  hall: {
    hemiSky: 0x39415e,
    hemiGround: 0x15110f,
    hemiIntensity: 0.42,
    keyColor: 0xffe9cf,
    keyIntensity: 1.25,
    followIntensity: 3.3,
    rimLeft: 0xff3d9a,
    rimRight: 0x3d7bff,
    rimIntensity: 1.6,
    washIntensity: 5.0,
    palette: [0xff2d78, 0x3d6bff, 0xffa31a, 0x8a4dff],
    beamGain: 1.0,
    houseColor: 0x8fa6ff,
    houseIntensity: 9,
    followY: 8.4,
    followZ: 13.5,
  },
  club: {
    hemiSky: 0x4a2a22,
    hemiGround: 0x140c0a,
    hemiIntensity: 0.4,
    keyColor: 0xffd9b0,
    keyIntensity: 1.05,
    followIntensity: 3.1,
    rimLeft: 0xff2a2a,
    rimRight: 0xff8a1f,
    rimIntensity: 1.35,
    washIntensity: 4.6,
    palette: [0xff2424, 0xff7a14, 0xd41f6a, 0xffb020],
    beamGain: 0.8,
    houseColor: 0xff7a3c,
    houseIntensity: 7,
    followY: 6.2,
    followZ: 11.0,
  },
  festival: {
    hemiSky: 0x2b3f6b,
    hemiGround: 0x0d1210,
    hemiIntensity: 0.5,
    keyColor: 0xf2f0ff,
    keyIntensity: 1.2,
    followIntensity: 3.4,
    rimLeft: 0x19d3ff,
    rimRight: 0xa24dff,
    rimIntensity: 1.7,
    washIntensity: 5.4,
    palette: [0x19d3ff, 0xa24dff, 0x2cff9a, 0xffffff, 0xff3db8],
    beamGain: 1.2,
    houseColor: 0x7fd0ff,
    houseIntensity: 11,
    followY: 9.0,
    followZ: 14.0,
  },
};

const MOVER_COUNT = 6;
const WASH_COUNT = 2;
const BEAM_COUNT = MOVER_COUNT + WASH_COUNT;
const BLINDER_COUNT = 4;
const LENS_COUNT = BEAM_COUNT + BLINDER_COUNT;
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
/** Drop tube from the truss bottom chord to each fixture's pivot. */
const HANGER_LENGTH = 0.36;
const TRUSS_HALF_HEIGHT = 0.15;
const LENS_RADIUS = 0.105;

/** The bounding cone of a shaft is drawn this much wider than the shaft, so its soft rim never meets the geometry's edge. */
const BEAM_BOUND_MARGIN = 1.04;
/** Top radius of the unit bounding cone as a fraction of its base; wide enough for the lens end of any fixture. */
const BEAM_BOUND_TOP_FRACTION = 0.3;
/**
 * Brightness of a shaft per metre of lit haze at the lens, for the narrow moving heads and the wide
 * washes. A wash spreads its light over some fifteen times the area, so its haze only reads as a veil.
 */
const BEAM_MOVER_GAIN = 2.2;
const BEAM_WASH_GAIN = 0.5;
/** How many times brighter than its surroundings the centre of a moving head's pool on the deck is, per unit beam level. */
const POOL_GAIN = 7;
/** Longest stretch of lit haze (metres) one view ray may collect: looking straight down a shaft dazzles, but must not white out. */
const BEAM_MAX_COLUMN_M = 3;
/** Haze this close to the eye (metres) is left out, or standing inside a shaft would fog the whole picture. */
const BEAM_EYE_CLEARANCE_M = 1.2;
/**
 * Haze scatters light forward far more than back. Brightness of a shaft seen from the side is 1;
 * looking toward its lamp adds this much, looking along it with the lamp behind removes as much.
 */
const BEAM_FORWARD_SCATTER = 0.72;

/** Half-angle of the follow spot's cone (radians). */
const FOLLOW_SPOT_ANGLE = 0.13;
/** Share of the follow spot's cone its shadow map covers; the rim of the cone is too dim to show a shadow. */
const HERO_SHADOW_FOCUS = 0.85;
/** How far in front of and behind the lead the follow spot's shadow reaches along its beam (metres). */
const HERO_SHADOW_NEAR_M = 3.5;
const HERO_SHADOW_FAR_M = 7;
/** Height above the deck up to which performers and props are fitted into the stage-wide shadow map and cast into it. */
const STAGE_SHADOW_HEIGHT_M = 3.4;
const STAGE_SHADOW_HALF_WIDTH_M = 9.0;
const STAGE_SHADOW_HALF_DEPTH_M = 5.4;

/** `shadow.radius` values that select the renderer's sixteen-tap soft filter or its four-tap one. */
const SOFT_SHADOW_FILTER = 1;
const FOUR_TAP_SHADOW_FILTER = 0;

interface ShadowQuality {
  /** Side of the follow spot's map, which covers some 3 m around the lead. */
  heroMapSize: number;
  /** Side of the key light's map over the whole deck. */
  stageMapSize: number;
  /** The lead's map is redrawn every this many frames. */
  heroInterval: number;
  /** The stage-wide map is redrawn every this many frames; the band and props barely move. */
  stageInterval: number;
  heroFilter: number;
  stageFilter: number;
}

// The intervals are chosen so that the two maps never fall due in the same frame.
const SHADOW_QUALITY: Record<QualityTier, ShadowQuality> = {
  full: {
    heroMapSize: 2048,
    stageMapSize: 2048,
    heroInterval: 1,
    stageInterval: 2,
    heroFilter: SOFT_SHADOW_FILTER,
    stageFilter: SOFT_SHADOW_FILTER,
  },
  reduced: {
    heroMapSize: 1024,
    stageMapSize: 1024,
    heroInterval: 1,
    stageInterval: 2,
    heroFilter: SOFT_SHADOW_FILTER,
    stageFilter: FOUR_TAP_SHADOW_FILTER,
  },
  minimal: {
    heroMapSize: 1024,
    stageMapSize: 1024,
    heroInterval: 2,
    stageInterval: 4,
    heroFilter: FOUR_TAP_SHADOW_FILTER,
    stageFilter: FOUR_TAP_SHADOW_FILTER,
  },
};

const BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vApex;
  varying vec3 vAxis;
  varying vec2 vShape;
  varying vec3 vColor;
  void main() {
    mat4 beamMatrix = modelMatrix * instanceMatrix;
    vec4 worldPos = beamMatrix * vec4(position, 1.0);
    vec3 axis = mat3(beamMatrix) * vec3(0.0, -1.0, 0.0);
    vWorld = worldPos.xyz;
    vApex = beamMatrix[3].xyz;
    // Length of the shaft and its radius at the far end
    vShape = vec2(length(axis), length(mat3(beamMatrix) * vec3(1.0, 0.0, 0.0)) * ${(1 / BEAM_BOUND_MARGIN).toFixed(5)});
    vAxis = axis / vShape.x;
    vColor = instanceColor;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// A shaft is evenly lit haze inside a cone. What reaches the eye along a view ray is proportional
// to the length of the ray inside the cone, which has a closed form: the chord through a cylinder
// of the cone's local radius, cut short by the lens, the far end, the eye and the first surface
// behind it. Each pixel therefore gets the exact amount of lit haze in front of the scene: no ray
// marching, a bright core that thins toward the rim, and a soft fade where the shaft meets the
// floor or a performer.
const BEAM_FRAGMENT_SHADER = /* glsl */ `
  // three.js only declares this one for vertex shaders; the same uniform serves both stages
  uniform mat4 projectionMatrix;
  uniform sampler2D uSceneDepth;
  uniform vec2 uHazeTexel;
  uniform sampler2D uNoise;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vApex;
  varying vec3 vAxis;
  varying vec2 vShape;
  varying vec3 vColor;

  const float LENS_RADIUS = ${LENS_RADIUS.toFixed(4)};

  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    vec3 toEye = cameraPosition - vApex;
    float cosAngle = dot(ray, vAxis);
    float sinSq = max(1.0 - cosAngle * cosAngle, 1e-4);
    float eyeAlongRay = dot(ray, toEye);
    float eyeAlongAxis = dot(vAxis, toEye);
    // Where the view ray passes closest to the shaft's axis: distance along the ray and along the axis
    float rayClosest = (cosAngle * eyeAlongAxis - eyeAlongRay) / sinSq;
    float axisClosest = (eyeAlongAxis - cosAngle * eyeAlongRay) / sinSq;
    vec3 gap = toEye + ray * rayClosest - vAxis * axisClosest;
    float gapSq = dot(gap, gap);

    // The stretch of the ray that may be lit: between lens and far end, in front of the eye, before the scene
    float sceneDepth = texture2D(uSceneDepth, gl_FragCoord.xy * uHazeTexel).r;
    float sceneViewZ = projectionMatrix[3][2] / (sceneDepth * 2.0 - 1.0 + projectionMatrix[2][2]);
    vec3 forward = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    float sceneAlongRay = sceneViewZ / max(dot(ray, forward), 1e-3);
    float axisStep = abs(cosAngle) > 1e-4 ? cosAngle : 1e-4;
    float endA = rayClosest - axisClosest / axisStep;
    float endB = rayClosest + (vShape.x - axisClosest) / axisStep;
    float from = max(min(endA, endB), ${BEAM_EYE_CLEARANCE_M.toFixed(2)});
    float to = min(max(endA, endB), sceneAlongRay);
    if (to <= from) discard;

    // Radius of the cone where that stretch comes nearest to the axis
    float nearest = clamp(rayClosest, from, to);
    float along = clamp((axisClosest + (nearest - rayClosest) * cosAngle) / vShape.x, 0.0, 1.0);
    float radius = mix(LENS_RADIUS, vShape.y, along);
    float halfChord = sqrt(max(radius * radius - gapSq, 0.0) / sinSq);
    float column = min(to, rayClosest + halfChord) - max(from, rayClosest - halfChord);
    if (column <= 0.0) discard;

    // Slowly drifting haze, anchored in the room so that a moving shaft sweeps through it
    vec3 anchor = cameraPosition + ray * nearest;
    vec2 drift = uTime * vec2(0.021, 0.013);
    float haze = texture2D(uNoise, anchor.xz * 0.16 + anchor.y * vec2(0.09, 0.05) + drift).r;
    haze += texture2D(uNoise, anchor.xz * 0.41 - anchor.y * vec2(0.13, 0.21) - drift * 1.7).r * 0.5;

    // The same light spread over a wider cone is thinner: a shaft is brightest where it leaves the lens
    float dilution = pow(LENS_RADIUS / radius, 1.35);
    float rim = 1.0 - smoothstep(0.6, 1.0, sqrt(gapSq) / radius);
    // cosAngle is +1 when the view ray runs with the light, i.e. the lamp is behind the viewer
    float phase = 1.0 - ${BEAM_FORWARD_SCATTER.toFixed(2)} * cosAngle;
    float lit = min(column, ${BEAM_MAX_COLUMN_M.toFixed(1)}) * dilution * phase * (0.35 + 0.65 * rim) * (0.4 + haze * 0.6);
    gl_FragColor = vec4(vColor * lit, 1.0);
  }
`;

/**
 * Persistent concert lighting rig shared by all venues.
 *
 * Real-time cost is fixed: 8 lights (hemisphere, 3 directional, 3 spot, 1 point) and two shadow
 * maps. The follow spot throws a tight, sharp shadow map around the lead guitarist; the key light
 * covers the whole deck at a coarser grain and a lower refresh rate for the band and the backline.
 * Everything else that sells the show -- moving-head shafts, floor pools, lenses, lens glow and
 * audience blinders -- is unlit additive instancing. Light counts never change between venues or
 * quality tiers, so neither ever recompiles a shader.
 */
export class StageLightRig {
  public readonly root = new THREE.Group();
  /** The light shafts. They are not part of `root`: the renderer draws them in its light-shaft pass. */
  public readonly haze = new THREE.Group();

  private readonly stageY: number;
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.5);
  private readonly key = new THREE.DirectionalLight(0xffffff, 1);
  private readonly rimLeft = new THREE.DirectionalLight(0xffffff, 1);
  private readonly rimRight = new THREE.DirectionalLight(0xffffff, 1);
  private readonly followSpot = new THREE.SpotLight(0xfff6e8, 2.5, 0, FOLLOW_SPOT_ANGLE, 0.55, 0);
  private readonly washes: THREE.SpotLight[] = [];
  private readonly house = new THREE.PointLight(0xffffff, 8, 26, 1.4);

  private readonly beams: THREE.InstancedMesh;
  private readonly beamUniforms: { uTime: THREE.IUniform<number> };
  private readonly pools: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly hangers: THREE.InstancedMesh;
  private readonly lenses: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedMesh;

  private mood: VenueMood = VENUE_MOODS.hall;
  private shadowQuality: ShadowQuality = SHADOW_QUALITY.full;
  private frame = 0;
  private trussY = 0;
  private readonly beamOrigins: THREE.Vector3[] = [];
  private readonly beamColors: THREE.Color[] = [];
  private readonly blinderOrigins: THREE.Vector3[] = [];
  private readonly blinderAim = new THREE.Vector3();
  private paletteStep = 0;
  private lastBeatPulse = 0;
  private fanToCrowd = 0;

  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpEye = new THREE.Vector3();
  private readonly tmpToEye = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpQuat2 = new THREE.Quaternion();
  private readonly tmpEyeQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpSideColor = new THREE.Color();
  private readonly flatQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

  constructor(stageY: number, hazeUniforms: HazeUniforms) {
    this.stageY = stageY;

    this.key.castShadow = true;
    this.key.shadow.autoUpdate = false;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.02;
    this.key.position.set(3.5, stageY + 12, 9);
    this.key.target.position.set(0, stageY, -0.4);
    this.fitStageShadow();

    this.rimLeft.position.set(-7, stageY + 6, -8);
    this.rimLeft.target.position.set(0, stageY + 1, 1);
    this.rimRight.position.set(7, stageY + 6, -8);
    this.rimRight.target.position.set(0, stageY + 1, 1);

    this.followSpot.castShadow = true;
    this.followSpot.shadow.autoUpdate = false;
    this.followSpot.shadow.focus = HERO_SHADOW_FOCUS;
    this.followSpot.shadow.bias = -0.00012;
    this.followSpot.shadow.normalBias = 0.006;

    this.root.add(
      this.hemi,
      this.key,
      this.key.target,
      this.rimLeft,
      this.rimLeft.target,
      this.rimRight,
      this.rimRight.target,
      this.followSpot,
      this.followSpot.target,
      this.house
    );
    for (let i = 0; i < WASH_COUNT; i++) {
      const wash = new THREE.SpotLight(0xffffff, 4, 0, 0.5, 0.9, 0);
      this.washes.push(wash);
      this.root.add(wash, wash.target);
    }

    for (let i = 0; i < BEAM_COUNT; i++) {
      this.beamOrigins.push(new THREE.Vector3());
      this.beamColors.push(new THREE.Color(0x000000));
    }
    for (let i = 0; i < BLINDER_COUNT; i++) this.blinderOrigins.push(new THREE.Vector3());

    // Unit bounding cone of a shaft: lens end at the origin, opening down -Y to radius 1 at y = -1.
    // Only its far side is drawn, so the shaft is still there when the camera stands inside it.
    const beamGeo = new THREE.CylinderGeometry(BEAM_BOUND_TOP_FRACTION, 1, 1, 16, 1, false).translate(0, -0.5, 0);
    this.beamUniforms = { uTime: { value: 0 } };
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uSceneDepth: hazeUniforms.uSceneDepth,
        uHazeTexel: hazeUniforms.uHazeTexel,
        uNoise: { value: getHazeNoiseTexture() },
        uTime: this.beamUniforms.uTime,
      },
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.beams = this.makeInstanced(beamGeo, beamMat, BEAM_COUNT, this.haze);

    // A pool multiplies the light the deck already reflects (deck x (1 + pool)) instead of painting
    // colour over it, so planks, wear and shadows stay visible inside the pool.
    const glowTexture = getSoftGlowTexture();
    const poolMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.OneFactor,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.pools = this.makeInstanced(new THREE.PlaneGeometry(2, 2), poolMat, MOVER_COUNT, this.root);
    this.pools.renderOrder = 2;

    const headMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.55, metalness: 0.4 });
    this.heads = this.makeInstanced(new THREE.CylinderGeometry(0.15, 0.12, 0.36, 12), headMat, LENS_COUNT, this.root);
    this.hangers = this.makeInstanced(new THREE.BoxGeometry(0.07, HANGER_LENGTH, 0.07), headMat, LENS_COUNT, this.root);

    const lensGeo = new THREE.CircleGeometry(LENS_RADIUS, 16).rotateX(Math.PI / 2);
    this.lenses = this.makeInstanced(lensGeo, new THREE.MeshBasicMaterial({ fog: false }), LENS_COUNT, this.root);

    // Camera-facing flare on every lens: what a lamp pointed at the lens of a camera looks like.
    // It also keeps the fixtures glowing in the quality tier that runs without bloom.
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.glows = this.makeInstanced(new THREE.PlaneGeometry(2, 2), glowMat, LENS_COUNT, this.root);
    this.glows.renderOrder = 3;

    this.setVenue('hall');
    this.setQuality('full');
  }

  private makeInstanced(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    parent: THREE.Object3D
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The rig spans the whole stage and is animated every frame; a static bound is cheaper than refitting
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) mesh.setColorAt(i, this.tmpColor.setHex(0x000000));
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    return mesh;
  }

  /**
   * Fits the key light's shadow frustum around the deck and everything standing on it, so no
   * texel of the map is spent on the hall around the stage.
   */
  private fitStageShadow(): void {
    const camera = this.key.shadow.camera;
    camera.position.copy(this.key.position);
    camera.lookAt(this.key.target.position);
    camera.updateMatrixWorld(true);
    const toLight = camera.matrixWorldInverse;
    const bounds = new THREE.Box3();
    const corner = new THREE.Vector3();
    for (const x of [-STAGE_SHADOW_HALF_WIDTH_M, STAGE_SHADOW_HALF_WIDTH_M]) {
      for (const y of [this.stageY - 0.2, this.stageY + STAGE_SHADOW_HEIGHT_M]) {
        for (const z of [-STAGE_SHADOW_HALF_DEPTH_M, STAGE_SHADOW_HALF_DEPTH_M]) {
          bounds.expandByPoint(corner.set(x, y, z).applyMatrix4(toLight));
        }
      }
    }
    camera.left = bounds.min.x;
    camera.right = bounds.max.x;
    camera.bottom = bounds.min.y;
    camera.top = bounds.max.y;
    // The camera looks down its -Z. The near plane sits just above the fitted volume, so that
    // nothing flown over the stage (PA, a festival roof) shades the performers from their key light.
    camera.near = Math.max(0.5, -bounds.max.z - 0.5);
    camera.far = -bounds.min.z + 0.5;
    camera.updateProjectionMatrix();
  }

  /** Retints and re-hangs the rig for a venue. Never adds or removes lights. */
  public setVenue(venueId: VenueId): void {
    const mood = VENUE_MOODS[venueId];
    this.mood = mood;
    this.trussY = this.stageY + getTrussClearance(venueId);
    const hangY = this.trussY - TRUSS_HALF_HEIGHT - HANGER_LENGTH;

    this.hemi.color.setHex(mood.hemiSky);
    this.hemi.groundColor.setHex(mood.hemiGround);
    this.hemi.intensity = mood.hemiIntensity;
    this.key.color.setHex(mood.keyColor);
    this.key.intensity = mood.keyIntensity;
    this.rimLeft.color.setHex(mood.rimLeft);
    this.rimRight.color.setHex(mood.rimRight);
    this.rimLeft.intensity = mood.rimIntensity;
    this.rimRight.intensity = mood.rimIntensity;
    this.followSpot.position.set(0, mood.followY, mood.followZ);
    this.house.color.setHex(mood.houseColor);
    this.house.position.set(0, this.stageY + 3.4, 6.6);

    for (let i = 0; i < MOVER_COUNT; i++) {
      this.beamOrigins[i].set(-6.25 + i * 2.5, hangY, STAGE_RIG.backZ + 0.05);
    }
    for (let i = 0; i < WASH_COUNT; i++) {
      const x = i === 0 ? -4.4 : 4.4;
      this.beamOrigins[MOVER_COUNT + i].set(x, hangY, STAGE_RIG.midZ);
      this.washes[i].position.set(x, hangY, STAGE_RIG.midZ);
    }

    // Audience blinders hang from the front truss facing the crowd
    this.blinderAim.set(0, -0.45, 0.89).normalize();
    this.tmpQuat.setFromUnitVectors(DOWN, this.blinderAim);
    for (let i = 0; i < BLINDER_COUNT; i++) {
      const origin = this.blinderOrigins[i].set(-5.4 + i * 3.6, hangY, STAGE_RIG.frontZ);
      this.writeHanger(BEAM_COUNT + i, origin);
      this.writeFixture(BEAM_COUNT + i, origin, this.tmpQuat, this.blinderAim);
    }
    for (let i = 0; i < BEAM_COUNT; i++) this.writeHanger(i, this.beamOrigins[i]);
    this.heads.instanceMatrix.needsUpdate = true;
    this.lenses.instanceMatrix.needsUpdate = true;
    this.hangers.instanceMatrix.needsUpdate = true;
    // The whole rig moved: the stage-wide shadow map must not wait for its next turn
    this.key.shadow.needsUpdate = true;
  }

  /** Applies a quality tier's shadow budget. Only map sizes, filters and refresh rates change, never a shader. */
  public setQuality(tier: QualityTier): void {
    const quality = SHADOW_QUALITY[tier];
    this.shadowQuality = quality;
    this.followSpot.shadow.radius = quality.heroFilter;
    this.key.shadow.radius = quality.stageFilter;
    for (const [shadow, size] of [
      [this.followSpot.shadow, quality.heroMapSize],
      [this.key.shadow, quality.stageMapSize],
    ] as const) {
      if (shadow.mapSize.x === size) continue;
      shadow.mapSize.set(size, size);
      // The renderer allocates a map of the new size the next time this light's shadows are drawn
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
  }

  private writeHanger(index: number, pivot: THREE.Vector3): void {
    this.tmpMat.makeTranslation(pivot.x, pivot.y + HANGER_LENGTH * 0.5, pivot.z);
    this.hangers.setMatrixAt(index, this.tmpMat);
  }

  private writeFixture(index: number, origin: THREE.Vector3, aim: THREE.Quaternion, dir: THREE.Vector3): void {
    this.tmpScale.setScalar(1);
    this.tmpMat.compose(origin, aim, this.tmpScale);
    this.heads.setMatrixAt(index, this.tmpMat);
    this.tmpPos.copy(origin).addScaledVector(dir, 0.185);
    this.tmpMat.compose(this.tmpPos, aim, this.tmpScale);
    this.lenses.setMatrixAt(index, this.tmpMat);
  }

  /**
   * Flare of one lens as seen from the eye: a small steady halo that swells into a wide bloom the
   * more squarely the fixture points into the camera.
   */
  private writeGlow(index: number, origin: THREE.Vector3, dir: THREE.Vector3, color: THREE.Color, level: number): void {
    this.tmpPos.copy(origin).addScaledVector(dir, 0.2);
    const facing = Math.max(0, this.tmpToEye.copy(this.tmpEye).sub(this.tmpPos).normalize().dot(dir));
    const direct = facing * facing * facing * facing;
    const size = 0.16 + direct * 1.15;
    this.tmpScale.set(size, size, 1);
    this.tmpMat.compose(this.tmpPos, this.tmpEyeQuat, this.tmpScale);
    this.glows.setMatrixAt(index, this.tmpMat);
    this.glows.setColorAt(index, this.tmpColor.copy(color).multiplyScalar(level * (0.25 + direct * 0.9)));
  }

  /**
   * Advances the show by one frame. `eye` is the camera the frame will be rendered from; it turns
   * the lens flares toward the viewer.
   */
  public update(
    dt: number,
    elapsed: number,
    beatPulse: number,
    hype: number,
    playerX: number,
    playerZ: number,
    eye: THREE.Camera
  ): void {
    const mood = this.mood;
    const palette = mood.palette;
    eye.getWorldPosition(this.tmpEye);
    eye.getWorldQuaternion(this.tmpEyeQuat);

    // A downbeat arrives as a jump of the decaying beat envelope up to ~1.0
    if (beatPulse > this.lastBeatPulse + 0.3 && beatPulse > 0.9) {
      this.paletteStep = (this.paletteStep + 1) % palette.length;
    }
    this.lastBeatPulse = beatPulse;

    const fanTarget = THREE.MathUtils.smoothstep(hype, 0.55, 0.85);
    this.fanToCrowd += (fanTarget - this.fanToCrowd) * Math.min(1, dt * 1.5);

    const followTarget = this.followSpot.target.position.set(playerX, this.stageY + 1.2, playerZ);
    this.followSpot.intensity = mood.followIntensity * (1 + beatPulse * 0.12);
    // Depth precision of the follow spot's shadow map is spent on the few metres around the lead
    const followDistance = this.followSpot.position.distanceTo(followTarget);
    const heroCamera = this.followSpot.shadow.camera;
    heroCamera.near = Math.max(0.5, followDistance - HERO_SHADOW_NEAR_M);
    heroCamera.far = followDistance + HERO_SHADOW_FAR_M;
    heroCamera.updateProjectionMatrix();
    const frame = this.frame++;
    if (frame % this.shadowQuality.stageInterval === 0) this.key.shadow.needsUpdate = true;
    // Offset by one frame against the stage map wherever the lead's map is not drawn every frame
    if ((frame + 1) % this.shadowQuality.heroInterval === 0) this.followSpot.shadow.needsUpdate = true;

    const colorLerp = Math.min(1, dt * 7);
    const beamLevel = (0.5 + hype * 0.25 + beatPulse * 0.55) * mood.beamGain;
    const deckY = this.stageY + 0.012;
    this.beamUniforms.uTime.value = elapsed;

    for (let i = 0; i < BEAM_COUNT; i++) {
      const origin = this.beamOrigins[i];
      const isMover = i < MOVER_COUNT;
      const color = this.beamColors[i];
      color.lerp(this.tmpColor.setHex(palette[(this.paletteStep + (i >> 1)) % palette.length]), colorLerp);

      let spread: number;
      let hitsDeck = true;
      if (isMover) {
        const phase = i * 1.3;
        this.tmpTarget.set(
          origin.x * 0.62 + Math.sin(elapsed * 0.55 + phase) * 2.1,
          deckY,
          1.3 + Math.cos(elapsed * 0.4 + phase * 0.7) * 2.3
        );
        // At high hype every second head swings out over the audience
        if ((i & 1) === 1 && this.fanToCrowd > 0.001) {
          this.tmpPos.set(origin.x * 1.5 + Math.sin(elapsed * 0.8 + phase) * 3.0, 2.2, 11.5);
          this.tmpTarget.lerp(this.tmpPos, this.fanToCrowd);
          hitsDeck = this.fanToCrowd < 0.05;
        }
        spread = 0.07;
      } else {
        const side = i === MOVER_COUNT ? -1 : 1;
        this.tmpTarget.set(
          side * (2.3 + Math.sin(elapsed * 0.35 + side) * 1.1),
          deckY,
          1.0 + Math.cos(elapsed * 0.3 + side * 2.0) * 1.2
        );
        const wash = this.washes[i - MOVER_COUNT];
        wash.target.position.copy(this.tmpTarget);
        wash.color.copy(color);
        wash.intensity = mood.washIntensity * (0.7 + beatPulse * 0.5);
        spread = 0.3;
      }

      this.tmpDir.copy(this.tmpTarget).sub(origin);
      const length = this.tmpDir.length();
      this.tmpDir.multiplyScalar(1 / length);
      this.tmpQuat.setFromUnitVectors(DOWN, this.tmpDir);

      const endRadius = length * spread;
      const boundRadius = endRadius * BEAM_BOUND_MARGIN;
      this.tmpScale.set(boundRadius, length, boundRadius);
      this.tmpMat.compose(origin, this.tmpQuat, this.tmpScale);
      this.beams.setMatrixAt(i, this.tmpMat);
      this.beams.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(beamLevel * (isMover ? BEAM_MOVER_GAIN : BEAM_WASH_GAIN)));

      this.writeFixture(i, origin, this.tmpQuat, this.tmpDir);
      const lensLevel = 1.6 + beatPulse * 2.4;
      this.lenses.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(lensLevel));
      this.writeGlow(i, origin, this.tmpDir, color, lensLevel);

      if (isMover) {
        // Floor pool where the shaft lands: the cone cut by the deck is an ellipse stretched along
        // the shaft's heading. Collapsed while the head points at the crowd.
        const poolRadius = hitsDeck ? endRadius * 1.9 : 0;
        const stretch = 1 / Math.max(0.35, -this.tmpDir.y);
        this.tmpQuat2.setFromAxisAngle(UP, Math.atan2(this.tmpDir.x, this.tmpDir.z)).multiply(this.flatQuat);
        this.tmpScale.set(poolRadius, poolRadius * stretch, 1);
        this.tmpMat.compose(this.tmpTarget, this.tmpQuat2, this.tmpScale);
        this.pools.setMatrixAt(i, this.tmpMat);
        this.pools.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(beamLevel * POOL_GAIN));
      }
    }

    // The back-truss heads are what rakes the performers from behind, so each rim light follows
    // the colour of the heads on its side of the stage
    for (const [rim, base, first] of [
      [this.rimLeft, mood.rimLeft, 0],
      [this.rimRight, mood.rimRight, MOVER_COUNT / 2],
    ] as const) {
      this.tmpSideColor.setRGB(0, 0, 0);
      for (let i = first; i < first + MOVER_COUNT / 2; i++) this.tmpSideColor.add(this.beamColors[i]);
      rim.color.setHex(base).lerp(this.tmpSideColor.multiplyScalar(2 / MOVER_COUNT), 0.55);
      rim.intensity = mood.rimIntensity * (0.85 + beatPulse * 0.45);
    }

    const blinderLevel = 0.25 + beatPulse * beatPulse * (1.5 + hype * 3.5);
    this.tmpSideColor.setHex(0xffd9a8);
    for (let i = 0; i < BLINDER_COUNT; i++) {
      this.lenses.setColorAt(BEAM_COUNT + i, this.tmpColor.copy(this.tmpSideColor).multiplyScalar(blinderLevel));
      this.writeGlow(BEAM_COUNT + i, this.blinderOrigins[i], this.blinderAim, this.tmpSideColor, blinderLevel);
    }
    this.house.intensity = mood.houseIntensity * (0.55 + hype * 0.35 + beatPulse * 0.9);

    this.beams.instanceMatrix.needsUpdate = true;
    this.beams.instanceColor!.needsUpdate = true;
    this.pools.instanceMatrix.needsUpdate = true;
    this.pools.instanceColor!.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.lenses.instanceMatrix.needsUpdate = true;
    this.lenses.instanceColor!.needsUpdate = true;
    this.glows.instanceMatrix.needsUpdate = true;
    this.glows.instanceColor!.needsUpdate = true;
  }
}
