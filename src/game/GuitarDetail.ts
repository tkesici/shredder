import * as THREE from 'three';
import type { GuitarGeometrySpec, GuitarId } from './AssetLoader';

/**
 * Per-model knowledge about the seven guitar GLBs, expressed in normalised guitar space
 * (metres; headstock +X, low-E side +Y, strings side +Z, bounding box centred on the origin).
 *
 * The models are fixed assets and normalisation is deterministic, so landmark X positions that
 * cannot be derived robustly from vertices (nut, saddle, fretboard end) are tabulated here.
 * Everything that depends on the surface itself (heights, widths, strap pins) is measured.
 */
interface GuitarProfile {
  /** Fretboard-side face of the nut. */
  nutX: number;
  /** String break point on the bridge saddle. */
  saddleX: number;
  /**
   * Scale the modelled fret wires are laid out with, where that is not the nut-to-saddle distance
   * (fitted to the wires: fret n sits at nutX - fretScale * (1 - 2^(-n/12))).
   */
  fretScale?: number;
  /** Body-side end of the fretboard. */
  fretboardEndX: number;
  /** Picking position: between the pickups, or the sound-hole centre. */
  pickupX: number;
  stringCount: 4 | 6 | 12;
  fretCount: number;
  /** Approximate XY of the upper strap button and the outward direction it is snapped along. */
  upperPin: PinSeed;
  tailPin: PinSeed;
  /** Hand-modelled low-poly mesh: long faces leave most slices without a vertex of the neck surface. */
  lowPoly?: boolean;
  /** Strings/frets already modelled in the GLB: measured once from the mesh, nothing is generated. */
  scanStrings?: ScannedStrings;
  /** Models without usable strings/frets get a procedural fretboard, frets, nut and strings. */
  detail?: DetailStyle;
  material: MaterialTuning;
}

interface ScannedStrings {
  /** Fretboard surface on the centreline at the nut and at the 12th fret. */
  fretboardZNut: number;
  fretboardZ12: number;
  /** How far the board's edges lie below its centreline. */
  crown: number;
  /** Crown of the fret wires above the board (0 where the model has none). */
  fretHeight: number;
  /** Plane through the undersides of the strings, at the nut and at the saddle. */
  stringZNut: number;
  stringZBridge: number;
  spanNut: number;
  spanBridge: number;
  /** String radii, low-E (+Y) first. */
  radii: readonly number[];
}

interface PinSeed {
  x: number;
  y: number;
  /** Outward direction in the XY plane (normalised at load). */
  nx: number;
  ny: number;
  /** The model has no strap button here: use the rim at mid body depth instead of the outermost vertex's Z. */
  bareRim?: boolean;
}

interface DetailStyle {
  board: 'rosewood' | 'ebony';
  inlays: boolean;
  /** Fretboard cross-section crown height (0 = flat classical board). */
  crown: number;
  strings: 'electric' | 'bronze' | 'nylon';
  /** Outer-string spacing at the saddle. */
  spanBridge: number;
  /** Where each string ends on the headstock, low-E (+Y) first; Z is snapped to the tuner post. */
  headAnchors: ReadonlyArray<readonly [number, number]>;
  /** Electric bridges get chrome saddles, acoustic ones a bone saddle. */
  metalSaddle: boolean;
}

interface MaterialTuning {
  envMapIntensity: number;
  /** Scales the baked normal map; generated meshes carry noisy maps that read as dents under stage lights. */
  normalScale: number;
  /** Lower bound on scalar roughness for materials that have no roughness map. */
  minRoughness: number;
}

const threePerSide = (xs: readonly [number, number, number], yTop: number, yBottom: number): Array<[number, number]> => [
  [xs[0], yTop],
  [xs[1], yTop],
  [xs[2], yTop],
  [xs[2], yBottom],
  [xs[1], yBottom],
  [xs[0], yBottom],
];

/** Six strings per side on the 12-string, inner strings running to the farther posts. */
const sixPerSide = (x0: number, x1: number, yTop: number, yBottom: number): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) out.push([THREE.MathUtils.lerp(x0, x1, i / 5), yTop]);
  for (let i = 5; i >= 0; i--) out.push([THREE.MathUtils.lerp(x0, x1, i / 5), yBottom]);
  return out;
};

const inLine = (x0: number, y0: number, x1: number, y1: number, n: number): Array<[number, number]> =>
  Array.from({ length: n }, (_, i) => [THREE.MathUtils.lerp(x0, x1, i / (n - 1)), THREE.MathUtils.lerp(y0, y1, i / (n - 1))]);

/**
 * Generated meshes whose maps were painted over part by part (lacquer, plastic, plated metal, wood):
 * their roughness and metalness are meant as they are, and the normal map is already calm where the finish is.
 */
const REFINISHED_MESH: MaterialTuning = { envMapIntensity: 1.5, normalScale: 0.8, minRoughness: 0.3 };

