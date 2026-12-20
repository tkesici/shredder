import * as THREE from 'three';
import {
  getCoatedDrumheadTextures,
  getCymbalTextures,
  getKickFrontHeadTexture,
} from './StageTextures';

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
  return new THREE.LatheGeometry(pts, 40);
}

function buildTripodStand(
  group: THREE.Group,
  x: number,
  z: number,
  yBase: number,
  height: number,
  chromeMat: THREE.Material,
  rubberMat: THREE.Material
): void {
  const stand = new THREE.Group();
  stand.position.set(x, yBase, z);

  const lowerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, height * 0.65, 10), chromeMat);
  lowerTube.position.y = height * 0.325 + 0.14;
  lowerTube.castShadow = true;

  const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, height * 0.48, 10), chromeMat);
  upperTube.position.y = height * 0.76;
  upperTube.castShadow = true;

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.045, 10), rubberMat);
  collar.position.y = height * 0.64 + 0.08;

  stand.add(lowerTube, upperTube, collar);

  // Splayed tripod legs grounded cleanly onto the drum riser
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + 0.3;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.42, 8), chromeMat);
    leg.position.set(dx * 0.16, 0.14, dz * 0.16);
    leg.lookAt(dx * 0.34, 0, dz * 0.34);
    leg.rotateX(Math.PI / 2);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.025, 8), rubberMat);
    foot.position.set(dx * 0.31, 0.012, dz * 0.31);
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
export function buildDetailedDrumKit(riserGroup: THREE.Group): DrumKitTargets {
  const riser = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.36, 2.3),
    new THREE.MeshStandardMaterial({ color: 0x151414, roughness: 0.82, metalness: 0.12 })
  );
  riser.position.y = 0.18;
  riser.receiveShadow = true;
  riser.castShadow = true;
  riserGroup.add(riser);

  const yBase = 0.36;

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

  for (const [px, pz, rotY] of [
    [-0.08, -0.06, -0.08],
    [0.42, -0.14, 0.22],
  ] as const) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.032, 0.24), chromeMat);
    pedal.position.set(px, yBase + 0.025, pz);
    pedal.rotation.set(-0.22, rotY, 0);
    pedal.castShadow = true;
    riserGroup.add(pedal);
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

    const spur = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.48, 8), chromeMat);
    spur.position.set(side * (kickR + 0.06), -kickR * 0.52, 0.14);
    spur.rotation.z = side * -0.52;
    spur.rotation.x = 0.25;
    kickGroup.add(spur);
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
  buildTripodStand(riserGroup, 0.22, -0.10, yBase, 0.56, chromeMat, rubberMat);

  addDrum(0.18, 0.88, 0.16, 0.155, 0.19, -0.24, shellMat);
  addDrum(-0.18, 0.87, 0.16, 0.17, 0.20, -0.24, shellMat);
  const tomPost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 8), chromeMat);
  tomPost.position.set(0, yBase + kickR * 2 + 0.14, 0.22);
  riserGroup.add(tomPost);

  addDrum(-0.46, 0.52, -0.10, 0.23, 0.38, -0.04, shellMat);
  for (let l = 0; l < 3; l++) {
    const a = (l / 3) * Math.PI * 2 + 0.4;
    const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.54, 8), chromeMat);
    fLeg.position.set(-0.46 + Math.cos(a) * 0.245, yBase + 0.27, -0.10 + Math.sin(a) * 0.245);
    riserGroup.add(fLeg);
  }

  // 2. Lathe-Profiled Cymbals on Tripod Stands within realistic drummer reach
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
    buildTripodStand(riserGroup, standX, standZ, yBase, standH, chromeMat, rubberMat);

    if (Math.hypot(cymX - standX, cymZ - standZ) > 0.04) {
      const boomLen = Math.hypot(cymX - standX, cymZ - standZ) + 0.12;
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, boomLen, 8), chromeMat);
      boom.position.set((standX + cymX) * 0.5, yBase + standH + 0.04, (standZ + cymZ) * 0.5);
      boom.lookAt(cymX, yBase + standH + 0.05, cymZ);
      boom.rotateX(Math.PI / 2);
      riserGroup.add(boom);
    }

    const cymPivot = new THREE.Group();
    cymPivot.position.set(cymX, yBase + standH + (isHiHat ? 0.03 : 0.05), cymZ);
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
    }

    const felt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 12), rubberMat);
    felt.position.y = bellR * 0.44 + 0.008;
    const wingnut = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.022, 8), chromeMat);
    wingnut.position.y = bellR * 0.44 + 0.022;
    cymPivot.add(felt, wingnut);

    riserGroup.add(cymPivot);
  };

  // Hi-Hat (drummer left), Left Crash, Right Crash, Low Ride
  addCymbalRig(0.56, -0.02, 0.85, 0.54, -0.02, 0.2, 0.052, 0.02, -0.03, true);
  addCymbalRig(0.72, 0.28, 1.15, 0.56, 0.18, 0.31, 0.072, -0.22, -0.18, false);
  addCymbalRig(-0.74, 0.28, 1.18, -0.58, 0.20, 0.33, 0.078, -0.20, 0.18, false);
  addCymbalRig(-0.68, -0.08, 0.92, -0.52, -0.02, 0.35, 0.084, -0.16, 0.14, false);

  return {
    yBase,
    thronePos: new THREE.Vector3(0, yBase + 0.48, -0.58),
    snarePos: new THREE.Vector3(0.22, yBase + 0.72, -0.10),
    hiHatPos: new THREE.Vector3(0.52, yBase + 0.89, -0.02),
    tom1Pos: new THREE.Vector3(0.18, yBase + 0.96, 0.14),
    tom2Pos: new THREE.Vector3(-0.18, yBase + 0.95, 0.14),
    floorTomPos: new THREE.Vector3(-0.46, yBase + 0.72, -0.10),
    crashLPos: new THREE.Vector3(0.54, yBase + 1.20, 0.16),
    ridePos: new THREE.Vector3(-0.50, yBase + 0.98, -0.02),
    kickPedalPos: new THREE.Vector3(-0.08, yBase + 0.05, -0.08),
    hiHatPedalPos: new THREE.Vector3(0.42, yBase + 0.05, -0.14),
  };
}
