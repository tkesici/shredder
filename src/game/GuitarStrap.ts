import * as THREE from 'three';
import type { GuitarGeometrySpec } from './AssetLoader';
import { getLeatherStrapTextures } from './StageTextures';

const SEGMENTS = 44;
const GRID = 20;

const TORSO_X_MIN = -0.23;
const TORSO_X_MAX = 0.23;
const TORSO_Y_MIN = -0.42;
const TORSO_Y_MAX = 0.26;

const SH_X_MIN = 0.03;
const SH_X_MAX = 0.20;
const SH_Z_MIN = -0.17;
const SH_Z_MAX = 0.17;

export interface TorsoFit {
  sp1FrontOffset: number;
  sp1BackOffset: number;
  sp2FrontOffset: number;
  sp2BackOffset: number;
  halfWidth: number;
  shoulderCrestOffsetY: number;
  shoulderFrontOffsetZ: number;
}

export interface TorsoSurfaceMap {
  frontZ: Float32Array; // GRID x GRID over (rx, ry)
  backZ: Float32Array;  // GRID x GRID over (rx, ry)
  topY: Float32Array;   // GRID x GRID over left shoulder (rx, rz)
  rightX: Float32Array; // GRID over ry
  restSp2Pos: THREE.Vector3;
  restSp2Quat: THREE.Quaternion;
  strapShX: number;
  peakY: number;
  peakZ: number;
  collarFrontZ: number;
  upperBackZ: number;
  fit: TorsoFit;
}

const DEFAULT_TORSO_FIT: TorsoFit = {
  sp1FrontOffset: 0.115,
  sp1BackOffset: -0.125,
  sp2FrontOffset: 0.118,
  sp2BackOffset: -0.128,
  halfWidth: 0.162,
  shoulderCrestOffsetY: 0.055,
  shoulderFrontOffsetZ: 0.072,
};

const torsoMapByKey = new Map<string, TorsoSurfaceMap>();
const torsoMapByObject = new WeakMap<THREE.Object3D, TorsoSurfaceMap>();