const PROFILES: Record<GuitarId, GuitarProfile> = {
  strat: {
    nutX: 0.33,
    saddleX: -0.345,
    fretboardEndX: -0.16,
    pickupX: -0.245,
    stringCount: 6,
    fretCount: 21,
    upperPin: { x: 0.0, y: 0.125, nx: 0.75, ny: 0.66 },
    tailPin: { x: -0.5, y: 0, nx: -1, ny: 0 },
    detail: {
      board: 'rosewood',
      inlays: true,
      crown: 0.0007,
      strings: 'electric',
      spanBridge: 0.052,
      // The scan only has five tuner posts, so the two plain treble strings share the last one.
      headAnchors: [...inLine(0.364, 0.025, 0.46, -0.013, 5), [0.46, -0.013]],
      metalSaddle: true,
    },
    material: REFINISHED_MESH,
  },
  sunburst: {
    nutX: 0.3188,
    saddleX: -0.315,
    fretScale: 0.6266,
    fretboardEndX: -0.14,
    pickupX: -0.215,
    stringCount: 6,
    fretCount: 22,
    lowPoly: true,
    upperPin: { x: -0.058, y: 0.06, nx: 0.6, ny: 0.8 },
    tailPin: { x: -0.5, y: 0, nx: -1, ny: 0 },
    scanStrings: {
      fretboardZNut: 0.01151,
      fretboardZ12: 0.03137,
      crown: 0.00015,
      fretHeight: 0.00094,
      stringZNut: 0.01288,
      stringZBridge: 0.05275,
      spanNut: 0.035,
      spanBridge: 0.0477,
      radii: [0.0004, 0.0003, 0.00025, 0.00015, 0.00015, 0.0001],
    },
    material: { envMapIntensity: 1.5, normalScale: 1, minRoughness: 0.22 },
  },
  ibanez: {
    nutX: 0.2937,
    saddleX: -0.345,
    fretScale: 0.6466,
    fretboardEndX: -0.2,
    pickupX: -0.265,
    stringCount: 6,
    fretCount: 24,
    lowPoly: true,
    upperPin: { x: -0.04, y: 0.1, nx: 0.8, ny: 0.6 },
    tailPin: { x: -0.5, y: -0.005, nx: -1, ny: 0 },
    scanStrings: {
      fretboardZNut: 0.0246,
      fretboardZ12: 0.0246,
      crown: 0.00117,
      fretHeight: 0.00117,
      stringZNut: 0.02746,
      stringZBridge: 0.02746,
      spanNut: 0.037,
      spanBridge: 0.0453,
      radii: [0.00055, 0.00045, 0.0004, 0.00035, 0.0003, 0.00023],
    },
    material: { envMapIntensity: 1.5, normalScale: 0.6, minRoughness: 0.38 },
  },
  acoustic: {
    nutX: 0.336,
    saddleX: -0.305,
    fretboardEndX: -0.108,
    pickupX: -0.16,
    stringCount: 6,
    fretCount: 20,
    upperPin: { x: -0.012, y: 0.06, nx: 1, ny: 0 },
    tailPin: { x: -0.5, y: 0, nx: -1, ny: 0 },
    detail: {
      board: 'rosewood',
      inlays: true,
      crown: 0.0005,
      strings: 'bronze',
      spanBridge: 0.055,
      headAnchors: threePerSide([0.378, 0.415, 0.451], 0.022, -0.023),
      metalSaddle: false,
    },
    material: REFINISHED_MESH,
  },
  '12string': {
    nutX: 0.32,
    saddleX: -0.295,
    fretboardEndX: -0.108,
    pickupX: -0.155,
    stringCount: 12,
    fretCount: 20,
    upperPin: { x: -0.02, y: 0.075, nx: 1, ny: 0, bareRim: true },
    tailPin: { x: -0.5, y: 0, nx: -1, ny: 0, bareRim: true },
    detail: {
      board: 'rosewood',
      inlays: true,
      crown: 0.0005,
      strings: 'bronze',
      spanBridge: 0.058,
      headAnchors: sixPerSide(0.366, 0.456, 0.022, -0.026),
      metalSaddle: false,
    },
    material: REFINISHED_MESH,
  },
  classical: {
    nutX: 0.336,
    saddleX: -0.297,
    fretboardEndX: -0.095,
    pickupX: -0.14,
    stringCount: 6,
    fretCount: 19,
    upperPin: { x: 0.012, y: 0.065, nx: 1, ny: 0 },
    tailPin: { x: -0.5, y: 0, nx: -1, ny: 0 },
    detail: {
      board: 'ebony',
      inlays: false,
      crown: 0,
      strings: 'nylon',
      spanBridge: 0.058,
      headAnchors: threePerSide([0.368, 0.404, 0.44], 0.019, -0.022),
      metalSaddle: false,
    },
    material: REFINISHED_MESH,
  },
  bass: {
    nutX: 0.352,
    saddleX: -0.495,
    fretboardEndX: -0.185,
    pickupX: -0.38,
    stringCount: 4,
    fretCount: 20,
    upperPin: { x: -0.047, y: 0.103, nx: 0.8, ny: 0.6 },
    tailPin: { x: -0.56, y: -0.003, nx: -1, ny: 0 },
    // The scan has no fret wires, and its strings are ridges fused to the board: their undersides
    // are tabulated as the ridge tops less a string's thickness, which puts them inside the board
    // near the nut.
    scanStrings: {
      fretboardZNut: 0.0255,
      fretboardZ12: 0.0258,
      crown: 0,
      fretHeight: 0,
      stringZNut: 0.02424,
      stringZBridge: 0.0316,
      spanNut: 0.0371,
      spanBridge: 0.0611,
      radii: [0.00125, 0.001, 0.0009, 0.0007],
    },
    material: REFINISHED_MESH,
  },
};

// ---------------------------------------------------------------------------------------------
// Surface survey: one pass over every vertex, bucketed into thin slices along the neck axis.
// ---------------------------------------------------------------------------------------------

const BIN = 0.004;
/** Half-width of the strip under the strings whose highest points the fretboard and strings must clear. */
const TOP_CORRIDOR = 0.028;
/** Half-width of the centre strip used to read the back of the neck (its deepest line). */
const BACK_CORRIDOR = 0.02;
/** Slices either side of a landmark that are searched, so sparse low-poly rings are still caught. */
const REACH = 2 * BIN;
/** Band on the bass side of the body used to read the bare top, clear of pickups, bridge and knobs. */
const TOP_BAND_MIN = 0.045;
const TOP_BAND_MAX = 0.09;
const PIN_WINDOW = 0.03;
const ANCHOR_WINDOW = 0.007;

interface Survey {
  minX: number;
  bins: number;
  yMin: Float32Array;
  yMax: Float32Array;
  zMin: Float32Array;
  zTopCentre: Float32Array;
  zBackCentre: Float32Array;
  zTopBand: Float32Array;
  upperPin: THREE.Vector3;
  tailPin: THREE.Vector3;
  /** Highest scan surface at each headstock string anchor (NaN when nothing is there). */
  anchorZ: Float32Array;
}

const BACK_CELL = 0.01;

/** Rearmost point of the body per grid cell; large triangles are sampled so flat low-poly backs are covered too. */
function sampleBodyBack(root: THREE.Object3D, box: THREE.Box3, bodyEndX: number): Float32Array {
  const columns = Math.ceil((bodyEndX - box.min.x) / BACK_CELL);
  const rows = Math.ceil((box.max.y - box.min.y) / BACK_CELL) + 1;
  const points = new Float32Array(columns * rows * 3).fill(NaN);
  const add = (x: number, y: number, z: number): void => {
    const column = Math.max(0, Math.floor((x - box.min.x) / BACK_CELL));
    if (column >= columns) return;
    const row = THREE.MathUtils.clamp(Math.floor((y - box.min.y) / BACK_CELL), 0, rows - 1);
    const o = (row * columns + column) * 3;
    if (points[o + 2] <= z) return;
    points[o] = x;
    points[o + 1] = y;
    points[o + 2] = z;
  };

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const { index, attributes } = mesh.geometry;
    const pos = attributes.position;
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
      if (Math.min(a.x, b.x, c.x) > bodyEndX) continue;
      const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      const steps = THREE.MathUtils.clamp(Math.ceil(longest / BACK_CELL), 1, 48);
      for (let u = 0; u <= steps; u++) {
        for (let w = 0; w <= steps - u; w++) {
          const wb = u / steps;
          const wc = w / steps;
          const wa = 1 - wb - wc;
          add(a.x * wa + b.x * wb + c.x * wc, a.y * wa + b.y * wb + c.y * wc, a.z * wa + b.z * wb + c.z * wc);
        }
      }
    }
  });
  return points.filter((value) => !Number.isNaN(value));
}

