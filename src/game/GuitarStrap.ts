import * as THREE from 'three';
import type { GuitarGeometrySpec } from './AssetLoader';
import { getLeatherStrapTextures } from './StageTextures';

// ---------------------------------------------------------------------------------------------
// Torso measurement
//
// Two views of the same body are measured once per character (cached, so it runs once during
// loading): a coarse front height field used to keep a guitar clear of the chest, and a sampled
// point cloud of the clothed torso surface that the strap wraps around every frame.
// ---------------------------------------------------------------------------------------------

const GRID = 20;
const TORSO_X_MIN = -0.23;
const TORSO_X_MAX = 0.23;
const TORSO_Y_MIN = -0.42;
const TORSO_Y_MAX = 0.26;
const EMPTY_FRONT = -999;

/** Meshes that never carry a strap: the strap passes under hair and ignores accessories. */
const NON_TORSO_MESH = /hair|ponytail|teeth|tongue|eye|shoe|boot|custom/i;
/** Bones whose skin counts as torso; arm, leg and head skin is left out of the cloud. */
const TORSO_BONES = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder']);
/** AssetLoader pushes suit materials flagged `__suitLoftApplied` out along the normal by this much in their shader. */
const SUIT_LOFT = 0.014;

/** Triangles are sampled at this spacing, then thinned to one sample per cell of SAMPLE_CELL. */
const SAMPLE_SPACING = 0.008;
const SAMPLE_CELL = 0.011;
/** Size of the bins used to keep only the outermost clothing layer. */
const LAYER_BIN = 0.012;
const LAYER_TOLERANCE = 0.003;
const LAYER_ANGLE_BINS = 80;
const LAYER_EXTENT = 0.6;
/** Where the strap crosses the shoulder, as a fraction of the way from the neck to the arm joint. */
const SHOULDER_CROSSING = 0.6;

/**
 * Samples of the clothed torso surface that can be re-posed cheaply: `vertex*` arrays hold the skinned
 * vertices the samples depend on, and every sample is a barycentric mix of three of them, exactly as
 * the rasteriser draws the triangle.
 */
export interface TorsoCloud {
  vertexCount: number;
  /** Bind-space positions, 3 per vertex. */
  vertexBind: Float32Array;
  /** Skin slots (4 per vertex) into `slotBones` / `slotInverses`. */
  vertexSlots: Uint16Array;
  vertexWeights: Float32Array;
  slotBones: string[];
  /** Inverse bind matrices, 16 per slot. */
  slotInverses: Float32Array;
  sampleCount: number;
  /** Vertex indices, 3 per sample. */
  sampleVertices: Uint16Array;
  /** Barycentric weights of the first two vertices, 2 per sample. */
  sampleWeights: Float32Array;
  /** Sample on top of the left shoulder, between neck and deltoid, that the strap is hung over. */
  shoulderSample: number;
}

export interface TorsoSurfaceMap {
  /** Front surface height (z) over a GRID x GRID lattice of (x, y) relative to Spine2, in model space. */
  frontZ: Float32Array;
  /** Model-space orientation of Spine2 in the pose the map was measured in. */
  restSp2Quat: THREE.Quaternion;
  cloud: TorsoCloud | null;
}

const torsoMapByKey = new Map<string, TorsoSurfaceMap>();
const torsoMapByObject = new WeakMap<THREE.Object3D, TorsoSurfaceMap>();

/** Front surface z at (rx, ry) relative to Spine2, or a value below -900 where the map is empty. */
export function sampleFrontZ(map: TorsoSurfaceMap, rx: number, ry: number): number {
  const u = (rx - TORSO_X_MIN) / (TORSO_X_MAX - TORSO_X_MIN);
  const v = (ry - TORSO_Y_MIN) / (TORSO_Y_MAX - TORSO_Y_MIN);
  if (u < 0 || u > 1 || v < 0 || v > 1) return EMPTY_FRONT;

  const gx = u * (GRID - 1);
  const gy = v * (GRID - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(GRID - 1, x0 + 1);
  const y1 = Math.min(GRID - 1, y0 + 1);
  const tx = gx - x0;
  const ty = gy - y0;

  // Bilinear over the cells that hold data, so the rim of the body does not drag the result down.
  let sum = 0;
  let weightSum = 0;
  for (let corner = 0; corner < 4; corner++) {
    const value = map.frontZ[(corner < 2 ? y0 : y1) * GRID + (corner % 2 === 0 ? x0 : x1)];
    if (value <= -900) continue;
    const weight = (corner % 2 === 0 ? 1 - tx : tx) * (corner < 2 ? 1 - ty : ty) + 0.05;
    sum += value * weight;
    weightSum += weight;
  }
  return weightSum > 0 ? sum / weightSum : EMPTY_FRONT;
}

interface MeshScan {
  mesh: THREE.SkinnedMesh;
  /** Vertex positions in model space in the measured pose, 3 per vertex. */
  positions: Float32Array;
  /** Share of each vertex's skin weight that belongs to torso bones. */
  torsoWeight: Float32Array;
  loft: number;
}

/**
 * Linear-blend skins every vertex of `mesh` into model space. Equivalent to
 * SkinnedMesh.getVertexPosition for the 'attached' bind mode all character rigs use, without its
 * per-vertex object churn.
 */
function scanSkinnedMesh(mesh: THREE.SkinnedMesh, invRoot: THREE.Matrix4): MeshScan {
  const { skeleton, geometry } = mesh;
  const position = geometry.attributes.position;
  const skinIndex = geometry.attributes.skinIndex;
  const skinWeight = geometry.attributes.skinWeight;
  const boneCount = skeleton.bones.length;

  const boneMatrices = new Float32Array(boneCount * 16);
  const isTorsoBone = new Uint8Array(boneCount);
  const matrix = new THREE.Matrix4();
  for (let b = 0; b < boneCount; b++) {
    matrix
      .multiplyMatrices(skeleton.bones[b].matrixWorld, skeleton.boneInverses[b])
      .premultiply(invRoot)
      .multiply(mesh.bindMatrix)
      .toArray(boneMatrices, b * 16);
    isTorsoBone[b] = TORSO_BONES.has(skeleton.bones[b].name) ? 1 : 0;
  }

  const positions = new Float32Array(position.count * 3);
  const torsoWeight = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    let px = 0;
    let py = 0;
    let pz = 0;
    let torso = 0;
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w === 0) continue;
      const bone = skinIndex.getComponent(i, k);
      const m = bone * 16;
      px += w * (boneMatrices[m] * x + boneMatrices[m + 4] * y + boneMatrices[m + 8] * z + boneMatrices[m + 12]);
      py += w * (boneMatrices[m + 1] * x + boneMatrices[m + 5] * y + boneMatrices[m + 9] * z + boneMatrices[m + 13]);
      pz += w * (boneMatrices[m + 2] * x + boneMatrices[m + 6] * y + boneMatrices[m + 10] * z + boneMatrices[m + 14]);
      if (isTorsoBone[bone]) torso += w;
    }
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    torsoWeight[i] = torso;
  }

  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return { mesh, positions, torsoWeight, loft: material?.userData.__suitLoftApplied ? SUIT_LOFT : 0 };
}

