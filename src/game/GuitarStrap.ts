import * as THREE from 'three';
import { getLeatherStrapTextures } from './StageTextures';

const SEGMENTS = 40;

export interface TorsoFit {
  sp1FrontOffset: number;
  sp1BackOffset: number;
  sp2FrontOffset: number;
  sp2BackOffset: number;
  halfWidth: number;
  shoulderCrestOffsetY: number;
  shoulderFrontOffsetZ: number;
}

const DEFAULT_TORSO_FIT: TorsoFit = {
  sp1FrontOffset: 0.112,
  sp1BackOffset: -0.132,
  sp2FrontOffset: 0.112,
  sp2BackOffset: -0.138,
  halfWidth: 0.165,
  shoulderCrestOffsetY: 0.036,
  shoulderFrontOffsetZ: 0.072,
};

/**
 * Samples torso cross-section vertices from a loaded human character mesh so
 * strap wrap and guitar body distance conform flush to that exact rig.
 */
export function measureTorsoFit(model: THREE.Object3D): TorsoFit {
  if (model.userData.__torsoFit) {
    return model.userData.__torsoFit as TorsoFit;
  }

  model.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const toModel = new THREE.Matrix4();

  const bSp1 = model.getObjectByName('Spine1');
  const bSp2 = model.getObjectByName('Spine2');
  const bLArm = model.getObjectByName('LeftArm');
  const bLSh = model.getObjectByName('LeftShoulder');
  if (!bSp1 || !bSp2 || !bLArm || !bLSh) return DEFAULT_TORSO_FIT;

  const pSp1 = new THREE.Vector3();
  const pSp2 = new THREE.Vector3();
  const pLArm = new THREE.Vector3();
  const pLSh = new THREE.Vector3();
  bSp1.getWorldPosition(pSp1).applyMatrix4(invRoot);
  bSp2.getWorldPosition(pSp2).applyMatrix4(invRoot);
  bLArm.getWorldPosition(pLArm).applyMatrix4(invRoot);
  bLSh.getWorldPosition(pLSh).applyMatrix4(invRoot);

  let sp1FrontZ = -999;
  let sp1BackZ = 999;
  let sp2FrontZ = -999;
  let sp2BackZ = 999;
  let halfWidth = 0;
  let shTopY = -999;
  let shFrontZ = -999;

  // Sample outer trapezius / collarbone slope away from neck side wall
  const shMidX = THREE.MathUtils.lerp(pLSh.x, pLArm.x, 0.58);
  const shMidZ = THREE.MathUtils.lerp(pLSh.z, pLArm.z, 0.5);
  const v = new THREE.Vector3();

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const tag = `${mesh.name} ${(mesh.material as THREE.Material)?.name || ''}`;
    if (/(hair|teeth|tongue|eyeball|eyelash|shoe|boot)/i.test(tag)) return;
    const posAttr = mesh.geometry?.attributes?.position;
    if (!posAttr) return;

    toModel.multiplyMatrices(invRoot, mesh.matrixWorld);
    const skinned = mesh as THREE.SkinnedMesh;
    const step = Math.max(1, Math.floor(posAttr.count / 1200));

    for (let i = 0; i < posAttr.count; i += step) {
      if (skinned.isSkinnedMesh) {
        skinned.getVertexPosition(i, v).applyMatrix4(toModel);
      } else {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(toModel);
      }

      if (Math.abs(v.y - pSp1.y) < 0.045 && Math.abs(v.x) < 0.2) {
        sp1FrontZ = Math.max(sp1FrontZ, v.z);
        sp1BackZ = Math.min(sp1BackZ, v.z);
        halfWidth = Math.max(halfWidth, Math.abs(v.x));
      }
      if (Math.abs(v.y - pSp2.y) < 0.045 && Math.abs(v.x) < 0.2) {
        sp2FrontZ = Math.max(sp2FrontZ, v.z);
        sp2BackZ = Math.min(sp2BackZ, v.z);
      }
      if (Math.abs(v.x - shMidX) < 0.022 && Math.abs(v.z - shMidZ) < 0.045 && v.y > Math.min(pLSh.y, pLArm.y) && v.y < Math.max(pLSh.y, pLArm.y) + 0.06) {
        shTopY = Math.max(shTopY, v.y);
        shFrontZ = Math.max(shFrontZ, v.z);
      }
    }
  });

  const shBaseY = Math.max(pLSh.y, pLArm.y);
  const fit: TorsoFit = {
    sp1FrontOffset: sp1FrontZ > -900 ? THREE.MathUtils.clamp(sp1FrontZ - pSp1.z, 0.085, 0.18) : DEFAULT_TORSO_FIT.sp1FrontOffset,
    sp1BackOffset: sp1BackZ < 900 ? THREE.MathUtils.clamp(sp1BackZ - pSp1.z, -0.16, -0.055) : DEFAULT_TORSO_FIT.sp1BackOffset,
    sp2FrontOffset: sp2FrontZ > -900 ? THREE.MathUtils.clamp(sp2FrontZ - pSp2.z, 0.085, 0.18) : DEFAULT_TORSO_FIT.sp2FrontOffset,
    sp2BackOffset: sp2BackZ < 900 ? THREE.MathUtils.clamp(sp2BackZ - pSp2.z, -0.16, -0.065) : DEFAULT_TORSO_FIT.sp2BackOffset,
    halfWidth: halfWidth > 0.05 ? THREE.MathUtils.clamp(halfWidth, 0.135, 0.21) : DEFAULT_TORSO_FIT.halfWidth,
    shoulderCrestOffsetY: shTopY > -900 ? THREE.MathUtils.clamp(shTopY - shBaseY, 0.018, 0.034) : DEFAULT_TORSO_FIT.shoulderCrestOffsetY,
    shoulderFrontOffsetZ: shFrontZ > -900 ? THREE.MathUtils.clamp(shFrontZ - pLArm.z, 0.048, 0.088) : DEFAULT_TORSO_FIT.shoulderFrontOffsetZ,
  };
  model.userData.__torsoFit = fit;
  return fit;
}