function surveyGuitar(root: THREE.Object3D, box: THREE.Box3, profile: GuitarProfile): Survey {
  const minX = box.min.x;
  const bins = Math.max(1, Math.ceil((box.max.x - minX) / BIN));
  const channel = (): Float32Array => new Float32Array(bins).fill(NaN);
  const anchors = profile.detail?.headAnchors ?? [];
  const survey: Survey = {
    minX,
    bins,
    yMin: channel(),
    yMax: channel(),
    zMin: channel(),
    zTopCentre: channel(),
    zBackCentre: channel(),
    zTopBand: channel(),
    upperPin: new THREE.Vector3(profile.upperPin.x, profile.upperPin.y, 0),
    tailPin: new THREE.Vector3(profile.tailPin.x, profile.tailPin.y, 0),
    anchorZ: new Float32Array(anchors.length).fill(NaN),
  };
  const { yMin, yMax, zMin, zTopCentre, zBackCentre, zTopBand, anchorZ } = survey;
  const pins = [
    { seed: profile.upperPin, best: -Infinity, out: survey.upperPin },
    { seed: profile.tailPin, best: -Infinity, out: survey.tailPin },
  ];
  const headStartX = profile.nutX;
  const v = new THREE.Vector3();

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    const pos = mesh.isMesh ? mesh.geometry.attributes.position : undefined;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const k = Math.min(bins - 1, Math.max(0, Math.floor((v.x - minX) / BIN)));
      if (!(yMin[k] <= v.y)) yMin[k] = v.y;
      if (!(yMax[k] >= v.y)) yMax[k] = v.y;
      if (!(zMin[k] <= v.z)) zMin[k] = v.z;
      const absY = Math.abs(v.y);
      if (absY < TOP_CORRIDOR && !(zTopCentre[k] >= v.z)) zTopCentre[k] = v.z;
      if (absY < BACK_CORRIDOR && !(zBackCentre[k] <= v.z)) zBackCentre[k] = v.z;
      if (v.y > TOP_BAND_MIN && v.y < TOP_BAND_MAX && !(zTopBand[k] >= v.z)) zTopBand[k] = v.z;

      for (const pin of pins) {
        const dx = v.x - pin.seed.x;
        const dy = v.y - pin.seed.y;
        if (dx * dx + dy * dy > PIN_WINDOW * PIN_WINDOW) continue;
        const reach = dx * pin.seed.nx + dy * pin.seed.ny;
        if (reach > pin.best) {
          pin.best = reach;
          pin.out.copy(v);
        }
      }

      if (v.x > headStartX) {
        for (let a = 0; a < anchors.length; a++) {
          const dx = v.x - anchors[a][0];
          const dy = v.y - anchors[a][1];
          if (dx * dx + dy * dy < ANCHOR_WINDOW * ANCHOR_WINDOW && !(anchorZ[a] >= v.z)) anchorZ[a] = v.z;
        }
      }
    }
  });

  // Low-poly models leave slices without vertices; flat faces between vertex rings are linear,
  // so interpolating across the gaps reproduces the surface exactly.
  for (const data of [yMin, yMax, zMin, zTopCentre, zBackCentre, zTopBand]) fillGaps(data);
  return survey;
}

function fillGaps(data: Float32Array): void {
  let prev = -1;
  for (let i = 0; i < data.length; i++) {
    if (Number.isNaN(data[i])) continue;
    if (prev < 0) data.fill(data[i], 0, i);
    else for (let j = prev + 1; j < i; j++) data[j] = THREE.MathUtils.lerp(data[prev], data[i], (j - prev) / (i - prev));
    prev = i;
  }
  if (prev < 0) data.fill(0);
  else data.fill(data[prev], prev + 1);
}

function binAt(s: Survey, x: number): number {
  return Math.min(s.bins - 1, Math.max(0, Math.floor((x - s.minX) / BIN)));
}

// A slice only holds the vertices that happen to fall in it, so one slice may miss a surface
// entirely; extremes over a small window are what actually bound the surface.
function minOver(s: Survey, data: Float32Array, x0: number, x1: number): number {
  const a = binAt(s, Math.min(x0, x1));
  const b = binAt(s, Math.max(x0, x1));
  let best = Infinity;
  for (let i = a; i <= b; i++) best = Math.min(best, data[i]);
  return best;
}

function maxOver(s: Survey, data: Float32Array, x0: number, x1: number): number {
  const a = binAt(s, Math.min(x0, x1));
  const b = binAt(s, Math.max(x0, x1));
  let best = -Infinity;
  for (let i = a; i <= b; i++) best = Math.max(best, data[i]);
  return best;
}

/**
 * Convex envelope of a channel along the straight part of the neck, as an evaluator over X.
 * `sign` = 1 bounds the data from below (treble edge, back of neck), -1 from above (bass edge).
 * Slices of a low-poly neck mostly hold vertices of other parts (frets, strings) that lie inside
 * the surface being measured; the envelope ignores those and spans the true vertex rings, which
 * is exact because a neck tapers linearly.
 */
function neckEnvelope(s: Survey, data: Float32Array, x0: number, x1: number, sign: 1 | -1): (x: number) => number {
  const a = binAt(s, Math.min(x0, x1));
  const b = binAt(s, Math.max(x0, x1));
  const value = (i: number): number => {
    // The end slices anchor the envelope, so let each borrow from its neighbours.
    if (i === a || i === b) return Math.min(sign * data[Math.max(0, i - 1)], sign * data[i], sign * data[Math.min(s.bins - 1, i + 1)]);
    return sign * data[i];
  };
  const hull: number[] = [];
  for (let i = a; i <= b; i++) {
    while (hull.length >= 2) {
      const p = hull[hull.length - 2];
      const q = hull[hull.length - 1];
      if ((value(q) - value(p)) * (i - p) < (value(i) - value(p)) * (q - p)) break;
      hull.pop();
    }
    hull.push(i);
  }
  return (x: number): number => {
    const k = Math.min(b, Math.max(a, (x - s.minX) / BIN - 0.5));
    let seg = 0;
    while (seg < hull.length - 2 && hull[seg + 1] < k) seg++;
    const p = hull[seg];
    const q = hull[Math.min(seg + 1, hull.length - 1)];
    return sign * (q === p ? value(p) : value(p) + ((k - p) / (q - p)) * (value(q) - value(p)));
  };
}

