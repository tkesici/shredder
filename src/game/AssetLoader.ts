import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { yieldToMain } from '../engine/yieldToMain';
import { prewarmCharacterHeadFit, type CharacterId } from './CharacterCustomizer';
import { applyProceduralFace } from './FaceTexture';
import { analyzeGuitar, provideGuitarDetailMaps, type GuitarDetailMaps } from './GuitarDetail';
import { buildTorsoSurfaceMap } from './GuitarStrap';
import { joinPersonMaterialClass, joinPropMaterialClasses } from './MaterialClasses';
import { bootReport } from '../ui/bootReport';
import { prewarmStageTextures } from './StageTextures';

export type GuitarId = 'strat' | 'sunburst' | 'ibanez' | 'acoustic' | '12string' | 'classical' | 'bass';
export type VenueId = 'hall' | 'club' | 'festival';

export interface GuitarCatalogItem {
  id: GuitarId;
  name: string;
  subtitle: string;
  defaultPreset: PresetKey;
  modelFile: string;
  pitchOffset: number;
}

export const GUITAR_CATALOG: readonly GuitarCatalogItem[] = [
  { id: 'strat', name: 'Stratocaster Red', subtitle: 'Clean · Blues', defaultPreset: 'clean', modelFile: 'guitar_strat.glb', pitchOffset: 0 },
  { id: 'sunburst', name: 'Les Paul Standard', subtitle: 'Classic Rock · Crunch', defaultPreset: 'crunch', modelFile: 'guitar_sunburst.glb', pitchOffset: 0 },
  { id: 'ibanez', name: 'Ibanez RG', subtitle: 'High Gain · Metal', defaultPreset: 'metal', modelFile: 'guitar_ibanez.glb', pitchOffset: 0 },
  { id: 'acoustic', name: 'Acoustic Folk', subtitle: 'Natural Warm · Acoustic', defaultPreset: 'acoustic', modelFile: 'guitar_acoustic.glb', pitchOffset: 0 },
  { id: '12string', name: '12-String Acoustic', subtitle: 'Lush Chorus · Acoustic', defaultPreset: 'acoustic', modelFile: 'guitar_12string.glb', pitchOffset: 0 },
  { id: 'classical', name: 'Classical Nylon', subtitle: 'Mellow Nylon · Acoustic', defaultPreset: 'acoustic', modelFile: 'guitar_classical.glb', pitchOffset: 0 },
  { id: 'bass', name: 'Jazz Bass', subtitle: 'Deep Groove · Clean', defaultPreset: 'clean', modelFile: 'guitar_bass.glb', pitchOffset: -12 },
];

export interface VenueCatalogItem {
  id: VenueId;
  name: string;
  subtitle: string;
  hdrFile: string;
}

export const VENUE_CATALOG: readonly VenueCatalogItem[] = [
  { id: 'hall', name: 'Arena Hall', subtitle: 'Grand Stage · Tiered Seating', hdrFile: 'music_hall_512.hdr' },
  { id: 'club', name: 'Underground Club', subtitle: 'Intimate Brick · Warm Lights', hdrFile: 'club_512.hdr' },
  { id: 'festival', name: 'Open-Air Night', subtitle: 'Outdoor Stadium · Night Sky', hdrFile: 'festival_512.hdr' },
];

export interface CharacterCatalogItem {
  id: CharacterId;
  name: string;
  subtitle: string;
  modelFile: string;
}

export const CHARACTER_CATALOG: readonly CharacterCatalogItem[] = [
  { id: 'alex', name: 'Alex', subtitle: 'Classic Rock', modelFile: 'lead_guitarist.glb' },
  { id: 'devon', name: 'Devon', subtitle: 'Stage Jacket', modelFile: 'char_rocker.glb' },
  { id: 'chloe', name: 'Chloe', subtitle: 'Lead Shredder', modelFile: 'band_bassist.glb' },
  { id: 'maya', name: 'Maya', subtitle: 'Punk Casual', modelFile: 'crowd_casual.glb' },
];

/**
 * Measured landmarks of a normalised guitar. All values are metres in normalised guitar space:
 * headstock +X, body -X, low-E / bass side +Y, strings side +Z, bounding box centred on the origin.
 */
