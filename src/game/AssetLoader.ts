import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PresetKey } from '../audio/AmpPresets';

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
  { id: 'sunburst', name: 'Les Paul Sunburst', subtitle: 'Sıcak Rock · Crunch', defaultPreset: 'crunch', modelFile: 'guitar_sunburst.glb', pitchOffset: 0 },
  { id: 'ibanez', name: 'Ibanez RG', subtitle: 'Yüksek Gain · Metal', defaultPreset: 'metal', modelFile: 'guitar_ibanez.glb', pitchOffset: 0 },
  { id: 'acoustic', name: 'Akustik Folk', subtitle: 'Doğal Tını · Akustik', defaultPreset: 'acoustic', modelFile: 'guitar_acoustic.glb', pitchOffset: 0 },
  { id: '12string', name: '12-Telli Akustik', subtitle: 'Parlak Koro · Akustik', defaultPreset: 'acoustic', modelFile: 'guitar_12string.glb', pitchOffset: 0 },
  { id: 'classical', name: 'Klasik Gitar', subtitle: 'Sıcak Naylon · Akustik', defaultPreset: 'acoustic', modelFile: 'guitar_classical.glb', pitchOffset: 0 },
  { id: 'bass', name: 'Jazz Bass', subtitle: 'Derin Bas · Clean', defaultPreset: 'clean', modelFile: 'guitar_bass.glb', pitchOffset: -12 },
];

export interface VenueCatalogItem {
  id: VenueId;
  name: string;
  subtitle: string;
  hdrFile: string;
}

