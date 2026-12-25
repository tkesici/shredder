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

/** Where the fixed things on the deck stand (metres, stage coordinates), for everything that has to agree on them. */
export const STAGE_MARKS = {
  micStand: { x: -1.35, z: 3.45 },
  bassist: { x: -4.6, z: -1.6 },
  /** Centre of the drum riser, upstage of the lead. */
  drumRiserZ: -3.35,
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
  /** Output of the moving heads and washes. */
  beamGain: number;
  /** How much haze hangs in the air for their shafts to show up in. */
  hazeDensity: number;
  houseColor: number;
  houseIntensity: number;
  /** Follow-spot position (front of house): inside the venue shell and behind the arena-wide camera, which must not look at the lamp's back. */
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
    hazeDensity: 1.0,
    houseColor: 0x8fa6ff,
    houseIntensity: 13,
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
    beamGain: 0.85,
    hazeDensity: 1.15,
    houseColor: 0xff7a3c,
    houseIntensity: 10,
    followY: 6.4,
    followZ: 12.8,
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
    beamGain: 1.15,
    hazeDensity: 0.8,
    houseColor: 0x7fd0ff,
    houseIntensity: 15,
    followY: 9.0,
    followZ: 14.0,
  },
};

/** Drop tube from the truss bottom chord to each fixture's pivot. */
const HANGER_LENGTH = 0.36;

/**
 * Where the top of the follow spot's hanger is in a venue (x = 0): whatever carries that lamp at
 * the back of the house has to put a bar through this point.
 */
export function getFollowSpotHangPoint(venueId: VenueId): { y: number; z: number } {
  const mood = VENUE_MOODS[venueId];
  return { y: mood.followY + HANGER_LENGTH, z: mood.followZ };
}

const MOVER_COUNT = 6;
const WASH_COUNT = 2;
/** Shafts and fixtures are numbered moving heads first, then the washes, then the follow spot. */
const FOLLOW_BEAM = MOVER_COUNT + WASH_COUNT;
const BEAM_COUNT = FOLLOW_BEAM + 1;
const BLINDER_COUNT = 4;
const LENS_COUNT = BEAM_COUNT + BLINDER_COUNT;
const DOWN = new THREE.Vector3(0, -1, 0);
const TRUSS_HALF_HEIGHT = 0.15;
const LENS_RADIUS = 0.105;

/** Radius a shaft gains per metre of throw: the narrow moving heads and the wide washes. */
const MOVER_SPREAD = 0.07;
const WASH_SPREAD = 0.3;
/** The bounding cone of a shaft is drawn this much wider than the shaft, so its soft rim never meets the geometry's edge. */
const BEAM_BOUND_MARGIN = 1.04;
/** Top radius of the unit bounding cone as a fraction of its base; wide enough for the lens end of any fixture. */
const BEAM_BOUND_TOP_FRACTION = 0.3;
/**
 * Brightness of a shaft per metre of lit haze right at the lens. From there it thins with the
 * square of the shaft's radius, so a wash, which opens four times as fast, only glows near its fixture.
 */
const BEAM_MOVER_GAIN = 7;
const BEAM_WASH_GAIN = 3;
/** Longest stretch of lit haze (metres) one view ray may collect: looking along a shaft must veil the picture, not white it out. */
const BEAM_MAX_COLUMN_M = 1.5;
/** Haze this close to the eye (metres) is left out, or standing inside a shaft would fog the whole picture. */
const BEAM_EYE_CLEARANCE_M = 1.2;
/**
 * Haze scatters light forward far more than back. Brightness of a shaft seen from the side is 1;
 * looking toward its lamp adds this much, looking along it with the lamp behind removes as much.
 */
const BEAM_FORWARD_SCATTER = 0.8;
/**
 * Haze hangs under the roof and thins out toward the deck: this share of it is left at floor
 * level, and all of it from HAZE_LAYER_TOP_M up. It keeps the shafts overhead and off the performers.
 */
const HAZE_AT_FLOOR = 0.25;
const HAZE_LAYER_BOTTOM_M = 0.8;
const HAZE_LAYER_TOP_M = 4;