export interface GuitarGeometrySpec {
  /** Overall length along X (1.0, bass 1.12). */
  length: number;
  /** X of the nut's fretboard-side face (open-string end of the scale). */
  nutX: number;
  /** X of the 12th fret (nutX - scaleLength / 2). */
  fret12X: number;
  /** X of the picking position: between the pickups, or the sound-hole centre. */
  pickupX: number;
  /** X of the bridge saddle (string break point). */
  bridgeX: number;
  /** Z of the bare body top at pickupX on the bass side (excludes pickups, bridge and strings). */
  frontZ: number;
  /** Z of the back of the neck on its centreline at the 5th fret. */
  neckBackZ: number;
  /** Y of the neck's treble (-Y) edge at the 5th fret. */
  neckBottomY: number;
  /** Largest +Y extent of the body outline (bass-side bout). */
  upperBoutY: number;
  /** Largest -Y extent of the body outline, as a positive number (treble-side bout). */
  lowerBoutY: number;
  /** Tip of the neck-side strap button (upper horn / upper-bout shoulder), on the mesh surface. */
  upperStrapPin: THREE.Vector3;
  /** Tip of the tail-end strap button (or the tail rim where the model has none), on the mesh surface. */
  tailStrapPin: THREE.Vector3;
  /** Unit outward direction of the neck-side strap button (lies in the XY plane). */
  upperStrapPinNormal: THREE.Vector3;
  /** Unit outward direction of the tail strap button (-X). */
  tailStrapPinNormal: THREE.Vector3;
  /**
   * Scale the frets are laid out with: fret n sits at nutX - scaleLength * (1 - 2^(-n/12)). On scanned
   * models the saddle is not exactly this far from the nut, so anything about the strings themselves
   * is interpolated between nutX and bridgeX instead.
   */
  scaleLength: number;
  /** Number of strings (6, 12 in six courses, or 4). */
  stringCount: number;
  /** Number of frets on the board. */
  fretCount: number;
  /** X of the body-side end of the fretboard. */
  fretboardEndX: number;
  /** Y of the neck / string centreline (within a millimetre or two of 0). */
  neckCenterY: number;
  /** Half the fretboard width at the nut. */
  neckHalfWidthNut: number;
  /** Half the fretboard width at the 12th fret (linear taper from the nut). */
  neckHalfWidth12: number;
  /** Z of the fretboard surface on the centreline at the nut. */
  fretboardZNut: number;
  /** Z of the fretboard surface on the centreline at the 12th fret (linear between nut and 12th). */
  fretboardZ12: number;
  /** How far the fretboard's edges lie below its centreline (the cross-section is a parabola; 0 on a flat board). */
  fretboardCrown: number;
  /** Height of the fret wires' crown above the fretboard (0 on a board without frets). */
  fretHeight: number;
  /** Z of the string plane, on which the undersides of all strings lie, at the nut. */
  stringZNut: number;
  /** Z of the string plane at the saddle (strings are straight between nutX and bridgeX). */
  stringZBridge: number;
  /** Z of the string plane at pickupX (where the picking hand strikes). */
  stringZ: number;
  /** Y distance between the two outer strings (courses) at the nut, centred on neckCenterY. */
  stringSpanNut: number;
  /** Y distance between the two outer strings (courses) at the saddle. */
  stringSpanBridge: number;
  /** String radius per course from the bass side (+Y) to the treble side; the thicker string of a paired course. */
  stringRadii: readonly number[];
  /**
   * Cross-section of the back of the neck: depth below the fretboard at evenly spaced fractions of
   * the half width, centreline first and edge last, relative to the depth on the centreline.
   */
  neckBackProfile: Float32Array;
  /**
   * Z of the back of the neck on its centreline at evenly spaced stations from the nut (first) to
   * the body-side end of the fretboard (last): straight at first, then the heel and whatever lies
   * under the fretboard beyond it.
   */
  neckBackLine: Float32Array;
  /** Z of the back of the neck on its centreline just below the nut. */
  neckBackZNut: number;
  /** Z of the back surface on the centreline under the 12th fret (the heel on some models). */
  neckBackZ12: number;
  /** Z of the body back at pickupX. */
  bodyBackZ: number;
  /** Rearmost surface points of the body on a grid of about 1 cm, xyz triplets. The strap bears on these. */
  bodyBackPoints: Float32Array;
}

export interface NormalizedGuitarAsset {
  id: GuitarId;
  root: THREE.Group;
  spec: GuitarGeometrySpec;
}

export interface HumanClips {
  idle: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  run: THREE.AnimationClip;
  agree: THREE.AnimationClip;
}

export interface LoadedCharacterAsset {
  id: CharacterId;
  template: THREE.Group;
  clips: HumanClips;
}

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface SecondaryStageAssets {
  bassistTemplate: THREE.Group;
  bassistClip: THREE.AnimationClip;
  drummerTemplate: THREE.Group;
  drummerClip: THREE.AnimationClip;
  bassGuitar: NormalizedGuitarAsset;
}

/** Something that is downloaded only when it is asked for. */
export type DeferredAsset =
  | { kind: 'guitar'; id: GuitarId }
  | { kind: 'character'; id: CharacterId }
  | { kind: 'venue'; id: VenueId }
  | { kind: 'crowd' };

/**
 * Everything the stage needs. What the first screen shows is resident when the bundle resolves:
 * the selected guitar, character and venue, the band and the stage dressing. The audience, the
 * other guitars, characters and venues' HDRIs are fetched and prepared the first time their async
 * getter is called; a getter that fails can simply be called again. The sync getters fall back to
 * the initial asset for anything that has not arrived yet.
 */
export interface StageAssets {
  initialCharacter: LoadedCharacterAsset;
  initialGuitar: NormalizedGuitarAsset;
  initialVenueId: VenueId;
  ampCab: THREE.Group;
  stageFloodlight: THREE.Group;
  stageWoodPBR: PbrTextureSet;
  arenaConcretePBR: PbrTextureSet;
  envTexture: THREE.Texture;
  secondary: SecondaryStageAssets;
  /** Guitars that are resident right now (grows as deferred ones arrive). */
  allGuitars: ReadonlyMap<GuitarId, NormalizedGuitarAsset>;
  /** Characters that are resident right now (grows as deferred ones arrive). */
  allCharacters: ReadonlyMap<CharacterId, LoadedCharacterAsset>;
  /** Venue HDRIs that are resident right now (grows as deferred ones arrive). */
  allVenueEnvs: ReadonlyMap<VenueId, THREE.Texture>;
  getGuitarSync: (id: GuitarId) => NormalizedGuitarAsset;
  getVenueEnvSync: (id: VenueId) => THREE.Texture;
  getCharacterSync: (id: CharacterId) => LoadedCharacterAsset;
  getGuitar: (id: GuitarId) => Promise<NormalizedGuitarAsset>;
  getVenueEnv: (id: VenueId) => Promise<THREE.Texture>;
  getCharacter: (id: CharacterId) => Promise<LoadedCharacterAsset>;
  /** The character templates the audience is baked from. */
  getCrowdTemplates: () => Promise<THREE.Group[]>;
  /**
   * Downloads a deferred asset's files at low priority without preparing anything, so that asking
   * for it later does not wait for the network. Resolves when they are in or have failed; a
   * failure is left to that later call.
   */
  prefetch: (asset: DeferredAsset) => Promise<void>;
}

const MIXAMO_BONES = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
] as const;

const NEVER_SHOWN_INNER_MESHES = new Set([
  'AvatarTeethLower',
  'AvatarTeethUpper',
  'Teeth',
  'Tongue_Mesh',
  'tongue01',
  'Humantongue01',
  'Humanteeth_base',
]);

const BASE = import.meta.env.BASE_URL;

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const rgbeLoader = new RGBELoader();

