import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import { prewarmCharacterHeadFit, type CharacterId } from './CharacterCustomizer';
import { buildTorsoSurfaceMap } from './GuitarStrap';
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
  { id: 'hall', name: 'Arena Hall', subtitle: 'Grand Stage · Tiered Seating', hdrFile: 'music_hall_1k.hdr' },
  { id: 'club', name: 'Underground Club', subtitle: 'Intimate Brick · Warm Lights', hdrFile: 'club_1k.hdr' },
  { id: 'festival', name: 'Open-Air Night', subtitle: 'Outdoor Stadium · Night Sky', hdrFile: 'festival_1k.hdr' },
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

export interface GuitarGeometrySpec {
  length: number;
  nutX: number;
  fret12X: number;
  pickupX: number;
  bridgeX: number;
  frontZ: number;
  neckBackZ: number;
  neckBottomY: number;
  upperBoutY: number;
  lowerBoutY: number;
  upperStrapPin: THREE.Vector3;
  tailStrapPin: THREE.Vector3;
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
  crowdTemplates: Array<{ template: THREE.Group; clip: THREE.AnimationClip }>;
  bassGuitar: NormalizedGuitarAsset;
}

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
  allGuitars: ReadonlyMap<GuitarId, NormalizedGuitarAsset>;
  allCharacters: ReadonlyMap<CharacterId, LoadedCharacterAsset>;
  allVenueEnvs: ReadonlyMap<VenueId, THREE.Texture>;
  getGuitarSync: (id: GuitarId) => NormalizedGuitarAsset;
  getVenueEnvSync: (id: VenueId) => THREE.Texture;
  getCharacterSync: (id: CharacterId) => LoadedCharacterAsset;
  getGuitar: (id: GuitarId) => Promise<NormalizedGuitarAsset>;
  getVenueEnv: (id: VenueId) => Promise<THREE.Texture>;
  getCharacter: (id: CharacterId) => Promise<LoadedCharacterAsset>;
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

const HIDDEN_INNER_MESHES = new Set(['AvatarTeethLower', 'AvatarTeethUpper', 'Teeth', 'Tongue_Mesh', 'tongue01']);

const BASE = import.meta.env.BASE_URL;

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const rgbeLoader = new RGBELoader();

const rawGltfCache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();

function loadGltfCached(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const hit = rawGltfCache.get(url);
  if (hit) return hit;
  const prom = new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
    gltfLoader.load(url, (g) => resolve({ scene: g.scene, animations: g.animations }), undefined, reject);
  });
  rawGltfCache.set(url, prom);
  return prom;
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

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

function loadTexture(url: string, repeatX: number, repeatY: number, isColor: boolean): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    texLoader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 8;
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

async function loadPbrSet(prefix: string, rx: number, ry: number): Promise<PbrTextureSet> {
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTexture(`${BASE}textures/${prefix}_diff.webp`, rx, ry, true),
    loadTexture(`${BASE}textures/${prefix}_nor.webp`, rx, ry, false),
    loadTexture(`${BASE}textures/${prefix}_rough.webp`, rx, ry, false),
  ]);
  return { map, normalMap, roughnessMap };
}

/**
 * Canonical Guitar Normalizer shared across Boot Spinner, Launch Preview, POV, and TPS:
 *   Headstock = +X, Body = -X, Upper Horn/Low-E6 = +Y, Cutaway/Knobs = -Y, FrontFace = +Z
 * Also measures exact physical 3D strap pin coordinates at the upper horn/bout tip and tail center rim.
 */
