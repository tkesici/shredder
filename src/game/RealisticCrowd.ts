import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { aimBoneWorldDirection } from '../engine/HumanIK';
import type { SecondaryStageAssets } from './AssetLoader';

interface CrowdAttendee {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  headBone: THREE.Object3D | undefined;
  rArm: THREE.Object3D | undefined;
  rFore: THREE.Object3D | undefined;
  rHand: THREE.Object3D | undefined;
  lArm: THREE.Object3D | undefined;
  lFore: THREE.Object3D | undefined;
  lHand: THREE.Object3D | undefined;
  x: number;
  z: number;
  currentYaw: number;
  phase: number;
  behavior: 'nod' | 'clapper' | 'phone';
}

interface PendingAttendee {
  tplEntry: { template: THREE.Group; clip: THREE.AnimationClip };
  x: number;
  z: number;
  scale: number;
  tintHex: number;
  hairHex: number;
  behavior: CrowdAttendee['behavior'];
  idx: number;
}

const WARDROBE_TINTS = [0x4c525e, 0x3b4252, 0x5c3a3a, 0x3d4f41, 0x2f3036, 0x62574a, 0x374151];
const HAIR_TINTS = [0x1c1715, 0x3a2a21, 0x594230, 0x735c45, 0x232022];

/**
 * Staggered Zero-Stutter Concert Audience:
 * Amortizes cloning across frames (1 attendee per frame) and caches tinted materials
 * to avoid multi-second GPU/CPU freezes after entering the stage.
 */
export class RealisticCrowd {
  public readonly root = new THREE.Group();
  private readonly attendees: CrowdAttendee[] = [];
  private readonly pendingQueue: PendingAttendee[] = [];
  private readonly sharedMatCache = new Map<string, THREE.Material>();
  private frameIdx = 0;

  private readonly tmpDir = new THREE.Vector3();
  private readonly phoneGeo = new THREE.BoxGeometry(0.065, 0.125, 0.008);
  private readonly phoneMat = new THREE.MeshStandardMaterial({
    color: 0xfef9f0,
    emissive: 0xffe4bd,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  public populate(secondary: SecondaryStageAssets): void {
    if (this.attendees.length > 0 || this.pendingQueue.length > 0) return;

    const rows = [
      { z: 6.25, count: 14, halfSpan: 7.4 },
      { z: 7.25, count: 13, halfSpan: 7.2 },
      { z: 8.45, count: 11, halfSpan: 6.8 },
    ];

    let idx = 0;
    for (let r = 0; r < rows.length; r++) {
      const cfg = rows[r];
      for (let c = 0; c < cfg.count; c++) {
        const frac = cfg.count === 1 ? 0.5 : c / (cfg.count - 1);
        const x = -cfg.halfSpan + frac * (cfg.halfSpan * 2) + (Math.random() - 0.5) * 0.42;
        const z = cfg.z + (Math.random() - 0.5) * 0.3;
        const scale = 0.94 + Math.random() * 0.1;
        const tplEntry = secondary.crowdTemplates[(c + r) % secondary.crowdTemplates.length];

        this.pendingQueue.push({
          tplEntry,
          x,
          z,
          scale,
          tintHex: WARDROBE_TINTS[idx % WARDROBE_TINTS.length],
          hairHex: HAIR_TINTS[(idx * 3 + r) % HAIR_TINTS.length],
          behavior: idx % 5 === 0 ? 'phone' : idx % 2 === 0 ? 'clapper' : 'nod',
          idx,
        });
        idx++;
      }
    }
  }

  private getSharedMaterial(base: THREE.MeshStandardMaterial, hex: number): THREE.Material {
    const key = `${base.uuid}_${hex}`;
    let cached = this.sharedMatCache.get(key);
    if (!cached) {
      const cloned = base.clone();
      cloned.color.setHex(hex);
      this.sharedMatCache.set(key, cloned);
      cached = cloned;
    }
    return cached;
  }

  private spawnNextAttendee(): void {
    const item = this.pendingQueue.shift();
    if (!item) return;

    const clone = SkeletonUtils.clone(item.tplEntry.template) as THREE.Group;
    clone.scale.setScalar(item.scale);
    clone.position.set(item.x, 0, item.z);

    clone.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.receiveShadow = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!mat || !mat.name) return;
      if (/(look|outfit|suit|casual|top)/i.test(mat.name)) {
        m.material = this.getSharedMaterial(mat, item.tintHex);
      } else if (/(hair|ponytail|eyebrow)/i.test(mat.name)) {
        m.material = this.getSharedMaterial(mat, item.hairHex);
      }
    });