/**
 * Dynamic stitched-leather guitar strap ribbon hugging chest, shoulder crest, back,
 * and right waist cleanly onto outer horn and bottom tail end-pins with zero gaps or slicing.
 */
export class DynamicGuitarStrap {
  public readonly group = new THREE.Group();
  private readonly geometry: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly upperPinMesh: THREE.Mesh;
  private readonly tailPinMesh: THREE.Mesh;

  private readonly upperPinAnchor = new THREE.Object3D();
  private readonly tailPinAnchor = new THREE.Object3D();

  private readonly pts = Array.from({ length: 10 }, () => new THREE.Vector3());
  private readonly curve = new THREE.CatmullRomCurve3(this.pts, false, 'centripetal', 0.45);

  private readonly sp1 = new THREE.Vector3();
  private readonly sp2 = new THREE.Vector3();
  private readonly hips = new THREE.Vector3();
  private readonly lSh = new THREE.Vector3();
  private readonly lArm = new THREE.Vector3();
  private readonly rArm = new THREE.Vector3();
  private readonly pUp = new THREE.Vector3();
  private readonly pTail = new THREE.Vector3();

  private readonly tmpPt = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpOut = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();

  constructor(guitarMount: THREE.Object3D) {
    guitarMount.add(this.upperPinAnchor, this.tailPinAnchor);

    const maps = getLeatherStrapTextures();
    const strapMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: maps.roughnessMap,
      roughness: 0.68,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const chromePinMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce3,
      metalness: 0.92,
      roughness: 0.16,
    });
    const pinGeo = new THREE.CylinderGeometry(0.011, 0.009, 0.016, 12);
    this.upperPinMesh = new THREE.Mesh(pinGeo, chromePinMat);
    this.tailPinMesh = new THREE.Mesh(pinGeo, chromePinMat);
    this.group.add(this.upperPinMesh, this.tailPinMesh);

    const vCount = (SEGMENTS + 1) * 2;
    const positions = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= SEGMENTS; i++) {
      const v = i / SEGMENTS;
      uvs[i * 4] = 0;
      uvs[i * 4 + 1] = v;
      uvs[i * 4 + 2] = 1;
      uvs[i * 4 + 3] = v;

      if (i < SEGMENTS) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);

    const ribbon = new THREE.Mesh(this.geometry, strapMat);
    ribbon.castShadow = true;
    ribbon.frustumCulled = false;
    this.group.add(ribbon);
  }

  public setGuitarDimensions(length: number, upperBoutY: number): void {
    this.upperPinAnchor.position.set(length * 0.06, upperBoutY * 0.94, 0.006);
    this.tailPinAnchor.position.set(-length * 0.492, -0.01, 0.0);
  }

  public update(characterRoot: THREE.Object3D, model: THREE.Object3D): void {
    const bSp1 = model.getObjectByName('Spine1');
    const bSp2 = model.getObjectByName('Spine2');
    const bHips = model.getObjectByName('Hips');
    const bLSh = model.getObjectByName('LeftShoulder');
    const bLArm = model.getObjectByName('LeftArm');
    const bRArm = model.getObjectByName('RightArm');
    if (!bSp1 || !bSp2 || !bHips || !bLSh || !bLArm || !bRArm) return;

    const fit = measureTorsoFit(model);

    const toLocal = (obj: THREE.Object3D, out: THREE.Vector3): void => {
      obj.getWorldPosition(out);
      characterRoot.worldToLocal(out);
    };

    toLocal(bSp1, this.sp1);
    toLocal(bSp2, this.sp2);
    toLocal(bHips, this.hips);
    toLocal(bLSh, this.lSh);
    toLocal(bLArm, this.lArm);
    toLocal(bRArm, this.rArm);
    toLocal(this.upperPinAnchor, this.pUp);
    toLocal(this.tailPinAnchor, this.pTail);

    this.upperPinMesh.position.copy(this.pUp);
    this.tailPinMesh.position.copy(this.pTail);

    const shoulderMidX = THREE.MathUtils.lerp(this.lSh.x, this.lArm.x, 0.44);
    const shBaseY = Math.max(this.lSh.y, this.lArm.y);
    const shTopY = shBaseY + fit.shoulderCrestOffsetY;

    const chestFrontZ = this.sp2.z + fit.sp2FrontOffset;
    const chestBackZ = this.sp2.z + fit.sp2BackOffset;
    const waistBackZ = this.sp1.z + fit.sp1BackOffset;

    this.pts[0].copy(this.pUp);
    this.pts[1].set(
      THREE.MathUtils.lerp(this.pUp.x, shoulderMidX * 0.9, 0.45),
      THREE.MathUtils.lerp(this.pUp.y, shTopY - 0.012, 0.48),
      Math.max(chestFrontZ + 0.018, THREE.MathUtils.lerp(this.pUp.z, chestFrontZ + 0.016, 0.5))
    );
    this.pts[2].set(shoulderMidX * 0.94, shTopY - 0.005, Math.max(chestFrontZ - 0.01, this.lArm.z + 0.11));
    this.pts[3].set(shoulderMidX * 0.95, shTopY + 0.002, THREE.MathUtils.lerp(this.lArm.z + 0.03, this.sp2.z, 0.35));
    this.pts[4].set(shoulderMidX * 0.92, shTopY - 0.014, chestBackZ - 0.004);
    this.pts[5].set(this.sp2.x + 0.025, this.sp2.y + 0.004, chestBackZ - 0.003);
    this.pts[6].set(this.rArm.x * 0.62, this.sp1.y - 0.04, waistBackZ + 0.006);
    this.pts[7].set(-fit.halfWidth - 0.004, this.hips.y + 0.06, this.sp1.z - 0.025);
    this.pts[8].set(this.pTail.x - 0.024, this.pTail.y - 0.03, this.pTail.z - 0.008);
    this.pts[9].copy(this.pTail);

    const arr = this.posAttr.array as Float32Array;
    const halfWidth = 0.022;
    const smoothstep = (a: number, b: number, x: number): number => {
      const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };

    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      this.curve.getPoint(u, this.tmpPt);
      this.curve.getTangent(u, this.tmpTan);

      const hFrac = THREE.MathUtils.clamp((this.tmpPt.y - this.sp1.y) / Math.max(0.05, this.sp2.y - this.sp1.y), 0, 1);
      const spineX = THREE.MathUtils.lerp(this.sp1.x, this.sp2.x, hFrac);
      const spineZ = THREE.MathUtils.lerp(this.sp1.z, this.sp2.z, hFrac);

      const dx = this.tmpPt.x - spineX;
      const dz = this.tmpPt.z - spineZ;
      const rx = fit.halfWidth + 0.006;
      const rzFront = THREE.MathUtils.lerp(fit.sp1FrontOffset, fit.sp2FrontOffset, hFrac) + 0.015;
      const rzBack = Math.abs(THREE.MathUtils.lerp(fit.sp1BackOffset, fit.sp2BackOffset, hFrac)) + 0.006;
      const rz = dz >= 0 ? rzFront : rzBack;

      const inTorsoBand = u > 0.03 && u < 0.78 && this.tmpPt.y < shBaseY + 0.008;
      if (inTorsoBand) {
        const normSq = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
        if (normSq < 1.0 && normSq > 1e-5) {
          const push = 1.015 / Math.sqrt(normSq);
          this.tmpPt.x = spineX + dx * push;
          this.tmpPt.z = spineZ + dz * push;
        }
      }

      // C2-smooth continuous normal blend from chest -> shoulder crest -> back -> right hip
      const wCrest = smoothstep(0.14, 0.28, u) * (1 - smoothstep(0.32, 0.48, u));
      const wBack = smoothstep(0.32, 0.48, u) * (1 - smoothstep(0.68, 0.84, u));
      const wHip = smoothstep(0.68, 0.84, u);
      const wFront = Math.max(0, 1 - wCrest - wBack - wHip);

      this.tmpOut.set(
        wFront * 0.14 + wCrest * 0.12 - wBack * 0.06 - wHip * 0.82,
        wFront * 0.22 + wCrest * 0.98 + wBack * 0.1 - wHip * 0.15,
        wFront * 0.96 + wCrest * 0.06 - wBack * 0.99 + wHip * 0.54
      );
      if (this.tmpOut.lengthSq() < 1e-5) this.tmpOut.set(0, 1, 0);
      this.tmpOut.normalize();

      this.tmpSide.crossVectors(this.tmpTan, this.tmpOut);
      if (this.tmpSide.lengthSq() < 1e-5) this.tmpSide.set(1, 0, 0);
      this.tmpSide.normalize().multiplyScalar(halfWidth);

      const vi = i * 6;
      const surfaceClear = 0.003;
      arr[vi] = this.tmpPt.x - this.tmpSide.x + this.tmpOut.x * surfaceClear;
      arr[vi + 1] = this.tmpPt.y - this.tmpSide.y + this.tmpOut.y * surfaceClear;
      arr[vi + 2] = this.tmpPt.z - this.tmpSide.z + this.tmpOut.z * surfaceClear;

      arr[vi + 3] = this.tmpPt.x + this.tmpSide.x + this.tmpOut.x * surfaceClear;
      arr[vi + 4] = this.tmpPt.y + this.tmpSide.y + this.tmpOut.y * surfaceClear;
      arr[vi + 5] = this.tmpPt.z + this.tmpSide.z + this.tmpOut.z * surfaceClear;
    }

    this.posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