interface RawGltf {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

/** A download or parse failure, carrying the file so the boot screen can say what went wrong. */
export class AssetLoadError extends Error {
  constructor(
    public readonly file: string,
    cause: unknown
  ) {
    super(`Failed to load ${file}`, { cause });
    this.name = 'AssetLoadError';
  }
}

/** Downloads in flight or finished and not yet parsed, by path below the site root. */
const pendingBytes = new Map<string, Promise<ArrayBuffer>>();
/** Files whose bytes were parsed and let go: what they held is resident, so they are never fetched again. */
const parsedPaths = new Set<string>();

/**
 * Downloads a file once, however often and at whatever priority it is asked for.
 *
 * Nothing is announced to the browser ahead of the scripts (no preload hints in the page): on a
 * slow connection such downloads take the scripts' bandwidth, and the boot screen shows no
 * progress until they have run. What starting with the page would gain is only the few dozen
 * milliseconds the scripts take to evaluate.
 */
function fetchBytes(path: string, priority: RequestPriority = 'auto'): Promise<ArrayBuffer> {
  const hit = pendingBytes.get(path);
  if (hit) return hit;
  const pending = fetch(`${BASE}${path}`, { priority })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    })
    .catch((err: unknown) => {
      // A failed request must not poison the cache, or a retry could never succeed
      pendingBytes.delete(path);
      throw new AssetLoadError(path.slice(path.lastIndexOf('/') + 1), err);
    });
  pendingBytes.set(path, pending);
  return pending;
}

const rawGltfCache = new Map<string, Promise<RawGltf>>();

function loadModel(file: string): Promise<RawGltf> {
  const hit = rawGltfCache.get(file);
  if (hit) return hit;
  const path = `models/${file}`;
  const pending = fetchBytes(path)
    .then((bytes) => gltfLoader.parseAsync(bytes, `${BASE}models/`))
    .then(
      (gltf): RawGltf => {
        pendingBytes.delete(path);
        parsedPaths.add(path);
        return { scene: gltf.scene, animations: gltf.animations };
      },
      (err: unknown) => {
        rawGltfCache.delete(file);
        throw err instanceof AssetLoadError ? err : new AssetLoadError(file, err);
      }
    );
  rawGltfCache.set(file, pending);
  return pending;
}

function venueHdrFile(venueId: VenueId): string {
  return (VENUE_CATALOG.find((v) => v.id === venueId) ?? VENUE_CATALOG[0]).hdrFile;
}

async function loadVenueHdr(venueId: VenueId): Promise<THREE.Texture> {
  const file = venueHdrFile(venueId);
  const path = `env/${file}`;
  const bytes = await fetchBytes(path);
  // The loader takes an address, not bytes; one that names the downloaded bytes costs no second request
  const address = URL.createObjectURL(new Blob([bytes]));
  try {
    const texture = await rgbeLoader.loadAsync(address);
    pendingBytes.delete(path);
    parsedPaths.add(path);
    return texture;
  } catch (err) {
    throw new AssetLoadError(file, err);
  } finally {
    URL.revokeObjectURL(address);
  }
}

function cloneHumanSceneWithIndependentMaterials(rawScene: THREE.Group): THREE.Group {
  const cloned = SkeletonUtils.clone(rawScene) as THREE.Group;
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => m.clone());
    } else {
      mesh.material = mesh.material.clone();
    }
  });
  return cloned;
}

/** Returns a checkpoint that yields to the browser whenever the work since the last yield exceeds the budget. */
function createWorkSlicer(budgetMs = 8): () => Promise<void> {
  let sliceStart = performance.now();
  return async () => {
    if (performance.now() - sliceStart < budgetMs) return;
    await yieldToMain();
    sliceStart = performance.now();
  };
}

async function loadTexture(file: string, repeatX: number, repeatY: number, isColor: boolean): Promise<THREE.Texture> {
  let tex: THREE.Texture;
  try {
    tex = await texLoader.loadAsync(`${BASE}textures/${file}`);
    // Decode off the main thread now, so the first GPU upload does not have to do it synchronously
    await (tex.image as HTMLImageElement).decode();
  } catch (err) {
    throw new AssetLoadError(file, err);
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

async function loadPbrSet(prefix: string, rx: number, ry: number): Promise<PbrTextureSet> {
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTexture(`${prefix}_diff.webp`, rx, ry, true),
    loadTexture(`${prefix}_nor.webp`, rx, ry, false),
    loadTexture(`${prefix}_rough.webp`, rx, ry, false),
  ]);
  return { map, normalMap, roughnessMap };
}

/** The atlas that procedural fretboards, frets, nuts and strings are drawn with. */
async function loadGuitarDetailMaps(): Promise<GuitarDetailMaps> {
  const [map, normalMap, roughnessMetalnessMap] = await Promise.all([
    loadTexture('guitar_detail_diff.webp', 1, 1, true),
    loadTexture('guitar_detail_nor.webp', 1, 1, false),
    loadTexture('guitar_detail_orm.webp', 1, 1, false),
  ]);
  return { map, normalMap, roughnessMetalnessMap };
}

/**
 * Canonical guitar normaliser shared by the boot spinner, launch preview, POV and TPS rigs:
 * headstock = +X, body = -X, low-E / upper horn = +Y, front face (strings) = +Z, centred on the
 * origin and scaled to `targetMeters` long. The returned spec is measured from the model itself,
 * and models that ship without strings or frets get procedural ones parented under the root so
 * every clone carries them.
 */
export function normalizeGuitar(
  id: GuitarId,
  raw: THREE.Group,
  targetMeters = id === 'bass' ? 1.12 : 1.0
): NormalizedGuitarAsset {
  const root = new THREE.Group();
  raw.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(raw);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  raw.position.sub(center);

  const orientPivot = new THREE.Group();
  orientPivot.rotation.order = 'ZYX';
  orientPivot.add(raw);
  if (id === 'ibanez') {
    orientPivot.rotation.set(Math.PI / 2, 0, Math.PI);
  } else {
    orientPivot.rotation.set(0, 0, -Math.PI / 2);
  }
  orientPivot.scale.setScalar(targetMeters / Math.max(size.x, size.y, size.z, 0.001));
  root.add(orientPivot);
  root.updateMatrixWorld(true);

  box.setFromObject(root).getCenter(center);
  orientPivot.position.sub(center);
  root.updateMatrixWorld(true);
  box.translate(center.negate());

  const { spec, detail } = analyzeGuitar(id, root, box);
  if (detail) root.add(detail);
  joinPropMaterialClasses(root);
  return { id, root, spec };
}

