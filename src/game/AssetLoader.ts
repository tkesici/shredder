import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { TextureSynth } from '../engine/TextureSynth';

export interface RocketboxClips {
  idle: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  run: THREE.AnimationClip;
  agree: THREE.AnimationClip;
}

export interface LoadedConcertAssets {
  guitaristTemplate: THREE.Group;
  guitaristClips: RocketboxClips;
  bassistTemplate: THREE.Group;
  bassistClip: THREE.AnimationClip;
  drummerTemplate: THREE.Group;
  drummerClip: THREE.AnimationClip;
  fanTemplates: THREE.Group[];
  fanClips: RocketboxClips[];
  electricGuitar: THREE.Group;
  acousticGuitar: THREE.Group;
  bassGuitar: THREE.Group;
}

const ROCKETBOX_BONES = [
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

const HIDDEN_INNER_MESHES = new Set(['h_TeethDown', 'h_TeethUp', 'h_L_gland', 'h_R_gland']);

function normalizeGuitar(
  raw: THREE.Group,
  targetMeters: number,
  alignMode: 'horizontalX' | 'uprightY'
): THREE.Group {
  const wrapper = new THREE.Group();
  raw.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  raw.position.sub(center);

  const orientPivot = new THREE.Group();
  orientPivot.add(raw);

  if (alignMode === 'horizontalX') {
    if (size.x >= size.y && size.x >= size.z && size.z > size.y) {
      orientPivot.rotation.x = Math.PI / 2;
    } else if (size.y >= size.x && size.y >= size.z) {
      orientPivot.rotation.z = -Math.PI / 2;
    } else if (size.z > size.x && size.z > size.y) {
      orientPivot.rotation.y = Math.PI / 2;
    }
  }

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetMeters / maxDim;
  wrapper.add(orientPivot);
  wrapper.scale.setScalar(scale);

  wrapper.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && 'envMapIntensity' in mat) {
        mat.envMapIntensity = 1.45;
        mat.needsUpdate = true;
      }
    }
  });

  return wrapper;
}

function configureHumanMeshes(root: THREE.Group, microNormal: THREE.DataTexture): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (HIDDEN_INNER_MESHES.has(mesh.name)) {
      mesh.visible = false;
      return;
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat && 'roughness' in mat) {
      mat.envMapIntensity = 0.82;
      if (mat.roughness < 0.4) mat.roughness = 0.58;
      if (!mat.normalMap) {
        mat.normalMap = microNormal;
        mat.normalScale = new THREE.Vector2(0.28, 0.28);
      }
      mat.needsUpdate = true;
    }
  });
}

function computeRestOffsets(
  targetRoot: THREE.Object3D,
  sourceRoot: THREE.Object3D
): Map<string, THREE.Quaternion> {
  targetRoot.updateMatrixWorld(true);
  sourceRoot.updateMatrixWorld(true);

  const offsets = new Map<string, THREE.Quaternion>();
  const mq = new THREE.Quaternion();
  const xq = new THREE.Quaternion();

  for (const bn of ROCKETBOX_BONES) {
    const mb = targetRoot.getObjectByName(bn);
    const xb = sourceRoot.getObjectByName(`mixamorig${bn}`);
    if (!mb || !xb) continue;
    mb.getWorldQuaternion(mq);
    xb.getWorldQuaternion(xq);
    offsets.set(bn, xq.clone().invert().multiply(mq));
  }
  return offsets;
}

