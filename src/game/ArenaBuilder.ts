import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import type { FilmLook } from '../engine/PostEffects';
import type { StageAssets, VenueId } from './AssetLoader';
import { DRUM_RISER, DRUM_RUG, mergeStaticMeshesByMaterial } from './DrumKitBuilder';
import { getFollowSpotHangPoint, getTrussClearance, STAGE_MARKS, STAGE_RIG, type StageLightRig } from './StageLighting';
import {
  getBrickWallTextures,
  getCabinetCoatingTextures,
  getContactShadowTexture,
  getNightSkyTexture,
  getSpeakerGrilleTextures,
  getStageCurtainTextures,
  getStageWearTexture,
  getStompboxTextures,
  getTourBannerTexture,
  STAGE_DECK_UV_PITCH_M,
  STAGE_WEAR_EXTENT,
  STOMPBOX_ATLAS,
  STOMPBOX_LAYOUT,
} from './StageTextures';

export interface ArenaPedalPad {
  preset: PresetKey;
  x: number;
  z: number;
  led: THREE.Mesh;
}

export interface ArenaBuildResult {
  pedalPads: ArenaPedalPad[];
  /** Colour of the venue's unlit haze: the backdrop of the scene and what distance fades into. */
  backgroundHex: number;
  /** How quickly it does: little in the open air, most in a small packed room. */
  fogDensity: number;
  /** HDRI contribution that suits this venue's mood (dark rooms want less ambient fill). */
  environmentIntensity: number;
  /** Exposure, glow and grade the venue is filmed with. */
  film: FilmLook;
  /** Animates venue dressing (LED wall, far-crowd bounce). Allocation-free; call once per frame. */
  update(elapsed: number, beatPulse: number, hype: number): void;
  /** Frees every GPU resource this build created. Call before clearing the venue root. */
  dispose(): void;
}

const STAGE_HALF_W = STAGE_WEAR_EXTENT.width / 2;
const STAGE_HALF_D = STAGE_WEAR_EXTENT.depth / 2;
const BARRIER_Z = 5.95;
/** Stage positions (x, z, yaw) of the backline amps, the work-light tripods and the floor wedges. */
const AMP_PLACEMENTS: ReadonlyArray<readonly [number, number, number]> = [
  [-6.2, -2.5, 0.32],
  [-4.8, -2.85, 0.24],
  [4.8, -2.85, -0.24],
  [6.2, -2.5, -0.32],
];
const FLOODLIGHT_PLACEMENTS: ReadonlyArray<readonly [number, number, number]> = [
  [-7.3, -3.2, 0.9],
  [7.3, -3.2, -0.9],
];
const WEDGE_XS: readonly number[] = [-5.2, -2.0, 2.0, 5.2];
const WEDGE_Z = 4.82;
/** First row of the far (silhouette) crowd; the detailed crowd occupies everything closer. */
const FAR_CROWD_START_Z = 9.7;
/**
 * Scaffold tower that carries the festival's follow spot out in the field: half the side of its
 * square footprint, the number of braced bays up to its top, and how far below the lamp's hanging
 * bar the operator's platform lies (metres).
 */
const SPOT_TOWER_HALF_M = 0.8;
const SPOT_TOWER_BAYS = 5;
const SPOT_TOWER_PLATFORM_DROP_M = 1.9;
/** The crowd keeps this far (metres) from the tower's legs. */
const SPOT_TOWER_CLEARANCE_M = 0.45;
/** Share of a preset's signal colour its pedal is enamelled with: the full colour would glow under the key light. */
const PEDAL_ENAMEL_GAIN = 0.5;

// Shared unit primitives: instanced everywhere, created once, never disposed.
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 12);
const UNIT_TUBE = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 10, 8);
const UNIT_DECAL = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const WEDGE_MONITOR = createWedgeMonitorGeometry();
const STOMPBOX = createStompboxGeometry();
const FAR_CROWD_FIGURE = createFarCrowdFigureGeometry();

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const unitRepeatClones = new WeakMap<THREE.Texture, THREE.Texture>();

/**
 * The scanned PBR sets are loaded with a fixed repeat baked into the texture. World-scaled UVs
 * need repeat 1:1, so hand out a clone that shares the same GPU image.
 */
function withUnitRepeat(source: THREE.Texture): THREE.Texture {
  let clone = unitRepeatClones.get(source);
  if (!clone) {
    clone = source.clone();
    clone.repeat.set(1, 1);
    clone.needsUpdate = true;
    unitRepeatClones.set(source, clone);
  }
  return clone;
}

