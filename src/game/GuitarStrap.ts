import * as THREE from 'three';
import { getLeatherStrapTextures } from './StageTextures';

const SEGMENTS = 30;

/**
 * Dynamic stitched-leather guitar strap ribbon fitted live to the character's
 * shoulder/spine bones and guitar strap buttons so it never clips through the torso.
 */
export class DynamicGuitarStrap {
  public readonly group = new THREE.Group();
  private readonly geometry: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly upperPinMesh: THREE.Mesh;
  private readonly tailPinMesh: THREE.Mesh;

  private readonly upperPinAnchor = new THREE.Object3D();
  private readonly tailPinAnchor = new THREE.Object3D();

  private readonly pts = Array.from({ length: 8 }, () => new THREE.Vector3());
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
  private readonly tmpSpine = new THREE.Vector3();

  constructor(guitarMount: THREE.Object3D) {
    guitarMount.add(this.upperPinAnchor, this.tailPinAnchor);

    const maps = getLeatherStrapTextures();
    const strapMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: maps.roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const chromePinMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce3,
      metalness: 0.92,
      roughness: 0.16,
    });
    const pinGeo = new THREE.CylinderGeometry(0.011, 0.008, 0.016, 12);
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
    this.upperPinAnchor.position.set(length * 0.09, upperBoutY * 0.9, 0.006);
    this.tailPinAnchor.position.set(-length * 0.44, -0.04, 0.006);
  }

  public update(characterRoot: THREE.Object3D, model: THREE.Object3D): void {
    const bSp1 = model.getObjectByName('Spine1');
    const bSp2 = model.getObjectByName('Spine2');
    const bHips = model.getObjectByName('Hips');
    const bLSh = model.getObjectByName('LeftShoulder');
    const bLArm = model.getObjectByName('LeftArm');
    const bRArm = model.getObjectByName('RightArm');
    if (!bSp1 || !bSp2 || !bHips || !bLSh || !bLArm || !bRArm) return;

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

    const shoulderMidX = THREE.MathUtils.lerp(this.lSh.x, this.lArm.x, 0.56);
    const chestZ = Math.max(this.sp2.z, this.lArm.z);
    const backZ = Math.min(this.sp2.z, this.lArm.z);

    // 8 waypoints clearing front chest, left collarbone/shoulder top, back, and right hip
    this.pts[0].copy(this.pUp);
    this.pts[1].set(shoulderMidX * 0.92, THREE.MathUtils.lerp(this.sp2.y, this.lArm.y, 0.58), chestZ + 0.148);
    this.pts[2].set(shoulderMidX, this.lArm.y + 0.068, this.lArm.z + 0.09);
    this.pts[3].set(shoulderMidX * 0.96, this.lArm.y + 0.066, this.lArm.z - 0.105);
    this.pts[4].set(this.sp2.x + 0.015, this.sp2.y + 0.025, backZ - 0.152);
    this.pts[5].set(this.rArm.x * 0.68, this.sp1.y - 0.025, this.sp1.z - 0.156);
    this.pts[6].set(this.rArm.x * 0.94 - 0.04, this.hips.y + 0.095, this.sp1.z + 0.092);
    this.pts[7].copy(this.pTail);

    const arr = this.posAttr.array as Float32Array;
    const halfWidth = 0.023; // Realistic 4.6cm flat strap width

    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      this.curve.getPoint(u, this.tmpPt);
      this.curve.getTangent(u, this.tmpTan);

      // Push torso & shoulder sections radially outward from upper ribcage core so the strap
      // wraps smoothly over chest, lies flat across the shoulder crest, and clears the back
      const ribTopY = Math.min(this.tmpPt.y, this.sp2.y + 0.03);
      this.tmpSpine.set(this.sp1.x, ribTopY, this.sp1.z);
      this.tmpOut.copy(this.tmpPt).sub(this.tmpSpine);
      if (this.tmpOut.lengthSq() < 1e-5) this.tmpOut.set(0, 0, 1);

      const torsoFactor = Math.sin(u * Math.PI);
      const minRadius = 0.152;
      if (torsoFactor > 0.18 && this.tmpOut.length() < minRadius) {
        this.tmpOut.setLength(minRadius);
        this.tmpPt.copy(this.tmpSpine).add(this.tmpOut);
      }

      this.tmpOut.normalize();
      this.tmpSide.crossVectors(this.tmpTan, this.tmpOut);
      if (this.tmpSide.lengthSq() < 1e-5) this.tmpSide.set(1, 0, 0);
      this.tmpSide.normalize().multiplyScalar(halfWidth);

      const vi = i * 6;
      const offsetOut = 0.005;
      arr[vi] = this.tmpPt.x - this.tmpSide.x + this.tmpOut.x * offsetOut;
      arr[vi + 1] = this.tmpPt.y - this.tmpSide.y + this.tmpOut.y * offsetOut;
      arr[vi + 2] = this.tmpPt.z - this.tmpSide.z + this.tmpOut.z * offsetOut;

      arr[vi + 3] = this.tmpPt.x + this.tmpSide.x + this.tmpOut.x * offsetOut;
      arr[vi + 4] = this.tmpPt.y + this.tmpSide.y + this.tmpOut.y * offsetOut;
      arr[vi + 5] = this.tmpPt.z + this.tmpSide.z + this.tmpOut.z * offsetOut;
    }

    this.posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