/** Sum of a vertex's skin weights that belong to the given skeleton bone indices. */
function skinWeightOn(geo: THREE.BufferGeometry, vertex: number, boneIndices: ReadonlySet<number>): number {
  const skinIdx = geo.attributes.skinIndex;
  const skinWt = geo.attributes.skinWeight;
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    if (boneIndices.has(Math.round(skinIdx.getComponent(vertex, k)))) sum += skinWt.getComponent(vertex, k);
  }
  return sum;
}

function boneIndexSet(mesh: THREE.SkinnedMesh, names: ReadonlySet<string>): Set<number> {
  const out = new Set<number>();
  mesh.skeleton.bones.forEach((b, idx) => {
    if (names.has(b.name)) out.add(idx);
  });
  return out;
}

interface SleeveExtent {
  origin: THREE.Vector3;
  axis: THREE.Vector3;
  /** Distance along the upper arm (from the shoulder joint) that the slanted hem covers all the way round. */
  hem: number;
}

const HEM_SECTORS = 6;

/** Measures how far down each upper arm the short sleeve reaches, from the suit's own skinning. */
function measureSleeves(root: THREE.Group, suitMesh: THREE.SkinnedMesh): SleeveExtent[] {
  const sleeves: SleeveExtent[] = [];
  const v = new THREE.Vector3();
  for (const side of ['Left', 'Right']) {
    const arm = root.getObjectByName(`${side}Arm`);
    const fore = root.getObjectByName(`${side}ForeArm`);
    if (!arm || !fore) continue;
    const origin = arm.getWorldPosition(new THREE.Vector3());
    const axis = fore.getWorldPosition(new THREE.Vector3()).sub(origin).normalize();
    const suitArmBones = boneIndexSet(suitMesh, new Set([`${side}Arm`]));
    // The hem is an open edge: its vertices are the last ones of the sleeve in each direction around the arm.
    const hemBySector = new Float32Array(HEM_SECTORS);
    for (let i = 0; i < suitMesh.geometry.attributes.position.count; i++) {
      if (skinWeightOn(suitMesh.geometry, i, suitArmBones) < 0.4) continue;
      suitMesh.getVertexPosition(i, v).applyMatrix4(suitMesh.matrixWorld);
      const along = v.sub(origin).dot(axis);
      v.addScaledVector(axis, -along);
      const angle = Math.atan2(v.z, v.x * axis.y - v.y * axis.x);
      const sector = Math.min(HEM_SECTORS - 1, Math.floor(((angle + Math.PI) / (2 * Math.PI)) * HEM_SECTORS));
      hemBySector[sector] = Math.max(hemBySector[sector], along);
    }
    const covered = hemBySector.filter((along) => along > 0);
    const hem = covered.length > 0 ? Math.min(...covered) : 0;
    sleeves.push({ origin, axis, hem });
  }
  return sleeves;
}

/**
 * MakeHuman rigs ship a full nude body under the clothes. Skin that is covered by the suit
 * pokes through it as soon as a joint bends, so covered body triangles are removed up front.
 */
function stripCoveredMakeHumanGeometry(root: THREE.Group): void {
  const bodyMesh = root.getObjectByName('Human') as THREE.SkinnedMesh | undefined;
  const suitMesh = root.getObjectByName('Humanfemale_casualsuit01') as THREE.SkinnedMesh | undefined;
  if (!bodyMesh?.isSkinnedMesh || !suitMesh?.isSkinnedMesh) return;

  const v = new THREE.Vector3();
  const coveredBones = new Set<string>([
    'Hips',
    'Spine',
    'Spine1',
    'Spine2',
    'LeftShoulder',
    'RightShoulder',
    'LeftUpLeg',
    'RightUpLeg',
    'LeftLeg',
    'RightLeg',
    'LeftFoot',
    'RightFoot',
    'LeftToeBase',
    'RightToeBase',
  ]);
  // The suit is lofted off the body in its shader, so stop the cut slightly short of the hem
  const HEM_INSET = 0.012;
  const UPPER_ARM_RADIUS = 0.085;

  if (bodyMesh.skeleton && bodyMesh.geometry.index) {
    const coverIdx = boneIndexSet(bodyMesh, coveredBones);
    const sleeves = measureSleeves(root, suitMesh);

    const geo = bodyMesh.geometry.clone();
    const idxAttr = geo.index!;
    const vertHidden = new Uint8Array(geo.attributes.position.count);
    const vertBareArm = new Uint8Array(vertHidden.length);

    for (let i = 0; i < vertHidden.length; i++) {
      const cw = skinWeightOn(geo, i, coverIdx);
      bodyMesh.getVertexPosition(i, v).applyMatrix4(bodyMesh.matrixWorld);
      const nearOpenCollar = Math.abs(v.x) < 0.11 && v.y > 1.35;
      const inFootZone = v.y < 0.125;
      let underSleeve = false;
      for (const sleeve of sleeves) {
        // Rest-pose test: inside the upper-arm cylinder, between the shoulder joint and the hem
        const dx = v.x - sleeve.origin.x;
        const dy = v.y - sleeve.origin.y;
        const dz = v.z - sleeve.origin.z;
        const alongArm = dx * sleeve.axis.x + dy * sleeve.axis.y + dz * sleeve.axis.z;
        const radialSq = dx * dx + dy * dy + dz * dz - alongArm * alongArm;
        if (alongArm >= sleeve.hem - HEM_INSET && radialSq < UPPER_ARM_RADIUS * UPPER_ARM_RADIUS) vertBareArm[i] = 1;
        if (alongArm > -0.04 && alongArm < sleeve.hem - HEM_INSET && radialSq < UPPER_ARM_RADIUS * UPPER_ARM_RADIUS) {
          underSleeve = true;
        }
      }
      if (!nearOpenCollar && (cw >= 0.58 || underSleeve || inFootZone)) {
        vertHidden[i] = 1;
      }
    }

    const kept: number[] = [];
    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      const b = idxAttr.getX(i + 1);
      const c = idxAttr.getX(i + 2);
      const hidden = vertHidden[a] + vertHidden[b] + vertHidden[c];
      // The skin mesh is coarse: at the sleeve hem a partly covered triangle stays, or the cut leaves a sawtooth of gaps
      const crossesHem = hidden === 2 && vertBareArm[a] + vertBareArm[b] + vertBareArm[c] > 0;
      if (hidden < 2 || crossesHem) {
        kept.push(a, b, c);
      }
    }
    geo.setIndex(kept);
    bodyMesh.geometry = geo;
  }

  if (suitMesh.geometry.index) {
    const sGeo = suitMesh.geometry.clone();
    const sIdx = sGeo.index!;
    const footVert = new Uint8Array(sGeo.attributes.position.count);
    for (let i = 0; i < footVert.length; i++) {
      suitMesh.getVertexPosition(i, v).applyMatrix4(suitMesh.matrixWorld);
      if (v.y < 0.072) footVert[i] = 1;
    }
    const keptSuit: number[] = [];
    for (let i = 0; i < sIdx.count; i += 3) {
      const a = sIdx.getX(i);
      const b = sIdx.getX(i + 1);
      const c = sIdx.getX(i + 2);
      if (!(footVert[a] && footVert[b] && footVert[c])) {
        keptSuit.push(a, b, c);
      }
    }
    sGeo.setIndex(keptSuit);
    suitMesh.geometry = sGeo;
  }
}

