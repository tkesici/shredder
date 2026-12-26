import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { aimBoneWorldDirection } from '../engine/HumanIK';

type TintRole = 'none' | 'outfit' | 'hair';
type CrowdPose = 'relaxed' | 'fistUp' | 'handsUp' | 'phone';

interface BakedSubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  tintRole: TintRole;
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
  /** 0..1: how readily this fan starts jumping as hype builds. */
  energy: number;
  tintHex: number;
  hairHex: number;
}

const WARDROBE_TINTS = [0xffffff, 0xcbd5e1, 0xd6b4b4, 0xaec6cf, 0xb8c9b8, 0xd8ccb8, 0xbcc4d4];
const HAIR_TINTS = [0xffffff, 0xd6c4b0, 0xb89b7a, 0x9ca3af, 0xe5c99b];

/** Two baked poses per character template (template index = floor(variant / 2)). */
const VARIANT_POSES: readonly CrowdPose[] = ['relaxed', 'fistUp', 'relaxed', 'phone', 'handsUp', 'relaxed'];

/** Standing rows behind the barricade (barricade rail is at z = 5.95). */
const CROWD_ROWS: ReadonlyArray<{ z: number; count: number; halfSpan: number }> = [
  { z: 6.62, count: 15, halfSpan: 7.6 },
  { z: 7.58, count: 14, halfSpan: 7.4 },
  { z: 8.56, count: 13, halfSpan: 7.0 },
];

/** Sub-centimetre face details that are invisible at crowd distance but cost a draw call each. */
const SKIPPED_DETAIL_MESHES = /(eyelash|eyeao|teeth|tongue)/i;

/** One sphere around the whole audience block so all crowd batches cull together when off-screen. */
const CROWD_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 1.1, 7.6), 8.6);

const ARM_RELAXED_UPPER = new THREE.Vector3(0.14, -0.96, 0.08);
const ARM_RELAXED_FORE = new THREE.Vector3(0.04, -0.9, 0.42);
const ARM_RAISED_UPPER = new THREE.Vector3(0.36, 0.84, 0.26);
const ARM_RAISED_FORE = new THREE.Vector3(0.06, 0.95, 0.28);
const ARM_PHONE_UPPER = new THREE.Vector3(0.22, -0.55, 0.78);
const ARM_PHONE_FORE = new THREE.Vector3(-0.08, 0.78, 0.6);
const LEG_UPPER = new THREE.Vector3(0.035, -1, 0.02);
const LEG_LOWER = new THREE.Vector3(0.0, -1, -0.03);

const WHITE = new THREE.Color(0xffffff);