/** Raises the front height field with one surface point (a 3x3 splat, so triangle interiors leave no holes). */
function splatFront(frontZ: Float32Array, rx: number, ry: number, rz: number): void {
  const ix = Math.round(((rx - TORSO_X_MIN) / (TORSO_X_MAX - TORSO_X_MIN)) * (GRID - 1));
  const iy = Math.round(((ry - TORSO_Y_MIN) / (TORSO_Y_MAX - TORSO_Y_MIN)) * (GRID - 1));
  if (ix < 0 || ix >= GRID || iy < 0 || iy >= GRID) return;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = iy + dy;
    if (ny < 0 || ny >= GRID) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = ix + dx;
      if (nx < 0 || nx >= GRID) continue;
      const z = dx === 0 && dy === 0 ? rz : rz - 0.0025;
      const cell = ny * GRID + nx;
      if (z > frontZ[cell]) frontZ[cell] = z;
    }
  }
}

/** Monotonic stand-in for atan2 in [0, 4): cheap enough to bin thousands of points per frame. */
function diamondAngle(dx: number, dy: number): number {
  const sum = Math.abs(dx) + Math.abs(dy);
  if (sum === 0) return 0;
  const t = dy / sum;
  if (dx < 0) return 2 - t;
  return dy >= 0 ? t : 4 + t;
}

/**
 * Samples the torso triangles of the scanned meshes about every SAMPLE_SPACING, keeps the outermost
 * clothing layer and packs the result with just the vertices it needs.
 */
function buildTorsoCloud(scans: MeshScan[], spine: THREE.Vector3, shoulderX: number): TorsoCloud | null {
  // Candidate samples: scan index, three vertex indices, two barycentric weights, position relative to the spine.
  const owner: number[] = [];
  const corners: number[] = [];
  const bary: number[] = [];
  const rel: number[] = [];
  const seen = new Set<number>();

  scans.forEach((scan, scanIndex) => {
    const { positions, torsoWeight } = scan;
    const index = scan.mesh.geometry.index;
    const triangleCount = (index ? index.count : positions.length / 3) / 3;
    for (let t = 0; t < triangleCount; t++) {
      const a = index ? index.getX(t * 3) : t * 3;
      const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      if (torsoWeight[a] + torsoWeight[b] + torsoWeight[c] < 1.5) continue;

      const ax = positions[a * 3] - spine.x;
      const ay = positions[a * 3 + 1] - spine.y;
      const az = positions[a * 3 + 2] - spine.z;
      const bx = positions[b * 3] - spine.x;
      const by = positions[b * 3 + 1] - spine.y;
      const bz = positions[b * 3 + 2] - spine.z;
      const cx = positions[c * 3] - spine.x;
      const cy = positions[c * 3 + 1] - spine.y;
      const cz = positions[c * 3 + 2] - spine.z;
      const longestEdge = Math.sqrt(
        Math.max(
          (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2,
          (cx - bx) ** 2 + (cy - by) ** 2 + (cz - bz) ** 2,
          (ax - cx) ** 2 + (ay - cy) ** 2 + (az - cz) ** 2
        )
      );
      const steps = THREE.MathUtils.clamp(Math.ceil(longestEdge / SAMPLE_SPACING), 1, 24);
      for (let i = 0; i <= steps; i++) {
        for (let j = 0; j <= steps - i; j++) {
          const wa = i / steps;
          const wb = j / steps;
          const wc = 1 - wa - wb;
          const x = wa * ax + wb * bx + wc * cx;
          const y = wa * ay + wb * by + wc * cy;
          const z = wa * az + wb * bz + wc * cz;
          if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) >= LAYER_EXTENT) continue;
          // One sample per cell: neighbouring triangles share their edge samples, and clothing layers
          // closer together than a cell add nothing.
          const cell =
            (Math.round(x / SAMPLE_CELL) + 512) * 1048576 +
            (Math.round(y / SAMPLE_CELL) + 512) * 1024 +
            Math.round(z / SAMPLE_CELL) +
            512;
          if (seen.has(cell)) continue;
          seen.add(cell);
          owner.push(scanIndex);
          corners.push(a, b, c);
          bary.push(wa, wb);
          rel.push(x, y, z);
        }
      }
    }
  });
  const candidateCount = owner.length;
  if (candidateCount === 0) return null;

  // Outermost layer: farthest from the spine axis per (angle, height) bin, or highest per (x, z) bin.
  const rows = Math.ceil((2 * LAYER_EXTENT) / LAYER_BIN);
  const sideMax = new Float32Array(LAYER_ANGLE_BINS * rows);
  const topMax = new Float32Array(rows * rows).fill(-Infinity);
  const binOf = (value: number): number => Math.floor((value + LAYER_EXTENT) / LAYER_BIN);
  const sideBin = (x: number, y: number, z: number): number =>
    binOf(y) * LAYER_ANGLE_BINS + Math.min(LAYER_ANGLE_BINS - 1, Math.floor((diamondAngle(x, z) / 4) * LAYER_ANGLE_BINS));
  for (let s = 0; s < candidateCount; s++) {
    const x = rel[s * 3];
    const y = rel[s * 3 + 1];
    const z = rel[s * 3 + 2];
    const side = sideBin(x, y, z);
    sideMax[side] = Math.max(sideMax[side], Math.hypot(x, z));
    const top = binOf(z) * rows + binOf(x);
    topMax[top] = Math.max(topMax[top], y);
  }

  const vertexBind: number[] = [];
  const vertexSlots: number[] = [];
  const vertexWeights: number[] = [];
  const slotBones: string[] = [];
  const slotInverses: number[] = [];
  const sampleVertices: number[] = [];
  const sampleWeights: number[] = [];
  const vertexIds = scans.map((scan) => new Int32Array(scan.torsoWeight.length).fill(-1));
  const slotIds = scans.map((scan) => new Int32Array(scan.mesh.skeleton.bones.length).fill(-1));
  const bindPosition = new THREE.Vector3();
  const bindNormal = new THREE.Vector3();

  const slotFor = (scanIndex: number, bone: number): number => {
    const ids = slotIds[scanIndex];
    if (ids[bone] >= 0) return ids[bone];
    const skeleton = scans[scanIndex].mesh.skeleton;
    const name = skeleton.bones[bone].name;
    const inverse = skeleton.boneInverses[bone].elements;
    // Meshes of one character usually share a skeleton layout; reuse the slot when they do.
    for (let slot = 0; slot < slotBones.length; slot++) {
      if (slotBones[slot] !== name) continue;
      let same = true;
      for (let e = 0; e < 16 && same; e++) same = Math.abs(slotInverses[slot * 16 + e] - inverse[e]) < 1e-6;
      if (same) return (ids[bone] = slot);
    }
    slotBones.push(name);
    slotInverses.push(...inverse);
    return (ids[bone] = slotBones.length - 1);
  };

  const vertexFor = (scanIndex: number, vertex: number): number => {
    const ids = vertexIds[scanIndex];
    if (ids[vertex] >= 0) return ids[vertex];
    const { mesh, loft } = scans[scanIndex];
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    bindPosition.fromBufferAttribute(position, vertex);
    if (loft > 0 && normal) bindPosition.addScaledVector(bindNormal.fromBufferAttribute(normal, vertex), loft);
    bindPosition.applyMatrix4(mesh.bindMatrix);
    vertexBind.push(bindPosition.x, bindPosition.y, bindPosition.z);
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(vertex, k);
      vertexSlots.push(weight === 0 ? 0 : slotFor(scanIndex, skinIndex.getComponent(vertex, k)));
      vertexWeights.push(weight);
    }
    return (ids[vertex] = vertexBind.length / 3 - 1);
  };

  let shoulderSample = -1;
  let shoulderTop = -Infinity;
  for (let s = 0; s < candidateCount; s++) {
    const x = rel[s * 3];
    const y = rel[s * 3 + 1];
    const z = rel[s * 3 + 2];
    const outerSide = Math.hypot(x, z) >= sideMax[sideBin(x, y, z)] - LAYER_TOLERANCE;
    const outerTop = y >= topMax[binOf(z) * rows + binOf(x)] - LAYER_TOLERANCE;
    if (!outerSide && !outerTop) continue;
    for (let k = 0; k < 3; k++) sampleVertices.push(vertexFor(owner[s], corners[s * 3 + k]));
    sampleWeights.push(bary[s * 2], bary[s * 2 + 1]);
    if (Math.abs(x - shoulderX) < 0.006 && y > shoulderTop) {
      shoulderTop = y;
      shoulderSample = sampleWeights.length / 2 - 1;
    }
  }
  if (shoulderSample < 0 || vertexBind.length / 3 > 65535) return null;

  return {
    vertexCount: vertexBind.length / 3,
    vertexBind: new Float32Array(vertexBind),
    vertexSlots: new Uint16Array(vertexSlots),
    vertexWeights: new Float32Array(vertexWeights),
    slotBones,
    slotInverses: new Float32Array(slotInverses),
    sampleCount: sampleWeights.length / 2,
    sampleVertices: new Uint16Array(sampleVertices),
    sampleWeights: new Float32Array(sampleWeights),
    shoulderSample,
  };
}