// Shared by every barefoot rig (hero, drummer, crowd): one upper + one sole mesh per foot.
let stageBootGeometries: { upper: THREE.BufferGeometry; sole: THREE.BufferGeometry } | null = null;
const stageBootLeather = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.5, metalness: 0.08 });
const stageBootSole = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.9, metalness: 0.02 });

/**
 * Rounded ankle boot in foot space: origin at the ankle joint (7.2 cm above the sole), toes toward +Z.
 */
function getStageBootGeometries(): { upper: THREE.BufferGeometry; sole: THREE.BufferGeometry } {
  if (stageBootGeometries) return stageBootGeometries;
  const vamp = new THREE.CapsuleGeometry(0.046, 0.13, 4, 12).rotateX(Math.PI / 2).scale(1, 0.72, 1).translate(0, -0.026, 0.068);
  // Tall shaft: the suit's trouser hem stops mid-shin, so the boot must fill the leg opening
  const shaft = new THREE.CylinderGeometry(0.052, 0.047, 0.22, 14).translate(0, 0.08, -0.006);
  const heelCounter = new THREE.SphereGeometry(0.049, 12, 8).scale(1, 0.85, 1).translate(0, -0.022, -0.012);
  const upper = mergeGeometries([vamp, shaft, heelCounter]);
  const sole = new THREE.CapsuleGeometry(0.053, 0.15, 3, 12).rotateX(Math.PI / 2).scale(1, 0.24, 1).translate(0, -0.059, 0.07);
  for (const part of [vamp, shaft, heelCounter]) part.dispose();
  stageBootGeometries = { upper, sole };
  return stageBootGeometries;
}

function attachStageFootwearIfBarefoot(root: THREE.Group): void {
  let hasShoes = false;
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && /shoe|boot/i.test(m.name)) hasShoes = true;
  });
  if (hasShoes) return;

  root.updateMatrixWorld(true);
  stripCoveredMakeHumanGeometry(root);

  const bootGeo = getStageBootGeometries();
  const footWorldQuat = new THREE.Quaternion();
  for (const side of ['Left', 'Right'] as const) {
    const foot = root.getObjectByName(`${side}Foot`);
    if (!foot) continue;

    const existing = foot.getObjectByName(`CustomStageBoot_${side}`);
    if (existing) foot.remove(existing);

    const boot = new THREE.Group();
    boot.name = `CustomStageBoot_${side}`;
    // Cancel the foot bone's rest orientation so the boot is authored upright in world axes
    boot.quaternion.copy(foot.getWorldQuaternion(footWorldQuat).invert());
    boot.add(new THREE.Mesh(bootGeo.upper, stageBootLeather), new THREE.Mesh(bootGeo.sole, stageBootSole));
    foot.add(boot);
  }
}

const UNTEXTURED_SKIN_TONE = 0xc08e74;

// MetaPerson shirts carry a baked vendor logotype on the chest (UV rect, top-left origin).
const VENDOR_LOGO_RECT = { x0: 0.485, y0: 0.57, x1: 0.735, y1: 0.67 };
const cleanedShirtTextures = new WeakMap<object, THREE.Texture>();

/**
 * Returns a copy of a MetaPerson shirt albedo with the chest logotype painted out by blending the
 * fabric rows just above and below it. Costs one small canvas pass per source image, once.
 */
function getShirtTextureWithoutVendorLogo(source: THREE.Texture): THREE.Texture {
  const image = source.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!image || !image.width || !image.height) return source;
  const cached = cleanedShirtTextures.get(image);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;
  ctx.drawImage(image, 0, 0);

  const x0 = Math.floor(VENDOR_LOGO_RECT.x0 * canvas.width);
  const y0 = Math.floor(VENDOR_LOGO_RECT.y0 * canvas.height);
  const w = Math.ceil((VENDOR_LOGO_RECT.x1 - VENDOR_LOGO_RECT.x0) * canvas.width);
  const h = Math.ceil((VENDOR_LOGO_RECT.y1 - VENDOR_LOGO_RECT.y0) * canvas.height);
  const patch = ctx.getImageData(x0, y0, w, h);
  const px = patch.data;
  const lastRow = (h - 1) * w * 4;
  for (let x = 0; x < w; x++) {
    for (let y = 1; y < h - 1; y++) {
      const t = y / (h - 1);
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        px[o + c] = px[x * 4 + c] * (1 - t) + px[lastRow + x * 4 + c] * t;
      }
    }
  }
  ctx.putImageData(patch, x0, y0);

  const cleaned = new THREE.CanvasTexture(canvas);
  cleaned.colorSpace = source.colorSpace;
  cleaned.flipY = source.flipY;
  cleaned.wrapS = source.wrapS;
  cleaned.wrapT = source.wrapT;
  cleaned.anisotropy = source.anisotropy;
  cleanedShirtTextures.set(image, cleaned);
  return cleaned;
}

