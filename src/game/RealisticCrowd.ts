import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { aimBoneWorldDirection } from '../engine/HumanIK';
import type { SecondaryStageAssets } from './AssetLoader';

interface CrowdAttendee {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction;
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

const WARDROBE_TINTS = [0x4c525e, 0x3b4252, 0x5c3a3a, 0x3d4f41, 0x2f3036, 0x62574a, 0x374151];
const HAIR_TINTS = [0x1c1715, 0x3a2a21, 0x594230, 0x735c45, 0x232022];

/**
 * Natural Photorealistic Concert Audience:
 * Populates staggered crowd rows using cloned high-detail humans with varied attire tones
 * and grounded concert posture (relaxed shoulders, rhythmic head nods, weight sway, and sparse phone lights).
 */
export class RealisticCrowd {
  public readonly root = new THREE.Group();
  private readonly attendees: CrowdAttendee[] = [];
  private frameIdx = 0;

  private readonly tmpDir = new THREE.Vector3();
  private readonly phoneGeo = new THREE.BoxGeometry(0.065, 0.125, 0.008);
  private readonly phoneMat = new THREE.MeshStandardMaterial({
    color: 0xfef9f0,
    emissive: 0xffe4bd,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  constructor(secondary?: SecondaryStageAssets) {
    if (secondary) {
      this.populate(secondary);
    }
  }

  public populate(secondary: SecondaryStageAssets): void {
    if (this.attendees.length > 0) return;

    const rows = [
      { z: 6.55, count: 14, halfSpan: 7.4 },
      { z: 7.55, count: 13, halfSpan: 7.8 },
      { z: 8.65, count: 12, halfSpan: 7.6 },
    ];

    let idx = 0;
    for (let r = 0; r < rows.length; r++) {
      const cfg = rows[r];
      for (let c = 0; c < cfg.count; c++) {
        const frac = cfg.count === 1 ? 0.5 : c / (cfg.count - 1);
        const x = -cfg.halfSpan + frac * (cfg.halfSpan * 2) + (Math.random() - 0.5) * 0.5;
        const z = cfg.z + (Math.random() - 0.5) * 0.4;
        const scale = 0.94 + Math.random() * 0.1;

        const tplIdx = (c + r * 2) % secondary.crowdTemplates.length;
        const tplEntry = secondary.crowdTemplates[tplIdx];
        const clone = SkeletonUtils.clone(tplEntry.template) as THREE.Group;
        clone.scale.setScalar(scale);
        clone.position.set(x, 0, z);

        const tintHex = WARDROBE_TINTS[idx % WARDROBE_TINTS.length];
        const hairHex = HAIR_TINTS[(idx * 3 + r) % HAIR_TINTS.length];
        clone.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = false;
          m.receiveShadow = r === 0;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (!mat || !mat.name) return;
          if (/(look|outfit|suit|casual|top)/i.test(mat.name)) {
            const clonedMat = mat.clone();
            clonedMat.color.setHex(tintHex);
            m.material = clonedMat;
          } else if (/(hair|ponytail|eyebrow)/i.test(mat.name)) {
            const clonedMat = mat.clone();
            clonedMat.color.setHex(hairHex);
            m.material = clonedMat;
          }
        });

        const mixer = new THREE.AnimationMixer(clone);
        const action = mixer.clipAction(tplEntry.clip);
        action.time = (idx * 0.63) % Math.max(0.5, tplEntry.clip.duration);
        action.play();

        const behavior: CrowdAttendee['behavior'] =
          idx % 7 === 0 ? 'phone' : idx % 4 === 0 ? 'clapper' : 'nod';

        const rHand = clone.getObjectByName('RightHand');
        if (rHand && behavior === 'phone') {
          const phone = new THREE.Mesh(this.phoneGeo, this.phoneMat);
          phone.position.set(-0.02, 0.08, 0.02);
          rHand.add(phone);
        }

        this.root.add(clone);
        this.attendees.push({
          root: clone,
          mixer,
          action,
          headBone: clone.getObjectByName('Head'),
          rArm: clone.getObjectByName('RightArm'),
          rFore: clone.getObjectByName('RightForeArm'),
          rHand,
          lArm: clone.getObjectByName('LeftArm'),
          lFore: clone.getObjectByName('LeftForeArm'),
          lHand: clone.getObjectByName('LeftHand'),
          x,
          z,
          currentYaw: Math.PI,
          phase: Math.random() * Math.PI * 2,
          behavior,
        });

        idx++;
      }
    }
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
        Math.max(0, Math.sin(elapsed * 4.4 + a.phase)) * (0.008 + beatPulse * 0.025 + hype * 0.025);
      a.root.position.y = bounce;
      a.root.rotation.y = a.currentYaw + sway;

      // Update skeletal animation + grounded arm poses in lockstep so T-pose rest frames never flash
      if ((i + this.frameIdx) % 2 === 0) {
        a.action.timeScale = 0.7 + hype * 0.35;
        a.mixer.update(dt * 2);
        a.root.updateMatrixWorld(true);
        if (a.headBone) {
          a.headBone.rotation.x = Math.sin(elapsed * 4.2 + a.phase) * (0.06 + beatPulse * 0.1) - 0.08;
        }

        const q = a.root.quaternion;
        // Relaxed left arm naturally down by hip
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
