import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  getCoatedDrumheadTextures,
  getCymbalTextures,
  getDrumRugTexture,
  getKickFrontHeadTexture,
  getRiserFasciaTexture,
} from './StageTextures';

/** Size of the drum riser (metres). */
export const DRUM_RISER = { width: 3.8, height: 0.36, depth: 2.3 } as const;
/** Footprint of the rug the kit stands on, and its centre on the riser. */
export const DRUM_RUG = { width: 2.7, depth: 2.0, x: -0.1, z: -0.1 } as const;

function createCymbalGeometry(radius: number, bellRadius: number): THREE.LatheGeometry {
  // Lathe profile around +Y: central mounting hole -> domed bell -> curved bronze bow -> sharp rim
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.008, bellRadius * 0.42),
    new THREE.Vector2(bellRadius * 0.55, bellRadius * 0.42),
    new THREE.Vector2(bellRadius, bellRadius * 0.2),
    new THREE.Vector2(bellRadius + (radius - bellRadius) * 0.35, 0.012),
    new THREE.Vector2(bellRadius + (radius - bellRadius) * 0.72, 0.004),
    new THREE.Vector2(radius, -0.006),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  // The cymbal maps are drawn top-down (concentric lathing), so project UVs planar instead of the lathe's polar unwrap
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, 0.5 + pos.getX(i) / (radius * 2), 0.5 + pos.getZ(i) / (radius * 2));
  }
  return geo;
}

/**
 * Rewrites every vertex attribute of a geometry as plain floats. Scanned props store positions,
 * normals and texture coordinates as normalised integers that only mean something together with
 * the transform of their node; a transform can be baked into floats alone, and only geometries
 * with one number format can be merged.
 */
function unpackVertexAttributes(geometry: THREE.BufferGeometry): void {
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const isPlain = !(attribute instanceof THREE.InterleavedBufferAttribute) && attribute.array instanceof Float32Array;
    if (isPlain && !attribute.normalized) continue;
    const values = new Float32Array(attribute.count * attribute.itemSize);
    for (let i = 0; i < attribute.count; i++) {
      for (let c = 0; c < attribute.itemSize; c++) values[i * attribute.itemSize + c] = attribute.getComponent(i, c);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
  }
}

/** Which vertex attributes a geometry has, and whether it is indexed: only geometries that agree on both can be merged. */
function vertexLayoutOf(geometry: THREE.BufferGeometry): string {
  const parts = Object.entries(geometry.attributes).map(([name, attribute]) => `${name}:${attribute.itemSize}`);
  return `${geometry.index ? 'indexed' : 'soup'}|${parts.sort().join('|')}`;
}

/**
 * Collapses a static prop hierarchy into one mesh per material (the kit is ~200 tiny parts
 * but only 8 materials), baking every part's transform into the merged geometry. Parts of one
 * material that carry different vertex attributes end up in a mesh per set of attributes.
 */