/**
 * Measures the torso of `model` in its current pose, which must be the pose its guitar-hold and strap
 * rigs are built in (the bind pose of a fresh clone). The result is cached per `cacheKey` (remembered
 * on the model, so clones of a template reuse its map) and otherwise per object.
 */
export function buildTorsoSurfaceMap(model: THREE.Object3D, cacheKey?: string): TorsoSurfaceMap {
  const key = cacheKey ?? (typeof model.userData.__torsoKey === 'string' ? model.userData.__torsoKey : undefined);
  if (key) {
    model.userData.__torsoKey = key;
    const hit = torsoMapByKey.get(key);
    if (hit) return hit;
  }
  const weakHit = torsoMapByObject.get(model);
  if (weakHit) return weakHit;

  const map: TorsoSurfaceMap = {
    frontZ: new Float32Array(GRID * GRID).fill(EMPTY_FRONT),
    restSp2Quat: new THREE.Quaternion(),
    cloud: null,
  };
  if (key) torsoMapByKey.set(key, map);
  torsoMapByObject.set(model, map);

  const spineBone = model.getObjectByName('Spine2');
  const armBone = model.getObjectByName('LeftArm');
  const neckBone = model.getObjectByName('Neck') ?? model.getObjectByName('Head');
  if (!spineBone || !armBone || !neckBone) return map;

  model.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const spine = spineBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(invRoot);
  const arm = armBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(invRoot);
  const neck = neckBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(invRoot);
  map.restSp2Quat
    .copy(model.getWorldQuaternion(new THREE.Quaternion()).invert())
    .multiply(spineBone.getWorldQuaternion(new THREE.Quaternion()))
    .normalize();

  const neckY = neck.y - spine.y;
  const armLimitX = Math.max(0.185, Math.abs(arm.x - spine.x) + 0.025);
  const scans: MeshScan[] = [];
  model.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.geometry.attributes.skinIndex) return;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (NON_TORSO_MESH.test(`${mesh.name} ${material?.name ?? ''}`)) return;

    const scan = scanSkinnedMesh(mesh, invRoot);
    scans.push(scan);
    const { positions } = scan;
    for (let i = 0; i < positions.length; i += 3) {
      const rx = positions[i] - spine.x;
      const ry = positions[i + 1] - spine.y;
      // Leave out outstretched arms, the neck column and the head.
      if (Math.abs(rx) > armLimitX || (ry < 0.06 && Math.abs(rx) > 0.195)) continue;
      if (ry > neckY + 0.065 || (Math.abs(rx) < 0.072 && ry > neckY - 0.015)) continue;
      splatFront(map.frontZ, rx, ry, positions[i + 2] - spine.z);
    }
  });

  map.cloud = buildTorsoCloud(scans, spine, THREE.MathUtils.lerp(neck.x, arm.x, SHOULDER_CROSSING) - spine.x);
  return map;
}

// ---------------------------------------------------------------------------------------------
// Strap
// ---------------------------------------------------------------------------------------------

const HALF_WIDTH = 0.0275;
const THICKNESS = 0.003;
/** Gap kept between the underside of the strap and the clothing it lies on. */
const CLEARANCE = 0.0025;
/** Cloud points this far beyond the strap's edge still hold it up. */
const SLAB_MARGIN = 0.0015;
/** The two halves of the width that are balanced against each other share a strip along the middle. */
const HALF_OVERLAP = 0.004;
const MAX_TILT = 1.2;
/** Fits run on a guitar or character change so the tilt has settled before the strap is first shown. */
const SETTLE_PASSES = 8;

const FRONT_STATIONS = 26;
const BACK_STATIONS = 48;
/** Front run, back run (sharing the shoulder station) and one tip station past each button. */
const STATIONS = FRONT_STATIONS + BACK_STATIONS + 1;
const VERTS_PER_STATION = 8;

const ANGLE_BINS = 160;
const MAX_CHAIN = ANGLE_BINS + 2;
/** Cloud points further behind the shoulder crossing than this cannot matter to the front run. */
const FRONT_REAR_LIMIT = -0.06;

const TAB_HALF_WIDTH = 0.012;
const TAB_TIP = 0.013;
/** Length over which the strap narrows into its end tab and turns flat onto the button. */
const TAB_LENGTH = 0.09;
/** How far above the measured button tip the strap end sits. */
const BUTTON_SEAT = 0.0005;
/** Length of strap covered by one repeat of the leather texture. */
const TEXTURE_LENGTH = 4 * HALF_WIDTH;
const UNDERSIDE_SHADE = 0.5;

/** Hull chains kept per run: the body under the outer half, the whole width, and the neck-side half. */
const OUTER = 0;
const WHOLE = 1;
const INNER = 2;

