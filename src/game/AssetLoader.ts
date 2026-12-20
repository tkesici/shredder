import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';
import type { CharacterId } from './CharacterCustomizer';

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

export interface StageAssets {
  initialCharacter: LoadedCharacterAsset;
  initialGuitar: NormalizedGuitarAsset;
  initialVenueId: VenueId;
  ampCab: THREE.Group;
  stageFloodlight: THREE.Group;
  stageWoodPBR: PbrTextureSet;
  arenaConcretePBR: PbrTextureSet;
  envTexture: THREE.Texture;
  getGuitar: (id: GuitarId) => Promise<NormalizedGuitarAsset>;
  getVenueEnv: (id: VenueId) => Promise<THREE.Texture>;
  getCharacter: (id: CharacterId) => Promise<LoadedCharacterAsset>;
  buildCrowdClips: (template: THREE.Group, clipName: 'idle' | 'agree', fps?: number) => THREE.AnimationClip;
}

export interface SecondaryStageAssets {
  bassistTemplate: THREE.Group;
  bassistClip: THREE.AnimationClip;
  drummerTemplate: THREE.Group;
  drummerClip: THREE.AnimationClip;
  crowdTemplates: Array<{ template: THREE.Group; clip: THREE.AnimationClip }>;
  bassGuitar: NormalizedGuitarAsset;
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

function loadGltf(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  return new Promise((resolve, reject) => {
    gltfLoader.load(url, (g) => resolve({ scene: g.scene, animations: g.animations }), undefined, reject);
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
 * Canonical Guitar Normalizer shared across Launch Preview, POV, and TPS:
 *   Headstock = +X, Body = -X, Upper Horn/Low-E6 = +Y, Cutaway/Knobs = -Y, FrontFace = +Z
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
    const step = Math.max(1, Math.floor(posAttr.count / 900));
    for (let i = 0; i < posAttr.count; i += step) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      const t = (v.x - minX) / len;
      if (t > 0.56 && t < 0.78) {
        neckVertsY.push(v.y);
        neckVertsZ.push(v.z);
      } else if (t > 0.12 && t < 0.36) {
        bodyVertsZ.push(v.z);
        bodyVertsY.push(v.y);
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

  // Also strip open-toed flip-flop triangles below jean cuff (y < 0.072) so stage boots cleanly replace sandals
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
    const toe = root.getObjectByName(`${side}ToeBase`);
    if (!foot) continue;

    const existing = foot.getObjectByName(`CustomStageBoot_${side}`);
    if (existing) foot.remove(existing);

    const boot = new THREE.Group();
    boot.name = `CustomStageBoot_${side}`;

    const invFoot = new THREE.Matrix4().copy(foot.matrixWorld).invert();
    const toeLocal = new THREE.Vector3(0, 0.12, 0.02);
    if (toe) {
      toe.getWorldPosition(toeLocal).applyMatrix4(invFoot);
    }

    // Align boot local axes strictly with foot world orientation (Forward along +Z, Up along +Y relative to ground)
    const fWorldQ = new THREE.Quaternion();
    foot.getWorldQuaternion(fWorldQ);
    const invFQ = fWorldQ.clone().invert();
    boot.quaternion.copy(invFQ);

    const dir = new THREE.Vector3(toeLocal.x, 0, toeLocal.z).normalize();
    const yawQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1));
    void dir;
    void yawQ;

    // Grounded leather ankle boot wrapping heel (-0.055) -> toe tip (+0.205) and ankle shaft up into jeans cuff (+0.07)
    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.068, 0.245), leatherMat);
    bootUpper.position.set(0, -0.022, 0.072);
    bootUpper.castShadow = true;

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.051, 14, 10), leatherMat);
    toeCap.scale.set(1.0, 0.65, 1.35);
    toeCap.position.set(0, -0.03, 0.175);
    toeCap.castShadow = true;

    const ankleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.115, 14), leatherMat);
    ankleShaft.position.set(0, 0.022, -0.004);
    ankleShaft.castShadow = true;

    const rubberSole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.024, 0.265), soleMat);
    rubberSole.position.set(0, -0.06, 0.075);
    rubberSole.castShadow = true;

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
    mesh.receiveShadow = true;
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
      // Inflate layered MakeHuman clothing shell outward along skinned normal so body skin never clips through sleeves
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