// ---------------------------------------------------------------------------------------------
// Neck cross-section
// ---------------------------------------------------------------------------------------------

/** Number of samples of the neck's back from its centreline (first) to its edge (last). */
export const NECK_PROFILE_SAMPLES = 11;
/** Number of stations from the nut to the end of the fretboard at which the depth of the neck's back is tabulated. */
const NECK_BACK_STATIONS = 64;
/** No neck starts to swell into its heel before this fret; up to it the back is the straight line fitted to it. */
const HEEL_FREE_FRETS = 7;
/** Where along the scale the cross-section is read: between the 3rd and 4th fret, clear of nut and heel. */
const NECK_PROFILE_STATION = 1 - 2 ** (-3.5 / 12);
/** The section is averaged over three slices this far apart, which evens out stray polygons. */
const NECK_PROFILE_SLICE_SPACING = 0.004;
/** The outermost sample sits just inside the edge, where a vertical line still meets the neck. */
const NECK_PROFILE_EDGE_INSET = 0.985;

/**
 * Shape of the back of the neck: for sample i, how deep the back lies below the fretboard at the
 * fraction i / (NECK_PROFILE_SAMPLES - 1) of the half width, relative to the depth on the
 * centreline. Necks differ a lot here (flat, round, V), and the fretting thumb rests on this surface.
 */
function sampleNeckBackProfile(
  root: THREE.Object3D,
  stationX: number,
  centerY: number,
  halfWidthAt: (x: number) => number,
  boardZAt: (x: number) => number
): Float32Array {
  const reach = NECK_PROFILE_SLICE_SPACING + 0.001;
  const maxHalfWidth = halfWidthAt(stationX - reach) + 0.002;
  // Triangles that can meet any of the vertical lines sampled below, as flat xyz triples.
  const triangles: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const { index, attributes } = mesh.geometry;
    const pos = attributes.position;
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
      if (Math.max(a.x, b.x, c.x) < stationX - reach || Math.min(a.x, b.x, c.x) > stationX + reach) continue;
      if (Math.min(a.y, b.y, c.y) > centerY + maxHalfWidth || Math.max(a.y, b.y, c.y) < centerY - maxHalfWidth) continue;
      triangles.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  });

  const lowestZ = (x: number, y: number): number => {
    let lowest = Infinity;
    for (let o = 0; o < triangles.length; o += 9) {
      const ax = triangles[o], ay = triangles[o + 1], bx = triangles[o + 3], by = triangles[o + 4], cx = triangles[o + 6], cy = triangles[o + 7];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-14) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      lowest = Math.min(lowest, u * triangles[o + 2] + v * triangles[o + 5] + (1 - u - v) * triangles[o + 8]);
    }
    return lowest;
  };

  const profile = new Float32Array(NECK_PROFILE_SAMPLES);
  const hits = new Uint8Array(NECK_PROFILE_SAMPLES);
  for (let slice = -1; slice <= 1; slice++) {
    const x = stationX + slice * NECK_PROFILE_SLICE_SPACING;
    const halfWidth = halfWidthAt(x);
    const boardZ = boardZAt(x);
    const centreDepth = boardZ - lowestZ(x, centerY);
    if (!(centreDepth > 0) || !Number.isFinite(centreDepth)) continue;
    for (let i = 0; i < NECK_PROFILE_SAMPLES; i++) {
      const across = Math.min(i / (NECK_PROFILE_SAMPLES - 1), NECK_PROFILE_EDGE_INSET) * halfWidth;
      for (const side of [-1, 1]) {
        const depth = boardZ - lowestZ(x, centerY + side * across);
        if (!Number.isFinite(depth)) continue;
        profile[i] += THREE.MathUtils.clamp(depth / centreDepth, 0, 1.5);
        hits[i]++;
      }
    }
  }
  // A sample no line reached (the edge of a neck narrower than measured) repeats its inner neighbour.
  for (let i = 0; i < NECK_PROFILE_SAMPLES; i++) profile[i] = hits[i] > 0 ? profile[i] / hits[i] : i > 0 ? profile[i - 1] : 1;
  return profile;
}

// ---------------------------------------------------------------------------------------------
// String / fretboard layout
// ---------------------------------------------------------------------------------------------

/** Board lifted this far above the highest scan vertex under it so the scan never pokes through. */
const BOARD_PROUD = 0.0007;
/** String height over the board at the nut (fret crown + first-fret clearance). */
const ACTION_NUT = 0.0013;
/** Largest string height tolerated over the board at its body end before the board is wedged up. */
const ACTION_BOARD_END = 0.0032;
const STRING_CLEARANCE = 0.0009;
const FRET_HEIGHT = 0.0009;

interface StringLayout {
  fretboardZNut: number;
  fretboardZEnd: number;
  stringZNut: number;
  stringZBridge: number;
  spanNut: number;
  spanBridge: number;
}

const lineAt = (x: number, x0: number, z0: number, x1: number, z1: number): number => z0 + ((x - x0) / (x1 - x0)) * (z1 - z0);

/**
 * Fits a straight fretboard plane and string plane onto a scan that has neither.
 * The board starts just proud of the scan; the strings then have to clear every piece of scanned
 * hardware between the fretboard and the saddle (generated meshes have over-tall pickups), and
 * where that leaves an unplayable action the body end of the board is wedged up to meet them,
 * exactly like a real neck angle.
 */
function fitStringLayout(s: Survey, p: GuitarProfile, style: DetailStyle, halfWidthNut: number): StringLayout {
  const { nutX, saddleX, fretboardEndX } = p;
  const nutTop = maxOver(s, s.zTopCentre, nutX - 0.012, nutX - 0.002);
  const endTop = maxOver(s, s.zTopCentre, fretboardEndX, fretboardEndX + 0.012);
  let lift = 0;
  for (let i = binAt(s, fretboardEndX); i <= binAt(s, nutX - 0.002); i++) {
    const x = s.minX + (i + 0.5) * BIN;
    lift = Math.max(lift, s.zTopCentre[i] - lineAt(x, nutX, nutTop, fretboardEndX, endTop));
  }
  const fretboardZNut = nutTop + lift + BOARD_PROUD;
  let fretboardZEnd = endTop + lift + BOARD_PROUD;

  const stringZNut = fretboardZNut + ACTION_NUT;
  let stringZBridge = maxOver(s, s.zTopCentre, saddleX - BIN, saddleX + BIN) + 0.0005;
  for (let i = binAt(s, saddleX + 0.012); i < binAt(s, fretboardEndX); i++) {
    const x = s.minX + (i + 0.5) * BIN;
    const needed = stringZNut + ((s.zTopCentre[i] + STRING_CLEARANCE - stringZNut) * (nutX - saddleX)) / (nutX - x);
    stringZBridge = Math.max(stringZBridge, needed);
  }
  const stringZEnd = lineAt(fretboardEndX, nutX, stringZNut, saddleX, stringZBridge);
  fretboardZEnd = Math.max(fretboardZEnd, stringZEnd - ACTION_BOARD_END);

  const courses = p.stringCount === 12 ? 6 : p.stringCount;
  const edgeInset = p.stringCount === 12 ? 0.0048 : 0.0036;
  return {
    fretboardZNut,
    fretboardZEnd,
    stringZNut,
    stringZBridge,
    spanNut: courses > 1 ? 2 * (halfWidthNut - edgeInset) : 0,
    spanBridge: style.spanBridge,
  };
}