/** One of the two flat runs of the strap: button -> over the body -> shoulder crossing. */
interface StrapRun {
  /** In-plane axes (e1 horizontal, e2 up the plane) and the plane normal, pointing toward the neck. */
  e1: THREE.Vector3;
  e2: THREE.Vector3;
  normal: THREE.Vector3;
  /** Hull chains (u, v) in plane coordinates about the shoulder point, each starting at the button. */
  chainU: Float32Array[];
  chainV: Float32Array[];
  chainLength: Int32Array;
  /**
   * Sideways tilt of the band per direction around the spine, as radial height per unit of distance
   * across the strap. Carried from frame to frame and relaxed until both halves of the width rest on
   * the body equally.
   */
  tilt: Float32Array;
}

function createRun(): StrapRun {
  return {
    e1: new THREE.Vector3(),
    e2: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    chainU: [new Float32Array(MAX_CHAIN), new Float32Array(MAX_CHAIN), new Float32Array(MAX_CHAIN)],
    chainV: [new Float32Array(MAX_CHAIN), new Float32Array(MAX_CHAIN), new Float32Array(MAX_CHAIN)],
    chainLength: new Int32Array(3),
    tilt: new Float32Array(ANGLE_BINS),
  };
}

function angleBin(du: number, dv: number): number {
  return Math.min(ANGLE_BINS - 1, Math.floor(diamondAngle(du, dv) * (ANGLE_BINS / 4)));
}

function createButtonGeometry(): THREE.BufferGeometry {
  // A flanged strap button, axis along +Y, base at the origin.
  const profile = [
    new THREE.Vector2(0.004, 0),
    new THREE.Vector2(0.0045, 0.003),
    new THREE.Vector2(0.0085, 0.0045),
    new THREE.Vector2(0.0085, 0.0055),
    new THREE.Vector2(0.008, 0.0065),
    new THREE.Vector2(0, 0.0065),
  ];
  return new THREE.LatheGeometry(profile, 14);
}

/**
 * Leather guitar strap that is re-fitted to the animated body every frame.
 *
 * The strap is modelled as a taut band made of two planar runs hinged on a fore-aft line through a
 * point on top of the left shoulder: one plane holds the upper strap button, the other the tail
 * button. In each plane the band follows the convex hull of the body's cross-section (plus the
 * button and, on the tail side, the back of the guitar), which is what a tensioned strap does: straight where it spans free, wrapped where it
 * touches. Across its width the band is flat and tilts until it rests on the body evenly.
 */
export class DynamicGuitarStrap {
  public readonly group = new THREE.Group();

  private readonly positions: THREE.BufferAttribute;
  private readonly normals: THREE.BufferAttribute;
  private readonly uvs: THREE.BufferAttribute;
  private readonly band: THREE.Mesh;
  private readonly buttons: [THREE.Mesh, THREE.Mesh];

  private model: THREE.Object3D | null = null;
  private spec: GuitarGeometrySpec | null = null;
  private cloud: TorsoCloud | null = null;
  private readonly restInverse = new THREE.Quaternion();
  private spine: THREE.Object3D | undefined;
  private slotBones: THREE.Object3D[] = [];
  private slotMatrices = new Float32Array(0);
  private vertexPositions = new Float32Array(0);
  private samplePositions = new Float32Array(0);
  /** Back of the guitar body in character-root space. */
  private guitarPositions = new Float32Array(0);

  private readonly frontRun = createRun();
  private readonly backRun = createRun();
  /** Outermost body point per direction around the spine, for each of the three chains. */
  private readonly binRadius = new Float32Array(3 * ANGLE_BINS);
  private readonly binU = new Float32Array(3 * ANGLE_BINS);
  private readonly binV = new Float32Array(3 * ANGLE_BINS);
  /** Per station of the run being fitted: its direction bin and updated tilt. */
  private readonly runBin = new Int32Array(Math.max(FRONT_STATIONS, BACK_STATIONS));
  private readonly runTilt = new Float32Array(Math.max(FRONT_STATIONS, BACK_STATIONS));
  /** Per station: position of the underside centre, width direction, surface normal (3 each). */
  private readonly stationPos = new Float32Array(STATIONS * 3);
  private readonly stationSide = new Float32Array(STATIONS * 3);
  private readonly stationNormal = new Float32Array(STATIONS * 3);
  private readonly stationTilt = new Float32Array(STATIONS);
  private readonly stationHalfWidth = new Float32Array(STATIONS);
  private readonly tabSign = new Int8Array([1, 1]);

  private readonly rootInverse = new THREE.Matrix4();
  private readonly guitarToRoot = new THREE.Matrix4();
  private readonly matrix = new THREE.Matrix4();
  private readonly rootRotation = new THREE.Quaternion();
  private readonly spineDelta = new THREE.Quaternion();
  private readonly spineCentre = new THREE.Vector3();
  private readonly torsoForward = new THREE.Vector3();
  private readonly torsoUp = new THREE.Vector3();
  private readonly torsoLeft = new THREE.Vector3();
  private readonly shoulder = new THREE.Vector3();
  private readonly upperPin = new THREE.Vector3();
  private readonly tailPin = new THREE.Vector3();
  private readonly upperAxis = new THREE.Vector3();
  private readonly tailAxis = new THREE.Vector3();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();