function configureHumanMaterials(root: THREE.Group, isHero: boolean): void {
  attachStageFootwearIfBarefoot(root);
  const isMetaPersonRig = root.getObjectByName('AvatarBody') !== undefined;
  const neverShown: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (NEVER_SHOWN_INNER_MESHES.has(mesh.name)) {
      neverShown.push(mesh);
      return;
    }

    mesh.castShadow = isHero;
    mesh.receiveShadow = isHero;
    mesh.frustumCulled = false;

    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat) return;

    if (isMetaPersonRig && mesh.name === 'outfit_top' && mat.map) {
      mat.map = getShirtTextureWithoutVendorLogo(mat.map);
    }

    const lower = (mat.name || mesh.name).toLowerCase();
    const isSkin = lower.includes('body') || lower.includes('head') || lower.includes('skin');
    const isEye = lower.includes('eye');

    if (isSkin) {
      mat.roughness = mat.roughnessMap ? 0.9 : 0.56;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.45;
      // Rigs shipped without a skin albedo would otherwise render as chalk-white mannequins
      if (!mat.map) {
        const headBone = root.getObjectByName('Head');
        if (headBone && (mesh as THREE.SkinnedMesh).isSkinnedMesh && !mesh.geometry.attributes.uv) {
          applyProceduralFace(mesh as THREE.SkinnedMesh, headBone, UNTEXTURED_SKIN_TONE);
        } else {
          mat.color.setHex(UNTEXTURED_SKIN_TONE);
        }
      }
      if (mat.normalScale) mat.normalScale.set(0.75, 0.75);
    } else if (isEye) {
      mat.roughness = 0.12;
      mat.envMapIntensity = 1.1;
    } else {
      mat.roughness = Math.max(0.78, mat.roughness || 0.85);
      mat.metalness = Math.min(0.1, mat.metalness || 0.0);
      mat.envMapIntensity = 0.55;
      if (/casualsuit/i.test(lower) && !mat.userData.__suitLoftApplied) {
        mat.userData.__suitLoftApplied = true;
        mat.customProgramCacheKey = () => 'suit-loft-v2';
        mat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader.replace(
            'mvPosition = modelViewMatrix * mvPosition;',
            'mvPosition = modelViewMatrix * mvPosition;\nmvPosition.xyz += normalize(transformedNormal) * 0.014;'
          );
        };
      }
    }
    // Last, so that everything above saw the material as it was shipped
    joinPersonMaterialClass(mat);
    mat.needsUpdate = true;
  });
  // Taken out rather than hidden: the warm-up draws hidden things as well, so a mesh that is never
  // shown would still cost its vertex buffers, its textures and, where its material is like no
  // other, a shader program of its own. Nothing of it has reached the GPU yet.
  for (const mesh of neverShown) mesh.removeFromParent();
}

function computeRestOffsets(targetRoot: THREE.Object3D, sourceRoot: THREE.Object3D): Map<string, THREE.Quaternion> {
  targetRoot.updateMatrixWorld(true);
  sourceRoot.updateMatrixWorld(true);

  const offsets = new Map<string, THREE.Quaternion>();
  const mq = new THREE.Quaternion();
  const xq = new THREE.Quaternion();

  for (const bn of MIXAMO_BONES) {
    const mb = targetRoot.getObjectByName(bn);
    const xb =
      sourceRoot.getObjectByName(bn) ??
      sourceRoot.getObjectByName(`mixamorig${bn}`) ??
      sourceRoot.getObjectByName(`mixamorig:${bn}`);
    if (!mb || !xb) continue;
    mb.getWorldQuaternion(mq);
    xb.getWorldQuaternion(xq);
    offsets.set(bn, xq.clone().invert().multiply(mq));
  }
  return offsets;
}