// ---------------------------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------------------------

export interface GuitarAnalysis {
  spec: GuitarGeometrySpec;
  /** Procedural strings / frets / fretboard to parent under the normalised root, when the scan lacks them. */
  detail: THREE.Group | null;
}

/**
 * Measures a normalised guitar (root space == normalised guitar space, matrices up to date),
 * fixes up its materials and returns the geometry spec plus any procedural detail meshes.
 */
export function analyzeGuitar(id: GuitarId, root: THREE.Object3D, box: THREE.Box3): GuitarAnalysis {
  const p = PROFILES[id];
  tuneScanMaterials(root, p.material);
  const s = surveyGuitar(root, box, p);

  const scaleLength = p.fretScale ?? p.nutX - p.saddleX;
  const fret12X = p.nutX - scaleLength / 2;
  const fret5X = p.nutX - scaleLength * (1 - 2 ** (-5 / 12));

  // Centreline from the bare neck between the nut and the 5th fret (no horns or heel there).
  const nearNutX = p.nutX - 0.02;
  // Dense meshes are read directly. On low-poly ones most slices hold no vertex of the surface in
  // question, so a convex envelope spans the real vertex rings instead; it stops short of the nut
  // (headstock flare) and of the heel, where the neck is no longer straight.
  const windowMin = (data: Float32Array) => (x: number): number => minOver(s, data, x - REACH, x + REACH);
  const heelClearX = fret12X + 0.012;
  const trebleEdge = p.lowPoly ? neckEnvelope(s, s.yMin, fret12X - 0.012, p.nutX - 0.006, 1) : windowMin(s.yMin);
  const bassEdge = p.lowPoly
    ? neckEnvelope(s, s.yMax, fret5X - 0.03, p.nutX - 0.006, -1)
    : (x: number): number => maxOver(s, s.yMax, x - REACH, x + REACH);
  const neckBack = p.lowPoly ? neckEnvelope(s, s.zBackCentre, heelClearX, p.nutX - 0.006, 1) : windowMin(s.zBackCentre);
  const neckBackAt = (x: number): number => lineAt(x, nearNutX, neckBack(nearNutX), fret5X, neckBack(fret5X));
  const neckCenterY = (trebleEdge(nearNutX) + bassEdge(nearNutX) + trebleEdge(fret5X) + bassEdge(fret5X)) / 4;
  // The treble (-Y) edge stays clear of body horns all the way to the 12th fret on every model.
  const halfWidthAt = (x: number): number => neckCenterY - trebleEdge(x);
  const neckHalfWidthNut = lineAt(p.nutX, nearNutX, halfWidthAt(nearNutX), fret5X, halfWidthAt(fret5X));
  const neckHalfWidth12 = halfWidthAt(fret12X);

  const layout: StringLayout = p.detail
    ? fitStringLayout(s, p, p.detail, neckHalfWidthNut)
    : { ...p.scanStrings!, fretboardZEnd: lineAt(p.fretboardEndX, p.nutX, p.scanStrings!.fretboardZNut, fret12X, p.scanStrings!.fretboardZ12) };
  const fretboardZ12 = lineAt(fret12X, p.nutX, layout.fretboardZNut, p.fretboardEndX, layout.fretboardZEnd);
  const boardZAt = (x: number): number => lineAt(x, p.nutX, layout.fretboardZNut, fret12X, fretboardZ12);
  const stringZ = lineAt(p.pickupX, p.nutX, layout.stringZNut, p.saddleX, layout.stringZBridge);

  const bodyX0 = box.min.x + 0.02;
  const bodyX1 = Math.min(p.fretboardEndX, p.pickupX + 0.1);
  const pinNormal = (seed: PinSeed): THREE.Vector3 => new THREE.Vector3(seed.nx, seed.ny, 0).normalize();

  // Back of the neck along its whole length: the fitted line while the neck is straight, then
  // whatever is deepest under the fretboard (heel, neck block, body).
  const heelFreeX = p.nutX - scaleLength * (1 - 2 ** (-HEEL_FREE_FRETS / 12));
  const neckBackLine = new Float32Array(NECK_BACK_STATIONS);
  for (let i = 0; i < NECK_BACK_STATIONS; i++) {
    const x = THREE.MathUtils.lerp(p.nutX, p.fretboardEndX, i / (NECK_BACK_STATIONS - 1));
    neckBackLine[i] = x > heelFreeX ? neckBackAt(x) : Math.min(neckBackAt(x), minOver(s, s.zBackCentre, x - REACH, x + REACH));
  }

  const spec: GuitarGeometrySpec = {
    length: box.max.x - box.min.x,
    nutX: p.nutX,
    fret12X,
    pickupX: p.pickupX,
    bridgeX: p.saddleX,
    frontZ: maxOver(s, s.zTopBand, p.pickupX - REACH, p.pickupX + REACH),
    neckBackZ: neckBack(fret5X),
    neckBottomY: neckCenterY - halfWidthAt(fret5X),
    upperBoutY: maxOver(s, s.yMax, bodyX0, bodyX1),
    lowerBoutY: -minOver(s, s.yMin, bodyX0, bodyX1),
    upperStrapPin: s.upperPin,
    tailStrapPin: s.tailPin,
    scaleLength,
    stringCount: p.stringCount,
    fretCount: p.fretCount,
    fretboardEndX: p.fretboardEndX,
    neckCenterY,
    neckHalfWidthNut,
    neckHalfWidth12,
    fretboardZNut: layout.fretboardZNut,
    fretboardZ12,
    stringZNut: layout.stringZNut,
    stringZBridge: layout.stringZBridge,
    stringZ,
    stringSpanNut: layout.spanNut,
    stringSpanBridge: layout.spanBridge,
    stringRadii: p.detail ? courseRadii(p, p.detail) : p.scanStrings!.radii,
    fretHeight: p.detail ? FRET_HEIGHT : p.scanStrings!.fretHeight,
    fretboardCrown: p.detail ? p.detail.crown : p.scanStrings!.crown,
    neckBackProfile: sampleNeckBackProfile(root, p.nutX - scaleLength * NECK_PROFILE_STATION, neckCenterY, halfWidthAt, boardZAt),
    neckBackLine,
    neckBackZNut: neckBackAt(p.nutX),
    neckBackZ12: Math.min(neckBackAt(fret12X), minOver(s, s.zBackCentre, fret12X - REACH, fret12X + REACH)),
    bodyBackZ: minOver(s, s.zMin, p.pickupX - REACH, p.pickupX + REACH),
    bodyBackPoints: sampleBodyBack(root, box, p.fretboardEndX),
    upperStrapPinNormal: pinNormal(p.upperPin),
    tailStrapPinNormal: pinNormal(p.tailPin),
  };

  const midBodyZ = (spec.frontZ + spec.bodyBackZ) / 2;
  if (p.upperPin.bareRim) spec.upperStrapPin.z = midBodyZ;
  if (p.tailPin.bareRim) spec.tailStrapPin.z = midBodyZ;

  const detail = p.detail ? buildDetail(p, p.detail, s, spec, layout) : null;
  return { spec, detail };
}