function retargetClipToRocketbox(
  targetTemplate: THREE.Group,
  offsets: Map<string, THREE.Quaternion>,
  sourceRoot: THREE.Object3D,
  srcClip: THREE.AnimationClip,
  fps = 22
): THREE.AnimationClip {
  const target = SkeletonUtils.clone(targetTemplate) as THREE.Group;
  const srcMixer = new THREE.AnimationMixer(sourceRoot);
  srcMixer.clipAction(srcClip).play();

  const numFrames = Math.max(2, Math.round(srcClip.duration * fps));
  const dt = srcClip.duration / (numFrames - 1);
  const times = new Float32Array(numFrames);

  const boneBuffers = new Map<string, Float32Array>();
  for (const bn of ROCKETBOX_BONES) {
    if (offsets.has(bn)) {
      boneBuffers.set(bn, new Float32Array(numFrames * 4));
    }
  }

  const xWorldQ = new THREE.Quaternion();
  const mParentQ = new THREE.Quaternion();
  const localQ = new THREE.Quaternion();

  for (let f = 0; f < numFrames; f++) {
    const t = f * dt;
    times[f] = t;
    srcMixer.setTime(Math.min(t, srcClip.duration - 0.0001));
    sourceRoot.updateMatrixWorld(true);
    target.updateMatrixWorld(true);

    for (const bn of ROCKETBOX_BONES) {
      const off = offsets.get(bn);
      const mb = target.getObjectByName(bn);
      const xb = sourceRoot.getObjectByName(`mixamorig${bn}`);
      if (!off || !mb || !mb.parent || !xb) continue;

      xb.getWorldQuaternion(xWorldQ);
      mb.parent.getWorldQuaternion(mParentQ);
      localQ.copy(mParentQ).invert().multiply(xWorldQ).multiply(off);

      mb.quaternion.copy(localQ);
      mb.updateMatrixWorld(false);

      const buf = boneBuffers.get(bn);
      if (buf) localQ.toArray(buf, f * 4);
    }
  }

  srcMixer.stopAllAction();

  const tracks: THREE.KeyframeTrack[] = [];
  for (const [bName, vals] of boneBuffers) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bName}.quaternion`, times, vals));
  }
  return new THREE.AnimationClip(srcClip.name, srcClip.duration, tracks);
}

/**
 * Loads all 11 real photo-textured Rocketbox human GLBs, PBR guitars,
 * injects micro-detail PBR normal maps, and retargets Mixamo animation clips.
 */
export async function loadConcertAssets(
  onProgress?: (label: string) => void
): Promise<LoadedConcertAssets> {
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const modelBase = `${import.meta.env.BASE_URL}models/`;

  const loadGltf = (url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> =>
    new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations }),
        undefined,
        reject
      );
    });

  const loadModel = (file: string) => loadGltf(`${modelBase}${file}`);

  onProgress?.('3D Motor ve Ultra-HD PBR Dokular Yükleniyor...');

  const [
    guitaristGltf,
    bassistGltf,
    drummerGltf,
    fan1,
    fan2,
    fan3,
    fan4,
    fan5,
    fan6,
    fan7,
    fan8,
    xbotGltf,
    guitarGltf,
    acousticGltf,
    bassGltf,
  ] = await Promise.all([
    loadModel('guitarist_male.glb'),
    loadModel('band_bassist.glb'),
    loadModel('band_drummer.glb'),
    loadModel('fan_1.glb'),
    loadModel('fan_2.glb'),
    loadModel('fan_3.glb'),
    loadModel('fan_4.glb'),
    loadModel('fan_5.glb'),
    loadModel('fan_6.glb'),
    loadModel('fan_7.glb'),
    loadModel('fan_8.glb'),
    loadModel('xbot.glb'),
    loadModel('guitar_pbr.glb').catch(() => loadModel('electric_guitar.glb')),
    loadModel('acoustic_guitar.glb'),
    loadModel('bass_guitar.glb'),
  ]);

  onProgress?.('Gerçek İnsan Modelleri ve İskeletler Hazırlanıyor...');

  const microNormal = TextureSynth.createHumanMicroNormal();
  const fanGltfs = [fan1, fan2, fan3, fan4, fan5, fan6, fan7, fan8];
  const humans = [
    guitaristGltf.scene,
    bassistGltf.scene,
    drummerGltf.scene,
    ...fanGltfs.map((f) => f.scene),
  ];
  for (const h of humans) {
    configureHumanMeshes(h, microNormal);
  }

  const findXClip = (name: string): THREE.AnimationClip =>
    xbotGltf.animations.find((c) => c.name === name) ?? xbotGltf.animations[0];

  const idleSrc = findXClip('idle');
  const walkSrc = findXClip('walk');
  const runSrc = findXClip('run');
  const agreeSrc = findXClip('agree');

  const gOffsets = computeRestOffsets(guitaristGltf.scene, xbotGltf.scene);
  const guitaristClips: RocketboxClips = {
    idle: retargetClipToRocketbox(guitaristGltf.scene, gOffsets, xbotGltf.scene, idleSrc, 20),
    walk: retargetClipToRocketbox(guitaristGltf.scene, gOffsets, xbotGltf.scene, walkSrc, 24),
    run: retargetClipToRocketbox(guitaristGltf.scene, gOffsets, xbotGltf.scene, runSrc, 24),
    agree: retargetClipToRocketbox(guitaristGltf.scene, gOffsets, xbotGltf.scene, agreeSrc, 20),
  };

  const bOffsets = computeRestOffsets(bassistGltf.scene, xbotGltf.scene);
  const bassistClip = retargetClipToRocketbox(
    bassistGltf.scene,
    bOffsets,
    xbotGltf.scene,
    idleSrc,
    18
  );

  const dOffsets = computeRestOffsets(drummerGltf.scene, xbotGltf.scene);
  const drummerClip = retargetClipToRocketbox(
    drummerGltf.scene,
    dOffsets,
    xbotGltf.scene,
    agreeSrc,
    18
  );

  const fanTemplates = fanGltfs.map((f) => f.scene);
  const fanClips: RocketboxClips[] = fanTemplates.map((ft) => {
    const fOff = computeRestOffsets(ft, xbotGltf.scene);
    return {
      idle: retargetClipToRocketbox(ft, fOff, xbotGltf.scene, idleSrc, 14),
      walk: idleSrc,
      run: idleSrc,
      agree: retargetClipToRocketbox(ft, fOff, xbotGltf.scene, agreeSrc, 16),
    };
  });

  return {
    guitaristTemplate: guitaristGltf.scene,
    guitaristClips,
    bassistTemplate: bassistGltf.scene,
    bassistClip,
    drummerTemplate: drummerGltf.scene,
    drummerClip,
    fanTemplates,
    fanClips,
    electricGuitar: normalizeGuitar(guitarGltf.scene, 1.04, 'horizontalX'),
    acousticGuitar: normalizeGuitar(acousticGltf.scene, 1.0, 'uprightY'),
    bassGuitar: normalizeGuitar(bassGltf.scene, 1.14, 'horizontalX'),
  };
}