/** Share of the moving heads' averaged light that the room's haze glows with, far from any shaft. */
const HAZE_GLOW_GAIN = 0.04;

/**
 * The pool a moving head throws on the deck: fully lit within FLOOR_POOL_CORE of the shaft's
 * radius, dark beyond FLOOR_POOL_EDGE of it.
 */
const FLOOR_POOL_CORE = 0.55;
const FLOOR_POOL_EDGE = 1.6;
/** Light a moving head puts into the centre of its pool per unit of output, on the scale of the rig's real lights. */
const FLOOR_POOL_GAIN = 11;
/**
 * Albedo a pool's diffuse light meets, as a multiple of the deck's brightest colour channel. Seen
 * from the lamps' side a pool is mostly gloss, but from behind, where the game is played, only its
 * diffuse light is left, and bare brown planks swallow the blue and green of a saturated head: the
 * pools would all turn a dull brown there. A deck under show light returns every colour (scuffed
 * lacquer, dust, tape), so the heads meet a grey as bright as this many times the wood's strongest
 * channel, which keeps the grain and the wear of the planks in the pool.
 */
const FLOOR_POOL_ALBEDO_GAIN = 2;
/** Darkening of the deck right under the lead's feet (0..1) and the radius it fades out over (metres). */
const LEAD_CONTACT_STRENGTH = 0.4;
const LEAD_CONTACT_RADIUS_M = 0.5;
/** Height of that patch above the deck, which keeps it clear of depth fighting with the planks. */
const LEAD_CONTACT_LIFT_M = 0.004;

/** Half-angle of the follow spot's cone (radians). */
const FOLLOW_SPOT_ANGLE = 0.13;
const FOLLOW_SPREAD = Math.tan(FOLLOW_SPOT_ANGLE);
/**
 * Brightness of the follow spot's shaft at its lens. Its cone holds the lead and, seen from the
 * stage, the camera: it has to stay a glow hanging in the house, not a veil over the audience.
 */
const BEAM_FOLLOW_GAIN = 1.2;
/** Brightness of the follow spot's lens, on the scale of the moving heads' lenses. */
const FOLLOW_LENS_LEVEL = 2.2;
/**
 * Camera-facing flare of a lens. Half the side of its quad (metres) and its brightness as a share
 * of the lens': a steady halo, plus what a fixture gains as it turns to point straight into the camera.
 */
const FLARE_HALO_HALF_SIZE_M = 0.16;
const FLARE_DIRECT_HALF_SIZE_M = 1.15;
const FLARE_HALO_LEVEL = 0.25;
const FLARE_DIRECT_LEVEL = 0.9;
/**
 * The follow spot points at the lead, and so into both cameras the game is played from, for the
 * whole show. With the swell of a moving head, which only sweeps past the camera, it would hang
 * over the house as a white disc wider than the lamp's whole housing instead of as a lamp.
 */
const FOLLOW_FLARE_DIRECT_HALF_SIZE_M = 0.5;
/** Share of the follow spot's cone its shadow map covers; the rim of the cone is too dim to show a shadow. */
const HERO_SHADOW_FOCUS = 0.85;
/** How far in front of and behind the lead the follow spot's shadow reaches along its beam (metres). */
const HERO_SHADOW_NEAR_M = 3.5;
const HERO_SHADOW_FAR_M = 7;
/** Height above the deck up to which performers and props are fitted into the stage-wide shadow map and cast into it. */
const STAGE_SHADOW_HEIGHT_M = 3.4;
const STAGE_SHADOW_HALF_WIDTH_M = 9.0;
const STAGE_SHADOW_HALF_DEPTH_M = 5.4;

/**
 * Offsets that keep a lit surface from shadowing itself: `BIAS` as a share of the map's depth
 * range, `NORMAL_BIAS_M` as metres along the surface normal. The stage-wide map has a centimetre to
 * the texel and needs more of both than the lead's map with its few millimetres.
 */
const STAGE_SHADOW_BIAS = -0.0006;
const STAGE_SHADOW_NORMAL_BIAS_M = 0.02;
const HERO_SHADOW_BIAS = -0.00012;
const HERO_SHADOW_NORMAL_BIAS_M = 0.006;