export function normalizeGuitar(
  id: GuitarId,
  raw: THREE.Group,
  targetMeters = id === 'bass' ? 1.12 : 1.0
): NormalizedGuitarAsset {
  const root = new THREE.Group();
  raw.updateMatrixWorld(true);

  const preBox = new THREE.Box3().setFromObject(raw);
  const preCenter = new THREE.Vector3();
  const preSize = new THREE.Vector3();
  preBox.getCenter(preCenter);
  preBox.getSize(preSize);
  raw.position.sub(preCenter);

  const orientPivot = new THREE.Group();
  orientPivot.rotation.order = 'ZYX';
  orientPivot.add(raw);

  if (id === 'ibanez') {
    orientPivot.rotation.set(Math.PI / 2, 0, Math.PI);
  } else {
    orientPivot.rotation.set(0, 0, -Math.PI / 2);
  }

  const maxDim = Math.max(preSize.x, preSize.y, preSize.z, 0.001);
  const scale = targetMeters / maxDim;
  orientPivot.scale.setScalar(scale);
  root.add(orientPivot);
  root.updateMatrixWorld(true);

  const cBox = new THREE.Box3().setFromObject(root);
  const cCenter = new THREE.Vector3();
  cBox.getCenter(cCenter);
  orientPivot.position.sub(cCenter);
  root.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(root);
  const minX = finalBox.min.x;
  const maxX = finalBox.max.x;
  const len = maxX - minX;

  let neckMinY = -0.022;
  let neckMaxY = 0.022;
  let neckMinZ = -0.02;
  let bodyFrontZ = finalBox.max.z * 0.65;
  let upperBoutY = finalBox.max.y * 0.65;
  let lowerBoutMinY = -0.13;

  let bestHornScore = -999;
  const upperStrapPin = new THREE.Vector3(minX + len * 0.44, 0.115, 0);
  let bestTailScore = 999;
  const tailStrapPin = new THREE.Vector3(minX + 0.003, 0, 0);

  const neckVertsY: number[] = [];
  const neckVertsZ: number[] = [];
  const bodyVertsZ: number[] = [];
  const bodyVertsY: number[] = [];
  const v = new THREE.Vector3();

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat && 'envMapIntensity' in mat) {
      mat.envMapIntensity = 0.62;
      if (mat.color) mat.color.multiplyScalar(0.84);
      if (typeof mat.roughness === 'number') mat.roughness = Math.max(0.28, mat.roughness);
      mat.needsUpdate = true;
    }

    const posAttr = mesh.geometry?.attributes?.position;
    if (!posAttr) return;
    const sampleStep = Math.max(1, Math.floor(posAttr.count / 2400));
    for (let i = 0; i < posAttr.count; i += sampleStep) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      const t = (v.x - minX) / len;

      if (t > 0.56 && t < 0.78) {
        neckVertsY.push(v.y);
        neckVertsZ.push(v.z);
      } else if (t > 0.12 && t < 0.36) {
        bodyVertsZ.push(v.z);
        bodyVertsY.push(v.y);
      }

      if (t > 0.08 && t < 0.44 && v.y < lowerBoutMinY) {
        lowerBoutMinY = v.y;
      }

      // Upper horn tip / upper bout strap pin (t in [0.24, 0.50], upper rim y > 0.065)
      if (t >= 0.24 && t <= 0.50 && v.y > 0.065) {
        const hScore = v.x * 1.15 + v.y * 1.35;
        if (hScore > bestHornScore) {
          bestHornScore = hScore;
          upperStrapPin.copy(v);
        }
      }

      // Bottom tail center strap pin (t <= 0.06, near centerline |y| < 0.045)
      if (t <= 0.06 && Math.abs(v.y) < 0.045) {
        const tScore = v.x + Math.abs(v.y) * 0.5;
        if (tScore < bestTailScore) {
          bestTailScore = tScore;
          tailStrapPin.copy(v);
        }
      }
    }
  });

  if (neckVertsY.length > 8) {
    neckVertsY.sort((a, b) => a - b);
    neckVertsZ.sort((a, b) => a - b);
    neckMinY = neckVertsY[Math.floor(neckVertsY.length * 0.08)];
    neckMaxY = neckVertsY[Math.floor(neckVertsY.length * 0.92)];
    neckMinZ = neckVertsZ[Math.floor(neckVertsZ.length * 0.08)];
  }
  if (bodyVertsZ.length > 8) {
    bodyVertsZ.sort((a, b) => a - b);
    bodyVertsY.sort((a, b) => a - b);
    bodyFrontZ = bodyVertsZ[Math.floor(bodyVertsZ.length * 0.96)];
    upperBoutY = bodyVertsY[Math.floor(bodyVertsY.length * 0.95)];
  }

  return {
    id,
    root,
    spec: {
      length: len,
      nutX: minX + len * 0.8,
      fret12X: minX + len * 0.54,
      pickupX: minX + len * 0.28,
      bridgeX: minX + len * 0.16,
      frontZ: Math.max(0.025, bodyFrontZ),
      neckBackZ: Math.min(-0.015, neckMinZ),
      neckBottomY: Math.min(-0.018, (neckMinY - neckMaxY) * 0.5),
      upperBoutY: Math.max(0.11, upperBoutY),
      lowerBoutY: Math.max(0.11, Math.abs(lowerBoutMinY)),
      upperStrapPin,
      tailStrapPin,
    },
  };
}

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

  if (bodyMesh.skeleton && bodyMesh.geometry.index) {
    const coverIdx = new Set<number>();
    bodyMesh.skeleton.bones.forEach((b, idx) => {
      if (coveredBones.has(b.name)) coverIdx.add(idx);
    });

    const geo = bodyMesh.geometry.clone();
    const idxAttr = geo.index!;
    const skinIdx = geo.attributes.skinIndex;
    const skinWt = geo.attributes.skinWeight;
    const vertHidden = new Uint8Array(geo.attributes.position.count);

    for (let i = 0; i < vertHidden.length; i++) {
      let cw = 0;
      for (let k = 0; k < 4; k++) {
        const b = k === 0 ? skinIdx.getX(i) : k === 1 ? skinIdx.getY(i) : k === 2 ? skinIdx.getZ(i) : skinIdx.getW(i);
        const w = k === 0 ? skinWt.getX(i) : k === 1 ? skinWt.getY(i) : k === 2 ? skinWt.getZ(i) : skinWt.getW(i);
        if (coverIdx.has(Math.round(b))) cw += w;
      }
      bodyMesh.getVertexPosition(i, v).applyMatrix4(bodyMesh.matrixWorld);
      const nearOpenCollar = Math.abs(v.x) < 0.11 && v.y > 1.35;
      const inSleeveCrease = v.y > 1.24 && v.y < 1.46 && Math.abs(v.x) < 0.285 && Math.abs(v.x) > 0.115;
      const inFootZone = v.y < 0.125;
      if (!nearOpenCollar && (cw >= 0.58 || inSleeveCrease || inFootZone)) {
        vertHidden[i] = 1;
      }
    }

    const kept: number[] = [];
    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      const b = idxAttr.getX(i + 1);
      const c = idxAttr.getX(i + 2);
      const hideCount = vertHidden[a] + vertHidden[b] + vertHidden[c];
      if (hideCount < 2) {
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

function attachStageFootwearIfBarefoot(root: THREE.Group): void {
  let hasShoes = false;
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && /shoe|boot/i.test(m.name)) hasShoes = true;
  });
  if (hasShoes) return;

  root.updateMatrixWorld(true);
  stripCoveredMakeHumanGeometry(root);

  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x161619, roughness: 0.54, metalness: 0.1 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9, metalness: 0.05 });

  for (const side of ['Left', 'Right'] as const) {
    const foot = root.getObjectByName(`${side}Foot`);
    if (!foot) continue;

    const existing = foot.getObjectByName(`CustomStageBoot_${side}`);
    if (existing) foot.remove(existing);

    const boot = new THREE.Group();
    boot.name = `CustomStageBoot_${side}`;

    const fWorldQ = new THREE.Quaternion();
    foot.getWorldQuaternion(fWorldQ);
    boot.quaternion.copy(fWorldQ.invert());

    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.068, 0.245), leatherMat);
    bootUpper.position.set(0, -0.022, 0.072);
    bootUpper.castShadow = false;

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.051, 14, 10), leatherMat);
    toeCap.scale.set(1.0, 0.65, 1.35);
    toeCap.position.set(0, -0.03, 0.175);
    toeCap.castShadow = false;

    const ankleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.115, 14), leatherMat);
    ankleShaft.position.set(0, 0.022, -0.004);
    ankleShaft.castShadow = false;

    const rubberSole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.024, 0.265), soleMat);
    rubberSole.position.set(0, -0.06, 0.075);
    rubberSole.castShadow = false;

    boot.add(bootUpper, toeCap, ankleShaft, rubberSole);
    foot.add(boot);
  }
}