function bilerpGrid(
  grid: Float32Array,
  uNorm: number,
  vNorm: number,
  emptySentinel: number,
  isMaxField: boolean
): number {
  const gx = THREE.MathUtils.clamp(uNorm * (GRID - 1), 0, GRID - 1);
  const gy = THREE.MathUtils.clamp(vNorm * (GRID - 1), 0, GRID - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(GRID - 1, x0 + 1);
  const y1 = Math.min(GRID - 1, y0 + 1);
  const tx = gx - x0;
  const ty = gy - y0;

  const v00 = grid[y0 * GRID + x0];
  const v10 = grid[y0 * GRID + x1];
  const v01 = grid[y1 * GRID + x0];
  const v11 = grid[y1 * GRID + x1];

  const valid00 = isMaxField ? v00 > -900 : v00 < 900;
  const valid10 = isMaxField ? v10 > -900 : v10 < 900;
  const valid01 = isMaxField ? v01 > -900 : v01 < 900;
  const valid11 = isMaxField ? v11 > -900 : v11 < 900;

  if (valid00 && valid10 && valid01 && valid11) {
    const a = v00 + (v10 - v00) * tx;
    const b = v01 + (v11 - v01) * tx;
    return a + (b - a) * ty;
  }

  let sum = 0;
  let wSum = 0;
  const add = (val: number, ok: boolean, w: number): void => {
    if (ok) {
      sum += val * w;
      wSum += w;
    }
  };
  add(v00, valid00, (1 - tx) * (1 - ty) + 0.05);
  add(v10, valid10, tx * (1 - ty) + 0.05);
  add(v01, valid01, (1 - tx) * ty + 0.05);
  add(v11, valid11, tx * ty + 0.05);
  return wSum > 0 ? sum / wSum : emptySentinel;
}

export function sampleFrontZ(map: TorsoSurfaceMap, rx: number, ry: number): number {
  const u = (rx - TORSO_X_MIN) / (TORSO_X_MAX - TORSO_X_MIN);
  const v = (ry - TORSO_Y_MIN) / (TORSO_Y_MAX - TORSO_Y_MIN);
  if (u < 0 || u > 1 || v < 0 || v > 1) return -999;
  return bilerpGrid(map.frontZ, u, v, -999, true);
}

export function sampleBackZ(map: TorsoSurfaceMap, rx: number, ry: number): number {
  const u = (rx - TORSO_X_MIN) / (TORSO_X_MAX - TORSO_X_MIN);
  const v = (ry - TORSO_Y_MIN) / (TORSO_Y_MAX - TORSO_Y_MIN);
  if (u < 0 || u > 1 || v < 0 || v > 1) return 999;
  return bilerpGrid(map.backZ, u, v, 999, false);
}

export function sampleTopY(map: TorsoSurfaceMap, rx: number, rz: number): number {
  const u = (rx - SH_X_MIN) / (SH_X_MAX - SH_X_MIN);
  const v = (rz - SH_Z_MIN) / (SH_Z_MAX - SH_Z_MIN);
  if (u < 0 || u > 1 || v < 0 || v > 1) return -999;
  return bilerpGrid(map.topY, u, v, -999, true);
}

export function sampleRightX(map: TorsoSurfaceMap, ry: number): number {
  const v = THREE.MathUtils.clamp((ry - TORSO_Y_MIN) / (TORSO_Y_MAX - TORSO_Y_MIN), 0, 1);
  const gy = v * (GRID - 1);
  const y0 = Math.floor(gy);
  const y1 = Math.min(GRID - 1, y0 + 1);
  const a = map.rightX[y0];
  const b = map.rightX[y1];
  if (a < 900 && b < 900) return THREE.MathUtils.lerp(a, b, gy - y0);
  if (a < 900) return a;
  if (b < 900) return b;
  return -map.fit.halfWidth;
}

/**
 * Builds and caches a meter-space 3D surface envelope (front chest, back, shoulder crest, right waist)
 * relative to Spine2 in rest pose so guitar straps track torso lean/twist with zero mesh penetration.
 */
export function buildTorsoSurfaceMap(model: THREE.Object3D, cacheKey?: string): TorsoSurfaceMap {
  const key = cacheKey ?? (typeof model.userData.__torsoKey === 'string' ? model.userData.__torsoKey : undefined);
  if (key) {
    model.userData.__torsoKey = key;
    const hit = torsoMapByKey.get(key);
    if (hit) return hit;
  }
  const weakHit = torsoMapByObject.get(model);
  if (weakHit) return weakHit;

  model.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const toModel = new THREE.Matrix4();

  const bSp1 = model.getObjectByName('Spine1');
  const bSp2 = model.getObjectByName('Spine2');
  const bLArm = model.getObjectByName('LeftArm');
  const bLSh = model.getObjectByName('LeftShoulder');
  const bNeck = model.getObjectByName('Neck') ?? model.getObjectByName('Head');

  const frontZ = new Float32Array(GRID * GRID).fill(-999);
  const backZ = new Float32Array(GRID * GRID).fill(999);
  const topY = new Float32Array(GRID * GRID).fill(-999);
  const rightX = new Float32Array(GRID).fill(999);

  if (!bSp1 || !bSp2 || !bLArm || !bLSh) {
    const fallback: TorsoSurfaceMap = {
      frontZ,
      backZ,
      topY,
      rightX,
      restSp2Pos: new THREE.Vector3(0, 1.3, 0),
      restSp2Quat: new THREE.Quaternion(),
      strapShX: 0.105,
      peakY: 0.19,
      peakZ: -0.06,
      collarFrontZ: 0.11,
      upperBackZ: -0.11,
      fit: DEFAULT_TORSO_FIT,
    };
    return fallback;
  }

  const pSp1 = new THREE.Vector3();
  const pSp2 = new THREE.Vector3();
  const pLArm = new THREE.Vector3();
  const pLSh = new THREE.Vector3();
  const pNeck = new THREE.Vector3();

  bSp1.getWorldPosition(pSp1).applyMatrix4(invRoot);
  bSp2.getWorldPosition(pSp2).applyMatrix4(invRoot);
  bLArm.getWorldPosition(pLArm).applyMatrix4(invRoot);
  bLSh.getWorldPosition(pLSh).applyMatrix4(invRoot);
  if (bNeck) {
    bNeck.getWorldPosition(pNeck).applyMatrix4(invRoot);
  } else {
    pNeck.set(pSp2.x, pSp2.y + 0.19, pSp2.z);
  }

  const qRoot = new THREE.Quaternion();
  const qSp2 = new THREE.Quaternion();
  model.getWorldQuaternion(qRoot);
  bSp2.getWorldQuaternion(qSp2);
  const restSp2Quat = qRoot.invert().multiply(qSp2).normalize();

  const neckRelY = pNeck.y - pSp2.y;
  const sp1RelY = pSp1.y - pSp2.y;
  const sp1RelZ = pSp1.z - pSp2.z;
  const strapShX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(pLSh.x - pSp2.x, pLArm.x - pSp2.x, 0.52), 0.085, 0.135);
  const maxTorsoArmX = Math.max(0.185, Math.abs(pLArm.x - pSp2.x) + 0.025);

  let sp1FrontZ = -999;
  let sp1BackZ = 999;
  let sp2FrontZ = -999;
  let sp2BackZ = 999;
  let halfWidth = 0;

  const v = new THREE.Vector3();

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const tag = `${mesh.name} ${(mesh.material as THREE.Material)?.name || ''}`;
    if (/(hair|teeth|tongue|eyeball|eyelash|eye|shoe|boot|custom)/i.test(tag)) return;
    const posAttr = mesh.geometry?.attributes?.position;
    if (!posAttr) return;

    toModel.multiplyMatrices(invRoot, mesh.matrixWorld);
    const skinned = mesh as THREE.SkinnedMesh;
    const step = posAttr.count > 9000 ? 2 : 1;

    for (let i = 0; i < posAttr.count; i += step) {
      if (skinned.isSkinnedMesh) {
        skinned.getVertexPosition(i, v).applyMatrix4(toModel);
      } else {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(toModel);
      }

      const rx = v.x - pSp2.x;
      const ry = v.y - pSp2.y;
      const rz = v.z - pSp2.z;

      if (ry < TORSO_Y_MIN || ry > TORSO_Y_MAX) continue;
      // Exclude outstretched T-pose arms & hands
      if (Math.abs(rx) > maxTorsoArmX) continue;
      if (ry < 0.06 && Math.abs(rx) > 0.195) continue;
      // Exclude neck cylinder & chin/head
      if (Math.abs(rx) < 0.072 && ry > neckRelY - 0.015) continue;
      if (ry > neckRelY + 0.065) continue;

      if (Math.abs(ry - sp1RelY) < 0.045 && Math.abs(rx) < 0.19) {
        sp1FrontZ = Math.max(sp1FrontZ, rz);
        sp1BackZ = Math.min(sp1BackZ, rz);
        halfWidth = Math.max(halfWidth, Math.abs(rx));
      }
      if (Math.abs(ry) < 0.045 && Math.abs(rx) < 0.19) {
        sp2FrontZ = Math.max(sp2FrontZ, rz);
        sp2BackZ = Math.min(sp2BackZ, rz);
      }

      // Splat into frontZ & backZ (3x3 neighborhood so triangle interiors have zero gaps)
      const ix = Math.round(((rx - TORSO_X_MIN) / (TORSO_X_MAX - TORSO_X_MIN)) * (GRID - 1));
      const iy = Math.round(((ry - TORSO_Y_MIN) / (TORSO_Y_MAX - TORSO_Y_MIN)) * (GRID - 1));
      if (ix >= 0 && ix < GRID && iy >= 0 && iy < GRID) {
        for (let dy = -1; dy <= 1; dy++) {
          const ny = iy + dy;
          if (ny < 0 || ny >= GRID) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = ix + dx;
            if (nx < 0 || nx >= GRID) continue;
            const falloff = dx === 0 && dy === 0 ? 0 : 0.0025;
            const cell = ny * GRID + nx;
            if (rz - falloff > frontZ[cell]) frontZ[cell] = rz - falloff;
            if (rz + falloff < backZ[cell]) backZ[cell] = rz + falloff;
          }
        }
      }

      // Right torso profile (rx < -0.05)
      if (rx < -0.05 && Math.abs(rz) < 0.12 && iy >= 0 && iy < GRID) {
        for (let dy = -1; dy <= 1; dy++) {
          const ny = iy + dy;
          if (ny >= 0 && ny < GRID && rx < rightX[ny]) {
            rightX[ny] = Math.max(-0.205, rx);
          }
        }
      }

      // Left shoulder crest topY over (rx, rz)
      if (rx >= SH_X_MIN && rx <= SH_X_MAX && rz >= SH_Z_MIN && rz <= SH_Z_MAX && ry > 0.03) {
        const sx = Math.round(((rx - SH_X_MIN) / (SH_X_MAX - SH_X_MIN)) * (GRID - 1));
        const sz = Math.round(((rz - SH_Z_MIN) / (SH_Z_MAX - SH_Z_MIN)) * (GRID - 1));
        for (let dz = -1; dz <= 1; dz++) {
          const nz = sz + dz;
          if (nz < 0 || nz >= GRID) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = sx + dx;
            if (nx < 0 || nx >= GRID) continue;
            const falloff = dx === 0 && dz === 0 ? 0 : 0.0025;
            const cell = nz * GRID + nx;
            if (ry - falloff > topY[cell]) topY[cell] = ry - falloff;
          }
        }
      }
    }
  });

  // Locate true shoulder peak along strapShX across Z
  let peakY = 0.175;
  let peakZ = -0.06;
  let bestPeak = -999;
  for (let s = 0; s <= 24; s++) {
    const rz = THREE.MathUtils.lerp(-0.14, 0.10, s / 24);
    const ty = sampleTopY({ topY } as TorsoSurfaceMap, strapShX, rz);
    if (ty > bestPeak) {
      bestPeak = ty;
      peakZ = rz;
    }
  }
  if (bestPeak > -900) {
    peakY = bestPeak;
  }

  const shBaseRelY = Math.max(pLSh.y, pLArm.y) - pSp2.y;
  const fit: TorsoFit = {
    sp1FrontOffset: sp1FrontZ > -900 ? THREE.MathUtils.clamp(sp1FrontZ - sp1RelZ, 0.085, 0.185) : DEFAULT_TORSO_FIT.sp1FrontOffset,
    sp1BackOffset: sp1BackZ < 900 ? THREE.MathUtils.clamp(sp1BackZ - sp1RelZ, -0.165, -0.055) : DEFAULT_TORSO_FIT.sp1BackOffset,
    sp2FrontOffset: sp2FrontZ > -900 ? THREE.MathUtils.clamp(sp2FrontZ, 0.085, 0.19) : DEFAULT_TORSO_FIT.sp2FrontOffset,
    sp2BackOffset: sp2BackZ < 900 ? THREE.MathUtils.clamp(sp2BackZ, -0.165, -0.065) : DEFAULT_TORSO_FIT.sp2BackOffset,
    halfWidth: halfWidth > 0.05 ? THREE.MathUtils.clamp(halfWidth, 0.132, 0.205) : DEFAULT_TORSO_FIT.halfWidth,
    shoulderCrestOffsetY: THREE.MathUtils.clamp(peakY - shBaseRelY, 0.025, 0.115),
    shoulderFrontOffsetZ: DEFAULT_TORSO_FIT.shoulderFrontOffsetZ,
  };

  const tempMap: TorsoSurfaceMap = {
    frontZ,
    backZ,
    topY,
    rightX,
    restSp2Pos: pSp2.clone(),
    restSp2Quat,
    strapShX,
    peakY,
    peakZ,
    collarFrontZ: fit.sp2FrontOffset,
    upperBackZ: fit.sp2BackOffset,
    fit,
  };

  const cfz = sampleFrontZ(tempMap, strapShX * 0.9, Math.min(peakY - 0.045, 0.12));
  if (cfz > -900) tempMap.collarFrontZ = cfz;
  const ubz = sampleBackZ(tempMap, strapShX * 0.85, Math.min(peakY - 0.045, 0.13));
  if (ubz < 900) tempMap.upperBackZ = ubz;

  if (key) {
    torsoMapByKey.set(key, tempMap);
  }
  torsoMapByObject.set(model, tempMap);
  return tempMap;
}