/** Floor wedge: vertical back toward the crowd, angled baffle facing the performer (-Z). */
function createWedgeMonitorGeometry(): THREE.BufferGeometry {
  const profile = new THREE.Shape();
  profile.moveTo(0.24, 0);
  profile.lineTo(0.24, 0.3);
  profile.lineTo(0.1, 0.3);
  profile.lineTo(-0.26, 0.07);
  profile.lineTo(-0.26, 0);
  profile.closePath();
  // Shape lives in (x=z, y=y); extrude along what becomes world X
  const geo = new THREE.ExtrudeGeometry(profile, { depth: 0.84, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.42, 0, 0);
  return geo;
}

/**
 * Effect pedal: a die-cast enclosure with a chamfered top and its three knobs, laid on the atlas of
 * {@link getStompboxTextures}. Origin at the middle of its base; the knobs are on the +Z side.
 */
function createStompboxGeometry(): THREE.BufferGeometry {
  const L = STOMPBOX_LAYOUT;
  const A = STOMPBOX_ATLAS;
  const w = L.halfWidth;
  const d = L.halfDepth;
  const h = L.height;
  const b = L.bevel;
  /** Texels a strip is entered by, so that filtering does not reach its neighbour. */
  const INSET = 2;
  const vOfRow = (row: number): number => 1 - row / A.height;
  const stripV = (strip: { from: number; to: number }, t: number): number =>
    vOfRow(strip.to - INSET - t * (strip.to - strip.from - 2 * INSET));
  // Seen from above with the far edge up; the picture's right is -X (see the atlas)
  const topU = (x: number): number => (w - x) / (2 * w);
  const topV = (z: number): number => vOfRow(A.top.from + ((d - z) / (2 * d)) * (A.top.to - A.top.from));

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const normal = new THREE.Vector3();
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();
  /** A flat quad, counter-clockwise seen from outside; `uv` maps each corner. */
  const quad = (corners: ReadonlyArray<readonly [number, number, number]>, uv: (x: number, y: number, z: number) => readonly [number, number]): void => {
    const base = positions.length / 3;
    edgeA.set(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1], corners[1][2] - corners[0][2]);
    edgeB.set(corners[2][0] - corners[0][0], corners[2][1] - corners[0][1], corners[2][2] - corners[0][2]);
    normal.crossVectors(edgeA, edgeB).normalize();
    for (const [x, y, z] of corners) {
      positions.push(x, y, z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(...uv(x, y, z));
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const fromAbove = (x: number, _y: number, z: number): readonly [number, number] => [topU(x), topV(z)];

  const wallTop = h - b;
  const ti = w - b;
  const di = d - b;
  quad([[-ti, h, di], [ti, h, di], [ti, h, -di], [-ti, h, -di]], fromAbove);
  // Chamfers, mitred at the corners
  quad([[ti, h, di], [-ti, h, di], [-w, wallTop, d], [w, wallTop, d]], fromAbove);
  quad([[-ti, h, -di], [ti, h, -di], [w, wallTop, -d], [-w, wallTop, -d]], fromAbove);
  quad([[ti, h, -di], [ti, h, di], [w, wallTop, d], [w, wallTop, -d]], fromAbove);
  quad([[-ti, h, di], [-ti, h, -di], [-w, wallTop, -d], [-w, wallTop, d]], fromAbove);
  // Walls: the two long ones carry the jack sockets
  const jackWall = (_x: number, y: number, z: number): readonly [number, number] => [(d - z) / (2 * d), stripV(A.jackWall, y / wallTop)];
  const plainWall = (x: number, y: number): readonly [number, number] => [(x + w) / (2 * w), stripV(A.plainWall, y / wallTop)];
  quad([[w, 0, -d], [w, wallTop, -d], [w, wallTop, d], [w, 0, d]], jackWall);
  quad([[-w, 0, d], [-w, wallTop, d], [-w, wallTop, -d], [-w, 0, -d]], jackWall);
  quad([[w, 0, d], [w, wallTop, d], [-w, wallTop, d], [-w, 0, d]], plainWall);
  quad([[-w, 0, -d], [-w, wallTop, -d], [w, wallTop, -d], [w, 0, -d]], plainWall);

  const enclosure = new THREE.BufferGeometry();
  enclosure.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  enclosure.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  enclosure.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  enclosure.setIndex(indices);

  const KNOB_HEIGHT = 0.018;
  const KNOB_TAPER = 0.9;
  const parts = [enclosure];
  for (const x of L.knobXs) {
    const knob = new THREE.CylinderGeometry(L.knobRadius * KNOB_TAPER, L.knobRadius, KNOB_HEIGHT, 20, 1, true);
    const cap = new THREE.CircleGeometry(L.knobRadius * KNOB_TAPER, 20).rotateX(-Math.PI / 2).translate(0, KNOB_HEIGHT / 2, 0);
    for (const part of [knob, cap]) {
      part.translate(x, h + KNOB_HEIGHT / 2, L.knobZ);
      const position = part.attributes.position;
      const uv = part.attributes.uv;
      for (let i = 0; i < position.count; i++) {
        if (part === cap) uv.setXY(i, topU(position.getX(i)), topV(position.getZ(i)));
        else uv.setY(i, stripV(A.knobSkirt, uv.getY(i)));
      }
      parts.push(part);
    }
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** ~70-triangle standing figure (torso capsule + head) that reads as a person at 10 m+ in haze. */
function createFarCrowdFigureGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CapsuleGeometry(0.17, 1.05, 1, 5).scale(1.3, 1, 0.8).translate(0, 0.72, 0);
  const head = new THREE.SphereGeometry(0.105, 6, 4).translate(0, 1.6, 0);
  const merged = mergeGeometries([torso, head]);
  torso.dispose();
  head.dispose();
  return merged;
}

/** Scales a BoxGeometry's per-face UVs so a tiling texture covers `tile` metres on every face. */
function createWorldUvBox(w: number, h: number, d: number, tile: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z (4 vertices each)
  const faceSizes: ReadonlyArray<readonly [number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceSizes[face];
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
    }
  }
  return geo;
}

function createWorldUvPlane(w: number, h: number, tileU: number, tileV = tileU): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * w) / tileU, (uv.getY(i) * h) / tileV);
  }
  return geo;
}

interface InstanceBatch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  renderOrder: number;
  matrices: number[];
  colors: number[];
  tinted: boolean;
}

/** How the three venues are filmed: a neutral concert hall, a warm contrasty club, a cool open-air night. */
const VENUE_FILM: Record<VenueId, FilmLook> = {
  hall: {
    exposure: 1.0,
    bloom: 0.55,
    ambientOcclusion: 0.85,
    vignette: 0.32,
    grain: 0.014,
    saturation: 1.04,
    contrast: 1.05,
    shadowTint: 0xf3f5ff,
    highlightTint: 0xfffaf3,
  },
  club: {
    exposure: 0.96,
    bloom: 0.6,
    ambientOcclusion: 0.9,
    vignette: 0.4,
    grain: 0.018,
    saturation: 1.0,
    contrast: 1.07,
    shadowTint: 0xfff5ee,
    highlightTint: 0xfff8ee,
  },
  festival: {
    exposure: 1.0,
    bloom: 0.58,
    ambientOcclusion: 0.85,
    vignette: 0.28,
    grain: 0.014,
    saturation: 1.05,
    contrast: 1.05,
    shadowTint: 0xeef3ff,
    highlightTint: 0xffffff,
  },
};

/** Brightness of emissive accents relative to a lit white surface: enough for the fixtures to glow, not to flare. */
const LAMP_GAIN = 4;

/**
 * Collects props as instances of a few shared unit primitives (one draw call per
 * geometry + material pair) and tracks every per-build resource for disposal.
 */
class ArenaKit {
  private readonly batches = new Map<string, InstanceBatch>();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly instancedMeshes: THREE.InstancedMesh[] = [];
  private readonly shadowCasters = new Set<THREE.Material>();

  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly euler = new THREE.Euler();
  private readonly dir = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();

  constructor(private readonly root: THREE.Group) {}

  /** Registers a per-build material. Props using a `castShadow` material are drawn into the shadow map. */
  public material<T extends THREE.Material>(material: T, castShadow = false): T {
    this.ownedMaterials.push(material);
    if (castShadow) this.shadowCasters.add(material);
    return material;
  }

  /** Adds a one-off mesh whose geometry belongs to this build (large textured surfaces). */
  public surface(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
    this.ownedGeometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    this.root.add(mesh);
    return mesh;
  }

  /** Adds a prebuilt object whose geometry should be freed with this build. */
  public adopt(object: THREE.Object3D, geometry: THREE.BufferGeometry): void {
    this.ownedGeometries.push(geometry);
    this.root.add(object);
  }