/** `shadow.radius` values that select the renderer's nine-tap shadow filter or its four-tap one. */
const SOFT_SHADOW_FILTER = 1;
const FOUR_TAP_SHADOW_FILTER = 0;

/**
 * Side of the key light's shadow map over the whole deck, in every tier. A cheaper tier redraws it
 * less often and filters it with fewer taps; a coarser map would show through that filter as
 * steps along every shadow on the backline.
 */
const STAGE_SHADOW_MAP_SIZE = 2048;
/**
 * How far the lead may be from where a shadow map last drew them (metres) before that map is
 * redrawn out of turn. Any walking pace covers more than this in a single frame.
 */
const SHADOW_STALE_DISTANCE_M = 0.003;

interface ShadowQuality {
  /** Side of the follow spot's map, which covers some 3 m around the lead. */
  heroMapSize: number;
  /** The lead's map is redrawn every this many frames while the lead stays where they are. */
  heroInterval: number;
  /** Likewise the stage-wide map; the band and the props only move on the spot. */
  stageInterval: number;
  heroFilter: number;
  stageFilter: number;
}

// Where the lead's map is not redrawn every frame, the intervals keep the two maps from falling due together.
const SHADOW_QUALITY: Record<QualityTier, ShadowQuality> = {
  full: {
    heroMapSize: 2048,
    heroInterval: 1,
    stageInterval: 2,
    heroFilter: SOFT_SHADOW_FILTER,
    stageFilter: SOFT_SHADOW_FILTER,
  },
  reduced: {
    heroMapSize: 1024,
    heroInterval: 1,
    stageInterval: 2,
    heroFilter: SOFT_SHADOW_FILTER,
    stageFilter: FOUR_TAP_SHADOW_FILTER,
  },
  minimal: {
    heroMapSize: 1024,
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

// A shaft is lit haze inside a cone. What reaches the eye along a view ray grows with the length
// of the ray inside the cone, which has a closed form: the chord through a cylinder of the cone's
// local radius, cut short by the lens, the far end, the eye and the first surface behind it. Each
// pixel therefore gets the amount of lit haze in front of the scene without any ray marching: a
// bright core that thins toward the rim and a soft fade where the shaft meets the floor or a
// performer. That length is then weighted by how thin the light has become at that point of the
// cone, by how much haze hangs at that height and by the direction the light is seen from.
const BEAM_FRAGMENT_SHADER = /* glsl */ `
  // three.js only declares this one for vertex shaders; the same uniform serves both stages
  uniform mat4 projectionMatrix;
  uniform sampler2D uSceneDepth;
  uniform vec2 uHazeTexel;
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uDeckY;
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
    float litFrom = max(from, rayClosest - halfChord);
    float litTo = min(to, rayClosest + halfChord);
    if (litTo <= litFrom) discard;

    // The same light spread over a wider cone is thinner, so a shaft is brightest where it leaves
    // the lens. For a ray that runs along the shaft the middle of its lit stretch stands for the rest.
    float middle = 0.5 * (litFrom + litTo);
    float alongMiddle = clamp((axisClosest + (middle - rayClosest) * cosAngle) / vShape.x, 0.0, 1.0);
    float thinning = LENS_RADIUS / mix(LENS_RADIUS, vShape.y, alongMiddle);

    // Slowly drifting haze, anchored in the room so that a moving shaft sweeps through it
    vec3 anchor = cameraPosition + ray * middle;
    vec2 drift = uTime * vec2(0.021, 0.013);
    float haze = texture2D(uNoise, anchor.xz * 0.16 + anchor.y * vec2(0.09, 0.05) + drift).r;
    haze += texture2D(uNoise, anchor.xz * 0.41 - anchor.y * vec2(0.13, 0.21) - drift * 1.7).r * 0.5;
    float layer = mix(${HAZE_AT_FLOOR.toFixed(2)}, 1.0, smoothstep(${HAZE_LAYER_BOTTOM_M.toFixed(1)}, ${HAZE_LAYER_TOP_M.toFixed(1)}, anchor.y - uDeckY));

    float rim = 1.0 - smoothstep(0.55, 1.0, sqrt(gapSq) / radius);
    // cosAngle is +1 when the view ray runs with the light, i.e. the lamp is behind the viewer
    float phase = 1.0 - ${BEAM_FORWARD_SCATTER.toFixed(2)} * cosAngle;
    float lit = min(litTo - litFrom, ${BEAM_MAX_COLUMN_M.toFixed(1)}) * thinning * thinning * phase * (0.3 + 0.7 * rim);
    gl_FragColor = vec4(vColor * lit * layer * (0.3 + haze * 0.7), 1.0);
  }
`;

// A floor material lit by the moving heads evaluates them after the scene's real lights, as spot
// lights without shadows: the pool takes the surface's own colour, gloss and relief.
const FLOOR_SPOT_PARS_GLSL = /* glsl */ `
  uniform vec3 uFloorSpotPosition[${MOVER_COUNT}];
  uniform vec3 uFloorSpotAxis[${MOVER_COUNT}];
  uniform vec3 uFloorSpotColor[${MOVER_COUNT}];
  varying vec3 vFloorWorld;
`;
const FLOOR_SPOT_LIGHTS_GLSL = /* glsl */ `
  for (int i = 0; i < ${MOVER_COUNT}; i++) {
    vec3 toLamp = normalize(uFloorSpotPosition[i] - vFloorWorld);
    float pool = smoothstep(${Math.cos(Math.atan(MOVER_SPREAD * FLOOR_POOL_EDGE)).toFixed(6)}, ${Math.cos(Math.atan(MOVER_SPREAD * FLOOR_POOL_CORE)).toFixed(6)}, dot(-toLamp, uFloorSpotAxis[i]));
    if (pool > 0.0) {
      directLight.color = uFloorSpotColor[i] * pool;
      directLight.direction = normalize((viewMatrix * vec4(toLamp, 0.0)).xyz);
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      // RE_Direct has added the diffuse light of the wood's own colour: make it up to the pool's grey
      vec3 woodAlbedo = material.diffuseColor;
      float poolAlbedo = max(woodAlbedo.r, max(woodAlbedo.g, woodAlbedo.b)) * ${FLOOR_POOL_ALBEDO_GAIN.toFixed(1)};
      float facing = saturate(dot(geometryNormal, directLight.direction));
      reflectedLight.directDiffuse += directLight.color * facing * RECIPROCAL_PI * (vec3(poolAlbedo) - woodAlbedo);
    }
  }
`;

/**
 * Persistent concert lighting rig shared by all venues.
 *
 * Real-time cost is fixed: 8 lights (hemisphere, 3 directional, 3 spot, 1 point) and two shadow
 * maps. The follow spot throws a tight, sharp shadow map around the lead guitarist; the key light
 * covers the whole deck at a coarser grain and a lower refresh rate for the band and the backline.
 * Whenever the lead walks, both maps are redrawn with every frame, so no shadow trails its caster.
 * The moving heads are no lights of the scene: their shafts, lenses, lens glow and the audience
 * blinders are unlit additive instancing, and only the deck's own material is lit by them (see
 * {@link illuminateFloor}). Light counts never change between venues or quality tiers, so neither
 * ever recompiles a shader.
 */
export class StageLightRig {
  public readonly root = new THREE.Group();
  /** The light shafts. They are not part of `root`: the renderer draws them in its light-shaft pass. */
  public readonly haze = new THREE.Group();
  /** What the show's light adds to the colour of the room's haze this frame, for whoever draws distance fog. */
  public readonly hazeGlow = new THREE.Color(0x000000);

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
  /** The moving heads as a floor material sees them: lamp position, aim and colour times output of each. */
  private readonly floorSpots = {
    uFloorSpotPosition: { value: [] as THREE.Vector3[] },
    uFloorSpotAxis: { value: [] as THREE.Vector3[] },
    uFloorSpotColor: { value: [] as THREE.Color[] },
  };
  private readonly leadContact: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly hangers: THREE.InstancedMesh;
  private readonly lenses: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedMesh;

  private mood: VenueMood = VENUE_MOODS.hall;
  private shadowQuality: ShadowQuality = SHADOW_QUALITY.full;
  private frame = 0;
  /** Where the lead stood (x, z) when each shadow map was last told to redraw. */
  private readonly heroMapLeadAt = new THREE.Vector2();
  private readonly stageMapLeadAt = new THREE.Vector2();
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
  private readonly tmpEyeQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpSideColor = new THREE.Color();

  constructor(stageY: number, hazeUniforms: HazeUniforms) {
    this.stageY = stageY;

    this.key.castShadow = true;
    this.key.shadow.autoUpdate = false;
    this.key.shadow.mapSize.set(STAGE_SHADOW_MAP_SIZE, STAGE_SHADOW_MAP_SIZE);
    this.key.shadow.bias = STAGE_SHADOW_BIAS;
    this.key.shadow.normalBias = STAGE_SHADOW_NORMAL_BIAS_M;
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
    this.followSpot.shadow.bias = HERO_SHADOW_BIAS;
    this.followSpot.shadow.normalBias = HERO_SHADOW_NORMAL_BIAS_M;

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
    // A moving head's lamp never leaves its pivot, so the floor material reads the pivots themselves
    this.floorSpots.uFloorSpotPosition.value = this.beamOrigins.slice(0, MOVER_COUNT);
    for (let i = 0; i < MOVER_COUNT; i++) {
      this.floorSpots.uFloorSpotAxis.value.push(new THREE.Vector3(0, -1, 0));
      this.floorSpots.uFloorSpotColor.value.push(new THREE.Color(0x000000));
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
        uDeckY: { value: stageY },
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

    const glowTexture = getSoftGlowTexture();

    // The lead moves, so the patch of deck their body keeps the room's light off moves with them:
    // deck colour x (1 - patch), like the fixed patches the venue lays under its props.
    const contactMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.leadContact = this.makeInstanced(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), contactMat, 1, this.root);
    this.leadContact.setColorAt(0, this.tmpColor.setScalar(LEAD_CONTACT_STRENGTH));
    this.leadContact.renderOrder = 1;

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

    this.beamOrigins[FOLLOW_BEAM].copy(this.followSpot.position);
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

  /** Applies a quality tier's shadow budget. Only the lead's map size, the filters and the refresh rates change, never a shader. */
  public setQuality(tier: QualityTier): void {
    const quality = SHADOW_QUALITY[tier];
    this.shadowQuality = quality;
    this.followSpot.shadow.radius = quality.heroFilter;
    this.key.shadow.radius = quality.stageFilter;
    const hero = this.followSpot.shadow;
    if (hero.mapSize.x === quality.heroMapSize) return;
    hero.mapSize.set(quality.heroMapSize, quality.heroMapSize);
    // The renderer allocates a map of the new size the next time this light's shadows are drawn
    hero.map?.dispose();
    hero.map = null;
    hero.needsUpdate = true;
  }

  /**
   * Lets a floor material be lit by the moving heads. The rig's eight real lights are all that
   * performers and props get: six more would be paid for by every lit pixel on stage. The deck is
   * where a moving head visibly lands, so its material alone evaluates them, as spot lights without
   * shadows, and their pools show the planks' colour, wear and gloss where an overlay could only
   * tint them.
   */
  public illuminateFloor(material: THREE.MeshStandardMaterial): void {
    material.customProgramCacheKey = () => 'floor-spots';
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.floorSpots);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFloorWorld;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvFloorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FLOOR_SPOT_PARS_GLSL}`)
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${FLOOR_SPOT_LIGHTS_GLSL}`);
    };
  }

  /**
   * Frees what the rig holds outside the scene graph: its two shadow maps and the haze noise. Its
   * meshes and materials are released by whoever disposes the scenes they are drawn in.
   */
  public dispose(): void {
    this.key.shadow.dispose();
    this.followSpot.shadow.dispose();
    getHazeNoiseTexture().dispose();
  }

  /** Whether the lead has moved away from the place (x, z) a shadow map last drew them at. */
  private hasLeadLeft(drawnAt: THREE.Vector2, playerX: number, playerZ: number): boolean {
    return Math.hypot(playerX - drawnAt.x, playerZ - drawnAt.y) > SHADOW_STALE_DISTANCE_M;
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
  private writeGlow(
    index: number,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    color: THREE.Color,
    level: number,
    directHalfSize = FLARE_DIRECT_HALF_SIZE_M
  ): void {
    this.tmpPos.copy(origin).addScaledVector(dir, 0.2);
    const facing = Math.max(0, this.tmpToEye.copy(this.tmpEye).sub(this.tmpPos).normalize().dot(dir));
    const direct = facing * facing * facing * facing;
    const halfSize = FLARE_HALO_HALF_SIZE_M + direct * directHalfSize;
    this.tmpScale.set(halfSize, halfSize, 1);
    this.tmpMat.compose(this.tmpPos, this.tmpEyeQuat, this.tmpScale);
    this.glows.setMatrixAt(index, this.tmpMat);
    this.glows.setColorAt(index, this.tmpColor.copy(color).multiplyScalar(level * (FLARE_HALO_LEVEL + direct * FLARE_DIRECT_LEVEL)));
  }

  /**
   * The back-truss heads are what rakes the performers from behind, so each rim light follows the
   * colour of the three heads on its side of the stage, starting at `firstHead`.
   */
  private tintRim(rim: THREE.DirectionalLight, baseHex: number, firstHead: number, beatPulse: number): void {
    this.tmpSideColor.setRGB(0, 0, 0);
    for (let i = firstHead; i < firstHead + MOVER_COUNT / 2; i++) this.tmpSideColor.add(this.beamColors[i]);
    rim.color.setHex(baseHex).lerp(this.tmpSideColor.multiplyScalar(2 / MOVER_COUNT), 0.55);
    rim.intensity = this.mood.rimIntensity * (0.85 + beatPulse * 0.45);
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
    // Performers move on the spot all the time, and a map redrawn every few frames follows that
    // closely enough. The lead also travels: a map that still shows them where they stood would
    // leave their shadow behind on the deck, so any step of theirs redraws both maps out of turn.
    const frame = this.frame++;
    const quality = this.shadowQuality;
    if (frame % quality.stageInterval === 0 || this.hasLeadLeft(this.stageMapLeadAt, playerX, playerZ)) {
      this.key.shadow.needsUpdate = true;
      this.stageMapLeadAt.set(playerX, playerZ);
    }
    // Offset by one frame against the stage map wherever the lead's map is not drawn every frame
    if ((frame + 1) % quality.heroInterval === 0 || this.hasLeadLeft(this.heroMapLeadAt, playerX, playerZ)) {
      this.followSpot.shadow.needsUpdate = true;
      this.heroMapLeadAt.set(playerX, playerZ);
    }

    const colorLerp = Math.min(1, dt * 7);
    const beamLevel = (0.5 + hype * 0.25 + beatPulse * 0.55) * mood.beamGain;
    const shaftLevel = beamLevel * mood.hazeDensity;
    const deckY = this.stageY;
    this.beamUniforms.uTime.value = elapsed;

    this.tmpScale.set(LEAD_CONTACT_RADIUS_M, 1, LEAD_CONTACT_RADIUS_M);
    this.tmpMat.compose(this.tmpPos.set(playerX, deckY + LEAD_CONTACT_LIFT_M, playerZ), this.tmpQuat.identity(), this.tmpScale);
    this.leadContact.setMatrixAt(0, this.tmpMat);
    this.leadContact.instanceMatrix.needsUpdate = true;

    // The follow spot's shaft runs on past the lead to the deck; from the stage it is the lamp at the back of the house
    const followOrigin = this.beamOrigins[FOLLOW_BEAM];
    this.tmpDir.copy(followTarget).sub(followOrigin).multiplyScalar(1 / followDistance);
    this.tmpQuat.setFromUnitVectors(DOWN, this.tmpDir);
    const followLength = (deckY - followOrigin.y) / this.tmpDir.y;
    const followRadius = followLength * FOLLOW_SPREAD * BEAM_BOUND_MARGIN;
    this.tmpScale.set(followRadius, followLength, followRadius);
    this.tmpMat.compose(followOrigin, this.tmpQuat, this.tmpScale);
    this.beams.setMatrixAt(FOLLOW_BEAM, this.tmpMat);
    this.beams.setColorAt(FOLLOW_BEAM, this.tmpColor.copy(this.followSpot.color).multiplyScalar(mood.hazeDensity * BEAM_FOLLOW_GAIN));
    this.writeFixture(FOLLOW_BEAM, followOrigin, this.tmpQuat, this.tmpDir);
    this.lenses.setColorAt(FOLLOW_BEAM, this.tmpColor.copy(this.followSpot.color).multiplyScalar(FOLLOW_LENS_LEVEL));
    this.writeGlow(FOLLOW_BEAM, followOrigin, this.tmpDir, this.followSpot.color, FOLLOW_LENS_LEVEL, FOLLOW_FLARE_DIRECT_HALF_SIZE_M);

    this.hazeGlow.setRGB(0, 0, 0);
    for (let i = 0; i < FOLLOW_BEAM; i++) {
      const origin = this.beamOrigins[i];
      const isMover = i < MOVER_COUNT;
      const color = this.beamColors[i];
      color.lerp(this.tmpColor.setHex(palette[(this.paletteStep + (i >> 1)) % palette.length]), colorLerp);
      if (isMover) this.hazeGlow.add(color);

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
        }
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
      }

      this.tmpDir.copy(this.tmpTarget).sub(origin);
      const length = this.tmpDir.length();
      this.tmpDir.multiplyScalar(1 / length);
      this.tmpQuat.setFromUnitVectors(DOWN, this.tmpDir);

      const boundRadius = length * (isMover ? MOVER_SPREAD : WASH_SPREAD) * BEAM_BOUND_MARGIN;
      this.tmpScale.set(boundRadius, length, boundRadius);
      this.tmpMat.compose(origin, this.tmpQuat, this.tmpScale);
      this.beams.setMatrixAt(i, this.tmpMat);
      this.beams.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(shaftLevel * (isMover ? BEAM_MOVER_GAIN : BEAM_WASH_GAIN)));

      this.writeFixture(i, origin, this.tmpQuat, this.tmpDir);
      const lensLevel = 1.6 + beatPulse * 2.4;
      this.lenses.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(lensLevel));
      this.writeGlow(i, origin, this.tmpDir, color, lensLevel);

      if (isMover) {
        this.floorSpots.uFloorSpotAxis.value[i].copy(this.tmpDir);
        this.floorSpots.uFloorSpotColor.value[i].copy(color).multiplyScalar(beamLevel * FLOOR_POOL_GAIN);
      }
    }

    this.hazeGlow.multiplyScalar((shaftLevel * HAZE_GLOW_GAIN) / MOVER_COUNT);

    this.tintRim(this.rimLeft, mood.rimLeft, 0, beatPulse);
    this.tintRim(this.rimRight, mood.rimRight, MOVER_COUNT / 2, beatPulse);

    const blinderLevel = 0.25 + beatPulse * beatPulse * (1.5 + hype * 3.5);
    this.tmpSideColor.setHex(0xffd9a8);
    for (let i = 0; i < BLINDER_COUNT; i++) {
      this.lenses.setColorAt(BEAM_COUNT + i, this.tmpColor.copy(this.tmpSideColor).multiplyScalar(blinderLevel));
      this.writeGlow(BEAM_COUNT + i, this.blinderOrigins[i], this.blinderAim, this.tmpSideColor, blinderLevel);
    }
    this.house.intensity = mood.houseIntensity * (0.55 + hype * 0.35 + beatPulse * 0.9);

    this.beams.instanceMatrix.needsUpdate = true;
    this.beams.instanceColor!.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.lenses.instanceMatrix.needsUpdate = true;
    this.lenses.instanceColor!.needsUpdate = true;
    this.glows.instanceMatrix.needsUpdate = true;
    this.glows.instanceColor!.needsUpdate = true;
  }
}