export function mergeStaticMeshesByMaterial(source: THREE.Object3D, target: THREE.Group): void {
  source.updateMatrixWorld(true);
  const buckets = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[]; castShadow: boolean }>();
  source.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as THREE.Material;
    const geometry = mesh.geometry.clone();
    unpackVertexAttributes(geometry);
    const key = `${material.uuid}|${vertexLayoutOf(geometry)}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material, geometries: [], castShadow: false };
      buckets.set(key, bucket);
    }
    bucket.geometries.push(geometry.applyMatrix4(mesh.matrixWorld));
    bucket.castShadow ||= mesh.castShadow;
  });
  const disposed = new Set<THREE.BufferGeometry>();
  source.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !disposed.has(mesh.geometry)) {
      disposed.add(mesh.geometry);
      mesh.geometry.dispose();
    }
  });
  for (const bucket of buckets.values()) {
    const merged = new THREE.Mesh(mergeGeometries(bucket.geometries), bucket.material);
    for (const geo of bucket.geometries) geo.dispose();
    merged.castShadow = bucket.castShadow;
    merged.receiveShadow = true;
    target.add(merged);
  }
}

function buildTripodStand(
  group: THREE.Group,
  x: number,
  z: number,
  yBase: number,
  height: number,
  chromeMat: THREE.Material,
  rubberMat: THREE.Material,
  footRadius = 0.21,
  angleOffset = 0.45
): void {
  const stand = new THREE.Group();
  stand.position.set(x, yBase, z);

  const lowerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, height * 0.65, 10), chromeMat);
  lowerTube.position.y = height * 0.325 + 0.12;
  lowerTube.castShadow = true;

  const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, height * 0.48, 10), chromeMat);
  upperTube.position.y = height * 0.76;
  upperTube.castShadow = true;

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.045, 10), rubberMat);
  collar.position.y = height * 0.64 + 0.07;

  stand.add(lowerTube, upperTube, collar);

  const legLen = Math.hypot(footRadius, 0.13);
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + angleOffset;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, legLen, 8), chromeMat);
    leg.position.set(dx * footRadius * 0.5, 0.08, dz * footRadius * 0.5);
    leg.lookAt(dx * footRadius, 0, dz * footRadius);
    leg.rotateX(Math.PI / 2);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.022, 8), rubberMat);
    foot.position.set(dx * footRadius, 0.011, dz * footRadius);
    stand.add(leg, foot);
  }
  group.add(stand);
}

export interface DrumKitTargets {
  yBase: number;
  thronePos: THREE.Vector3;
  snarePos: THREE.Vector3;
  hiHatPos: THREE.Vector3;
  tom1Pos: THREE.Vector3;
  tom2Pos: THREE.Vector3;
  floorTomPos: THREE.Vector3;
  crashLPos: THREE.Vector3;
  ridePos: THREE.Vector3;
  kickPedalPos: THREE.Vector3;
  hiHatPedalPos: THREE.Vector3;
}

function buildDrumThrone(group: THREE.Group, x: number, z: number, yBase: number, chromeMat: THREE.Material, rubberMat: THREE.Material): void {
  buildTripodStand(group, x, z, yBase, 0.42, chromeMat, rubberMat);
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.165, 0.09, 24),
    new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.72, metalness: 0.06 })
  );
  cushion.position.set(x, yBase + 0.445, z);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);
}

/**
 * Builds an authentic multi-piece acoustic drum kit on `riserGroup` featuring
 * lathe-profiled lathed B20 bronze cymbals, tripod boom stands, drum throne,
 * pedals, tension lugs, hoops, kick drum spurs, and a Shredder resonant kick head.
 */
export function buildDetailedDrumKit(stageRiserGroup: THREE.Group): DrumKitTargets {
  // Parts are assembled in a scratch group, then merged per material into `stageRiserGroup`
  const riserGroup = new THREE.Group();
  const riser = new THREE.Mesh(
    new THREE.BoxGeometry(DRUM_RISER.width, DRUM_RISER.height, DRUM_RISER.depth),
    new THREE.MeshStandardMaterial({ color: 0x151414, roughness: 0.82, metalness: 0.12 })
  );
  riser.position.y = DRUM_RISER.height / 2;
  riser.receiveShadow = true;
  riser.castShadow = true;
  riserGroup.add(riser);

  // Flight-case panels on the four sides, a hair proud of the box so the two never fight for depth
  const FASCIA_PROUD = 0.002;
  const fasciaMat = new THREE.MeshStandardMaterial({ map: getRiserFasciaTexture(), roughness: 0.5, metalness: 0.2 });
  for (const [length, offset, yaw] of [
    [DRUM_RISER.width, DRUM_RISER.depth / 2, 0],
    [DRUM_RISER.width, DRUM_RISER.depth / 2, Math.PI],
    [DRUM_RISER.depth, DRUM_RISER.width / 2, Math.PI / 2],
    [DRUM_RISER.depth, DRUM_RISER.width / 2, -Math.PI / 2],
  ] as const) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(length, DRUM_RISER.height), fasciaMat);
    panel.position.set(Math.sin(yaw) * (offset + FASCIA_PROUD), DRUM_RISER.height / 2, Math.cos(yaw) * (offset + FASCIA_PROUD));
    panel.rotation.y = yaw;
    panel.receiveShadow = true;
    riserGroup.add(panel);
  }

  const yBase = DRUM_RISER.height;

  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(DRUM_RUG.width, 0.006, DRUM_RUG.depth),
    new THREE.MeshStandardMaterial({ map: getDrumRugTexture(), roughness: 0.98, metalness: 0.0 })
  );
  rug.position.set(DRUM_RUG.x, yBase + 0.003, DRUM_RUG.z);
  rug.receiveShadow = true;
  riserGroup.add(rug);

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x450d0c,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });
  const hoopWoodMat = new THREE.MeshStandardMaterial({ color: 0x241712, roughness: 0.42, metalness: 0.1 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dce3, metalness: 0.94, roughness: 0.14 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x121215, roughness: 0.88, metalness: 0.05 });

  // Drum Throne & Floor Pedals (Kick & Hi-Hat)
  buildDrumThrone(riserGroup, 0, -0.58, yBase, chromeMat, rubberMat);

  // Realistic Drum Pedals (Kick + Hi-Hat) with heel plates, brushed aluminum footboards, & chrome towers
  for (const [px, pz, rotY] of [
    [-0.08, -0.08, -0.08],
    [0.40, -0.16, 0.14],
  ] as const) {
    const pg = new THREE.Group();
    pg.position.set(px, yBase, pz);
    pg.rotation.y = rotY;
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.012, 0.28), rubberMat);
    basePlate.position.set(0, 0.006, 0);
    const footboard = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.014, 0.24), chromeMat);
    footboard.position.set(0, 0.036, 0.01);
    footboard.rotation.x = -0.22;
    footboard.castShadow = true;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.16, 10), chromeMat);
    tower.position.set(0.04, 0.08, 0.12);
    pg.add(basePlate, footboard, tower);
    riserGroup.add(pg);
  }

  const cymMaps = getCymbalTextures();
  const cymbalMat = new THREE.MeshStandardMaterial({
    map: cymMaps.map,
    normalMap: cymMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: cymMaps.roughnessMap,
    metalness: 0.92,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });

  const headMaps = getCoatedDrumheadTextures();
  const batterHeadMat = new THREE.MeshStandardMaterial({
    map: headMaps.map,
    normalMap: headMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: headMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.02,
  });

  const kickFrontMat = new THREE.MeshStandardMaterial({
    map: getKickFrontHeadTexture(),
    roughness: 0.52,
    metalness: 0.05,
  });

  // 1. Kick Drum (22") with maple wood hoops, tension lugs, & angled spurs
  const kickR = 0.38;
  const kickLen = 0.52;
  const kickGroup = new THREE.Group();
  kickGroup.position.set(0, yBase + kickR + 0.02, 0.26);

  const kickShell = new THREE.Mesh(new THREE.CylinderGeometry(kickR, kickR, kickLen, 32), shellMat);
  kickShell.rotation.x = Math.PI / 2;
  kickShell.castShadow = true;
  kickGroup.add(kickShell);

  const kickFrontHead = new THREE.Mesh(new THREE.CircleGeometry(kickR - 0.015, 32), kickFrontMat);
  kickFrontHead.position.z = kickLen * 0.5 + 0.002;
  kickGroup.add(kickFrontHead);

  for (const side of [-1, 1]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(kickR + 0.006, 0.018, 10, 32),
      hoopWoodMat
    );
    hoop.position.z = side * (kickLen * 0.5 - 0.006);
    kickGroup.add(hoop);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.048), chromeMat);
      lug.position.set(Math.cos(a) * (kickR + 0.008), Math.sin(a) * (kickR + 0.008), side * (kickLen * 0.36));
      kickGroup.add(lug);
    }

    // Spur: from a shell bracket at the front lower quarter down and outward to the riser
    const spurTop = new THREE.Vector3(side * kickR * 0.82, -kickR * 0.5, kickLen * 0.3);
    const spurFoot = new THREE.Vector3(side * (kickR + 0.1), -kickR - 0.02 + 0.006, kickLen * 0.3 + 0.1);
    const spur = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, spurTop.distanceTo(spurFoot), 8), chromeMat);
    spur.position.copy(spurTop).lerp(spurFoot, 0.5);
    spur.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spurFoot.clone().sub(spurTop).normalize());
    const spurTip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), rubberMat);
    spurTip.position.copy(spurFoot);
    kickGroup.add(spur, spurTip);
  }
  riserGroup.add(kickGroup);

  const addDrum = (
    x: number,
    y: number,
    z: number,
    radius: number,
    depth: number,
    tiltX: number,
    bodyMat: THREE.Material
  ): void => {
    const dg = new THREE.Group();
    dg.position.set(x, yBase + y, z);
    dg.rotation.x = tiltX;

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 24), bodyMat);
    cyl.castShadow = true;
    const head = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.006, 24), batterHeadMat);
    head.rotation.x = -Math.PI / 2;
    head.position.y = depth * 0.5 + 0.002;
    dg.add(cyl, head);

    for (const sy of [-depth * 0.5, depth * 0.5]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.004, 0.01, 8, 28), chromeMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = sy;
      dg.add(rim);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, depth * 0.88, 6), chromeMat);
      rod.position.set(Math.cos(a) * (radius + 0.012), 0, Math.sin(a) * (radius + 0.012));
      dg.add(rod);
    }
    riserGroup.add(dg);
  };

  // Ergonomically spaced around seated drummer at (0, -0.58) facing +Z (+X=Left, -X=Right)
  addDrum(0.22, 0.65, -0.10, 0.185, 0.14, -0.06, chromeMat);
  buildTripodStand(riserGroup, 0.22, -0.10, yBase, 0.56, chromeMat, rubberMat, 0.14, 0.45);

  // Connected double rack-tom mounting bracket & chrome L-arms (zero floating air gap!)
  addDrum(0.18, 0.85, 0.15, 0.155, 0.19, -0.24, shellMat);
  addDrum(-0.18, 0.84, 0.15, 0.17, 0.20, -0.24, shellMat);

  const kickBracket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.09), chromeMat);
  kickBracket.position.set(0, yBase + kickR * 2 + 0.015, 0.2);
  const tomPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.22, 10), chromeMat);
  tomPost.position.set(0, yBase + kickR * 2 + 0.085, 0.2);
  const dualClamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.055), chromeMat);
  dualClamp.position.set(0, yBase + 0.88, 0.18);
  riserGroup.add(kickBracket, tomPost, dualClamp);

  for (const side of [-1, 1]) {
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 8), chromeMat);
    lArm.rotation.z = Math.PI / 2;
    lArm.position.set(side * 0.09, yBase + 0.87, 0.17);
    const mountLug = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.035), chromeMat);
    mountLug.position.set(side * 0.04, yBase + 0.86, 0.16);
    riserGroup.add(lArm, mountLug);
  }

  // Kick Drum Beater post hitting kick batter head from floor pedal (-0.08, -0.06)
  const beaterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 8), chromeMat);
  beaterStem.position.set(0, yBase + 0.24, -0.02);
  const beaterHead = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 12), rubberMat);
  beaterHead.rotation.x = Math.PI / 2;
  beaterHead.position.set(0, yBase + 0.40, 0.0);
  riserGroup.add(beaterStem, beaterHead);

  addDrum(-0.46, 0.52, -0.10, 0.23, 0.38, -0.04, shellMat);
  for (let l = 0; l < 3; l++) {
    const a = (l / 3) * Math.PI * 2 + 0.45;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.05, 0.032), chromeMat);
    bracket.position.set(-0.46 + dx * 0.242, yBase + 0.52, -0.10 + dz * 0.242);
    const topP = new THREE.Vector3(-0.46 + dx * 0.245, yBase + 0.52, -0.10 + dz * 0.245);
    const botP = new THREE.Vector3(-0.46 + dx * 0.275, yBase + 0.012, -0.10 + dz * 0.275);
    const legLen = topP.distanceTo(botP);
    const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, legLen, 8), chromeMat);
    fLeg.position.copy(topP).lerp(botP, 0.5);
    fLeg.lookAt(botP);
    fLeg.rotateX(Math.PI / 2);
    fLeg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.026, 10), rubberMat);
    foot.position.set(botP.x, yBase + 0.013, botP.z);
    foot.castShadow = true;
    riserGroup.add(bracket, fLeg, foot);
  }

  // 2. Lathe-Profiled Cymbals with Proper Centered Chrome Tilter Stems & Cast Booms
  const addCymbalRig = (
    standX: number,
    standZ: number,
    standH: number,
    cymX: number,
    cymZ: number,
    cymRadius: number,
    bellR: number,
    tiltX: number,
    tiltZ: number,
    isHiHat = false
  ): void => {
    const boomOffset = Math.hypot(cymX - standX, cymZ - standZ);
    const tubeTopY = boomOffset > 0.04 ? standH - 0.06 : standH;
    buildTripodStand(
      riserGroup,
      standX,
      standZ,
      yBase,
      tubeTopY,
      chromeMat,
      rubberMat,
      isHiHat ? 0.13 : 0.18,
      isHiHat ? Math.PI * 0.18 : 0.45
    );

    const tilterBaseY = yBase + standH - 0.02;
    if (boomOffset > 0.04) {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.036), rubberMat);
      clamp.position.set(standX, yBase + tubeTopY, standZ);
      const startP = new THREE.Vector3(standX, yBase + tubeTopY, standZ);
      const endP = new THREE.Vector3(cymX, tilterBaseY, cymZ);
      const boomLen = startP.distanceTo(endP);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, boomLen, 8), chromeMat);
      boom.position.copy(startP).lerp(endP, 0.5);
      boom.lookAt(endP);
      boom.rotateX(Math.PI / 2);
      boom.castShadow = true;
      riserGroup.add(clamp, boom);
    }

    // Vertical chrome tilter sleeve supporting the center bell cleanly from underneath
    const tilterSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.075, 10), chromeMat);
    tilterSleeve.position.set(cymX, tilterBaseY + 0.03, cymZ);
    riserGroup.add(tilterSleeve);

    const cymPivot = new THREE.Group();
    cymPivot.position.set(cymX, tilterBaseY + (isHiHat ? 0.05 : 0.062), cymZ);
    cymPivot.rotation.set(tiltX, 0, tiltZ);

    const topGeo = createCymbalGeometry(cymRadius, bellR);
    const topMesh = new THREE.Mesh(topGeo, cymbalMat);
    topMesh.castShadow = true;
    cymPivot.add(topMesh);

    if (isHiHat) {
      const botMesh = new THREE.Mesh(topGeo, cymbalMat);
      botMesh.rotation.x = Math.PI;
      botMesh.position.y = -0.025;
      cymPivot.add(botMesh);

      const hiHatRod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 8), chromeMat);
      hiHatRod.position.y = 0.05;
      cymPivot.add(hiHatRod);
    }

    const felt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 12), rubberMat);
    felt.position.y = bellR * 0.44 + 0.008;
    const wingnut = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.022, 8), chromeMat);
    wingnut.position.y = bellR * 0.44 + 0.022;
    cymPivot.add(felt, wingnut);

    riserGroup.add(cymPivot);
  };

  // Hi-Hat stand offset forward slightly out of boot toe clearance, connected cleanly above hi-hat pedal
  addCymbalRig(0.49, -0.05, 0.8, 0.48, -0.06, 0.19, 0.05, 0.02, -0.02, true);
  // Left crash clears the hi-hat pull rod; ride floats right of the rack tom; right crash sits high over the floor tom's far edge
  addCymbalRig(0.98, 0.42, 1.04, 0.76, 0.28, 0.27, 0.066, -0.16, -0.14, false);
  addCymbalRig(-1.0, 0.36, 0.98, -0.76, 0.36, 0.26, 0.072, -0.14, 0.12, false);
  addCymbalRig(-1.16, -0.36, 1.12, -0.93, -0.28, 0.24, 0.062, -0.12, 0.16, false);

  mergeStaticMeshesByMaterial(riserGroup, stageRiserGroup);

  return {
    yBase,
    thronePos: new THREE.Vector3(0, yBase + 0.48, -0.58),
    snarePos: new THREE.Vector3(0.22, yBase + 0.72, -0.10),
    hiHatPos: new THREE.Vector3(0.48, yBase + 0.83, -0.06),
    tom1Pos: new THREE.Vector3(0.18, yBase + 0.945, 0.13),
    tom2Pos: new THREE.Vector3(-0.18, yBase + 0.94, 0.13),
    floorTomPos: new THREE.Vector3(-0.46, yBase + 0.72, -0.10),
    crashLPos: new THREE.Vector3(0.76, yBase + 1.08, 0.28),
    ridePos: new THREE.Vector3(-0.76, yBase + 1.02, 0.36),
    kickPedalPos: new THREE.Vector3(-0.08, yBase + 0.04, -0.08),
    hiHatPedalPos: new THREE.Vector3(0.40, yBase + 0.04, -0.16),
  };
}