  private push(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Matrix4 | undefined,
    tintHex: number | undefined,
    tintGain = 1,
    renderOrder = 0
  ): void {
    const key = `${geometry.uuid}:${material.uuid}`;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = {
        geometry,
        material,
        castShadow: this.shadowCasters.has(material),
        renderOrder,
        matrices: [],
        colors: [],
        tinted: false,
      };
      this.batches.set(key, batch);
    }
    this.matrix.compose(this.pos, this.quat, this.scale);
    if (parent) this.matrix.premultiply(parent);
    for (let i = 0; i < 16; i++) batch.matrices.push(this.matrix.elements[i]);
    this.color.setHex(tintHex ?? 0xffffff).multiplyScalar(tintGain);
    batch.colors.push(this.color.r, this.color.g, this.color.b);
    if (tintHex !== undefined) batch.tinted = true;
  }

  public box(
    material: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotation?: readonly [number, number, number],
    parent?: THREE.Matrix4,
    tintHex?: number,
    tintGain = 1
  ): void {
    this.pos.set(x, y, z);
    this.scale.set(w, h, d);
    if (rotation) this.quat.setFromEuler(this.euler.set(rotation[0], rotation[1], rotation[2]));
    else this.quat.identity();
    this.push(UNIT_BOX, material, parent, tintHex, tintGain);
  }

  /** Upright (or rotated) solid cylinder centred on the given point. */
  public cylinder(
    material: THREE.Material,
    radius: number,
    height: number,
    x: number,
    y: number,
    z: number,
    rotation?: readonly [number, number, number],
    parent?: THREE.Matrix4
  ): void {
    this.pos.set(x, y, z);
    this.scale.set(radius, height, radius);
    if (rotation) this.quat.setFromEuler(this.euler.set(rotation[0], rotation[1], rotation[2]));
    else this.quat.identity();
    this.push(UNIT_CYLINDER, material, parent, undefined);
  }

  /** Thin open tube between two points (truss members, rails, cords). */
  public tube(
    material: THREE.Material,
    radius: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): void {
    this.dir.set(bx - ax, by - ay, bz - az);
    const length = this.dir.length();
    this.pos.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    this.quat.setFromUnitVectors(Y_AXIS, this.dir.multiplyScalar(1 / length));
    this.scale.set(radius, length, radius);
    this.push(UNIT_TUBE, material, undefined, undefined);
  }

  public sphere(material: THREE.Material, radius: number, x: number, y: number, z: number, tintHex?: number, tintGain = 1): void {
    this.pos.set(x, y, z);
    this.scale.setScalar(radius);
    this.quat.identity();
    this.push(UNIT_SPHERE, material, undefined, tintHex, tintGain);
  }

  /**
   * Flat patch lying on a horizontal surface at height `y`, `width` x `depth` metres, turned by
   * `yaw`. `strength` (0..1) reaches the material as a grey instance colour. Drawn after the
   * opaque scene and before the light pools.
   */
  public decal(material: THREE.Material, x: number, y: number, z: number, width: number, depth: number, yaw: number, strength: number): void {
    this.pos.set(x, y, z);
    this.scale.set(width, 1, depth);
    this.quat.setFromAxisAngle(Y_AXIS, yaw);
    this.push(UNIT_DECAL, material, undefined, 0xffffff, strength, 1);
  }

  /** Instance of an arbitrary shared geometry with yaw + uniform scale (wedges, pedals, crowd figures). */
  public instance(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    yaw = 0,
    scale = 1,
    tintHex?: number,
    parent?: THREE.Matrix4
  ): void {
    this.pos.set(x, y, z);
    this.scale.setScalar(scale);
    this.quat.setFromAxisAngle(Y_AXIS, yaw);
    this.push(geometry, material, parent, tintHex);
  }

  /**
   * Box-section lighting truss between two points: 4 chords plus zig-zag lacing on all faces.
   * `side` must be perpendicular to the span; the second cross axis is derived from it.
   */
  public truss(material: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, side: THREE.Vector3, half = 0.15): void {
    const span = new THREE.Vector3().subVectors(b, a);
    const length = span.length();
    const along = span.clone().multiplyScalar(1 / length);
    const u = side.clone().normalize().multiplyScalar(half);
    const v = new THREE.Vector3().crossVectors(along, side).normalize().multiplyScalar(half);
    const corners = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const;
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const cornerAt = (out: THREE.Vector3, corner: number, t: number): THREE.Vector3 =>
      out
        .copy(a)
        .addScaledVector(along, t)
        .addScaledVector(u, corners[corner][0])
        .addScaledVector(v, corners[corner][1]);

    for (let c = 0; c < 4; c++) {
      cornerAt(p, c, 0);
      cornerAt(q, c, length);
      this.tube(material, 0.024, p.x, p.y, p.z, q.x, q.y, q.z);
    }
    const bays = Math.max(1, Math.round(length / 0.6));
    const bay = length / bays;
    for (let i = 0; i < bays; i++) {
      for (let c = 0; c < 4; c++) {
        const from = i % 2 === 0 ? c : (c + 1) % 4;
        const to = i % 2 === 0 ? (c + 1) % 4 : c;
        cornerAt(p, from, i * bay);
        cornerAt(q, to, (i + 1) * bay);
        this.tube(material, 0.011, p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
  }

  /** Emits one InstancedMesh per batch. Call once, after every prop has been added. */
  public flush(): void {
    const color = new THREE.Color();
    for (const batch of this.batches.values()) {
      const count = batch.matrices.length / 16;
      const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, count);
      mesh.instanceMatrix.array.set(batch.matrices);
      if (batch.tinted) {
        for (let i = 0; i < count; i++) {
          mesh.setColorAt(i, color.setRGB(batch.colors[i * 3], batch.colors[i * 3 + 1], batch.colors[i * 3 + 2]));
        }
      }
      mesh.castShadow = batch.castShadow;
      mesh.receiveShadow = true;
      mesh.renderOrder = batch.renderOrder;
      mesh.computeBoundingSphere();
      this.instancedMeshes.push(mesh);
      this.root.add(mesh);
    }
    this.batches.clear();
  }

  public dispose(): void {
    for (const mesh of this.instancedMeshes) mesh.dispose();
    for (const geometry of this.ownedGeometries) geometry.dispose();
    for (const material of this.ownedMaterials) material.dispose();
    this.instancedMeshes.length = 0;
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
  }
}

const LED_WALL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Equaliser columns on a visible LED pixel grid with the tour logo keyed on top.
const LED_WALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform sampler2D uLogo;
  varying vec2 vUv;
  const vec2 GRID = vec2(120.0, 42.0);
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  void main() {
    vec2 cell = floor(vUv * GRID);
    vec2 inCell = fract(vUv * GRID) - 0.5;
    float column = floor(cell.x / 3.0);
    float level = 0.15 + 0.1 * sin(column * 0.61 + uTime * 1.7) + 0.08 * sin(column * 1.93 - uTime * 2.6)
      + uBeat * 0.14 * hash(column);
    float y = cell.y / GRID.y;
    float bar = step(y, level) * step(0.5, mod(cell.x, 3.0));
    vec3 barColor = mix(vec3(0.05, 0.75, 1.0), vec3(0.75, 0.2, 1.0), smoothstep(0.0, 0.42, y));
    // Logo occupies the upper band of the wall at the banner's native 2:1 aspect
    vec2 logoUv = vec2((vUv.x - 0.5) / 0.44 + 0.5, (vUv.y - 0.38) / 0.62);
    float inLogo = step(0.0, logoUv.x) * step(logoUv.x, 1.0) * step(0.0, logoUv.y) * step(logoUv.y, 1.0);
    float logo = texture2D(uLogo, logoUv).r * inLogo;
    vec3 color = barColor * bar * (0.55 + uBeat * 0.6);
    color = mix(color, vec3(1.0, 0.96, 0.9) * (1.1 + uBeat * 0.5), logo);
    color += vec3(0.012, 0.014, 0.03);
    float dot = smoothstep(0.5, 0.25, max(abs(inCell.x), abs(inCell.y)));
    gl_FragColor = vec4(color * dot, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds one of three concert venues ('hall', 'club', 'festival') around the shared stage.
 *
 * Dressing is instanced from a handful of unit primitives, large surfaces use world-scaled UVs
 * so the scanned wood / concrete never stretches, and nothing here adds a real-time light --
 * all illumination comes from the persistent `lightRig` plus emissive fixtures.
 */
export function buildConcertArena(
  venueRoot: THREE.Group,
  stageY: number,
  assets: StageAssets,
  venueId: VenueId,
  lightRig: StageLightRig
): ArenaBuildResult {
  const kit = new ArenaKit(venueRoot);
  const isClub = venueId === 'club';
  const isFestival = venueId === 'festival';
  const trussH = getTrussClearance(venueId);
  const trussY = stageY + trussH;

  const concrete = assets.arenaConcretePBR;
  const wood = assets.stageWoodPBR;

  // --- Materials -----------------------------------------------------------------------------
  const concreteMat = kit.material(
    new THREE.MeshStandardMaterial({
      map: withUnitRepeat(concrete.map),
      normalMap: withUnitRepeat(concrete.normalMap),
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: withUnitRepeat(concrete.roughnessMap),
      color: isFestival ? 0x161d15 : isClub ? 0x4b4642 : 0x5c5a58,
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  // Planks light enough to read as wood from the stage side, where the deck shows only the light
  // it scatters back and none of the sheen. Roughness comes from the stage-wide wear map instead
  // of the scan's own, nearly uniform one: that variation is what breaks a light's reflection into streaks.
  const deckMat = kit.material(
    new THREE.MeshStandardMaterial({
      map: withUnitRepeat(wood.map),
      normalMap: withUnitRepeat(wood.normalMap),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: getStageWearTexture(),
      color: isClub ? 0x8a705a : 0x9c8a78,
      roughness: 1,
      metalness: 0.03,
    })
  );
  lightRig.illuminateFloor(deckMat);
  const wallMat = kit.material(
    new THREE.MeshStandardMaterial({
      color: 0x101014,
      normalMap: withUnitRepeat(concrete.normalMap),
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  // The deck and the block under it only receive shadows: nothing on show lies in their own
  // shadow, and as casters they would fill every texel of both shadow maps on every refresh.
  const skirtMat = kit.material(new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.96, metalness: 0.0 }));
  const steelMat = kit.material(new THREE.MeshStandardMaterial({ color: 0x1c1e22, metalness: 0.8, roughness: 0.42 }), true);
  const barrierMat = kit.material(new THREE.MeshStandardMaterial({ color: 0x6c7179, metalness: 0.75, roughness: 0.5 }));
  // Mill-finish aluminium: all metal and bright, with a soft highlight instead of a mirror's
  const trussMat = kit.material(new THREE.MeshStandardMaterial({ color: 0xc3c7cc, metalness: 1, roughness: 0.42 }));
  // Cabinets and pedals fill the texture slots of the speaker grilles and so run on their program
  const coatingMaps = getCabinetCoatingTextures();
  const cabMat = kit.material(
    new THREE.MeshStandardMaterial({
      map: coatingMaps.map,
      normalMap: coatingMaps.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: coatingMaps.roughnessMap,
      color: 0x141416,
      roughness: 1,
      metalness: 0.05,
    }),
    true
  );
  const rubberMat = kit.material(new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.6, metalness: 0.05 }));
  const chromeMat = kit.material(new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.92, roughness: 0.2 }));
  const stompboxMaps = getStompboxTextures();
  const pedalMat = kit.material(
    new THREE.MeshStandardMaterial({
      map: stompboxMaps.map,
      normalMap: stompboxMaps.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: stompboxMaps.roughnessMap,
      roughness: 1,
      metalness: 0,
    }),
    true
  );
  const grilleMaps = getSpeakerGrilleTextures();
  const grilleMat = kit.material(
    new THREE.MeshStandardMaterial({
      map: grilleMaps.map,
      normalMap: grilleMaps.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: grilleMaps.roughnessMap,
      roughness: 0.55,
      metalness: 0.7,
    })
  );
  // Unlit emissive accents; every instance supplies its own colour
  const glowMat = kit.material(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  const farCrowdUniforms = { uCrowdTime: { value: 0 }, uCrowdBounce: { value: 0.02 } };
  const farCrowdMat = kit.material(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }));
  farCrowdMat.customProgramCacheKey = () => 'far-crowd-bounce';
  farCrowdMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCrowdTime = farCrowdUniforms.uCrowdTime;
    shader.uniforms.uCrowdBounce = farCrowdUniforms.uCrowdBounce;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uCrowdTime;\nuniform float uCrowdBounce;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float crowdPhase = instanceMatrix[3].x * 2.3 + instanceMatrix[3].z * 1.7;
          transformed.y += max(0.0, sin(uCrowdTime * 4.4 + crowdPhase)) * uCrowdBounce;
        #endif`
      );
  };

  // Deterministic layout jitter so each venue looks the same on every visit
  let seed = 20240 + venueId.length;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const FAR_CROWD_TINTS = [0x15161a, 0x1d1a22, 0x23201c, 0x1a2230, 0x2a1c1c, 0x1c2620, 0x2e2a26];
  /** Rows of silhouette figures filling the room behind the detailed front-of-house crowd. */
  /** Ground something stands on among the far crowd, which nobody may be placed in. */
  const farCrowdKeepOut = new THREE.Box2();
  const farCrowdSpot = new THREE.Vector2();
  const addFarCrowdRow = (z: number, floorY: number, halfSpan: number, spacing: number, phoneChance: number): void => {
    for (let x = -halfSpan; x <= halfSpan; x += spacing) {
      const px = x + (rand() - 0.5) * spacing * 0.7;
      const pz = z + (rand() - 0.5) * 0.5;
      const scale = 0.94 + rand() * 0.12;
      const tint = FAR_CROWD_TINTS[Math.floor(rand() * FAR_CROWD_TINTS.length)];
      // Drawn for every figure, placed or not, so a keep-out leaves the rest of the crowd as it was
      const holdsPhone = rand() < phoneChance;
      if (farCrowdKeepOut.containsPoint(farCrowdSpot.set(px, pz))) continue;
      kit.instance(FAR_CROWD_FIGURE, farCrowdMat, px, floorY, pz, 0, scale, tint);
      if (holdsPhone) {
        kit.sphere(glowMat, 0.028, px + 0.16, floorY + 1.62 * scale + 0.14, pz - 0.2, 0xdfe8ff);
      }
    }
  };

  // --- Ground --------------------------------------------------------------------------------
  // The open-air field is diffuse-only: a PBR ground plane picks up the coloured back lights as a
  // huge grazing-angle sheen that reads as wet plastic rather than turf.
  const groundMat = isFestival
    ? kit.material(
        new THREE.MeshLambertMaterial({
          map: withUnitRepeat(concrete.map),
          normalMap: withUnitRepeat(concrete.normalMap),
          color: 0x2a3a26,
        })
      )
    : concreteMat;
  const floor = kit.surface(createWorldUvPlane(90, 90, 5), groundMat, 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  // --- Venue shell ---------------------------------------------------------------------------
  let ledWallUniforms: { uTime: { value: number }; uBeat: { value: number } } | null = null;

  if (venueId === 'hall') {
    const TIER_DEPTH = 2.5;
    for (let tier = 0; tier < 4; tier++) {
      const stepH = 1.05 * (tier + 1);
      const zTier = 14.8 + tier * TIER_DEPTH;
      const step = kit.surface(createWorldUvBox(36, stepH, TIER_DEPTH, 5), concreteMat, 0, stepH / 2, zTier);
      step.receiveShadow = true;
      kit.tube(steelMat, 0.022, -17, stepH + 0.95, zTier - 1.18, 17, stepH + 0.95, zTier - 1.18);
      for (let px = -17; px <= 17; px += 3.4) {
        kit.tube(steelMat, 0.018, px, stepH, zTier - 1.18, px, stepH + 0.95, zTier - 1.18);
      }
      // Aisle step lights break up the dark terraces
      for (const ax of [-9, 0, 9]) {
        kit.box(glowMat, 0.5, 0.03, 0.02, ax, stepH - 0.12, zTier - TIER_DEPTH / 2 - 0.011, undefined, undefined, 0x7a5a36);
      }
      addFarCrowdRow(zTier - 0.35, stepH, 16.5, 0.72, 0.08);
      addFarCrowdRow(zTier + 0.6, stepH, 16.5, 0.72, 0.05);
    }
    for (const z of [FAR_CROWD_START_Z, 10.7, 11.7, 12.6]) addFarCrowdRow(z, 0, 14, 0.78, 0.07);

    kit.box(steelMat, 36, 0.5, 1.2, 0, 6.9, 23.2);
    for (let px = -14; px <= 14; px += 7) {
      kit.box(steelMat, 0.6, 12.5, 0.7, px, 6.2, 23.4);
      kit.box(glowMat, 0.18, 0.36, 0.06, px, 5.4, 23.02, undefined, undefined, 0xffb35c, LAMP_GAIN);
    }

    for (const side of [-1, 1]) {
      const wall = kit.surface(createWorldUvPlane(42, 15, 4), wallMat, side * 17.6, 7.5, 6);
      wall.rotation.y = -side * (Math.PI / 2);
      // Emergency-exit signs: tiny emissive accents that give the dark side walls scale
      kit.box(glowMat, 0.04, 0.2, 0.55, side * 17.56, 2.6, 9, undefined, undefined, 0x1fae4f);
      kit.box(glowMat, 0.04, 0.2, 0.55, side * 17.56, 2.6, 18, undefined, undefined, 0x1fae4f);
    }
    const upstageWall = kit.surface(createWorldUvPlane(36, 15, 4), wallMat, 0, 7.5, -7.3);
    const rearWall = kit.surface(createWorldUvPlane(36, 14, 4), wallMat, 0, 7, 25.0);
    rearWall.rotation.y = Math.PI;
    const ceiling = kit.surface(createWorldUvPlane(42, 42, 4), wallMat, 0, 12.2, 8);
    ceiling.rotation.x = Math.PI / 2;
    upstageWall.receiveShadow = true;

    for (let rx = -10; rx <= 10; rx += 5) {
      kit.box(steelMat, 0.28, 0.32, 28, rx, 11.6, 11.5);
    }
  } else if (venueId === 'club') {
    const brickMaps = getBrickWallTextures();
    const brickMat = kit.material(
      new THREE.MeshStandardMaterial({
        map: brickMaps.map,
        normalMap: brickMaps.normalMap,
        normalScale: new THREE.Vector2(1.3, 1.3),
        roughnessMap: brickMaps.roughnessMap,
        color: 0x7a5346,
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    const timberMat = kit.material(new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.8, metalness: 0.02 }));
    const ROOM_HALF_W = 10.2;
    const ROOM_REAR_Z = 16.5;
    const ROOM_FRONT_Z = -5.7;
    const CEILING_Y = 7.2;
    const roomDepth = ROOM_REAR_Z - ROOM_FRONT_Z;
    const roomMidZ = (ROOM_REAR_Z + ROOM_FRONT_Z) / 2;

    for (const side of [-1, 1]) {
      const wall = kit.surface(createWorldUvPlane(roomDepth, CEILING_Y, 1.9, 1.2), brickMat, side * ROOM_HALF_W, CEILING_Y / 2, roomMidZ);
      wall.rotation.y = -side * (Math.PI / 2);
      wall.receiveShadow = true;
    }
    const rearBrick = kit.surface(createWorldUvPlane(ROOM_HALF_W * 2, CEILING_Y, 1.9, 1.2), brickMat, 0, CEILING_Y / 2, ROOM_REAR_Z);
    rearBrick.rotation.y = Math.PI;
    const upstageBrick = kit.surface(createWorldUvPlane(ROOM_HALF_W * 2, CEILING_Y, 1.9, 1.2), brickMat, 0, CEILING_Y / 2, ROOM_FRONT_Z);
    upstageBrick.receiveShadow = true;
    const lowRoof = kit.surface(createWorldUvPlane(ROOM_HALF_W * 2, roomDepth, 4), wallMat, 0, CEILING_Y, roomMidZ);
    lowRoof.rotation.x = Math.PI / 2;

    // Exposed rafters with Edison bulbs over the audience
    for (let z = 6; z <= 14; z += 4) {
      kit.box(timberMat, ROOM_HALF_W * 2, 0.28, 0.28, 0, CEILING_Y - 0.14, z);
      for (let bx = -6; bx <= 6; bx += 4) {
        kit.tube(rubberMat, 0.008, bx, CEILING_Y - 0.28, z, bx, CEILING_Y - 1.1, z);
        kit.sphere(glowMat, 0.06, bx, CEILING_Y - 1.14, z, 0xffb060, LAMP_GAIN);
      }
    }

    // Back bar: counter, lit bottle shelf and stools give the rear wall depth
    kit.box(timberMat, 9, 1.1, 0.7, 0, 0.55, ROOM_REAR_Z - 1.6);
    kit.box(steelMat, 9.2, 0.05, 0.86, 0, 1.125, ROOM_REAR_Z - 1.6);
    kit.box(timberMat, 8, 0.06, 0.3, 0, 1.9, ROOM_REAR_Z - 0.2);
    kit.box(timberMat, 8, 0.06, 0.3, 0, 2.5, ROOM_REAR_Z - 0.2);
    kit.box(glowMat, 8, 0.04, 0.02, 0, 1.84, ROOM_REAR_Z - 0.34, undefined, undefined, 0xff8a3a);
    kit.box(glowMat, 8, 0.04, 0.02, 0, 2.44, ROOM_REAR_Z - 0.34, undefined, undefined, 0xff8a3a);
    for (let sx = -3.6; sx <= 3.6; sx += 1.2) {
      kit.cylinder(steelMat, 0.03, 0.74, sx, 0.37, ROOM_REAR_Z - 2.5);
      kit.cylinder(rubberMat, 0.17, 0.06, sx, 0.77, ROOM_REAR_Z - 2.5);
    }

    for (const z of [FAR_CROWD_START_Z, 10.7, 11.8, 12.8]) addFarCrowdRow(z, 0, 8.8, 0.8, 0.06);

    // Painted-light logo glowing on the brick behind the drum riser
    const neonMat = kit.material(
      new THREE.MeshBasicMaterial({
        map: getTourBannerTexture(),
        color: 0xff4a3a,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
      })
    );
    kit.surface(new THREE.PlaneGeometry(6.4, 3.2), neonMat, 0, stageY + 3.5, ROOM_FRONT_Z + 0.02);
  } else {
    const skyDome = kit.surface(
      new THREE.SphereGeometry(70, 24, 12),
      kit.material(new THREE.MeshBasicMaterial({ map: getNightSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })),
      0,
      0,
      0
    );
    skyDome.renderOrder = -1;

    const STAR_COUNT = 220;
    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const azimuth = rand() * Math.PI * 2;
      const elevation = 0.12 + rand() * 1.3;
      starPositions[i * 3] = Math.cos(azimuth) * Math.cos(elevation) * 66;
      starPositions[i * 3 + 1] = Math.sin(elevation) * 66;
      starPositions[i * 3 + 2] = Math.sin(azimuth) * Math.cos(elevation) * 66;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      starGeometry,
      kit.material(new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false }))
    );
    kit.adopt(stars, starGeometry);

    // Floodlight masts ringing the field
    for (const [tx, tz] of [
      [-20, 27],
      [20, 27],
      [-26, 12],
      [26, 12],
    ] as const) {
      kit.box(trussMat, 0.5, 17, 0.5, tx, 8.5, tz);
      const yaw = Math.atan2(-tx, 2 - tz);
      kit.box(steelMat, 2.8, 1.3, 0.3, tx, 17.4, tz, [0, yaw, 0]);
      for (let lx = -1; lx <= 1; lx++) {
        for (const ly of [-0.3, 0.3]) {
          // Lamps sit on the bank's stage-facing side (local +Z after the yaw)
          const lampX = tx + Math.cos(yaw) * lx * 0.85 + Math.sin(yaw) * 0.16;
          const lampZ = tz - Math.sin(yaw) * lx * 0.85 + Math.cos(yaw) * 0.16;
          kit.sphere(glowMat, 0.16, lampX, 17.4 + ly, lampZ, 0xdfe9ff, LAMP_GAIN);
        }
      }
    }

    // Front-of-house mix tower in the middle of the field
    const FOH_Z = 21;
    for (const sx of [-2.2, 2.2]) {
      for (const sz of [-1.6, 1.6]) kit.box(trussMat, 0.12, 4.4, 0.12, sx, 2.2, FOH_Z + sz);
    }
    kit.box(skirtMat, 4.8, 0.12, 3.6, 0, 4.4, FOH_Z);
    kit.box(skirtMat, 4.6, 0.1, 3.4, 0, 2.3, FOH_Z);
    kit.box(glowMat, 3.4, 0.05, 0.05, 0, 3.1, FOH_Z - 1.5, undefined, undefined, 0x3aa0ff);

    // Follow-spot tower between the stage and the mix position: a braced scaffold with the
    // operator's platform under a black canopy, the lamp slung from the top bar of its stage side
    const spotHang = getFollowSpotHangPoint(venueId);
    const towerZ = spotHang.z + SPOT_TOWER_HALF_M;
    const bayHeight = spotHang.y / SPOT_TOWER_BAYS;
    const towerCorners = [
      [-SPOT_TOWER_HALF_M, -SPOT_TOWER_HALF_M],
      [SPOT_TOWER_HALF_M, -SPOT_TOWER_HALF_M],
      [SPOT_TOWER_HALF_M, SPOT_TOWER_HALF_M],
      [-SPOT_TOWER_HALF_M, SPOT_TOWER_HALF_M],
    ] as const;
    for (const [cx, cz] of towerCorners) kit.box(trussMat, 0.1, spotHang.y, 0.1, cx, spotHang.y / 2, towerZ + cz);
    for (let bay = 0; bay < SPOT_TOWER_BAYS; bay++) {
      const y0 = bay * bayHeight;
      const y1 = y0 + bayHeight;
      for (let face = 0; face < 4; face++) {
        const [ax, az] = towerCorners[face];
        const [bx, bz] = towerCorners[(face + 1) % 4];
        kit.tube(trussMat, 0.03, ax, y1, towerZ + az, bx, y1, towerZ + bz);
        // One diagonal per face and bay, leaning the other way in every second bay
        const rising = (bay + face) % 2 === 0;
        kit.tube(trussMat, 0.02, ax, rising ? y0 : y1, towerZ + az, bx, rising ? y1 : y0, towerZ + bz);
      }
    }
    const towerSide = SPOT_TOWER_HALF_M * 2;
    const platformY = spotHang.y - SPOT_TOWER_PLATFORM_DROP_M;
    // A little wider than the legs' outer faces, which it would otherwise share a plane with
    kit.box(skirtMat, towerSide + 0.12, 0.08, towerSide + 0.12, 0, platformY, towerZ);
    kit.box(skirtMat, towerSide + 0.3, 0.06, towerSide + 0.3, 0, spotHang.y + 0.1, towerZ);
    kit.box(skirtMat, towerSide, SPOT_TOWER_PLATFORM_DROP_M, 0.04, 0, platformY + SPOT_TOWER_PLATFORM_DROP_M / 2, towerZ + SPOT_TOWER_HALF_M);
    const towerClear = SPOT_TOWER_HALF_M + SPOT_TOWER_CLEARANCE_M;
    farCrowdKeepOut.min.set(-towerClear, towerZ - towerClear);
    farCrowdKeepOut.max.set(towerClear, towerZ + towerClear);

    for (let z = FAR_CROWD_START_Z; z <= 19; z += 0.95) addFarCrowdRow(z, 0, 13 + (z - FAR_CROWD_START_Z) * 0.5, 0.8, 0.09);
    for (let z = 24; z <= 30; z += 1.0) addFarCrowdRow(z, 0, 19, 0.85, 0.1);

    // Stage roof, upstage scrim and PA wings
    const roofY = trussY + 0.42;
    kit.box(skirtMat, STAGE_RIG.halfWidth * 2 + 1.2, 0.14, 10.2, 0, roofY, -0.1, [0.045, 0, 0]);
    kit.box(skirtMat, STAGE_HALF_W * 2, trussH + 0.2, 0.06, 0, stageY + (trussH + 0.2) / 2, -5.12);
    for (const side of [-1, 1]) {
      kit.box(skirtMat, 0.06, trussH + 0.2, 3.6, side * (STAGE_RIG.halfWidth + 0.24), stageY + (trussH + 0.2) / 2, -3.3);
    }

    ledWallUniforms = { uTime: { value: 0 }, uBeat: { value: 0 } };
    const ledMat = kit.material(
      new THREE.ShaderMaterial({
        uniforms: { ...ledWallUniforms, uLogo: { value: getTourBannerTexture() } },
        vertexShader: LED_WALL_VERTEX_SHADER,
        fragmentShader: LED_WALL_FRAGMENT_SHADER,
      })
    );
    kit.surface(new THREE.PlaneGeometry(12.6, 4.4), ledMat, 0, stageY + 3.55, -5.05);
    kit.box(steelMat, 12.9, 4.7, 0.05, 0, stageY + 3.55, -5.1);
  }

  // --- Upstage drape + banner (indoor venues) --------------------------------------------------
  if (venueId === 'hall') {
    const curtainMaps = getStageCurtainTextures();
    const curtainMat = kit.material(
      new THREE.MeshStandardMaterial({
        map: curtainMaps.map,
        normalMap: curtainMaps.normalMap,
        normalScale: new THREE.Vector2(1.5, 1.5),
        roughnessMap: curtainMaps.roughnessMap,
        color: 0x3a3440,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const drapeH = trussH + 0.3;
    const curtain = kit.surface(new THREE.PlaneGeometry(STAGE_HALF_W * 2, drapeH), curtainMat, 0, stageY + drapeH / 2, -5.1);
    curtain.receiveShadow = true;

    const bannerTex = getTourBannerTexture();
    const bannerMat = kit.material(
      new THREE.MeshStandardMaterial({
        map: bannerTex,
        emissiveMap: bannerTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.3,
        roughness: 0.9,
        metalness: 0.0,
      })
    );
    kit.surface(new THREE.PlaneGeometry(6.4, 3.2), bannerMat, 0, stageY + 4.3, -5.04);
    kit.tube(trussMat, 0.02, -3.3, stageY + 5.92, -5.03, 3.3, stageY + 5.92, -5.03);
  }

  // --- Stage deck ----------------------------------------------------------------------------
  const DECK_THICKNESS = 0.12;
  const deckGeometry = createWorldUvBox(STAGE_HALF_W * 2, DECK_THICKNESS, STAGE_HALF_D * 2, STAGE_DECK_UV_PITCH_M);
  const deck = kit.surface(deckGeometry, deckMat, 0, stageY - DECK_THICKNESS / 2, 0);
  deck.receiveShadow = true;
  kit.box(skirtMat, STAGE_HALF_W * 2 - 0.1, stageY - DECK_THICKNESS, STAGE_HALF_D * 2 - 0.1, 0, (stageY - DECK_THICKNESS) / 2, 0);

  // Steel edge trim: front run overlaps the side runs at the corners, so offset heights avoid coplanar faces
  kit.box(steelMat, STAGE_HALF_W * 2 + 0.2, 0.14, 0.1, 0, stageY - 0.06, STAGE_HALF_D + 0.05);
  for (const side of [-1, 1]) {
    kit.box(steelMat, 0.1, 0.13, STAGE_HALF_D * 2, side * (STAGE_HALF_W + 0.05), stageY - 0.065, 0);
  }

  // Access stairs on both wings (three risers down to the floor)
  for (const side of [-1, 1]) {
    for (let s = 0; s < 3; s++) {
      const top = stageY - 0.3 - s * 0.32;
      kit.box(steelMat, 0.42, top, 1.8, side * (STAGE_HALF_W + 0.32 + s * 0.42), top / 2, 2.0);
    }
  }

  // --- Cables (resting on the deck) ------------------------------------------------------------
  const CABLE_RADIUS = 0.013;
  const cableY = stageY + CABLE_RADIUS;
  const cableRuns: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
    // Vocal mic -> stage-right wing
    [
      [-1.5, 3.62],
      [-2.2, 4.1],
      [-4.4, 4.32],
      [-7.0, 4.2],
      [-8.6, 3.5],
    ],
    // Pedalboard outputs -> backline amps
    [
      [-1.08, 2.9],
      [-1.9, 2.5],
      [-3.0, 0.6],
      [-3.75, -1.5],
      [-4.3, -2.8],
    ],
    [
      [1.08, 2.9],
      [1.9, 2.5],
      [3.0, 0.6],
      [3.75, -1.5],
      [4.3, -2.8],
    ],
  ];
  const cableGeometries = cableRuns.map((run) => {
    const curve = new THREE.CatmullRomCurve3(run.map(([x, z]) => new THREE.Vector3(x, cableY, z)));
    return new THREE.TubeGeometry(curve, 28, CABLE_RADIUS, 6, false);
  });
  const cables = kit.surface(mergeGeometries(cableGeometries), rubberMat, 0, 0, 0);
  cables.castShadow = true;
  cables.receiveShadow = true;
  for (const geo of cableGeometries) geo.dispose();

  // --- Floor wedges ----------------------------------------------------------------------------
  for (const wx of WEDGE_XS) {
    kit.instance(WEDGE_MONITOR, cabMat, wx, stageY, WEDGE_Z);
    // Grille lies on the baffle, which rises from (z -0.26, y 0.07) to (z 0.10, y 0.30)
    kit.box(grilleMat, 0.74, 0.36, 0.012, wx, stageY + 0.185 + 0.006, WEDGE_Z - 0.08 - 0.004, [1.003, 0, 0]);
  }

  // --- Crowd barricade ---------------------------------------------------------------------------
  const BARRIER_HALF = 9.45;
  kit.cylinder(barrierMat, 0.04, BARRIER_HALF * 2, 0, 1.08, BARRIER_Z, [0, 0, Math.PI / 2]);
  for (let bx = -BARRIER_HALF; bx <= BARRIER_HALF + 0.01; bx += 2.1) {
    kit.box(barrierMat, 0.07, 1.06, 0.07, bx, 0.53, BARRIER_Z);
    kit.box(barrierMat, 0.07, 0.05, 0.9, bx, 0.025, BARRIER_Z - 0.4);
    kit.tube(barrierMat, 0.02, bx, 0.9, BARRIER_Z, bx, 0.05, BARRIER_Z - 0.8);
  }
  kit.box(barrierMat, BARRIER_HALF * 2, 0.86, 0.02, 0, 0.55, BARRIER_Z);

  // --- Backline amps (shared scanned asset; never disposed here) ----------------------------------
  const ampBox = new THREE.Box3().setFromObject(assets.ampCab);
  const ampSize = ampBox.getSize(new THREE.Vector3());
  const ampScale = 0.85 / Math.max(ampSize.x, ampSize.y, ampSize.z, 0.01);
  const placedAmpBox = new THREE.Box3();
  for (const [ax, az, yaw] of AMP_PLACEMENTS) {
    const amp = assets.ampCab.clone();
    amp.scale.setScalar(ampScale);
    amp.rotation.y = yaw;
    amp.position.set(ax, stageY - placedAmpBox.setFromObject(amp).min.y, az);
    venueRoot.add(amp);
  }

  // --- Lighting truss: ground-supported box grid over the stage -----------------------------------
  const rigW = STAGE_RIG.halfWidth;
  const sideX = new THREE.Vector3(1, 0, 0);
  const sideZ = new THREE.Vector3(0, 0, 1);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const tx of [-rigW, rigW]) {
    for (const tz of [STAGE_RIG.backZ, STAGE_RIG.frontZ]) {
      kit.truss(trussMat, a.set(tx, stageY + 0.04, tz), b.set(tx, trussY + 0.15, tz), sideX);
      kit.box(steelMat, 0.62, 0.04, 0.62, tx, stageY + 0.02, tz);
    }
    kit.truss(trussMat, a.set(tx, trussY, STAGE_RIG.backZ + 0.15), b.set(tx, trussY, STAGE_RIG.frontZ - 0.15), sideX);
  }
  for (const tz of [STAGE_RIG.backZ, STAGE_RIG.midZ, STAGE_RIG.frontZ]) {
    kit.truss(trussMat, a.set(-rigW + 0.15, trussY, tz), b.set(rigW - 0.15, trussY, tz), sideZ);
  }

  // --- Flown line arrays ------------------------------------------------------------------------
  const cluster = new THREE.Matrix4();
  const clusterQuat = new THREE.Quaternion();
  for (const side of [-1, 1]) {
    const hangX = side * (rigW - 0.9);
    const hangY = trussY - 0.15;
    clusterQuat.setFromAxisAngle(Y_AXIS, side * -0.2);
    cluster.compose(a.set(hangX, hangY, STAGE_RIG.frontZ), clusterQuat, b.set(1, 1, 1));
    kit.box(steelMat, 0.9, 0.06, 0.5, 0, -0.26, 0.1, undefined, cluster);
    kit.tube(steelMat, 0.012, hangX, hangY, STAGE_RIG.frontZ, hangX, hangY - 0.26, STAGE_RIG.frontZ);
    // J-curve: every cabinet hinges at its top-rear edge and tilts a little further down than the last
    let y = -0.3;
    let z = 0.1;
    for (let c = 0; c < 5; c++) {
      const tilt = 0.04 + c * 0.075;
      const cy = y - 0.17 * Math.cos(tilt);
      const cz = z - 0.17 * Math.sin(tilt);
      kit.box(cabMat, 1.06, 0.33, 0.56, 0, cy, cz, [tilt, 0, 0], cluster);
      kit.box(grilleMat, 0.98, 0.27, 0.02, 0, cy - 0.285 * Math.sin(tilt), cz + 0.285 * Math.cos(tilt), [tilt, 0, 0], cluster);
      y -= 0.34 * Math.cos(tilt);
      z -= 0.34 * Math.sin(tilt);
    }
  }

  // --- Work-light tripods on the wings (shared scanned asset) -----------------------------------
  const floodBox = new THREE.Box3().setFromObject(assets.stageFloodlight);
  const floodSize = floodBox.getSize(new THREE.Vector3());
  const floodCenter = floodBox.getCenter(new THREE.Vector3());
  const floodScale = 1.35 / Math.max(floodSize.y, 0.01);
  // A tripod is nine small parts in two materials. Both tripods are baked into one mesh per
  // material, so they cost two draw calls instead of eighteen in the picture and in the shadow map.
  const floodRig = new THREE.Group();
  for (const [fx, fz, yaw] of FLOODLIGHT_PLACEMENTS) {
    const pivot = new THREE.Group();
    const flood = assets.stageFloodlight.clone();
    flood.position.set(-floodCenter.x, -floodBox.min.y, -floodCenter.z);
    pivot.add(flood);
    pivot.scale.setScalar(floodScale);
    pivot.position.set(fx, stageY, fz);
    pivot.rotation.y = yaw;
    floodRig.add(pivot);
  }
  const mergedFloods = new THREE.Group();
  mergeStaticMeshesByMaterial(floodRig, mergedFloods);
  for (const mesh of [...mergedFloods.children] as THREE.Mesh[]) kit.adopt(mesh, mesh.geometry);

  // --- Pedalboard in front of the lead guitarist ---------------------------------------------------
  const BOARD_Z = 2.92;
  const BOARD_TILT = 0.08;
  const BOARD_THICKNESS = 0.03;
  const boardGroup = new THREE.Group();
  // Pivot on the player-side edge so the board rests on the deck and rises toward the crowd
  boardGroup.position.set(0, stageY, BOARD_Z - 0.22);
  boardGroup.rotation.x = -BOARD_TILT;
  boardGroup.updateMatrix();
  venueRoot.add(boardGroup);
  const board = boardGroup.matrix;
  kit.box(steelMat, 2.1, BOARD_THICKNESS, 0.44, 0, BOARD_THICKNESS / 2, 0.22, undefined, board);
  kit.box(rubberMat, 2.0, 0.05, 0.03, 0, -0.012, 0.425, undefined, board);

  const pedalLayout: ReadonlyArray<{ key: PresetKey; x: number }> = [
    { key: 'clean', x: -0.78 },
    { key: 'acoustic', x: -0.39 },
    { key: 'crunch', x: 0 },
    { key: 'metal', x: 0.39 },
    { key: 'lead', x: 0.78 },
  ];
  const pedalPads: ArenaPedalPad[] = [];
  const ledGeometry = new THREE.SphereGeometry(STOMPBOX_LAYOUT.ledRadius, 8, 6);
  const pedalTint = new THREE.Color();
  const PEDAL_Z = 0.22;
  const pedalTop = BOARD_THICKNESS + STOMPBOX_LAYOUT.height;
  for (const item of pedalLayout) {
    const presetColor = new THREE.Color(AMP_PRESETS[item.key].color);
    pedalTint.copy(presetColor).multiplyScalar(PEDAL_ENAMEL_GAIN);
    kit.instance(STOMPBOX, pedalMat, item.x, BOARD_THICKNESS, PEDAL_Z, 0, 1, pedalTint.getHex(), board);
    // Footswitch on the player side; the knobs on the far side are part of the enclosure's mesh
    kit.cylinder(chromeMat, STOMPBOX_LAYOUT.footswitchRadius, 0.02, item.x, pedalTop + 0.01, PEDAL_Z + STOMPBOX_LAYOUT.footswitchZ, undefined, board);
    // Patch lead hopping to the next pedal
    if (item.x < 0.7) kit.box(rubberMat, 0.19, 0.012, 0.012, item.x + 0.195, BOARD_THICKNESS + 0.012, 0.3, undefined, board);

    const led = new THREE.Mesh(
      ledGeometry,
      kit.material(new THREE.MeshStandardMaterial({ color: presetColor, emissive: presetColor, emissiveIntensity: 1.8 }))
    );
    led.position.set(item.x, pedalTop + 0.004, PEDAL_Z + STOMPBOX_LAYOUT.ledZ);
    boardGroup.add(led);
    pedalPads.push({ preset: item.key, x: item.x, z: BOARD_Z, led });
  }

  // --- Contact shadows: every prop darkens the floor it stands on -------------------------------
  // (floor colour x (1 - patch): the planks stay visible in the shade, as under a real cabinet)
  const contactMat = kit.material(
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const contactY = stageY + 0.004;
  for (const [ax, az, yaw] of AMP_PLACEMENTS) kit.decal(contactMat, ax, contactY, az, 1.25, 0.78, yaw, 0.72);
  for (const wx of WEDGE_XS) kit.decal(contactMat, wx, contactY, WEDGE_Z, 1.15, 0.82, 0, 0.7);
  kit.decal(contactMat, 0, contactY, STAGE_MARKS.drumRiserZ, DRUM_RISER.width + 0.8, DRUM_RISER.depth + 0.8, 0, 0.68);
  kit.decal(contactMat, DRUM_RUG.x, stageY + DRUM_RISER.height + 0.009, STAGE_MARKS.drumRiserZ + DRUM_RUG.z, 2.3, 1.7, 0, 0.5);
  kit.decal(contactMat, 0, contactY, BOARD_Z, 2.5, 0.85, 0, 0.62);
  kit.decal(contactMat, STAGE_MARKS.micStand.x, contactY, STAGE_MARKS.micStand.z, 0.55, 0.55, 0, 0.3);
  kit.decal(contactMat, STAGE_MARKS.bassist.x, contactY, STAGE_MARKS.bassist.z, 0.95, 0.75, 0, 0.42);
  for (const tx of [-rigW, rigW]) {
    for (const tz of [STAGE_RIG.backZ, STAGE_RIG.frontZ]) kit.decal(contactMat, tx, contactY, tz, 0.95, 0.95, 0, 0.5);
  }
  for (const [fx, fz] of FLOODLIGHT_PLACEMENTS) kit.decal(contactMat, fx, contactY, fz, 0.9, 0.9, 0, 0.3);

  kit.flush();

  return {
    pedalPads,
    backgroundHex: isFestival ? 0x070a14 : isClub ? 0x1a100b : 0x11131e,
    fogDensity: isFestival ? 0.0075 : isClub ? 0.03 : 0.024,
    environmentIntensity: isFestival ? 0.34 : isClub ? 0.3 : 0.28,
    film: VENUE_FILM[venueId],
    update(elapsed: number, beatPulse: number, hype: number): void {
      farCrowdUniforms.uCrowdTime.value = elapsed;
      farCrowdUniforms.uCrowdBounce.value = 0.01 + hype * 0.05 + beatPulse * 0.03;
      if (ledWallUniforms) {
        ledWallUniforms.uTime.value = elapsed;
        ledWallUniforms.uBeat.value = beatPulse;
      }
    },
    dispose(): void {
      kit.dispose();
      ledGeometry.dispose();
    },
  };
}