/**
 * Baked, instanced concert audience.
 *
 * Each character template is posed once (standing, arms down / raised / filming), skinned on the
 * CPU into static geometry and merged per material, then drawn as InstancedMesh batches -- no
 * runtime skeletons or mixers. Per-frame cost is one matrix per fan.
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

  private poseArm(clone: THREE.Object3D, side: 'Left' | 'Right', upper: THREE.Vector3, fore: THREE.Vector3): void {
    // Direction constants are authored for the left arm (+X); mirror X for the right
    const mirror = side === 'Left' ? 1 : -1;
    const arm = clone.getObjectByName(`${side}Arm`);
    const foreArm = clone.getObjectByName(`${side}ForeArm`);
    const hand = clone.getObjectByName(`${side}Hand`);
    const dir = new THREE.Vector3();
    aimBoneWorldDirection(arm, foreArm, dir.set(upper.x * mirror, upper.y, upper.z));
    aimBoneWorldDirection(foreArm, hand, dir.set(fore.x * mirror, fore.y, fore.z));
  }

  private bakeVariant(template: THREE.Group, pose: CrowdPose): BakedCrowdVariant {
    // Start from the bind pose: legs are straight and feet flat, unlike the guitarist stance clips
    const clone = SkeletonUtils.clone(template) as THREE.Group;
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.setScalar(1);
    clone.updateMatrixWorld(true);

    const dir = new THREE.Vector3();
    for (const side of ['Left', 'Right'] as const) {
      const mirror = side === 'Left' ? 1 : -1;
      const upLeg = clone.getObjectByName(`${side}UpLeg`);
      const leg = clone.getObjectByName(`${side}Leg`);
      const foot = clone.getObjectByName(`${side}Foot`);
      aimBoneWorldDirection(upLeg, leg, dir.set(LEG_UPPER.x * mirror, LEG_UPPER.y, LEG_UPPER.z));
      aimBoneWorldDirection(leg, foot, dir.copy(LEG_LOWER));
    }

    const leftRaised = pose === 'handsUp';
    this.poseArm(clone, 'Left', leftRaised ? ARM_RAISED_UPPER : ARM_RELAXED_UPPER, leftRaised ? ARM_RAISED_FORE : ARM_RELAXED_FORE);
    if (pose === 'relaxed') this.poseArm(clone, 'Right', ARM_RELAXED_UPPER, ARM_RELAXED_FORE);
    else if (pose === 'phone') this.poseArm(clone, 'Right', ARM_PHONE_UPPER, ARM_PHONE_FORE);
    else this.poseArm(clone, 'Right', ARM_RAISED_UPPER, ARM_RAISED_FORE);

    // Chin up toward the raised stage
    clone.getObjectByName('Head')?.rotateX(-0.14);
    clone.updateMatrixWorld(true);

    const invClone = new THREE.Matrix4().copy(clone.matrixWorld).invert();
    const toClone = new THREE.Matrix4();
    const v = new THREE.Vector3();

    interface Bucket {
      material: THREE.MeshStandardMaterial;
      tintRole: TintRole;
      geometries: THREE.BufferGeometry[];
    }
    const buckets = new Map<THREE.Material, Bucket>();
    let minY = Infinity;

    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const posAttr = mesh.geometry?.attributes?.position;
      if (!posAttr || posAttr.count === 0) return;
      const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const matTag = `${mesh.name} ${srcMat.name || ''}`;
      if (SKIPPED_DETAIL_MESHES.test(matTag)) return;

      toClone.multiplyMatrices(invClone, mesh.matrixWorld);
      const skinned = mesh as THREE.SkinnedMesh;
      const bakedPositions = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        if (skinned.isSkinnedMesh) {
          skinned.getVertexPosition(i, v).applyMatrix4(toClone);
        } else {
          v.fromBufferAttribute(posAttr, i).applyMatrix4(toClone);
        }
        bakedPositions[i * 3] = v.x;
        bakedPositions[i * 3 + 1] = v.y;
        bakedPositions[i * 3 + 2] = v.z;
        if (v.y < minY) minY = v.y;
      }

      const bakedGeo = new THREE.BufferGeometry();
      bakedGeo.setAttribute('position', new THREE.BufferAttribute(bakedPositions, 3));
      const uvAttr = mesh.geometry.attributes.uv;
      if (uvAttr) bakedGeo.setAttribute('uv', uvAttr.clone());
      if (mesh.geometry.index) bakedGeo.setIndex(mesh.geometry.index.clone());

      let bucket = buckets.get(srcMat);
      if (!bucket) {
        let tintRole: TintRole = 'none';
        if (/(look|outfit|suit|casual|top|shirt|jacket)/i.test(matTag)) tintRole = 'outfit';
        else if (/(hair|ponytail|eyebrow)/i.test(matTag)) tintRole = 'hair';
        bucket = { material: srcMat.clone(), tintRole, geometries: [] };
        buckets.set(srcMat, bucket);
      }
      bucket.geometries.push(bakedGeo);
    });

    // Plant the soles exactly on the floor whatever the rig's bind-pose origin is
    const groundLift = Number.isFinite(minY) ? -minY : 0;
    const subMeshes: BakedSubMesh[] = [];
    for (const bucket of buckets.values()) {
      let geometry = bucket.geometries[0];
      if (bucket.geometries.length > 1) {
        const allHaveUv = bucket.geometries.every((g) => g.attributes.uv !== undefined);
        const allIndexed = bucket.geometries.every((g) => g.index !== null);
        const parts = bucket.geometries.map((g) => {
          if (!allHaveUv) g.deleteAttribute('uv');
          return allIndexed ? g : g.toNonIndexed();
        });
        geometry = mergeGeometries(parts);
        for (const g of bucket.geometries) g.dispose();
      }
      geometry.translate(0, groundLift, 0);
      geometry.computeVertexNormals();
      subMeshes.push({ geometry, material: bucket.material, tintRole: bucket.tintRole });
    }

    const phoneOffset = new THREE.Matrix4();
    const rHand = clone.getObjectByName('RightHand');
    if (rHand) {
      phoneOffset
        .makeTranslation(0, groundLift, 0)
        .multiply(invClone)
        .multiply(rHand.matrixWorld)
        .multiply(toClone.makeTranslation(-0.02, 0.085, 0.022));
    } else {
      phoneOffset.makeTranslation(-0.22, 1.52, 0.32);
    }

    return { subMeshes, hasPhone: pose === 'phone', phoneOffset, instances: [] };
  }

  /**
   * Bakes the audience from its character templates. Each pose of each template is a few
   * milliseconds of skinning on the CPU, and `pause` is awaited between them so that a frame can
   * be drawn in between; the fans appear in {@link root} together, in the last step.
   */
  public async populate(templates: readonly THREE.Group[], pause: () => Promise<void>): Promise<void> {
    if (this.populated) return;
    this.populated = true;

    const templateCount = templates.length;
    for (let t = 0; t < templateCount; t++) {
      for (let pose = 0; pose < 2; pose++) {
        this.variants.push(this.bakeVariant(templates[t], VARIANT_POSES[(t * 2 + pose) % VARIANT_POSES.length]));
        await pause();
      }
    }

    // Deterministic pseudo-random jitter so layout looks organic
    let seed = 1337;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let idx = 0;
    let phoneCount = 0;

    for (let r = 0; r < CROWD_ROWS.length; r++) {
      const cfg = CROWD_ROWS[r];
      const spacing = (cfg.halfSpan * 2) / (cfg.count - 1);
      for (let c = 0; c < cfg.count; c++) {
        // Jitter stays well inside half the spacing so neighbours never overlap
        const x = -cfg.halfSpan + c * spacing + (rand() - 0.5) * spacing * 0.3;
        const z = cfg.z + (rand() - 0.5) * 0.26;
        const scale = 0.94 + rand() * 0.1;

        const tplIdx = (c + r * 2) % templateCount;
        const variantIdx = tplIdx * 2 + (rand() < 0.42 ? 1 : 0);
        const variant = this.variants[variantIdx];

        const inst: CrowdInstance = {
          variantIdx,
          localIdx: variant.instances.length,
          phoneIdx: variant.hasPhone ? phoneCount++ : -1,
          x,
          z,
          scale,
          currentYaw: Math.atan2(-x, 1.85 - z),
          phase: rand() * Math.PI * 2,
          energy: rand(),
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
        const instMesh = this.createBatch(sub.geometry, sub.material, count);
        // Untinted batches carry white: a batch without instance colours would need a program of its own
        for (let i = 0; i < count; i++) {
          const instance = variant.instances[i];
          const tint = sub.tintRole === 'none' ? WHITE : colorScratch.setHex(sub.tintRole === 'outfit' ? instance.tintHex : instance.hairHex);
          instMesh.setColorAt(i, tint);
        }
        sub.instanced = instMesh;
      }
    }

    if (phoneCount > 0) {
      const phoneMat = new THREE.MeshStandardMaterial({
        color: 0xfef9f0,
        emissive: 0xdde8ff,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      });
      this.phoneInstanced = this.createBatch(new THREE.BoxGeometry(0.068, 0.14, 0.008), phoneMat, phoneCount);
      for (let i = 0; i < phoneCount; i++) this.phoneInstanced.setColorAt(i, WHITE);
    }

    // Write real matrices immediately so shader warm-up sees the populated crowd
    this.update(0.016, 0, 0, 1.85, 0.35, 0);
  }

  private createBatch(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.boundingSphere = CROWD_BOUNDS;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(mesh);
    return mesh;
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
    const grooveSpeed = 4.4 + hype * 2.2;

    for (let i = 0; i < this.attendees.length; i++) {
      const a = this.attendees[i];
      const targetYaw = Math.atan2(guitaristX - a.x, guitaristZ - a.z);
      let diff = targetYaw - a.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.currentYaw += diff * lerpRate;

      const wave = Math.sin(elapsed * grooveSpeed + a.phase);
      const sway = Math.sin(elapsed * 2.1 + a.phase) * (0.03 + hype * 0.05);
      const lean = wave * (0.015 + beatPulse * 0.03 + hype * 0.02);
      // Everyone bobs; as hype passes each fan's own threshold they start properly jumping
      const jumpDrive = THREE.MathUtils.clamp((hype - 0.35 - a.energy * 0.4) * 3.0, 0, 1);
      const bounce = Math.max(0, wave) * (0.012 + beatPulse * 0.025 + hype * 0.03 + jumpDrive * 0.16);

      this.tmpPos.set(a.x, bounce, a.z);
      this.tmpEuler.set(lean, a.currentYaw + sway, sway * 0.35);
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
        if (inst) inst.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.phoneInstanced) this.phoneInstanced.instanceMatrix.needsUpdate = true;
  }
}