/**
 * Retargets Mixamo animation clips onto a single temporary bone proxy so startup
 * never clones heavy skinned character geometry multiple times.
 */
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

export async function loadPrimaryStageAssets(
  initialGuitarId: GuitarId,
  initialVenueId: VenueId,
  initialCharId: CharacterId,
  onProgress?: (pct: number, msg: string) => void
): Promise<StageAssets> {
  const guitarCache = new Map<GuitarId, Promise<NormalizedGuitarAsset>>();
  const envCache = new Map<VenueId, Promise<THREE.Texture>>();
  const charCache = new Map<CharacterId, Promise<LoadedCharacterAsset>>();

  const animGltfPromise = loadGltf(`${BASE}models/animations.glb`);

  const getGuitar = (id: GuitarId): Promise<NormalizedGuitarAsset> => {
    const existing = guitarCache.get(id);
    if (existing) return existing;
    const item = GUITAR_CATALOG.find((g) => g.id === id) ?? GUITAR_CATALOG[0];
    const prom = loadGltf(`${BASE}models/${item.modelFile}`).then((g) => normalizeGuitar(item.id, g.scene));
    guitarCache.set(id, prom);
    return prom;
  };

  const getVenueEnv = (id: VenueId): Promise<THREE.Texture> => {
    const existing = envCache.get(id);
    if (existing) return existing;
    const item = VENUE_CATALOG.find((v) => v.id === id) ?? VENUE_CATALOG[0];
    const prom = rgbeLoader.loadAsync(`${BASE}env/${item.hdrFile}`);
    envCache.set(id, prom);
    return prom;
  };

  const getCharacter = (id: CharacterId): Promise<LoadedCharacterAsset> => {
    const existing = charCache.get(id);
    if (existing) return existing;
    const entry = CHARACTER_CATALOG.find((c) => c.id === id) ?? CHARACTER_CATALOG[0];
    const prom = Promise.all([loadGltf(`${BASE}models/${entry.modelFile}`), animGltfPromise]).then(
      ([charGltf, animGltf]) => {
        configureHumanMaterials(charGltf.scene, true);
        const findClip = (name: string): THREE.AnimationClip =>
          animGltf.animations.find((c) => c.name === name) ?? animGltf.animations[0];

        const scratch = SkeletonUtils.clone(charGltf.scene) as THREE.Group;
        const offsets = computeRestOffsets(scratch, animGltf.scene);
        const clips: HumanClips = {
          idle: retargetClipFast(scratch, offsets, animGltf.scene, findClip('idle'), 10),
          walk: retargetClipFast(scratch, offsets, animGltf.scene, findClip('walk'), 12),
          run: retargetClipFast(scratch, offsets, animGltf.scene, findClip('run'), 12),
          agree: retargetClipFast(scratch, offsets, animGltf.scene, findClip('agree'), 10),
        };
        return { id, template: charGltf.scene, clips };
      }
    );
    charCache.set(id, prom);
    return prom;
  };

  let completed = 0;
  const totalTasks = 8;
  const track = <T>(p: Promise<T>, label: string): Promise<T> =>
    p.then((res) => {
      completed++;
      onProgress?.(Math.min(96, Math.round((completed / totalTasks) * 90)), label);
      return res;
    });

  onProgress?.(8, 'Preparing stage and gear...');

  const [
    initialCharacter,
    animGltf,
    allGuitars,
    ampGltf,
    floodGltf,
    stageWoodPBR,
    arenaConcretePBR,
    envTexture,
  ] = await Promise.all([
    track(getCharacter(initialCharId), 'Loading guitarist rig...'),
    track(animGltfPromise, 'Loading motion capture...'),
    track(Promise.all(GUITAR_CATALOG.map((g) => getGuitar(g.id))), 'Loading guitar collection...'),
    track(loadGltf(`${BASE}models/amp_cab.glb`), 'Setting up amps...'),
    track(loadGltf(`${BASE}models/stage_floodlight.glb`), 'Rigging lighting...'),
    track(loadPbrSet('stage_wood', 6, 4), 'Surfacing stage deck...'),
    track(loadPbrSet('arena_concrete', 14, 14), 'Surfacing arena floor...'),
    track(getVenueEnv(initialVenueId), 'Compiling venue lighting...'),
  ]);
  const initialGuitar = allGuitars.find((g) => g.id === initialGuitarId) ?? allGuitars[0];

  for (const propRoot of [ampGltf.scene, floodGltf.scene]) {
    propRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  }

  const buildCrowdClips = (template: THREE.Group, clipName: 'idle' | 'agree', fps = 8): THREE.AnimationClip => {
    const src = animGltf.animations.find((c) => c.name === clipName) ?? animGltf.animations[0];
    const scratch = SkeletonUtils.clone(template) as THREE.Group;
    const offsets = computeRestOffsets(scratch, animGltf.scene);
    return retargetClipFast(scratch, offsets, animGltf.scene, src, fps);
  };

  onProgress?.(100, 'Ready to shred');

  return {
    initialCharacter,
    initialGuitar,
    initialVenueId,
    ampCab: ampGltf.scene,
    stageFloodlight: floodGltf.scene,
    stageWoodPBR,
    arenaConcretePBR,
    envTexture,
    getGuitar,
    getVenueEnv,
    getCharacter,
    buildCrowdClips,
  };
}