function configureHumanMaterials(root: THREE.Group, isHero: boolean): void {
  attachStageFootwearIfBarefoot(root);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (HIDDEN_INNER_MESHES.has(mesh.name)) {
      mesh.visible = false;
      return;
    }

    mesh.castShadow = isHero;
    mesh.receiveShadow = isHero;
    mesh.frustumCulled = false;

    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat) return;

    const lower = (mat.name || mesh.name).toLowerCase();
    const isSkin = lower.includes('body') || lower.includes('head') || lower.includes('skin');
    const isEye = lower.includes('eye');

    if (isSkin) {
      mat.roughness = mat.roughnessMap ? 0.9 : 0.56;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.45;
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
    mat.needsUpdate = true;
  });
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

/**
 * Loads, normalizes, retargets, and pre-bakes 100% of game assets upfront during the
 * spinning 3D Stratocaster 0% -> 100% boot screen, yielding frames between CPU steps
 * so the loader spins at a locked 60 FPS and gameplay has zero deferred loading stutters.
 */
export async function loadCompleteStageBundle(
  initialGuitarId: GuitarId,
  initialVenueId: VenueId,
  initialCharId: CharacterId,
  onStratReady: (strat: NormalizedGuitarAsset) => void,
  onProgress: (pct: number, status: string) => void
): Promise<StageAssets> {
  onProgress(2, 'Loading Stratocaster...');

  // 1. Load Stratocaster immediately so the 3D spinning loader model appears right away
  const stratItem = GUITAR_CATALOG[0];
  const stratRaw = await loadGltfCached(`${BASE}models/${stratItem.modelFile}`);
  const stratAsset = normalizeGuitar('strat', stratRaw.scene.clone(true));
  onStratReady(stratAsset);
  onProgress(8, 'Loading guitar collection...');
  await nextFrame();

  // Kick off remaining network downloads concurrently in background browser HTTP pipeline
  const animPromise = loadGltfCached(`${BASE}models/animations.glb`);
  const guitarPromises = GUITAR_CATALOG.slice(1).map((g) =>
    loadGltfCached(`${BASE}models/${g.modelFile}`).then((raw) => ({ item: g, raw }))
  );
  const charPromises = CHARACTER_CATALOG.map((c) =>
    loadGltfCached(`${BASE}models/${c.modelFile}`).then((raw) => ({ entry: c, raw }))
  );
  const drummerPromise = loadGltfCached(`${BASE}models/band_drummer.glb`);
  const crowdLeadPromise = loadGltfCached(`${BASE}models/crowd_lead.glb`);
  const crowdWomanPromise = loadGltfCached(`${BASE}models/crowd_woman.glb`);
  const ampPromise = loadGltfCached(`${BASE}models/amp_cab.glb`);
  const floodPromise = loadGltfCached(`${BASE}models/stage_floodlight.glb`);
  const woodPromise = loadPbrSet('stage_wood', 6, 4);
  const concretePromise = loadPbrSet('arena_concrete', 14, 14);
  const hdrPromises = VENUE_CATALOG.map((v) =>
    rgbeLoader.loadAsync(`${BASE}env/${v.hdrFile}`).then((tex) => ({ id: v.id, tex }))
  );

  // 2. Normalize all 7 guitars (8% -> 24%)
  const allGuitars = new Map<GuitarId, NormalizedGuitarAsset>();
  allGuitars.set('strat', stratAsset);
  const loadedGuitars = await Promise.all(guitarPromises);
  for (let i = 0; i < loadedGuitars.length; i++) {
    const { item, raw } = loadedGuitars[i];
    const norm = normalizeGuitar(item.id, raw.scene.clone(true));
    allGuitars.set(item.id, norm);
    onProgress(10 + Math.round(((i + 1) / loadedGuitars.length) * 14), `Tuning ${item.name}...`);
    await nextFrame();
  }

  // 3. Load animations & prepare all 4 playable characters + TorsoSurfaceMap + HeadFit (24% -> 52%)
  const animGltf = await animPromise;
  const findClip = (name: string): THREE.AnimationClip =>
    animGltf.animations.find((c) => c.name === name) ?? animGltf.animations[0];

  const allCharacters = new Map<CharacterId, LoadedCharacterAsset>();
  const loadedChars = await Promise.all(charPromises);
  for (let i = 0; i < loadedChars.length; i++) {
    const { entry, raw } = loadedChars[i];
    onProgress(26 + Math.round((i / loadedChars.length) * 24), `Rigging guitarist ${entry.name}...`);
    await nextFrame();

    const tpl = cloneHumanSceneWithIndependentMaterials(raw.scene);
    configureHumanMaterials(tpl, true);
    buildTorsoSurfaceMap(tpl, `hero_${entry.id}`);
    prewarmCharacterHeadFit(tpl);

    const scratch = SkeletonUtils.clone(tpl) as THREE.Group;
    const offsets = computeRestOffsets(scratch, animGltf.scene);
    const clips: HumanClips = {
      idle: retargetClipFast(scratch, offsets, animGltf.scene, findClip('idle'), 10),
      walk: retargetClipFast(scratch, offsets, animGltf.scene, findClip('walk'), 12),
      run: retargetClipFast(scratch, offsets, animGltf.scene, findClip('run'), 12),
      agree: retargetClipFast(scratch, offsets, animGltf.scene, findClip('agree'), 10),
    };
    allCharacters.set(entry.id, { id: entry.id, template: tpl, clips });
    onProgress(26 + Math.round(((i + 1) / loadedChars.length) * 26), `Ready: ${entry.name}`);
    await nextFrame();
  }

  const buildSingleIdleClip = (template: THREE.Group, fps = 8): THREE.AnimationClip => {
    const scratch = SkeletonUtils.clone(template) as THREE.Group;
    const offsets = computeRestOffsets(scratch, animGltf.scene);
    return retargetClipFast(scratch, offsets, animGltf.scene, findClip('idle'), fps);
  };

  // 4. Prepare Backing Band (Drummer + Bassist) & Crowd Templates (52% -> 74%)
  onProgress(54, 'Setting up drummer and backing band...');
  await nextFrame();

  const [bassistRaw, drummerRaw, crowdLeadRaw, crowdWomanRaw, crowdCasualRaw] = await Promise.all([
    loadGltfCached(`${BASE}models/band_bassist.glb`),
    drummerPromise,
    crowdLeadPromise,
    crowdWomanPromise,
    loadGltfCached(`${BASE}models/crowd_casual.glb`),
  ]);

  const bassistTemplate = cloneHumanSceneWithIndependentMaterials(bassistRaw.scene);
  configureHumanMaterials(bassistTemplate, true);
  buildTorsoSurfaceMap(bassistTemplate, 'band_bassist');
  const bassistClip = buildSingleIdleClip(bassistTemplate, 8);
  onProgress(60, 'Rigging stage drummer...');
  await nextFrame();

  const drummerTemplate = cloneHumanSceneWithIndependentMaterials(drummerRaw.scene);
  configureHumanMaterials(drummerTemplate, false);
  const drummerClip = buildSingleIdleClip(drummerTemplate, 8);
  onProgress(66, 'Assembling concert crowd...');
  await nextFrame();

  const crowdLeadTpl = cloneHumanSceneWithIndependentMaterials(crowdLeadRaw.scene);
  configureHumanMaterials(crowdLeadTpl, false);
  const crowdWomanTpl = cloneHumanSceneWithIndependentMaterials(crowdWomanRaw.scene);
  configureHumanMaterials(crowdWomanTpl, false);
  const crowdCasualTpl = cloneHumanSceneWithIndependentMaterials(crowdCasualRaw.scene);
  configureHumanMaterials(crowdCasualTpl, false);

  const crowdTemplates = [
    { template: crowdLeadTpl, clip: buildSingleIdleClip(crowdLeadTpl, 8) },
    { template: crowdWomanTpl, clip: buildSingleIdleClip(crowdWomanTpl, 8) },
    { template: crowdCasualTpl, clip: buildSingleIdleClip(crowdCasualTpl, 8) },
  ];
  onProgress(74, 'Surfacing stage & venues...');
  await nextFrame();

  // 5. Stage Props, PBR Maps, Procedural Textures, and All 3 Venue HDRIs (74% -> 88%)
  prewarmStageTextures();
  await nextFrame();

  const [ampGltf, floodGltf, stageWoodPBR, arenaConcretePBR, hdrEntries] = await Promise.all([
    ampPromise,
    floodPromise,
    woodPromise,
    concretePromise,
    Promise.all(hdrPromises),
  ]);

  for (const propRoot of [ampGltf.scene, floodGltf.scene]) {
    propRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  }

  const allVenueEnvs = new Map<VenueId, THREE.Texture>();
  for (const h of hdrEntries) {
    allVenueEnvs.set(h.id, h.tex);
  }

  onProgress(88, 'Building 3D concert arena...');
  await nextFrame();

  const getGuitarSync = (id: GuitarId): NormalizedGuitarAsset =>
    allGuitars.get(id) ?? allGuitars.get('strat')!;
  const getCharacterSync = (id: CharacterId): LoadedCharacterAsset =>
    allCharacters.get(id) ?? allCharacters.get('alex')!;
  const getVenueEnvSync = (id: VenueId): THREE.Texture =>
    allVenueEnvs.get(id) ?? allVenueEnvs.get('hall')!;

  const secondary: SecondaryStageAssets = {
    bassistTemplate,
    bassistClip,
    drummerTemplate,
    drummerClip,
    crowdTemplates,
    bassGuitar: getGuitarSync('bass'),
  };

  return {
    initialCharacter: getCharacterSync(initialCharId),
    initialGuitar: getGuitarSync(initialGuitarId),
    initialVenueId,
    ampCab: ampGltf.scene,
    stageFloodlight: floodGltf.scene,
    stageWoodPBR,
    arenaConcretePBR,
    envTexture: getVenueEnvSync(initialVenueId),
    secondary,
    allGuitars,
    allCharacters,
    allVenueEnvs,
    getGuitarSync,
    getVenueEnvSync,
    getCharacterSync,
    getGuitar: (id) => Promise.resolve(getGuitarSync(id)),
    getVenueEnv: (id) => Promise.resolve(getVenueEnvSync(id)),
    getCharacter: (id) => Promise.resolve(getCharacterSync(id)),
  };
}