export function measureTorsoFit(model: THREE.Object3D): TorsoFit {
  return buildTorsoSurfaceMap(model).fit;
}

/**
 * Dynamic stitched-leather guitar strap ribbon hugging chest, true shoulder crest, upper/lower back,
 * and right waist cleanly onto measured guitar horn & tail strap pins with zero clipping or floating loops.
 */
export class DynamicGuitarStrap {
  public readonly group = new THREE.Group();
  private readonly geometry: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly normAttr: THREE.BufferAttribute;
  private readonly upperPinMesh: THREE.Mesh;
  private readonly tailPinMesh: THREE.Mesh;

  private readonly upperPinAnchor = new THREE.Object3D();
  private readonly tailPinAnchor = new THREE.Object3D();
  private currentSpec: GuitarGeometrySpec | null = null;

  private readonly pts = Array.from({ length: 11 }, () => new THREE.Vector3());
  private readonly curve = new THREE.CatmullRomCurve3(this.pts, false, 'centripetal', 0.42);

  private readonly sp1 = new THREE.Vector3();
  private readonly sp2 = new THREE.Vector3();
  private readonly hips = new THREE.Vector3();
  private readonly pUp = new THREE.Vector3();
  private readonly pTail = new THREE.Vector3();

  private readonly qRoot = new THREE.Quaternion();
  private readonly qSp2 = new THREE.Quaternion();
  private readonly curSp2Quat = new THREE.Quaternion();
  private readonly deltaQ = new THREE.Quaternion();
  private readonly invDeltaQ = new THREE.Quaternion();
  private readonly invGuitarMount = new THREE.Matrix4();
  private readonly guitarToRoot = new THREE.Matrix4();