export const VENUE_CATALOG: readonly VenueCatalogItem[] = [
  { id: 'hall', name: 'Konser Salonu', subtitle: 'Büyük Sahne · Tribün', hdrFile: 'music_hall_1k.hdr' },
  { id: 'club', name: 'Rock Kulübü', subtitle: 'Sıcak & Yakın Sahne', hdrFile: 'club_1k.hdr' },
  { id: 'festival', name: 'Açık Hava Gece', subtitle: 'Dış Mekan Festival', hdrFile: 'festival_1k.hdr' },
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

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface StageAssets {
  leadTemplate: THREE.Group;
  leadClips: HumanClips;
  initialGuitar: NormalizedGuitarAsset;
  initialVenueId: VenueId;
  ampCab: THREE.Group;
  stageFloodlight: THREE.Group;
  stageWoodPBR: PbrTextureSet;
  arenaConcretePBR: PbrTextureSet;
  envTexture: THREE.Texture;
  getGuitar: (id: GuitarId) => Promise<NormalizedGuitarAsset>;
  getVenueEnv: (id: VenueId) => Promise<THREE.Texture>;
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

const HIDDEN_INNER_MESHES = new Set([
  'AvatarTeethLower',
  'AvatarTeethUpper',
  'Teeth',
]);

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
 * Shared Canonical Guitar Normalizer used across Launch Preview, POV, and TPS:
 *   Headstock = +X, Body = -X, Upper Horn/Low-E6 = +Y, Cutaway/Knobs = -Y, FrontFace = +Z
 * Uses ZYX rotation order so Ibanez X-aligned flat geometry places front pickguard on +Z!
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
    // Rotate X-flat body cleanly: rotX(+90) puts Front->+Z, then rotZ(180) puts Head->+X, Body->-X!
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
      mat.envMapIntensity = 0.58;
      if (mat.color) mat.color.multiplyScalar(0.8);
      if (typeof mat.roughness === 'number') mat.roughness = Math.max(0.32, mat.roughness);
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

function configureHumanMaterials(root: THREE.Group, isHero: boolean): void {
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
      mat.roughness = Math.max(0.8, mat.roughness || 0.85);
      mat.metalness = Math.min(0.1, mat.metalness || 0.0);
      mat.envMapIntensity = 0.55;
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

function retargetClipToHuman(
  targetTemplate: THREE.Group,
  offsets: Map<string, THREE.Quaternion>,
  sourceRoot: THREE.Object3D,
  srcClip: THREE.AnimationClip,
  fps = 14
): THREE.AnimationClip {
  const target = SkeletonUtils.clone(targetTemplate) as THREE.Group;
  const srcMixer = new THREE.AnimationMixer(sourceRoot);
  srcMixer.clipAction(srcClip).play();

  const duration = Math.min(srcClip.duration || 2.0, 2.5);
  const steps = Math.max(8, Math.round(duration * fps));
  const times: number[] = [];
  const quats = new Map<string, number[]>();
  for (const bn of MIXAMO_BONES) {
    if (offsets.has(bn) && target.getObjectByName(bn)) quats.set(bn, []);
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

    for (const bn of MIXAMO_BONES) {
      const arr = quats.get(bn);
      if (!arr) continue;
      const xb =
        sourceRoot.getObjectByName(bn) ??
        sourceRoot.getObjectByName(`mixamorig${bn}`) ??
        sourceRoot.getObjectByName(`mixamorig:${bn}`);
      const mb = target.getObjectByName(bn);
      const off = offsets.get(bn);
      if (!xb || !mb || !off || !mb.parent) continue;

      xb.getWorldQuaternion(xWQ);
      targetWQ.copy(xWQ).multiply(off);
      mb.parent.getWorldQuaternion(pWQ);
      targetLQ.copy(pWQ).invert().multiply(targetWQ);

      mb.quaternion.copy(targetLQ);
      arr.push(targetLQ.x, targetLQ.y, targetLQ.z, targetLQ.w);
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];
  for (const [bn, vals] of quats) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bn}.quaternion`, times, vals));
  }
  return new THREE.AnimationClip(srcClip.name, duration, tracks);
}

export async function loadPrimaryStageAssets(
  initialGuitarId: GuitarId,
  initialVenueId: VenueId,
  onProgress?: (pct: number, msg: string) => void
): Promise<StageAssets> {
  const guitarCache = new Map<GuitarId, Promise<NormalizedGuitarAsset>>();
  const envCache = new Map<VenueId, Promise<THREE.Texture>>();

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

  let completed = 0;
  const totalTasks = 8;
  const track = <T>(p: Promise<T>, label: string): Promise<T> =>
    p.then((res) => {
      completed++;
      onProgress?.(Math.min(95, Math.round((completed / totalTasks) * 90)), label);
      return res;
    });

  onProgress?.(8, 'Sahne ve gitar hazırlanıyor...');

  const [
    leadGltf,
    animGltf,
    initialGuitar,
    ampGltf,
    floodGltf,
    stageWoodPBR,
    arenaConcretePBR,
    envTexture,
  ] = await Promise.all([
    track(loadGltf(`${BASE}models/lead_guitarist.glb`), 'Gitarist yükleniyor...'),
    track(loadGltf(`${BASE}models/animations.glb`), 'Hareketler yükleniyor...'),
    track(getGuitar(initialGuitarId), 'Gitar kalibre ediliyor...'),
    track(loadGltf(`${BASE}models/amp_cab.glb`), 'Amfiler yükleniyor...'),
    track(loadGltf(`${BASE}models/stage_floodlight.glb`), 'Işıklar kuruluyor...'),
    track(loadPbrSet('stage_wood', 6, 4), 'Sahne zemini yükleniyor...'),
    track(loadPbrSet('arena_concrete', 14, 14), 'Salon zemini yükleniyor...'),
    track(getVenueEnv(initialVenueId), 'Mekan aydınlatması işleniyor...'),
  ]);

  onProgress?.(95, 'Karakter iskeleti ayarlanıyor...');
  configureHumanMaterials(leadGltf.scene, true);

  const findClip = (name: string): THREE.AnimationClip =>
    animGltf.animations.find((c) => c.name === name) ?? animGltf.animations[0];

  const leadOffsets = computeRestOffsets(leadGltf.scene, animGltf.scene);
  const leadClips: HumanClips = {
    idle: retargetClipToHuman(leadGltf.scene, leadOffsets, animGltf.scene, findClip('idle'), 12),
    walk: retargetClipToHuman(leadGltf.scene, leadOffsets, animGltf.scene, findClip('walk'), 15),
    run: retargetClipToHuman(leadGltf.scene, leadOffsets, animGltf.scene, findClip('run'), 15),
    agree: retargetClipToHuman(leadGltf.scene, leadOffsets, animGltf.scene, findClip('agree'), 12),
  };

  for (const propRoot of [ampGltf.scene, floodGltf.scene]) {
    propRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  }

  animGltf.scene.userData.__animations = animGltf.animations;
  leadGltf.scene.userData.__animSource = animGltf.scene;

  onProgress?.(100, 'Hazır');

  return {
    leadTemplate: leadGltf.scene,
    leadClips,
    initialGuitar,
    initialVenueId,
    ampCab: ampGltf.scene,
    stageFloodlight: floodGltf.scene,
    stageWoodPBR,
    arenaConcretePBR,
    envTexture,
    getGuitar,
    getVenueEnv,
  };
}

/**
 * Streams bassist, drummer, bass guitar, and ultra-fast simplified crowd models (~1.4 MB total)
 * in the background without slowing down stage entry.
 */
export async function loadSecondaryStageAssets(primary: StageAssets): Promise<SecondaryStageAssets> {
  const animSource = primary.leadTemplate.userData.__animSource as THREE.Group;
  const animList = (animSource.userData.__animations ?? []) as THREE.AnimationClip[];
  const findClip = (name: string): THREE.AnimationClip =>
    animList.find((c) => c.name === name) ?? animList[0];

  const idleSrc = findClip('idle');
  const agreeSrc = findClip('agree');

  const [bassistGltf, drummerGltf, bassGltf, crowdLeadGltf, crowdWomanGltf, crowdCasualGltf] =
    await Promise.all([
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

  const bOffsets = computeRestOffsets(bassistGltf.scene, animSource);
  const bassistClip = retargetClipToHuman(bassistGltf.scene, bOffsets, animSource, idleSrc, 12);

  const dOffsets = computeRestOffsets(drummerGltf.scene, animSource);
  const drummerClip = retargetClipToHuman(drummerGltf.scene, dOffsets, animSource, agreeSrc, 12);

  const cLeadOff = computeRestOffsets(crowdLeadGltf.scene, animSource);
  const cWomanOff = computeRestOffsets(crowdWomanGltf.scene, animSource);
  const cCasualOff = computeRestOffsets(crowdCasualGltf.scene, animSource);

  const crowdTemplates = [
    { template: crowdLeadGltf.scene, clip: retargetClipToHuman(crowdLeadGltf.scene, cLeadOff, animSource, idleSrc, 10) },
    { template: crowdWomanGltf.scene, clip: retargetClipToHuman(crowdWomanGltf.scene, cWomanOff, animSource, idleSrc, 10) },
    { template: crowdCasualGltf.scene, clip: retargetClipToHuman(crowdCasualGltf.scene, cCasualOff, animSource, idleSrc, 10) },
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