function tuneScanMaterials(root: THREE.Object3D, tuning: MaterialTuning): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) continue;
      std.envMapIntensity = tuning.envMapIntensity;
      std.normalScale.setScalar(tuning.normalScale);
      if (!std.roughnessMap) std.roughness = Math.max(tuning.minRoughness, std.roughness);
      if (std.map) std.map.anisotropy = 8;
      if (std.normalMap) std.normalMap.anisotropy = 4;
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Procedural detail meshes
// ---------------------------------------------------------------------------------------------

/**
 * A horizontal band of the detail atlas (`public/textures/guitar_detail_*.webp`): one finish, in
 * rows counted from the top of the picture. Every band repeats along U.
 */
interface AtlasBand {
  top: number;
  bottom: number;
}

/** Height of the atlas in texels; the bands below are its rows. */
const ATLAS_ROWS = 512;
/** Length of board one repeat of the atlas covers along U (a quarter of a millimetre per texel). */
const ATLAS_TILE_M = 0.256;
/** Windings drawn across one repeat of the wound-string bands. */
const ATLAS_WINDINGS = 128;
/** A band is sampled this many rows inside its edges, so that filtering does not reach its neighbour. */
const BAND_INSET_ROWS = 3;
const BANDS = {
  rosewood: { top: 0, bottom: 192 },
  ebony: { top: 192, bottom: 304 },
  bone: { top: 304, bottom: 336 },
  pearl: { top: 336, bottom: 368 },
  nylon: { top: 368, bottom: 400 },
  bronzeWound: { top: 400, bottom: 432 },
  nickelWound: { top: 432, bottom: 464 },
  steel: { top: 464, bottom: 480 },
  fretWire: { top: 480, bottom: 496 },
  chrome: { top: 496, bottom: 512 },
} as const satisfies Record<string, AtlasBand>;

/** How a surface is laid on the atlas: `u = x * uPerX + y * uPerY`, `v` across `spanY` metres around `centreY`. */
interface SurfaceMapping {
  uPerX?: number;
  uPerY?: number;
  /** Width in Y that the band's height stands for; without it the whole surface takes the band's middle row. */
  spanY?: number;
  centreY?: number;
}

/** Accumulates textured triangles; vertices are shared only where shading should be smooth. */
class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  private uPerX = 0;
  private uPerY = 0;
  private vCentre = 0;
  private vPerY = 0;
  private vReach = 0;
  private centreY = 0;

  /** Chooses the finish of the vertices that follow. */
  public surface(band: AtlasBand, mapping: SurfaceMapping = {}): this {
    const rows = band.bottom - band.top - 2 * BAND_INSET_ROWS;
    this.uPerX = mapping.uPerX ?? 1 / ATLAS_TILE_M;
    this.uPerY = mapping.uPerY ?? 0;
    this.vCentre = 1 - (band.top + band.bottom) / 2 / ATLAS_ROWS;
    this.vReach = rows / 2 / ATLAS_ROWS;
    this.vPerY = mapping.spanY ? rows / ATLAS_ROWS / mapping.spanY : 0;
    this.centreY = mapping.centreY ?? 0;
    return this;
  }

  public vertex(x: number, y: number, z: number): number {
    this.positions.push(x, y, z);
    const across = THREE.MathUtils.clamp((y - this.centreY) * this.vPerY, -this.vReach, this.vReach);
    this.uvs.push(x * this.uPerX + y * this.uPerY, this.vCentre + across);
    return this.positions.length / 3 - 1;
  }

  public quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  public triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /** Flat-shaded quad with its own vertices, wound counter-clockwise as given. */
  public flatQuad(p: ReadonlyArray<readonly [number, number, number]>): void {
    const i = p.map(([x, y, z]) => this.vertex(x, y, z));
    this.quad(i[0], i[1], i[2], i[3]);
  }

  /** Axis-aligned box whose top face may slope along X (z1 at x0, z1b at x1). */
  public box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, z1b = z1): void {
    this.flatQuad([[x0, y0, z1], [x1, y0, z1b], [x1, y1, z1b], [x0, y1, z1]]);
    this.flatQuad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1b], [x0, y0, z1]]);
    this.flatQuad([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1b]]);
    this.flatQuad([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1b], [x1, y0, z1b]]);
    this.flatQuad([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]]);
  }

  /** Smooth-shaded tube through the given points (open ends; they are always buried in hardware). */
  public tube(path: ReadonlyArray<THREE.Vector3>, radius: number, sides: number): void {
    let prevRing = -1;
    for (let i = 0; i < path.length; i++) {
      // Rings stay in the YZ plane: strings run almost along X, so this avoids per-segment frames.
      const ring = this.positions.length / 3;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        this.vertex(path[i].x, path[i].y + Math.cos(a) * radius, path[i].z + Math.sin(a) * radius);
      }
      if (prevRing >= 0) {
        // Wound for a path travelling in -X (headstock to bridge).
        for (let k = 0; k < sides; k++) {
          const n = (k + 1) % sides;
          this.quad(prevRing + k, ring + k, ring + n, prevRing + n);
        }
      }
      prevRing = ring;
    }
  }

  public build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    return geo;
  }
}

/** The detail atlas: colour, tangent-space normals, and roughness (green) with metalness (blue). */
export interface GuitarDetailMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMetalnessMap: THREE.Texture;
}

let detailMaterial: THREE.MeshStandardMaterial | null = null;

