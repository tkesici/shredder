import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { aimBoneWorldDirection } from '../engine/HumanIK';
import type { SecondaryStageAssets } from './AssetLoader';

interface BakedSubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  tintRole: 'none' | 'outfit' | 'hair';
  instanced?: THREE.InstancedMesh;
}

interface BakedCrowdVariant {
  subMeshes: BakedSubMesh[];
  hasPhone: boolean;
  phoneOffset: THREE.Matrix4;
  instances: CrowdInstance[];
}

interface CrowdInstance {
  variantIdx: number;
  localIdx: number;
  phoneIdx: number;
  x: number;
  z: number;
  scale: number;
  currentYaw: number;
  phase: number;
  tintHex: number;
  hairHex: number;
}

const WARDROBE_TINTS = [0xffffff, 0xcbd5e1, 0xd6b4b4, 0xaec6cf, 0xb8c9b8, 0xd8ccb8, 0xbcc4d4];
const HAIR_TINTS = [0xffffff, 0xd6c4b0, 0xb89b7a, 0x9ca3af, 0xe5c99b];

/**
 * Ultra-Fast Baked Instanced Concert Audience:
 * Bakes posed character templates once during the 0-100% loading bar into static BufferGeometries
 * and renders all ~40 concert fans via static THREE.InstancedMesh batches (0 runtime skeletons, 0 AnimationMixers).
 */
export class RealisticCrowd {
  public readonly root = new THREE.Group();
  private readonly variants: BakedCrowdVariant[] = [];
  private readonly attendees: CrowdInstance[] = [];
  private phoneInstanced: THREE.InstancedMesh | null = null;
  private populated = false;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPhoneMat = new THREE.Matrix4();

  private bakeVariant(
    tplEntry: { template: THREE.Group; clip: THREE.AnimationClip },
    poseMode: 'groove' | 'cheer'
  ): BakedCrowdVariant {
    const clone = SkeletonUtils.clone(tplEntry.template) as THREE.Group;
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.setScalar(1);

    const mixer = new THREE.AnimationMixer(clone);
    const action = mixer.clipAction(tplEntry.clip);
    action.play();
    mixer.update(poseMode === 'cheer' ? 0.82 : 0.28);
    clone.updateMatrixWorld(true);

    const head = clone.getObjectByName('Head');
    if (head) {
      head.rotation.x = poseMode === 'cheer' ? -0.13 : -0.07;
    }

    const lArm = clone.getObjectByName('LeftArm');
    const lFore = clone.getObjectByName('LeftForeArm');
    const lHand = clone.getObjectByName('LeftHand');
    const rArm = clone.getObjectByName('RightArm');
    const rFore = clone.getObjectByName('RightForeArm');
    const rHand = clone.getObjectByName('RightHand');

    const dir = new THREE.Vector3();
    dir.set(0.18, -0.93, 0.26).normalize();
    aimBoneWorldDirection(lArm, lFore, dir);
    dir.set(0.08, -0.78, 0.61).normalize();
    aimBoneWorldDirection(lFore, lHand, dir);

    if (poseMode === 'cheer') {
      dir.set(-0.22, -0.54, 0.81).normalize();
      aimBoneWorldDirection(rArm, rFore, dir);
      dir.set(-0.07, 0.56, 0.82).normalize();
      aimBoneWorldDirection(rFore, rHand, dir);
    } else {
      dir.set(-0.18, -0.92, 0.28).normalize();
      aimBoneWorldDirection(rArm, rFore, dir);
      dir.set(-0.09, -0.76, 0.64).normalize();
      aimBoneWorldDirection(rFore, rHand, dir);
    }

    clone.updateMatrixWorld(true);
    const invClone = new THREE.Matrix4().copy(clone.matrixWorld).invert();
    const toClone = new THREE.Matrix4();

    const phoneOffset = new THREE.Matrix4();
    if (rHand) {
      const localPhone = new THREE.Matrix4().makeTranslation(-0.02, 0.085, 0.022);
      phoneOffset.copy(invClone).multiply(rHand.matrixWorld).multiply(localPhone);
    } else {
      phoneOffset.makeTranslation(-0.22, 1.52, 0.32);
    }

    const subMeshes: BakedSubMesh[] = [];
    const v = new THREE.Vector3();

    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const posAttr = mesh.geometry?.attributes?.position;
      if (!posAttr || posAttr.count === 0) return;

      toClone.multiplyMatrices(invClone, mesh.matrixWorld);
      const skinned = mesh as THREE.SkinnedMesh;

      const bakedPositions = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        if (skinned.isSkinnedMesh) {
          skinned.getVertexPosition(i, v).applyMatrix4(toClone);
        } else {
          v.fromBufferAttribute(posAttr, i).applyMatrix4(toClone);
        }
        const o = i * 3;
        bakedPositions[o] = v.x;
        bakedPositions[o + 1] = v.y;
        bakedPositions[o + 2] = v.z;
      }