  constructor() {
    const maps = getLeatherStrapTextures();
    const leather = new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: maps.roughnessMap,
      roughness: 1,
      metalness: 0,
      vertexColors: true,
    });

    const vertexCount = STATIONS * VERTS_PER_STATION;
    this.positions = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normals = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.uvs = new THREE.BufferAttribute(new Float32Array(vertexCount * 2), 2).setUsage(THREE.DynamicDrawUsage);

    // Per station: top left/right, underside left/right, left edge top/bottom, right edge top/bottom.
    const colors = new Float32Array(vertexCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < STATIONS; i++) {
      const base = i * VERTS_PER_STATION;
      for (let k = 0; k < VERTS_PER_STATION; k++) {
        colors.fill(k < 2 ? 1 : UNDERSIDE_SHADE, (base + k) * 3, (base + k) * 3 + 3);
      }
      if (i === STATIONS - 1) break;
      const next = base + VERTS_PER_STATION;
      indices.push(base, next, base + 1, base + 1, next, next + 1);
      indices.push(base + 2, base + 3, next + 2, base + 3, next + 3, next + 2);
      indices.push(base + 4, base + 5, next + 4, base + 5, next + 5, next + 4);
      indices.push(base + 6, next + 6, base + 7, base + 7, next + 6, next + 7);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', this.normals);
    geometry.setAttribute('uv', this.uvs);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(indices);

    this.band = new THREE.Mesh(geometry, leather);
    this.band.castShadow = true;
    this.band.receiveShadow = true;
    // The vertices move every frame; a stale bounding sphere must not cull the strap.
    this.band.frustumCulled = false;
    this.band.visible = false;

    const buttonGeometry = createButtonGeometry();
    const buttonMaterial = new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 1, roughness: 0.22 });
    this.buttons = [new THREE.Mesh(buttonGeometry, buttonMaterial), new THREE.Mesh(buttonGeometry, buttonMaterial)];
    for (const button of this.buttons) button.visible = false;
    this.group.add(this.band, ...this.buttons);
  }

  /**
   * Re-fits the strap. `characterRoot` is the parent of `group` (the strap is built in its space),
   * `model` the skinned character and `guitarMount` the node whose local space is normalised guitar
   * space. World matrices of the skeleton and the mount must be current.
   */
  public update(
    characterRoot: THREE.Object3D,
    model: THREE.Object3D,
    guitarMount: THREE.Object3D,
    spec: GuitarGeometrySpec
  ): void {
    let passes = 1;
    if (model !== this.model || spec !== this.spec) {
      if (model !== this.model) this.bindModel(model);
      if (spec !== this.spec) this.guitarPositions = new Float32Array(spec.bodyBackPoints.length);
      this.spec = spec;
      this.frontRun.tilt.fill(0);
      this.backRun.tilt.fill(0);
      passes = SETTLE_PASSES;
    }

    let fitted = false;
    if (this.cloud && this.spine) {
      this.measure(characterRoot, guitarMount, spec, this.cloud, this.spine);
      fitted = true;
      for (let pass = 0; pass < passes && fitted; pass++) fitted = this.fit(this.cloud);
    }
    if (fitted) this.writeGeometry();
    this.band.visible = fitted;
    for (const button of this.buttons) button.visible = fitted;
  }

  private bindModel(model: THREE.Object3D): void {
    this.model = model;
    this.cloud = null;
    this.spine = model.getObjectByName('Spine2');
    const torso = buildTorsoSurfaceMap(model);
    const cloud = torso.cloud;
    if (!cloud) return;
    const bones = cloud.slotBones.map((name) => model.getObjectByName(name));
    if (bones.some((bone) => !bone)) return;
    this.cloud = cloud;
    this.slotBones = bones as THREE.Object3D[];
    this.restInverse.copy(torso.restSp2Quat).invert();
    this.slotMatrices = new Float32Array(cloud.slotBones.length * 12);
    this.vertexPositions = new Float32Array(cloud.vertexCount * 3);
    this.samplePositions = new Float32Array(cloud.sampleCount * 3);
  }

  /** Brings everything the fit depends on into character-root space: body cloud, torso axes, buttons. */
  private measure(
    characterRoot: THREE.Object3D,
    guitarMount: THREE.Object3D,
    spec: GuitarGeometrySpec,
    cloud: TorsoCloud,
    spine: THREE.Object3D
  ): void {
    this.rootInverse.copy(characterRoot.matrixWorld).invert();
    this.poseCloud(cloud);
    this.shoulder.fromArray(this.samplePositions, cloud.shoulderSample * 3);

    // Torso axes: the model's axes carried along by the upper spine.
    characterRoot.getWorldQuaternion(this.rootRotation);
    spine.getWorldQuaternion(this.spineDelta).premultiply(this.rootRotation.invert()).multiply(this.restInverse);
    spine.getWorldPosition(this.spineCentre).applyMatrix4(this.rootInverse);
    this.torsoLeft.set(1, 0, 0).applyQuaternion(this.spineDelta);
    this.torsoUp.set(0, 1, 0).applyQuaternion(this.spineDelta);
    this.torsoForward.set(0, 0, 1).applyQuaternion(this.spineDelta);

    this.guitarToRoot.multiplyMatrices(this.rootInverse, guitarMount.matrixWorld);
    this.upperAxis.copy(spec.upperStrapPinNormal).transformDirection(this.guitarToRoot);
    this.tailAxis.copy(spec.tailStrapPinNormal).transformDirection(this.guitarToRoot);
    this.upperPin.copy(spec.upperStrapPin).applyMatrix4(this.guitarToRoot).addScaledVector(this.upperAxis, BUTTON_SEAT);
    this.tailPin.copy(spec.tailStrapPin).applyMatrix4(this.guitarToRoot).addScaledVector(this.tailAxis, BUTTON_SEAT);
    const guitarBack = spec.bodyBackPoints;
    for (let i = 0; i < guitarBack.length; i += 3) {
      this.tmpA.fromArray(guitarBack, i).applyMatrix4(this.guitarToRoot).toArray(this.guitarPositions, i);
    }
    this.placeButton(this.buttons[0], this.upperPin, this.upperAxis);
    this.placeButton(this.buttons[1], this.tailPin, this.tailAxis);
  }

  /** Skins the cloud into character-root space. */
  private poseCloud(cloud: TorsoCloud): void {
    const slots = this.slotMatrices;
    for (let s = 0; s < this.slotBones.length; s++) {
      this.matrix
        .fromArray(cloud.slotInverses, s * 16)
        .premultiply(this.slotBones[s].matrixWorld)
        .premultiply(this.rootInverse);
      const e = this.matrix.elements;
      const o = s * 12;
      slots[o] = e[0];
      slots[o + 1] = e[1];
      slots[o + 2] = e[2];
      slots[o + 3] = e[4];
      slots[o + 4] = e[5];
      slots[o + 5] = e[6];
      slots[o + 6] = e[8];
      slots[o + 7] = e[9];
      slots[o + 8] = e[10];
      slots[o + 9] = e[12];
      slots[o + 10] = e[13];
      slots[o + 11] = e[14];
    }

    const { vertexBind, vertexSlots, vertexWeights, sampleVertices, sampleWeights } = cloud;
    const vertices = this.vertexPositions;
    for (let i = 0; i < cloud.vertexCount; i++) {
      const x = vertexBind[i * 3];
      const y = vertexBind[i * 3 + 1];
      const z = vertexBind[i * 3 + 2];
      let px = 0;
      let py = 0;
      let pz = 0;
      for (let k = 0; k < 4; k++) {
        const w = vertexWeights[i * 4 + k];
        if (w === 0) continue;
        const o = vertexSlots[i * 4 + k] * 12;
        px += w * (slots[o] * x + slots[o + 3] * y + slots[o + 6] * z + slots[o + 9]);
        py += w * (slots[o + 1] * x + slots[o + 4] * y + slots[o + 7] * z + slots[o + 10]);
        pz += w * (slots[o + 2] * x + slots[o + 5] * y + slots[o + 8] * z + slots[o + 11]);
      }
      vertices[i * 3] = px;
      vertices[i * 3 + 1] = py;
      vertices[i * 3 + 2] = pz;
    }

    const samples = this.samplePositions;
    for (let s = 0; s < cloud.sampleCount; s++) {
      const a = sampleVertices[s * 3] * 3;
      const b = sampleVertices[s * 3 + 1] * 3;
      const c = sampleVertices[s * 3 + 2] * 3;
      const wa = sampleWeights[s * 2];
      const wb = sampleWeights[s * 2 + 1];
      const wc = 1 - wa - wb;
      samples[s * 3] = wa * vertices[a] + wb * vertices[b] + wc * vertices[c];
      samples[s * 3 + 1] = wa * vertices[a + 1] + wb * vertices[b + 1] + wc * vertices[c + 1];
      samples[s * 3 + 2] = wa * vertices[a + 2] + wb * vertices[b + 2] + wc * vertices[c + 2];
    }
  }

  /** Fits both runs to the measured body and builds the station frames. False when no strap can be fitted. */
  private fit(cloud: TorsoCloud): boolean {
    // Stations run upper button -> shoulder -> tail button, with one tip station beyond each button.
    // Both runs end on the shoulder station; the back run, fitted second, averages itself into it.
    if (!this.fitRun(this.frontRun, this.upperPin, 1, FRONT_REAR_LIMIT, cloud, 1, 1, FRONT_STATIONS)) return false;
    if (!this.fitRun(this.backRun, this.tailPin, -1, -Infinity, cloud, STATIONS - 2, -1, BACK_STATIONS)) return false;
    this.finishStations();
    return true;
  }

  /**
   * Fits one run from `pin` to the shoulder crossing and writes `count` stations starting at
   * `firstStation` and stepping by `stationStep` (the last one written is the shoulder station).
   * `forwardSign` is +1 when the run leaves the shoulder toward the chest, -1 toward the back.
   */
  private fitRun(
    run: StrapRun,
    pin: THREE.Vector3,
    forwardSign: number,
    rearLimit: number,
    cloud: TorsoCloud,
    firstStation: number,
    stationStep: number,
    count: number
  ): boolean {
    // Plane through the shoulder point and the button that contains the torso's fore-aft axis.
    const { e1, e2, normal } = run;
    e1.copy(this.torsoForward).multiplyScalar(forwardSign);
    const toPin = this.tmpA.subVectors(pin, this.shoulder);
    const pinU = toPin.dot(e1);
    e2.copy(toPin).addScaledVector(e1, -pinU).negate();
    const pinDrop = e2.length();
    if (pinDrop < 0.05 || e2.dot(this.torsoUp) <= 0) return false;
    e2.multiplyScalar(1 / pinDrop);
    const pinV = -pinDrop;
    normal.crossVectors(e1, e2);
    if (normal.dot(this.torsoLeft) > 0) normal.negate();

    // The spine is well inside the cross-section: directions are binned around it.
    const toSpine = this.tmpA.subVectors(this.spineCentre, this.shoulder);
    const centreU = toSpine.dot(e1);
    const centreV = toSpine.dot(e2);

    // Outermost body point per direction, among the cloud points under the strap. Each point is first
    // lowered by the band's tilt at its place across the width, so what is compared is how far it
    // would push the band's centre line out.
    this.binRadius.fill(0);
    const found = this.binSamples(this.samplePositions, cloud.sampleCount, run, centreU, centreV, rearLimit);
    if (found < 8) return false;
    if (run === this.backRun) {
      this.binSamples(this.guitarPositions, this.guitarPositions.length / 3, run, centreU, centreV, rearLimit);
    }

    const pinBin = angleBin(pinU - centreU, pinV - centreV);
    for (let chain = 0; chain < 3; chain++) this.wrapChain(run, chain, pinU, pinV, pinBin);
    return this.writeRunStations(run, centreU, centreV, firstStation, stationStep, count);
  }

  /** Adds the points under the strap to the per-direction maxima and returns how many there were. */
  private binSamples(
    samples: Float32Array,
    sampleCount: number,
    run: StrapRun,
    centreU: number,
    centreV: number,
    rearLimit: number
  ): number {
    const { e1, e2, normal, tilt } = run;
    const { binRadius, binU, binV } = this;
    const slab = HALF_WIDTH + SLAB_MARGIN;
    const ox = this.shoulder.x;
    const oy = this.shoulder.y;
    const oz = this.shoulder.z;
    let found = 0;
    for (let s = 0; s < sampleCount; s++) {
      const x = samples[s * 3] - ox;
      const y = samples[s * 3 + 1] - oy;
      const z = samples[s * 3 + 2] - oz;
      const d = x * normal.x + y * normal.y + z * normal.z;
      if (d > slab || d < -slab) continue;
      const u = x * e1.x + y * e1.y + z * e1.z;
      if (u < rearLimit) continue;
      const du = u - centreU;
      const dv = x * e2.x + y * e2.y + z * e2.z - centreV;
      const bin = angleBin(du, dv);
      const distance = Math.sqrt(du * du + dv * dv);
      const radius = distance - tilt[bin] * d;
      if (radius <= 0) continue;
      found++;
      const scale = radius / distance;
      for (let chain = d > HALF_OVERLAP ? WHOLE : OUTER; chain <= (d < -HALF_OVERLAP ? WHOLE : INNER); chain++) {
        const slot = chain * ANGLE_BINS + bin;
        if (radius > binRadius[slot]) {
          binRadius[slot] = radius;
          binU[slot] = centreU + du * scale;
          binV[slot] = centreV + dv * scale;
        }
      }
    }
    return found;
  }

  /**
   * Convex hull chain, counter-clockwise from the button (body on the left), by a Graham scan over
   * the direction-sorted bin winners. The chain is cut just past the shoulder crossing (u = 0).
   */
  private wrapChain(run: StrapRun, chain: number, pinU: number, pinV: number, pinBin: number): void {
    const chainU = run.chainU[chain];
    const chainV = run.chainV[chain];
    chainU[0] = pinU;
    chainV[0] = pinV;
    let length = 1;
    for (let step = 1; step <= ANGLE_BINS; step++) {
      // The last step revisits the button to close the hull and drop any trailing concave points.
      const closing = step === ANGLE_BINS;
      const slot = chain * ANGLE_BINS + ((pinBin + step) % ANGLE_BINS);
      if (!closing && this.binRadius[slot] === 0) continue;
      const u = closing ? pinU : this.binU[slot];
      const v = closing ? pinV : this.binV[slot];
      while (length >= 2) {
        const au = chainU[length - 1] - chainU[length - 2];
        const av = chainV[length - 1] - chainV[length - 2];
        if (au * (v - chainV[length - 2]) - av * (u - chainU[length - 2]) > 0) break;
        length--;
      }
      if (!closing) {
        chainU[length] = u;
        chainV[length] = v;
        length++;
      }
    }

    // Keep the chain up to the first vertex past the crossing line, once it has been in front of it.
    let armed = false;
    for (let i = 0; i < length; i++) {
      if (chainU[i] > 0.02) armed = true;
      else if (armed && chainU[i] < 0) {
        length = i + 1;
        break;
      }
    }
    run.chainLength[chain] = length;
  }

  /** Largest extent of a chain along the 2D direction (nu, nv). */
  private static support(run: StrapRun, chain: number, nu: number, nv: number): number {
    const chainU = run.chainU[chain];
    const chainV = run.chainV[chain];
    let best = -Infinity;
    for (let i = 0; i < run.chainLength[chain]; i++) best = Math.max(best, chainU[i] * nu + chainV[i] * nv);
    return best;
  }

  /**
   * Samples the whole-width chain at even arc-length steps into stations, and relaxes the run's tilt
   * toward the state where the two halves of the width press on the band equally.
   */
  private writeRunStations(
    run: StrapRun,
    centreU: number,
    centreV: number,
    firstStation: number,
    stationStep: number,
    count: number
  ): boolean {
    const chainU = run.chainU[WHOLE];
    const chainV = run.chainV[WHOLE];
    const vertices = run.chainLength[WHOLE];
    if (vertices < 2) return false;

    // The run ends where the chain crosses u = 0 at the shoulder.
    const last = vertices - 1;
    if (chainU[last] < 0 && chainU[last - 1] > chainU[last]) {
      const t = chainU[last - 1] / (chainU[last - 1] - chainU[last]);
      if (t >= 0 && t <= 1) {
        chainV[last] = chainV[last - 1] + (chainV[last] - chainV[last - 1]) * t;
        chainU[last] = 0;
      }
    }
    let total = 0;
    for (let i = 1; i < vertices; i++) total += Math.hypot(chainU[i] - chainU[i - 1], chainV[i] - chainV[i - 1]);
    const freeSpan = Math.hypot(chainU[1] - chainU[0], chainV[1] - chainV[0]);
    if (!(total > 0.05) || !(freeSpan > 0)) return false;

    const { e1, e2, normal, tilt } = run;
    const { runBin, runTilt } = this;
    let firstContact = count - 1;
    let segment = 1;
    let segmentStart = 0;
    let segmentLength = freeSpan;
    for (let k = 0; k < count; k++) {
      const distance = (total * k) / (count - 1);
      while (segment < vertices - 1 && distance > segmentStart + segmentLength) {
        segmentStart += segmentLength;
        segment++;
        segmentLength = Math.hypot(chainU[segment] - chainU[segment - 1], chainV[segment] - chainV[segment - 1]);
      }
      const du = chainU[segment] - chainU[segment - 1];
      const dv = chainV[segment] - chainV[segment - 1];
      const t = segmentLength > 0 ? Math.min(1, (distance - segmentStart) / segmentLength) : 0;
      const u = chainU[segment - 1] + du * t;
      const v = chainV[segment - 1] + dv * t;
      // Outward normal of the chain: to the right of travel, the body being on the left.
      const nu = segmentLength > 0 ? dv / segmentLength : 0;
      const nv = segmentLength > 0 ? -du / segmentLength : 1;

      let bandTilt = 0;
      if (segment > 1) {
        firstContact = Math.min(firstContact, k);
        // Raise the side that carries more: the neck-side half standing prouder means more tilt.
        const bin = angleBin(u - centreU, v - centreV);
        const imbalance = DynamicGuitarStrap.support(run, INNER, nu, nv) - DynamicGuitarStrap.support(run, OUTER, nu, nv);
        runBin[k] = bin;
        runTilt[k] = THREE.MathUtils.clamp(tilt[bin] + imbalance / (2 * HALF_WIDTH), -MAX_TILT, MAX_TILT);
        // The stored tilt is measured radially from the spine; the band's is measured along its own normal.
        const radial = Math.hypot(u - centreU, v - centreV);
        bandTilt = radial > 0 ? runTilt[k] * Math.max(0, ((u - centreU) * nu + (v - centreV) * nv) / radial) : 0;
      }

      const station = firstStation + k * stationStep;
      const o = station * 3;
      // Along the free span the band untwists toward the button and settles onto the body.
      const clearance = CLEARANCE * Math.min(1, distance / freeSpan);
      const outX = e1.x * nu + e2.x * nv;
      const outY = e1.y * nu + e2.y * nv;
      const outZ = e1.z * nu + e2.z * nv;
      const x = this.shoulder.x + e1.x * u + e2.x * v + outX * clearance;
      const y = this.shoulder.y + e1.y * u + e2.y * v + outY * clearance;
      const z = this.shoulder.z + e1.z * u + e2.z * v + outZ * clearance;
      if (k === count - 1 && stationStep < 0) {
        // Shoulder station, already written by the front run: meet in the middle.
        this.stationPos[o] = (this.stationPos[o] + x) / 2;
        this.stationPos[o + 1] = (this.stationPos[o + 1] + y) / 2;
        this.stationPos[o + 2] = (this.stationPos[o + 2] + z) / 2;
        this.stationSide[o] += normal.x;
        this.stationSide[o + 1] += normal.y;
        this.stationSide[o + 2] += normal.z;
        this.stationNormal[o] += outX;
        this.stationNormal[o + 1] += outY;
        this.stationNormal[o + 2] += outZ;
        this.stationTilt[station] = (this.stationTilt[station] + bandTilt) / 2;
      } else {
        this.stationPos[o] = x;
        this.stationPos[o + 1] = y;
        this.stationPos[o + 2] = z;
        this.stationSide[o] = normal.x;
        this.stationSide[o + 1] = normal.y;
        this.stationSide[o + 2] = normal.z;
        this.stationNormal[o] = outX;
        this.stationNormal[o + 1] = outY;
        this.stationNormal[o + 2] = outZ;
        this.stationTilt[station] = bandTilt;
      }
    }

    // Free-span stations take their tilt from where the band first touches the body.
    const contactTilt = this.stationTilt[firstStation + firstContact * stationStep];
    for (let k = 0; k < firstContact; k++) {
      this.stationTilt[firstStation + k * stationStep] = (contactTilt * k) / firstContact;
    }

    // Store the relaxed tilt per direction: interpolated between stations along the body, and held
    // at the nearest contact everywhere the band does not touch.
    for (let k = firstContact; k < count - 1; k++) {
      const span = (runBin[k + 1] - runBin[k] + ANGLE_BINS) % ANGLE_BINS;
      if (span > ANGLE_BINS / 2) continue;
      for (let j = 0; j <= span; j++) {
        tilt[(runBin[k] + j) % ANGLE_BINS] = THREE.MathUtils.lerp(runTilt[k], runTilt[k + 1], span > 0 ? j / span : 0);
      }
    }
    const gap = (runBin[firstContact] - runBin[count - 1] + ANGLE_BINS) % ANGLE_BINS;
    for (let j = 1; j < gap; j++) {
      tilt[(runBin[count - 1] + j) % ANGLE_BINS] = j < gap / 2 ? runTilt[count - 1] : runTilt[firstContact];
    }
    return true;
  }

  /**
   * Turns the raw stations (hull point, plane normal, in-plane outward normal, tilt) into the final
   * band frame: tilted onto the body, twisted flat onto the buttons at both ends, and extended by a
   * short tip past each button.
   */
  private finishStations(): void {
    const pos = this.stationPos;
    const side = this.stationSide;
    const normal = this.stationNormal;
    const first = 1;
    const last = STATIONS - 2;

    // Tilt is measured per hull facet; smooth it along the strap (the button ends stay fixed).
    DynamicGuitarStrap.smooth(this.stationTilt, first, last);
    DynamicGuitarStrap.smooth(this.stationTilt, first, last);

    const a = this.tmpA;
    const b = this.tmpB;
    for (let i = first; i <= last; i++) {
      const o = i * 3;
      a.fromArray(side, o).normalize();
      b.fromArray(normal, o).normalize();
      const tilt = this.stationTilt[i];
      side[o] = a.x + b.x * tilt;
      side[o + 1] = a.y + b.y * tilt;
      side[o + 2] = a.z + b.z * tilt;
    }
    // The two runs meet at the shoulder with slightly different headings: ease the corner.
    for (let i = FRONT_STATIONS - 1; i <= FRONT_STATIONS + 1; i++) {
      for (let axis = 0; axis < 3; axis++) {
        const o = i * 3 + axis;
        side[o] = 0.25 * side[o - 3] + 0.5 * side[o] + 0.25 * side[o + 3];
      }
    }

    this.stationHalfWidth.fill(HALF_WIDTH);
    this.shapeEnd(first, 1, this.upperAxis, 0);
    this.shapeEnd(last, -1, this.tailAxis, 1);

    // Orthonormal frame per station from the path tangent and the width direction.
    const tangent = this.tmpC;
    for (let i = 0; i < STATIONS; i++) {
      const o = i * 3;
      const before = Math.max(0, i - 1) * 3;
      const after = Math.min(STATIONS - 1, i + 1) * 3;
      tangent.set(pos[after] - pos[before], pos[after + 1] - pos[before + 1], pos[after + 2] - pos[before + 2]);
      a.fromArray(side, o);
      b.crossVectors(tangent, a).normalize();
      a.crossVectors(b, tangent).normalize();
      a.toArray(side, o);
      b.toArray(normal, o);
    }
  }

  /** One binomial smoothing pass over values[first + 1 .. last - 1]. */
  private static smooth(values: Float32Array, first: number, last: number): void {
    let previous = values[first];
    for (let i = first + 1; i < last; i++) {
      const current = values[i];
      values[i] = 0.25 * previous + 0.5 * current + 0.25 * values[i + 1];
      previous = current;
    }
  }

  /**
   * Shapes one end of the strap: narrows it into a tab, turns the tab to lie flat on the button (its
   * width perpendicular to the button axis) and adds the tip station beyond the button.
   */
  private shapeEnd(pinStation: number, inward: number, axis: THREE.Vector3, end: number): void {
    const pos = this.stationPos;
    const side = this.stationSide;
    const pin = pinStation * 3;
    const next = (pinStation + inward) * 3;
    const tip = (pinStation - inward) * 3;

    // Direction of travel along the strap (upper button -> tail button) at this end.
    const travel = this.tmpA
      .set(pos[next] - pos[pin], pos[next + 1] - pos[pin + 1], pos[next + 2] - pos[pin + 2])
      .multiplyScalar(inward)
      .normalize();
    const flat = this.tmpB.crossVectors(axis, travel);
    const flatLength = flat.length();
    const bandSide = this.tmpC.fromArray(side, pin).normalize();
    if (flatLength > 0.2) {
      flat.multiplyScalar(1 / flatLength);
      // The tab can sit on the button either way round; only flip when clearly better, so it never flickers.
      if (flat.dot(bandSide) * this.tabSign[end] < -0.35) this.tabSign[end] = -this.tabSign[end];
      flat.multiplyScalar(this.tabSign[end]);
    } else {
      flat.copy(bandSide);
    }

    let distance = 0;
    for (let i = pinStation; distance < TAB_LENGTH && i !== FRONT_STATIONS; i += inward) {
      const o = i * 3;
      if (i !== pinStation) {
        const p = o - inward * 3;
        distance += Math.hypot(pos[o] - pos[p], pos[o + 1] - pos[p + 1], pos[o + 2] - pos[p + 2]);
      }
      const blend = THREE.MathUtils.smoothstep(distance, 0, TAB_LENGTH);
      this.stationHalfWidth[i] = THREE.MathUtils.lerp(TAB_HALF_WIDTH, HALF_WIDTH, blend);
      const length = Math.hypot(side[o], side[o + 1], side[o + 2]) || 1;
      side[o] = THREE.MathUtils.lerp(flat.x, side[o] / length, blend);
      side[o + 1] = THREE.MathUtils.lerp(flat.y, side[o + 1] / length, blend);
      side[o + 2] = THREE.MathUtils.lerp(flat.z, side[o + 2] / length, blend);
    }

    pos[tip] = pos[pin] - travel.x * inward * TAB_TIP;
    pos[tip + 1] = pos[pin + 1] - travel.y * inward * TAB_TIP;
    pos[tip + 2] = pos[pin + 2] - travel.z * inward * TAB_TIP;
    flat.toArray(side, tip);
    this.stationHalfWidth[pinStation - inward] = TAB_HALF_WIDTH * 0.6;
  }

  private writeGeometry(): void {
    const pos = this.stationPos;
    const side = this.stationSide;
    const normal = this.stationNormal;
    const positions = this.positions.array as Float32Array;
    const normals = this.normals.array as Float32Array;
    const uvs = this.uvs.array as Float32Array;

    let along = 0;
    for (let i = 0; i < STATIONS; i++) {
      const o = i * 3;
      if (i > 0) along += Math.hypot(pos[o] - pos[o - 3], pos[o + 1] - pos[o - 2], pos[o + 2] - pos[o - 1]);
      const halfWidth = this.stationHalfWidth[i];
      const v = along / TEXTURE_LENGTH;

      for (let k = 0; k < VERTS_PER_STATION; k++) {
        // k: 0/1 top left/right, 2/3 underside, 4/5 left edge top/bottom, 6/7 right edge top/bottom.
        const right = k < 4 ? k % 2 === 1 : k >= 6;
        const top = k < 2 || k === 4 || k === 6;
        const across = right ? halfWidth : -halfWidth;
        const up = top ? THICKNESS : 0;
        const target = (i * VERTS_PER_STATION + k) * 3;
        positions[target] = pos[o] + side[o] * across + normal[o] * up;
        positions[target + 1] = pos[o + 1] + side[o + 1] * across + normal[o + 1] * up;
        positions[target + 2] = pos[o + 2] + side[o + 2] * across + normal[o + 2] * up;

        // Face normal: up for the top, down for the underside, sideways for the edges.
        const source = k < 4 ? normal : side;
        const sign = k < 2 ? 1 : k < 4 ? -1 : right ? 1 : -1;
        normals[target] = source[o] * sign;
        normals[target + 1] = source[o + 1] * sign;
        normals[target + 2] = source[o + 2] * sign;

        const uv = (i * VERTS_PER_STATION + k) * 2;
        uvs[uv] = right ? 1 : 0;
        uvs[uv + 1] = v;
      }
    }
    this.positions.needsUpdate = true;
    this.normals.needsUpdate = true;
    this.uvs.needsUpdate = true;
  }

  private placeButton(button: THREE.Mesh, pin: THREE.Vector3, axis: THREE.Vector3): void {
    button.position.copy(pin).addScaledVector(axis, THICKNESS);
    button.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis);
  }
}