/** Anisotropic taps of the detail atlas: a fretboard is looked along from the player's own eyes. */
const DETAIL_ANISOTROPY = 8;
/** In the lowest quality tier a weak GPU keeps the taps; the board turns a little softer toward the headstock. */
const DETAIL_ANISOTROPY_MINIMAL = 2;
let detailAnisotropy = DETAIL_ANISOTROPY;

/**
 * Filters the detail atlas for a quality tier. A texture takes a new anisotropy only with its next
 * upload, so a change uploads the three maps again (no shader is compiled); called when the tier changes.
 */
export function setGuitarDetailMinimalTier(minimal: boolean): void {
  detailAnisotropy = minimal ? DETAIL_ANISOTROPY_MINIMAL : DETAIL_ANISOTROPY;
  if (!detailMaterial) return;
  for (const texture of [detailMaterial.map, detailMaterial.normalMap, detailMaterial.roughnessMap]) {
    if (!texture || texture.anisotropy === detailAnisotropy) continue;
    texture.anisotropy = detailAnisotropy;
    texture.needsUpdate = true;
  }
}

/**
 * Hands over the atlas the procedural boards, frets, nuts and strings are drawn with. Must be
 * called before the first guitar is analysed.
 *
 * One material serves every such part of every guitar. It fills the same texture slots as the
 * scanned bodies, so it runs on their shader program, and what is wood, bone, pearl or metal is
 * decided by where a part lies on the atlas.
 */
export function provideGuitarDetailMaps(maps: GuitarDetailMaps): void {
  if (detailMaterial) return;
  for (const texture of [maps.map, maps.normalMap, maps.roughnessMetalnessMap]) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = detailAnisotropy;
  }
  detailMaterial = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMetalnessMap,
    metalnessMap: maps.roughnessMetalnessMap,
    roughness: 1,
    metalness: 1,
    envMapIntensity: DETAIL_ENV_INTENSITY,
  });
  detailMaterial.name = 'GuitarDetail';
}

/** Reflections on frets, strings and an oiled board, relative to the scene's: bright metal needs its surroundings. */
const DETAIL_ENV_INTENSITY = 1.6;
/** Length of string one winding covers, in string radii: wider than on a real string, so that the windings survive the distance. */
const WINDING_PITCH_RADII = 0.6;

const BOARD_SEGMENTS = 4;
const BOARD_SKIRT = 0.003;
const BOARD_OVERHANG = 0.0004;
const NUT_LENGTH = 0.0045;
const INLAY_FRETS = [3, 5, 7, 9, 12, 15, 17, 19, 21];
const INLAY_RADIUS = 0.0028;
/** Atlas repeats per metre along the neck for the inlays: far apart enough that no two dots show the same clouds. */
const INLAY_U_PER_M = 9;

interface StringGauge {
  radius: number;
  band: AtlasBand;
  wound: boolean;
}

function stringGauges(p: GuitarProfile, style: DetailStyle): StringGauge[] {
  const plain = { band: BANDS.steel, wound: false };
  // Classical basses are silver-plated wire wound on a nylon core
  const wound = { band: style.strings === 'bronze' ? BANDS.bronzeWound : BANDS.nickelWound, wound: true };
  const nylon = { band: BANDS.nylon, wound: false };
  // Radii are ~1.4x real gauges so the thin strings survive rasterisation at stage distance.
  const woundRadii = [0.00078, 0.00064, 0.00052];
  const plainRadii = [0.0004, 0.00032, 0.00028];
  const six: StringGauge[] = [
    ...woundRadii.map((radius) => ({ radius, ...wound })),
    ...plainRadii.map((radius) => (style.strings === 'nylon' ? { radius: radius + 0.00022, ...nylon } : { radius, ...plain })),
  ];
  if (style.strings === 'bronze') six[3] = { radius: 0.00042, ...wound };
  if (p.stringCount !== 12) return six;
  // 12-string: each course is the normal string plus a thin octave (or unison) partner on its bass side.
  return six.flatMap((main, course) => [{ radius: course < 4 ? 0.00028 : main.radius, ...plain }, main]);
}

/** Radius of each course's thicker string, low-E first: the one a fretting finger or a pick meets. */
function courseRadii(p: GuitarProfile, style: DetailStyle): number[] {
  const radii = stringGauges(p, style).map((gauge) => gauge.radius);
  if (p.stringCount !== 12) return radii;
  return Array.from({ length: radii.length / 2 }, (_, course) => Math.max(radii[course * 2], radii[course * 2 + 1]));
}