/**
 * Streams bassist, drummer, bass guitar, and lightweight crowd assets strictly
 * after the player is already active on stage to avoid any startup frame freeze.
 */
export async function loadSecondaryStageAssets(primary: StageAssets): Promise<SecondaryStageAssets> {
  const [bassistGltf, drummerGltf, bassGltf, crowdLeadGltf, crowdWomanGltf, crowdCasualGltf] = await Promise.all([
    loadGltf(`${BASE}models/band_bassist.glb`),
    loadGltf(`${BASE}models/band_drummer.glb`),
    primary.getGuitar('bass'),
    loadGltf(`${BASE}models/crowd_lead.glb`),
    loadGltf(`${BASE}models/crowd_woman.glb`),
    loadGltf(`${BASE}models/crowd_casual.glb`),
  ]);

  configureHumanMaterials(bassistGltf.scene, true);
  configureHumanMaterials(drummerGltf.scene, false);
  configureHumanMaterials(crowdLeadGltf.scene, false);
  configureHumanMaterials(crowdWomanGltf.scene, false);
  configureHumanMaterials(crowdCasualGltf.scene, false);

  const bassistClip = primary.buildCrowdClips(bassistGltf.scene, 'idle', 8);
  const drummerClip = primary.buildCrowdClips(drummerGltf.scene, 'idle', 8);

  const crowdTemplates = [
    { template: crowdLeadGltf.scene, clip: primary.buildCrowdClips(crowdLeadGltf.scene, 'idle', 8) },
    { template: crowdWomanGltf.scene, clip: primary.buildCrowdClips(crowdWomanGltf.scene, 'idle', 8) },
    { template: crowdCasualGltf.scene, clip: primary.buildCrowdClips(crowdCasualGltf.scene, 'idle', 8) },
  ];

  return {
    bassistTemplate: bassistGltf.scene,
    bassistClip,
    drummerTemplate: drummerGltf.scene,
    drummerClip,
    crowdTemplates,
    bassGuitar: bassGltf,
  };
}