function retargetClipFast(
  targetRig: THREE.Object3D,
  offsets: Map<string, THREE.Quaternion>,
  sourceRoot: THREE.Object3D,
  srcClip: THREE.AnimationClip,
  fps = 10
): THREE.AnimationClip {
  const srcMixer = new THREE.AnimationMixer(sourceRoot);
  const action = srcMixer.clipAction(srcClip);
  action.play();

  const duration = Math.min(srcClip.duration || 2.0, 2.5);
  const steps = Math.max(8, Math.round(duration * fps));
  const times: number[] = [];
  const quats = new Map<string, number[]>();
  const targetBones = new Map<string, THREE.Object3D>();
  const sourceBones = new Map<string, THREE.Object3D>();

  for (const bn of MIXAMO_BONES) {
    const mb = targetRig.getObjectByName(bn);
    const xb =
      sourceRoot.getObjectByName(bn) ??
      sourceRoot.getObjectByName(`mixamorig${bn}`) ??
      sourceRoot.getObjectByName(`mixamorig:${bn}`);
    if (mb && xb && offsets.has(bn)) {
      quats.set(bn, []);
      targetBones.set(bn, mb);
      sourceBones.set(bn, xb);
    }
  }

  const xWQ = new THREE.Quaternion();
  const pWQ = new THREE.Quaternion();
  const targetWQ = new THREE.Quaternion();
  const targetLQ = new THREE.Quaternion();

  for (let s = 0; s <= steps; s++) {
    const t = (s / steps) * duration;
    times.push(t);
    srcMixer.setTime(t);
    sourceRoot.updateMatrixWorld(true);

    for (const [bn, arr] of quats) {
      const mb = targetBones.get(bn)!;
      const xb = sourceBones.get(bn)!;
      const off = offsets.get(bn)!;
      if (!mb.parent) continue;

      xb.getWorldQuaternion(xWQ);
      targetWQ.copy(xWQ).multiply(off);
      mb.parent.getWorldQuaternion(pWQ);
      targetLQ.copy(pWQ).invert().multiply(targetWQ);

      mb.quaternion.copy(targetLQ);
      arr.push(targetLQ.x, targetLQ.y, targetLQ.z, targetLQ.w);
    }
  }

  srcMixer.stopAllAction();
  const tracks: THREE.KeyframeTrack[] = [];
  for (const [bn, vals] of quats) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bn}.quaternion`, times, vals));
  }
  return new THREE.AnimationClip(srcClip.name, duration, tracks);
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
}

/** Share of the loader's 0-100 progress range spent downloading; the rest is CPU preparation. */
const DOWNLOAD_PROGRESS_SHARE = 62;
/** The three people the audience is made of. */
const CROWD_MODEL_FILES = ['crowd_lead.glb', 'crowd_woman.glb', 'crowd_casual.glb'] as const;

/**
 * Loads and prepares what the first screen shows: the selected guitar, character and venue, the
 * backing band with its bass and the stage dressing. Downloads run concurrently, each preparation
 * step waits for its own files only, and the steps are cut into slices of a few milliseconds, so
 * the boot screen keeps animating throughout. Everything else is left to the bundle's async
 * getters; the audience, which the stage cannot be entered without, starts downloading as soon as
 * the first screen's files are in.
 *
 * Rejects with an {@link AssetLoadError} when a file cannot be fetched; calling again retries only
 * what failed.
 */
export async function loadFirstScreenBundle(
  initialGuitarId: GuitarId,
  initialVenueId: VenueId,
  initialCharId: CharacterId,
  onStratReady: (strat: NormalizedGuitarAsset) => void,
  onProgress: (pct: number, status: string) => void
): Promise<StageAssets> {
  const initialCharEntry = CHARACTER_CATALOG.find((c) => c.id === initialCharId) ?? CHARACTER_CATALOG[0];

  let reportedPct = 0;
  const report = (pct: number, status: string): void => {
    reportedPct = Math.max(reportedPct, pct);
    onProgress(reportedPct, status);
  };

  // 1. Start every download at once and report each one as it lands
  let downloadsStarted = 0;
  let downloadsDone = 0;
  const tracked = <T>(download: Promise<T>): Promise<T> => {
    downloadsStarted++;
    return download.then((value) => {
      downloadsDone++;
      report(
        (downloadsDone / downloadsStarted) * DOWNLOAD_PROGRESS_SHARE,
        `Downloading stage assets (${downloadsDone}/${downloadsStarted})...`
      );
      return value;
    });
  };

  report(1, 'Downloading stage assets...');
  const guitarFile = (id: GuitarId): string => (GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0]).modelFile;
  // The Stratocaster doubles as the boot spinner and the bassist needs a bass, whatever the lead plays
  const firstGuitarIds = [...new Set<GuitarId>(['strat', initialGuitarId, 'bass'])];
  const guitarDownloads = new Map(firstGuitarIds.map((id) => [id, tracked(loadModel(guitarFile(id)))]));
  const downloads = {
    anim: tracked(loadModel('animations.glb')),
    hero: tracked(loadModel(initialCharEntry.modelFile)),
    bassist: tracked(loadModel('band_bassist.glb')),
    drummer: tracked(loadModel('band_drummer.glb')),
    amp: tracked(loadModel('amp_cab.glb')),
    flood: tracked(loadModel('stage_floodlight.glb')),
    wood: tracked(loadPbrSet('stage_wood', 6, 4)),
    concrete: tracked(loadPbrSet('arena_concrete', 14, 14)),
    guitarDetail: tracked(loadGuitarDetailMaps()),
    env: tracked(loadVenueHdr(initialVenueId)),
  };
  // Mark every download as handled now, so one failure surfaces through the awaits below instead
  // of leaving the others as unhandled rejections
  const everyDownload: Promise<unknown>[] = [...guitarDownloads.values(), ...Object.values(downloads)];
  for (const download of everyDownload) download.catch(() => undefined);

  const prefetch = async (asset: DeferredAsset): Promise<void> => {
    const paths =
      asset.kind === 'guitar'
        ? [`models/${guitarFile(asset.id)}`]
        : asset.kind === 'character'
          ? [`models/${(CHARACTER_CATALOG.find((c) => c.id === asset.id) ?? CHARACTER_CATALOG[0]).modelFile}`]
          : asset.kind === 'venue'
            ? [`env/${venueHdrFile(asset.id)}`]
            : CROWD_MODEL_FILES.map((file) => `models/${file}`);
    // A file that is parsed already (some people play two parts, and the player may have picked a
    // venue before its turn came) is not fetched for a second time
    const missing = paths.filter((path) => !parsedPaths.has(path));
    await Promise.all(missing.map((path) => fetchBytes(path, 'low').catch(() => undefined)));
  };
  void Promise.all(everyDownload).then(
    () => {
      bootReport.mark('first-screen-downloaded');
      void prefetch({ kind: 'crowd' });
    },
    () => undefined
  );

  const slice = createWorkSlicer();
  const allGuitars = new Map<GuitarId, NormalizedGuitarAsset>();
  const guitarDownload = (id: GuitarId): Promise<RawGltf> => guitarDownloads.get(id) ?? loadModel(guitarFile(id));

  // Small, and requested together with the guitar that needs it first: it does not hold the boot spinner back
  provideGuitarDetailMaps(await downloads.guitarDetail);
  const stratAsset = normalizeGuitar('strat', (await guitarDownload('strat')).scene.clone(true));
  allGuitars.set('strat', stratAsset);
  onStratReady(stratAsset);

  // 2. CPU preparation, sliced so no single step holds the main thread for long
  const prepSteps = firstGuitarIds.length + 4;
  let prepDone = 1;
  const stepDone = async (status: string): Promise<void> => {
    prepDone++;
    report(DOWNLOAD_PROGRESS_SHARE + (prepDone / prepSteps) * (100 - DOWNLOAD_PROGRESS_SHARE), status);
    await slice();
  };

  for (const id of firstGuitarIds) {
    if (allGuitars.has(id)) continue;
    allGuitars.set(id, normalizeGuitar(id, (await guitarDownload(id)).scene.clone(true)));
    await stepDone('Tuning the guitars...');
  }

  const animGltf = await downloads.anim;
  const findClip = (name: string): THREE.AnimationClip =>
    animGltf.animations.find((c) => c.name === name) ?? animGltf.animations[0];

  const rigHeroCharacter = async (
    entry: CharacterCatalogItem,
    raw: RawGltf,
    pause: () => Promise<void>
  ): Promise<LoadedCharacterAsset> => {
    const template = cloneHumanSceneWithIndependentMaterials(raw.scene);
    configureHumanMaterials(template, true);
    await pause();
    buildTorsoSurfaceMap(template, `hero_${entry.id}`);
    prewarmCharacterHeadFit(template);
    await pause();

    const scratch = SkeletonUtils.clone(template) as THREE.Group;
    const offsets = computeRestOffsets(scratch, animGltf.scene);
    const idle = retargetClipFast(scratch, offsets, animGltf.scene, findClip('idle'), 10);
    const walk = retargetClipFast(scratch, offsets, animGltf.scene, findClip('walk'), 12);
    await pause();
    const run = retargetClipFast(scratch, offsets, animGltf.scene, findClip('run'), 12);
    const agree = retargetClipFast(scratch, offsets, animGltf.scene, findClip('agree'), 10);
    return { id: entry.id, template, clips: { idle, walk, run, agree } };
  };

  const buildIdleClip = (template: THREE.Group): THREE.AnimationClip => {
    const scratch = SkeletonUtils.clone(template) as THREE.Group;
    const offsets = computeRestOffsets(scratch, animGltf.scene);
    return retargetClipFast(scratch, offsets, animGltf.scene, findClip('idle'), 8);
  };

  const allCharacters = new Map<CharacterId, LoadedCharacterAsset>();
  const initialCharacter = await rigHeroCharacter(initialCharEntry, await downloads.hero, slice);
  allCharacters.set(initialCharacter.id, initialCharacter);
  await stepDone('Setting up the backing band...');

  const bassistTemplate = cloneHumanSceneWithIndependentMaterials((await downloads.bassist).scene);
  configureHumanMaterials(bassistTemplate, true);
  buildTorsoSurfaceMap(bassistTemplate, 'band_bassist');
  const bassistClip = buildIdleClip(bassistTemplate);
  await stepDone('Rigging the drummer...');

  const drummerTemplate = cloneHumanSceneWithIndependentMaterials((await downloads.drummer).scene);
  configureHumanMaterials(drummerTemplate, false);
  const drummerClip = buildIdleClip(drummerTemplate);
  await stepDone('Building the stage...');

  await prewarmStageTextures(slice);
  const ampCab = (await downloads.amp).scene;
  const stageFloodlight = (await downloads.flood).scene;
  enableShadows(ampCab);
  enableShadows(stageFloodlight);

  const allVenueEnvs = new Map<VenueId, THREE.Texture>([[initialVenueId, await downloads.env]]);
  await stepDone('Building the stage...');

  // 3. Deferred assets: fetched and prepared the first time they are asked for
  const pendingGuitars = new Map<GuitarId, Promise<NormalizedGuitarAsset>>();
  const getGuitar = (id: GuitarId): Promise<NormalizedGuitarAsset> => {
    const resident = allGuitars.get(id);
    if (resident) return Promise.resolve(resident);
    let pending = pendingGuitars.get(id);
    if (!pending) {
      pending = loadModel(guitarFile(id))
        .then((raw) => {
          const asset = normalizeGuitar(id, raw.scene.clone(true));
          allGuitars.set(id, asset);
          return asset;
        })
        .finally(() => pendingGuitars.delete(id));
      pendingGuitars.set(id, pending);
    }
    return pending;
  };

  let pendingCrowd: Promise<THREE.Group[]> | null = null;
  const getCrowdTemplates = (): Promise<THREE.Group[]> => {
    pendingCrowd ??= Promise.all(CROWD_MODEL_FILES.map((file) => loadModel(file)))
      .then(async (raws) => {
        const templates: THREE.Group[] = [];
        for (const raw of raws) {
          const template = cloneHumanSceneWithIndependentMaterials(raw.scene);
          configureHumanMaterials(template, false);
          templates.push(template);
          await yieldToMain();
        }
        return templates;
      })
      .catch((err: unknown) => {
        pendingCrowd = null;
        throw err;
      });
    return pendingCrowd;
  };

  const pendingCharacters = new Map<CharacterId, Promise<LoadedCharacterAsset>>();
  const getCharacter = (id: CharacterId): Promise<LoadedCharacterAsset> => {
    const resident = allCharacters.get(id);
    if (resident) return Promise.resolve(resident);
    let pending = pendingCharacters.get(id);
    if (!pending) {
      const entry = CHARACTER_CATALOG.find((c) => c.id === id) ?? CHARACTER_CATALOG[0];
      pending = loadModel(entry.modelFile)
        .then((raw) => rigHeroCharacter(entry, raw, yieldToMain))
        .then((asset) => {
          allCharacters.set(id, asset);
          return asset;
        })
        .finally(() => pendingCharacters.delete(id));
      pendingCharacters.set(id, pending);
    }
    return pending;
  };

  const pendingVenueEnvs = new Map<VenueId, Promise<THREE.Texture>>();
  const getVenueEnv = (id: VenueId): Promise<THREE.Texture> => {
    const resident = allVenueEnvs.get(id);
    if (resident) return Promise.resolve(resident);
    let pending = pendingVenueEnvs.get(id);
    if (!pending) {
      pending = loadVenueHdr(id)
        .then((tex) => {
          allVenueEnvs.set(id, tex);
          return tex;
        })
        .finally(() => pendingVenueEnvs.delete(id));
      pendingVenueEnvs.set(id, pending);
    }
    return pending;
  };

  const getGuitarSync = (id: GuitarId): NormalizedGuitarAsset => allGuitars.get(id) ?? stratAsset;
  const getCharacterSync = (id: CharacterId): LoadedCharacterAsset => allCharacters.get(id) ?? initialCharacter;
  const envTexture = allVenueEnvs.get(initialVenueId)!;
  const getVenueEnvSync = (id: VenueId): THREE.Texture => allVenueEnvs.get(id) ?? envTexture;

  return {
    initialCharacter,
    initialGuitar: getGuitarSync(initialGuitarId),
    initialVenueId,
    ampCab,
    stageFloodlight,
    stageWoodPBR: await downloads.wood,
    arenaConcretePBR: await downloads.concrete,
    envTexture,
    secondary: {
      bassistTemplate,
      bassistClip,
      drummerTemplate,
      drummerClip,
      bassGuitar: getGuitarSync('bass'),
    },
    allGuitars,
    allCharacters,
    allVenueEnvs,
    getGuitarSync,
    getVenueEnvSync,
    getCharacterSync,
    getGuitar,
    getVenueEnv,
    getCharacter,
    getCrowdTemplates,
    prefetch,
  };
}