function buildDetail(p: GuitarProfile, style: DetailStyle, s: Survey, spec: GuitarGeometrySpec, layout: StringLayout): THREE.Group {
  const parts = new MeshBuilder();
  const { nutX, saddleX, fretboardEndX } = p;
  const cy = spec.neckCenterY;
  const scale = spec.scaleLength;

  const halfWidth = (x: number): number =>
    lineAt(x, nutX, spec.neckHalfWidthNut, spec.fret12X, spec.neckHalfWidth12) + BOARD_OVERHANG;
  const boardZ = (x: number): number => lineAt(x, nutX, layout.fretboardZNut, fretboardEndX, layout.fretboardZEnd);
  const crownZ = (x: number, t: number): number => boardZ(x) - style.crown * t * t;

  // --- Fretboard: crowned top, skirts that reach below the scan surface, closed body end -----
  // The grain runs along the neck and the board's taper cuts across it, as on a sawn blank
  const boardWood = { spanY: 2 * halfWidth(fretboardEndX), centreY: cy };
  parts.surface(BANDS[style.board], boardWood);
  const stations = [nutX, fretboardEndX];
  const topRows = stations.map((x) => {
    const row: number[] = [];
    for (let k = 0; k <= BOARD_SEGMENTS; k++) {
      const t = (k / BOARD_SEGMENTS) * 2 - 1;
      row.push(parts.vertex(x, cy + t * halfWidth(x), crownZ(x, t)));
    }
    return row;
  });
  for (let k = 0; k < BOARD_SEGMENTS; k++) parts.quad(topRows[1][k], topRows[0][k], topRows[0][k + 1], topRows[1][k + 1]);

  const skirtZ = (x: number, scanTop: number): number => Math.min(scanTop, boardZ(x) - style.crown) - BOARD_SKIRT;
  const skirtNut = skirtZ(nutX, maxOver(s, s.zTopCentre, nutX - 0.012, nutX - 0.002));
  const skirtEnd = skirtZ(fretboardEndX, s.zTopCentre[binAt(s, fretboardEndX)]);
  for (const side of [-1, 1]) {
    const y0 = cy + side * halfWidth(nutX);
    const y1 = cy + side * halfWidth(fretboardEndX);
    const quad: Array<[number, number, number]> = [
      [nutX, y0, crownZ(nutX, 1)],
      [fretboardEndX, y1, crownZ(fretboardEndX, 1)],
      [fretboardEndX, y1, skirtEnd],
      [nutX, y0, skirtNut],
    ];
    parts.flatQuad(side < 0 ? quad : quad.reverse());
  }
  const endY = halfWidth(fretboardEndX);
  parts.flatQuad([
    [fretboardEndX, cy - endY, crownZ(fretboardEndX, 1)],
    [fretboardEndX, cy + endY, crownZ(fretboardEndX, 1)],
    [fretboardEndX, cy + endY, skirtEnd],
    [fretboardEndX, cy - endY, skirtEnd],
  ]);

  // --- Frets (12-TET) and position markers ---------------------------------------------------
  const fretX = (n: number): number => nutX - scale * (1 - 2 ** (-n / 12));
  // Polishing marks run along a wire, that is across the board
  parts.surface(BANDS.fretWire, { uPerX: 0, uPerY: 1 / ATLAS_TILE_M });
  for (let n = 1; n <= p.fretCount; n++) {
    const x = fretX(n);
    if (x < fretboardEndX + 0.003) break;
    // Low trapezoid ridge following the crown; vertices are shared along Y so it shades as a bead.
    const profile: Array<[number, number]> = [[0.0011, -0.0002], [0.0004, FRET_HEIGHT], [-0.0004, FRET_HEIGHT], [-0.0011, -0.0002]];
    let prev: number[] | null = null;
    for (let k = 0; k <= BOARD_SEGMENTS; k++) {
      const t = (k / BOARD_SEGMENTS) * 2 - 1;
      const y = cy + t * (halfWidth(x) - 0.0003);
      const ring = profile.map(([dx, dz]) => parts.vertex(x + dx, y, crownZ(x + dx, t) + dz));
      if (prev) for (let j = 0; j < 3; j++) parts.quad(prev[j], ring[j], ring[j + 1], prev[j + 1]);
      prev = ring;
    }
  }

  if (style.inlays) {
    for (const n of INLAY_FRETS) {
      if (n > p.fretCount) break;
      const x = (fretX(n) + fretX(n - 1)) / 2;
      if (x < fretboardEndX + 0.006) break;
      const offsets = n === 12 ? [-0.4, 0.4] : [0];
      for (const off of offsets) {
        const y = cy + off * halfWidth(x);
        const z = crownZ(x, off) + 0.00012;
        // Each dot is cut from its own stretch of the nacre
        parts.surface(BANDS.pearl, { uPerX: INLAY_U_PER_M, spanY: 2 * INLAY_RADIUS, centreY: y });
        const centre = parts.vertex(x, y, z);
        const rim: number[] = [];
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          rim.push(parts.vertex(x + Math.cos(a) * INLAY_RADIUS, y + Math.sin(a) * INLAY_RADIUS, z));
        }
        for (let k = 0; k < 10; k++) parts.triangle(centre, rim[k], rim[(k + 1) % 10]);
      }
    }
  }

  // --- Nut -----------------------------------------------------------------------------------
  const nutHalf = halfWidth(nutX);
  const bone = { uPerX: 0, uPerY: 1 / ATLAS_TILE_M };
  parts.surface(BANDS.bone, bone);
  parts.box(nutX, nutX + NUT_LENGTH, cy - nutHalf, cy + nutHalf, skirtNut, layout.stringZNut + 0.0001);

  // --- Strings and saddle --------------------------------------------------------------------
  const gauges = stringGauges(p, style);
  const courses = p.stringCount === 12 ? 6 : p.stringCount;
  const tailX = saddleX - 0.011;
  const tailZ = maxOver(s, s.zTopCentre, tailX - BIN, tailX + BIN) - 0.001;
  const path = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let saddleYMin = Infinity;
  let saddleYMax = -Infinity;
  for (let i = 0; i < gauges.length; i++) {
    const g = gauges[i];
    const course = p.stringCount === 12 ? Math.floor(i / 2) : i;
    const pair = p.stringCount === 12 ? (i % 2 === 0 ? 0.0011 : -0.0011) : 0;
    const t = courses > 1 ? 0.5 - course / (courses - 1) : 0;
    const yNut = cy + t * layout.spanNut + pair;
    const yBridge = cy + t * layout.spanBridge + pair;
    const anchor = style.headAnchors[i];
    const postTop = s.anchorZ[i];
    // Strings wrap the tuner post a little below its top; with no post found they dive into the headstock face.
    const anchorZ = Number.isNaN(postTop) ? layout.stringZNut - 0.006 : postTop - 0.002;
    path[0].set(anchor[0], anchor[1], anchorZ);
    path[1].set(nutX + NUT_LENGTH * 0.5, yNut, layout.stringZNut + g.radius);
    path[2].set(saddleX, yBridge, layout.stringZBridge + g.radius);
    path[3].set(tailX, yBridge, Math.min(tailZ, layout.stringZBridge - 0.001));
    parts.surface(g.band, g.wound ? { uPerX: 1 / (ATLAS_WINDINGS * WINDING_PITCH_RADII * g.radius) } : {});
    parts.tube(path, g.radius, 5);
    saddleYMin = Math.min(saddleYMin, yBridge);
    saddleYMax = Math.max(saddleYMax, yBridge);
  }

  // Strings are routed over scanned hardware, which leaves them above the scanned bridge: fill the gap.
  const saddleBase = maxOver(s, s.zTopCentre, saddleX - BIN, saddleX + BIN) - 0.0015;
  if (layout.stringZBridge - saddleBase > 0.0012) {
    if (style.metalSaddle) {
      parts.surface(BANDS.chrome);
      const pitch = (saddleYMax - saddleYMin) / (courses - 1);
      for (let c = 0; c < courses; c++) {
        const y = saddleYMin + c * pitch;
        parts.box(saddleX - 0.008, saddleX + 0.004, y - pitch * 0.42, y + pitch * 0.42, saddleBase, layout.stringZBridge - 0.0012, layout.stringZBridge);
      }
    } else {
      parts.surface(BANDS.bone, bone);
      parts.box(saddleX - 0.0016, saddleX + 0.0016, saddleYMin - 0.006, saddleYMax + 0.006, saddleBase, layout.stringZBridge);
    }
  }

  if (!detailMaterial) throw new Error('provideGuitarDetailMaps() must run before a guitar is analysed');
  const group = new THREE.Group();
  group.name = 'GuitarDetail';
  const mesh = new THREE.Mesh(parts.build(), detailMaterial);
  mesh.name = 'GuitarDetailParts';
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}