    const mixer = new THREE.AnimationMixer(clone);
    const action = mixer.clipAction(item.tplEntry.clip);
    action.time = (item.idx * 0.63) % Math.max(0.5, item.tplEntry.clip.duration);
    action.play();

    const rHand = clone.getObjectByName('RightHand');
    if (rHand && item.behavior === 'phone') {
      const phone = new THREE.Mesh(this.phoneGeo, this.phoneMat);
      phone.position.set(-0.02, 0.08, 0.02);
      rHand.add(phone);
    }

    this.root.add(clone);
    this.attendees.push({
      root: clone,
      mixer,
      headBone: clone.getObjectByName('Head'),
      rArm: clone.getObjectByName('RightArm'),
      rFore: clone.getObjectByName('RightForeArm'),
      rHand,
      lArm: clone.getObjectByName('LeftArm'),
      lFore: clone.getObjectByName('LeftForeArm'),
      lHand: clone.getObjectByName('LeftHand'),
      x: item.x,
      z: item.z,
      currentYaw: Math.PI,
      phase: Math.random() * Math.PI * 2,
      behavior: item.behavior,
    });
  }

  public update(
    dt: number,
    elapsed: number,
    guitaristX: number,
    guitaristZ: number,
    hype: number,
    beatPulse: number
  ): void {
    if (this.pendingQueue.length > 0) {
      this.spawnNextAttendee();
    }
    if (this.attendees.length === 0) return;

    this.frameIdx++;
    for (let i = 0; i < this.attendees.length; i++) {
      const a = this.attendees[i];
      const dx = guitaristX - a.x;
      const dz = guitaristZ - a.z;
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - a.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.currentYaw += diff * Math.min(1, dt * 3.0);

      const sway = Math.sin(elapsed * 2.1 + a.phase) * 0.025;
      const bounce =
        Math.max(0, Math.sin(elapsed * 4.4 + a.phase)) * (0.008 + beatPulse * 0.022 + hype * 0.022);
      a.root.position.y = bounce;
      a.root.rotation.y = a.currentYaw + sway;

      if ((i + this.frameIdx) % 2 === 0) {
        a.mixer.update(dt * 2);
        a.root.updateMatrixWorld(true);
        if (a.headBone) {
          a.headBone.rotation.x = Math.sin(elapsed * 4.2 + a.phase) * (0.06 + beatPulse * 0.1) - 0.08;
        }

        const q = a.root.quaternion;
        this.tmpDir.set(0.18, -0.94, 0.25).applyQuaternion(q);
        aimBoneWorldDirection(a.lArm, a.lFore, this.tmpDir);
        this.tmpDir.set(0.08, -0.78, 0.62).applyQuaternion(q);
        aimBoneWorldDirection(a.lFore, a.lHand, this.tmpDir);

        if (a.behavior === 'phone') {
          this.tmpDir.set(-0.22, -0.58, 0.78).applyQuaternion(q);
          aimBoneWorldDirection(a.rArm, a.rFore, this.tmpDir);
          this.tmpDir.set(-0.08, 0.55, 0.82).applyQuaternion(q);
          aimBoneWorldDirection(a.rFore, a.rHand, this.tmpDir);
        } else if (a.behavior === 'clapper' && hype > 0.38) {
          const lift = Math.sin(elapsed * 5.2 + a.phase) * 0.16;
          this.tmpDir.set(-0.26, -0.52 + lift, 0.8).applyQuaternion(q);
          aimBoneWorldDirection(a.rArm, a.rFore, this.tmpDir);
          this.tmpDir.set(0.28, 0.58 + lift, 0.76).applyQuaternion(q);
          aimBoneWorldDirection(a.rFore, a.rHand, this.tmpDir);
        } else {
          this.tmpDir.set(-0.18, -0.94, 0.25).applyQuaternion(q);
          aimBoneWorldDirection(a.rArm, a.rFore, this.tmpDir);
          this.tmpDir.set(-0.08, -0.82, 0.56).applyQuaternion(q);
          aimBoneWorldDirection(a.rFore, a.rHand, this.tmpDir);
        }
      }
    }
  }
}