      const bakedGeo = new THREE.BufferGeometry();
      bakedGeo.setAttribute('position', new THREE.BufferAttribute(bakedPositions, 3));
      const uvAttr = mesh.geometry.attributes.uv;
      if (uvAttr) {
        bakedGeo.setAttribute('uv', uvAttr);
      }
      if (mesh.geometry.index) {
        bakedGeo.setIndex(mesh.geometry.index);
      }
      bakedGeo.computeVertexNormals();
      bakedGeo.computeBoundingSphere();

      const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const mat = srcMat.clone();
      const matTag = `${mesh.name} ${srcMat.name || ''}`;

      let tintRole: BakedSubMesh['tintRole'] = 'none';
      if (/(look|outfit|suit|casual|top|shirt|jacket)/i.test(matTag)) {
        tintRole = 'outfit';
      } else if (/(hair|ponytail|eyebrow)/i.test(matTag)) {
        tintRole = 'hair';
      }

      subMeshes.push({
        geometry: bakedGeo,
        material: mat,
        tintRole,
      });
    });

    mixer.stopAllAction();
    mixer.uncacheRoot(clone);

    return {
      subMeshes,
      hasPhone: poseMode === 'cheer',
      phoneOffset,
      instances: [],
    };
  }

  public populate(secondary: SecondaryStageAssets): void {
    if (this.populated) return;
    this.populated = true;

    for (let t = 0; t < secondary.crowdTemplates.length; t++) {
      const tpl = secondary.crowdTemplates[t];
      this.variants.push(this.bakeVariant(tpl, 'groove'));
      this.variants.push(this.bakeVariant(tpl, 'cheer'));
    }

    const rows = [
      { z: 6.25, count: 14, halfSpan: 7.4 },
      { z: 7.25, count: 13, halfSpan: 7.2 },
      { z: 8.45, count: 11, halfSpan: 6.8 },
    ];

    // Deterministic pseudo-random jitter so layout looks organic
    let seed = 1337;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let idx = 0;
    let phoneCount = 0;

    for (let r = 0; r < rows.length; r++) {
      const cfg = rows[r];
      for (let c = 0; c < cfg.count; c++) {
        const frac = cfg.count === 1 ? 0.5 : c / (cfg.count - 1);
        const x = -cfg.halfSpan + frac * (cfg.halfSpan * 2) + (rand() - 0.5) * 0.44;
        const z = cfg.z + (rand() - 0.5) * 0.32;
        const scale = 0.94 + rand() * 0.1;

        const tplIdx = (c + r) % secondary.crowdTemplates.length;
        const isCheer = idx % 4 === 0;
        const variantIdx = tplIdx * 2 + (isCheer ? 1 : 0);
        const variant = this.variants[variantIdx];
        const localIdx = variant.instances.length;
        const phoneIdx = isCheer ? phoneCount++ : -1;

        const inst: CrowdInstance = {
          variantIdx,
          localIdx,
          phoneIdx,
          x,
          z,
          scale,
          currentYaw: Math.atan2(-x, -1.2 - z),
          phase: rand() * Math.PI * 2,
          tintHex: WARDROBE_TINTS[idx % WARDROBE_TINTS.length],
          hairHex: HAIR_TINTS[(idx * 3 + r) % HAIR_TINTS.length],
        };

        variant.instances.push(inst);
        this.attendees.push(inst);
        idx++;
      }
    }

    const colorScratch = new THREE.Color();
    for (const variant of this.variants) {
      const count = variant.instances.length;
      if (count === 0) continue;

      for (const sub of variant.subMeshes) {
        const instMesh = new THREE.InstancedMesh(sub.geometry, sub.material, count);
        instMesh.castShadow = false;
        instMesh.receiveShadow = false;
        instMesh.frustumCulled = false;
        instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        if (sub.tintRole !== 'none') {
          for (let i = 0; i < count; i++) {
            const hex = sub.tintRole === 'outfit' ? variant.instances[i].tintHex : variant.instances[i].hairHex;
            colorScratch.setHex(hex);
            instMesh.setColorAt(i, colorScratch);
          }
          if (instMesh.instanceColor) {
            instMesh.instanceColor.needsUpdate = true;
          }
        }

        sub.instanced = instMesh;
        this.root.add(instMesh);
      }
    }

    if (phoneCount > 0) {
      const phoneGeo = new THREE.BoxGeometry(0.065, 0.125, 0.008);
      const phoneMat = new THREE.MeshStandardMaterial({
        color: 0xfef9f0,
        emissive: 0xffe4bd,
        emissiveIntensity: 1.45,
        roughness: 0.2,
      });
      this.phoneInstanced = new THREE.InstancedMesh(phoneGeo, phoneMat, phoneCount);
      this.phoneInstanced.castShadow = false;
      this.phoneInstanced.receiveShadow = false;
      this.phoneInstanced.frustumCulled = false;
      this.phoneInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(this.phoneInstanced);
    }

    // Initialize initial matrices immediately so shader warmup sees populated crowd
    this.update(0.016, 0, 0, -1.2, 0.35, 0);
  }

  public update(
    dt: number,
    elapsed: number,
    guitaristX: number,
    guitaristZ: number,
    hype: number,
    beatPulse: number
  ): void {
    if (this.attendees.length === 0) return;

    const lerpRate = Math.min(1, dt * 3.0);

    for (let i = 0; i < this.attendees.length; i++) {
      const a = this.attendees[i];
      const dx = guitaristX - a.x;
      const dz = guitaristZ - a.z;
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - a.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.currentYaw += diff * lerpRate;

      const sway = Math.sin(elapsed * 2.1 + a.phase) * 0.028;
      const groovePitch = Math.sin(elapsed * 4.4 + a.phase) * (0.018 + beatPulse * 0.026);
      const bounce =
        Math.max(0, Math.sin(elapsed * 4.4 + a.phase)) * (0.009 + beatPulse * 0.024 + hype * 0.024);

      this.tmpPos.set(a.x, bounce, a.z);
      this.tmpEuler.set(groovePitch, a.currentYaw + sway, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(a.scale);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

      const variant = this.variants[a.variantIdx];
      const subs = variant.subMeshes;
      for (let s = 0; s < subs.length; s++) {
        subs[s].instanced?.setMatrixAt(a.localIdx, this.tmpMat);
      }

      if (a.phoneIdx >= 0 && this.phoneInstanced) {
        this.tmpPhoneMat.multiplyMatrices(this.tmpMat, variant.phoneOffset);
        this.phoneInstanced.setMatrixAt(a.phoneIdx, this.tmpPhoneMat);
      }
    }

    for (let v = 0; v < this.variants.length; v++) {
      const subs = this.variants[v].subMeshes;
      for (let s = 0; s < subs.length; s++) {
        const inst = subs[s].instanced;
        if (inst) {
          inst.instanceMatrix.needsUpdate = true;
        }
      }
    }
    if (this.phoneInstanced) {
      this.phoneInstanced.instanceMatrix.needsUpdate = true;
    }
  }
}