  private readonly tmpPt = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpOut = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpRel = new THREE.Vector3();
  private readonly tmpEdgeL = new THREE.Vector3();
  private readonly tmpEdgeR = new THREE.Vector3();
  private readonly tmpGLocal = new THREE.Vector3();

  constructor(guitarMount: THREE.Object3D) {
    guitarMount.add(this.upperPinAnchor, this.tailPinAnchor);

    const maps = getLeatherStrapTextures();
    const strapMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: maps.roughnessMap,
      roughness: 0.66,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const chromePinMat = new THREE.MeshStandardMaterial({
      color: 0xdce0e8,
      metalness: 0.92,
      roughness: 0.16,
    });
    const pinGeo = new THREE.CylinderGeometry(0.0085, 0.0065, 0.014, 10);
    pinGeo.rotateZ(Math.PI * 0.5);
    this.upperPinMesh = new THREE.Mesh(pinGeo, chromePinMat);
    this.tailPinMesh = new THREE.Mesh(pinGeo, chromePinMat);
    this.group.add(this.upperPinMesh, this.tailPinMesh);

    const vCount = (SEGMENTS + 1) * 2;
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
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
    this.normAttr = new THREE.BufferAttribute(normals, 3);
    this.normAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('normal', this.normAttr);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);

    const ribbon = new THREE.Mesh(this.geometry, strapMat);
    ribbon.castShadow = true;
    ribbon.frustumCulled = false;
    this.group.add(ribbon);
  }

  public setGuitarSpec(spec: GuitarGeometrySpec): void {
    this.currentSpec = spec;
    // Place anchors directly on the measured physical horn/bout & tail rim vertices
    this.upperPinAnchor.position.set(
      spec.upperStrapPin.x + 0.005,
      spec.upperStrapPin.y + 0.003,
      spec.upperStrapPin.z
    );
    this.tailPinAnchor.position.set(
      spec.tailStrapPin.x - 0.005,
      spec.tailStrapPin.y,
      spec.tailStrapPin.z
    );
  }

  private sp2PointToRoot(rx: number, ry: number, rz: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(rx, ry, rz).applyQuaternion(this.deltaQ).add(this.sp2);
  }

  private clampVertexOutsideTorsoAndGuitar(
    pt: THREE.Vector3,
    map: TorsoSurfaceMap,
    clearance: number,
    guitarMount: THREE.Object3D | undefined,
    spec: GuitarGeometrySpec | null,
    checkGuitarBody: boolean
  ): void {
    // 1. Clamp against 3D TorsoSurfaceMap in live Spine2-tracked meter frame
    this.tmpRel.copy(pt).sub(this.sp2).applyQuaternion(this.invDeltaQ);
    const rx = this.tmpRel.x;
    const ry = this.tmpRel.y;
    const rz = this.tmpRel.z;

    if (rx > TORSO_X_MIN && rx < TORSO_X_MAX && ry > TORSO_Y_MIN && ry < TORSO_Y_MAX) {
      const fz = sampleFrontZ(map, rx, ry);
      const bz = sampleBackZ(map, rx, ry);
      const ty = rx >= SH_X_MIN && rx <= SH_X_MAX && rz >= SH_Z_MIN && rz <= SH_Z_MAX ? sampleTopY(map, rx, rz) : -999;
      const rightLim = rx < -0.04 ? sampleRightX(map, ry) : -999;

      const hasDepth = fz > -900 && bz < 900 && fz >= bz;
      const inDepth = hasDepth && rz < fz + clearance && rz > bz - clearance;
      const underTop = ty > -900 ? ry < ty + clearance : ry < map.peakY - 0.015;
      const insideRight = rx < -0.04 && rightLim > -900 ? rx > rightLim - clearance : true;

      if (inDepth && underTop && insideRight) {
        let bestAxis = 0; // 1:+Z, 2:-Z, 3:+Y, 4:-X
        let bestPen = 999;

        if (rz >= -0.03) {
          const penF = fz + clearance - rz;
          if (penF > 0 && penF < bestPen) {
            bestPen = penF;
            bestAxis = 1;
          }
        }
        if (rz <= 0.03) {
          const penB = rz - (bz - clearance);
          if (penB > 0 && penB < bestPen) {
            bestPen = penB;
            bestAxis = 2;
          }
        }
        if (ty > -900 && ry > 0.04) {
          const penT = ty + clearance - ry;
          if (penT > 0 && penT < bestPen) {
            bestPen = penT;
            bestAxis = 3;
          }
        }
        if (rx < -0.05 && rightLim > -900) {
          const penR = rx - (rightLim - clearance);
          if (penR > 0 && penR < bestPen) {
            bestPen = penR;
            bestAxis = 4;
          }
        }

        if (bestAxis === 1) this.tmpRel.z = fz + clearance;
        else if (bestAxis === 2) this.tmpRel.z = bz - clearance;
        else if (bestAxis === 3) this.tmpRel.y = ty + clearance;
        else if (bestAxis === 4) this.tmpRel.x = rightLim - clearance;

        if (bestAxis !== 0) {
          pt.copy(this.tmpRel).applyQuaternion(this.deltaQ).add(this.sp2);
        }
      } else if (ty > -900 && rx >= SH_X_MIN + 0.01 && rx <= SH_X_MAX - 0.01 && rz >= -0.13 && rz <= 0.09 && ry > 0.07 && ry < ty + clearance) {
        // Guard shoulder top ridge even when frontZ/backZ taper off at peak apex
        this.tmpRel.y = ty + clearance;
        pt.copy(this.tmpRel).applyQuaternion(this.deltaQ).add(this.sp2);
      }
    }

    // 2. Clamp against guitar body slab so lower-bout / front wrap never slices through wood
    if (checkGuitarBody && guitarMount && spec) {
      this.tmpGLocal.copy(pt).applyMatrix4(this.invGuitarMount);
      const minX = spec.tailStrapPin.x + 0.016;
      const maxX = Math.min(spec.upperStrapPin.x - 0.016, 0.02);
      const minY = -spec.lowerBoutY - 0.006;
      const maxY = spec.upperBoutY + 0.004;
      const backZ = Math.min(spec.neckBackZ - 0.018, -0.026);
      const frontZ = spec.frontZ + 0.006;

      if (
        this.tmpGLocal.x > minX &&
        this.tmpGLocal.x < maxX &&
        this.tmpGLocal.y > minY &&
        this.tmpGLocal.y < maxY &&
        this.tmpGLocal.z > backZ &&
        this.tmpGLocal.z < frontZ
      ) {
        const pushDown = this.tmpGLocal.y - minY;
        const pushBack = this.tmpGLocal.z - backZ;
        if (pushDown < pushBack) {
          this.tmpGLocal.y = minY;
        } else {
          this.tmpGLocal.z = backZ;
        }
        pt.copy(this.tmpGLocal).applyMatrix4(this.guitarToRoot);
      }
    }
  }

  public update(
    characterRoot: THREE.Object3D,
    model: THREE.Object3D,
    guitarMount?: THREE.Object3D,
    guitarSpec?: GuitarGeometrySpec
  ): void {
    const bSp1 = model.getObjectByName('Spine1');
    const bSp2 = model.getObjectByName('Spine2');
    const bHips = model.getObjectByName('Hips');
    if (!bSp1 || !bSp2 || !bHips) return;

    const map = buildTorsoSurfaceMap(model);
    const spec = guitarSpec ?? this.currentSpec;

    const toLocal = (obj: THREE.Object3D, out: THREE.Vector3): void => {
      obj.getWorldPosition(out);
      characterRoot.worldToLocal(out);
    };

    toLocal(bSp1, this.sp1);
    toLocal(bSp2, this.sp2);
    toLocal(bHips, this.hips);
    toLocal(this.upperPinAnchor, this.pUp);
    toLocal(this.tailPinAnchor, this.pTail);

    characterRoot.getWorldQuaternion(this.qRoot);
    bSp2.getWorldQuaternion(this.qSp2);
    this.curSp2Quat.copy(this.qRoot).invert().multiply(this.qSp2).normalize();
    this.deltaQ.copy(map.restSp2Quat).invert();
    this.deltaQ.premultiply(this.curSp2Quat).normalize();
    this.invDeltaQ.copy(this.deltaQ).invert();

    if (guitarMount) {
      this.guitarToRoot.copy(characterRoot.matrixWorld).invert().multiply(guitarMount.matrixWorld);
      this.invGuitarMount.copy(this.guitarToRoot).invert();
      this.upperPinMesh.quaternion.setFromRotationMatrix(this.guitarToRoot);
      this.tailPinMesh.quaternion.copy(this.upperPinMesh.quaternion);
    }

    this.upperPinMesh.position.copy(this.pUp);
    this.tailPinMesh.position.copy(this.pTail);

    const shX = map.strapShX;
    const peakY = map.peakY;
    const peakZ = map.peakZ;

    // Sample exact surface heights along the live strap trajectory in Spine2 rest coordinates
    const frontSlopeZ = peakZ + 0.058;
    const frontSlopeTopY = Math.max(peakY - 0.032, sampleTopY(map, shX * 0.96, frontSlopeZ));
    const frontChestY = Math.min(peakY - 0.085, 0.105);
    const frontChestZ = Math.max(map.collarFrontZ, sampleFrontZ(map, shX * 0.88, frontChestY));

    const rearSlopeZ = peakZ - 0.048;
    const rearSlopeTopY = Math.max(peakY - 0.036, sampleTopY(map, shX * 0.94, rearSlopeZ));
    const rearUpperY = peakY - 0.085;
    const rearUpperBackZ = Math.min(
      sampleBackZ(map, shX * 0.82, rearUpperY) < 900 ? sampleBackZ(map, shX * 0.82, rearUpperY) : map.upperBackZ,
      peakZ - 0.045
    );

    const midBackY = 0.01;
    const midBackRaw = sampleBackZ(map, 0.015, midBackY);
    const midBackZ = midBackRaw < 900 ? midBackRaw : map.fit.sp2BackOffset;

    const lowBackY = -0.16;
    const lowBackX = -map.fit.halfWidth * 0.56;
    const lowBackRaw = sampleBackZ(map, lowBackX, lowBackY);
    const lowBackZ = lowBackRaw < 900 ? lowBackRaw : map.fit.sp1BackOffset;

    const hipRelY = -0.28;
    const rightWaistX = sampleRightX(map, hipRelY);

    // Express pUp in Spine2 relative coords so pts[1] bridges smoothly from actual horn tip onto chest
    this.tmpRel.copy(this.pUp).sub(this.sp2).applyQuaternion(this.invDeltaQ);
    const midUpX = THREE.MathUtils.lerp(this.tmpRel.x, shX * 0.92, 0.48);
    const midUpY = THREE.MathUtils.lerp(this.tmpRel.y, frontChestY, 0.52);
    const midSurfFront = sampleFrontZ(map, midUpX, midUpY);
    const midUpZ = Math.max(
      (midSurfFront > -900 ? midSurfFront : frontChestZ) + 0.011,
      THREE.MathUtils.lerp(this.tmpRel.z, frontChestZ + 0.011, 0.55)
    );

    // Waypoints 0..10: horn pin -> mid chest -> collarbone -> shoulder peak -> rear trapezius -> upper/mid/lower back -> right waist -> under bout -> tail pin
    this.pts[0].copy(this.pUp);
    this.sp2PointToRoot(midUpX, midUpY, midUpZ, this.pts[1]);
    this.sp2PointToRoot(shX * 0.96, frontChestY, frontChestZ + 0.010, this.pts[2]);
    this.sp2PointToRoot(shX * 0.98, frontSlopeTopY + 0.009, Math.max(frontSlopeZ, frontChestZ - 0.018), this.pts[3]);
    this.sp2PointToRoot(shX, peakY + 0.010, peakZ, this.pts[4]);
    this.sp2PointToRoot(shX * 0.92, Math.min(rearSlopeTopY + 0.008, peakY - 0.004), Math.min(rearSlopeZ, rearUpperBackZ - 0.006), this.pts[5]);
    this.sp2PointToRoot(0.02, midBackY, midBackZ - 0.009, this.pts[6]);
    this.sp2PointToRoot(lowBackX, lowBackY, lowBackZ - 0.009, this.pts[7]);
    this.sp2PointToRoot(rightWaistX - 0.011, hipRelY, -0.02, this.pts[8]);

    // Guide point 9 smoothly around/under the lower bout rim into tail pin
    this.pts[9].set(
      this.pTail.x - 0.018,
      Math.min(this.pTail.y - 0.026, this.pts[8].y - 0.015),
      THREE.MathUtils.lerp(this.pts[8].z, this.pTail.z, 0.68) - 0.014
    );
    this.pts[10].copy(this.pTail);

    const posArr = this.posAttr.array as Float32Array;
    const normArr = this.normAttr.array as Float32Array;
    const baseHalfWidth = 0.022;

    const smoothstep = (a: number, b: number, x: number): number => {
      const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };

    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      this.curve.getPoint(u, this.tmpPt);
      this.curve.getTangent(u, this.tmpTan);

      // Taper strap end tabs slightly where leather hole meets chrome strap pins
      const pinTaper =
        u < 0.05 ? THREE.MathUtils.lerp(0.46, 1.0, u / 0.05) :
        u > 0.95 ? THREE.MathUtils.lerp(1.0, 0.46, (u - 0.95) / 0.05) :
        1.0;
      const halfW = baseHalfWidth * pinTaper;

      // Smooth outward surface normal blend in Spine2 frame rotated by live deltaQ
      const wCrest = smoothstep(0.20, 0.34, u) * (1 - smoothstep(0.40, 0.54, u));
      const wBack = smoothstep(0.40, 0.54, u) * (1 - smoothstep(0.68, 0.83, u));
      const wHip = smoothstep(0.68, 0.83, u);
      const wFront = Math.max(0, 1 - wCrest - wBack - wHip);

      this.tmpOut.set(
        wFront * 0.12 + wCrest * 0.08 - wBack * 0.06 - wHip * 0.85,
        wFront * 0.24 + wCrest * 0.98 + wBack * 0.12 - wHip * 0.16,
        wFront * 0.96 + wCrest * 0.04 - wBack * 0.99 + wHip * 0.50
      );
      if (this.tmpOut.lengthSq() < 1e-5) this.tmpOut.set(0, 1, 0);
      this.tmpOut.normalize().applyQuaternion(this.deltaQ);

      this.tmpSide.crossVectors(this.tmpTan, this.tmpOut);
      if (this.tmpSide.lengthSq() < 1e-5) this.tmpSide.set(1, 0, 0);
      this.tmpSide.normalize();

      // Re-orthogonalize outward normal against tangent & side for crisp analytical PBR lighting
      this.tmpOut.crossVectors(this.tmpSide, this.tmpTan).normalize();
      this.tmpSide.multiplyScalar(halfW);

      this.tmpEdgeL.copy(this.tmpPt).sub(this.tmpSide);
      this.tmpEdgeR.copy(this.tmpPt).add(this.tmpSide);

      if (u > 0.025 && u < 0.975) {
        const edgeWeight = Math.min(smoothstep(0.025, 0.075, u), 1 - smoothstep(0.925, 0.975, u));
        const clearance = 0.0065 * edgeWeight;
        const checkGuitar = u > 0.08 && u < 0.93;
        this.clampVertexOutsideTorsoAndGuitar(this.tmpEdgeL, map, clearance, guitarMount, spec, checkGuitar);
        this.clampVertexOutsideTorsoAndGuitar(this.tmpEdgeR, map, clearance, guitarMount, spec, checkGuitar);
      }

      const vi = i * 6;
      posArr[vi] = this.tmpEdgeL.x;
      posArr[vi + 1] = this.tmpEdgeL.y;
      posArr[vi + 2] = this.tmpEdgeL.z;

      posArr[vi + 3] = this.tmpEdgeR.x;
      posArr[vi + 4] = this.tmpEdgeR.y;
      posArr[vi + 5] = this.tmpEdgeR.z;

      normArr[vi] = this.tmpOut.x;
      normArr[vi + 1] = this.tmpOut.y;
      normArr[vi + 2] = this.tmpOut.z;

      normArr[vi + 3] = this.tmpOut.x;
      normArr[vi + 4] = this.tmpOut.y;
      normArr[vi + 5] = this.tmpOut.z;
    }

    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
  }
}
