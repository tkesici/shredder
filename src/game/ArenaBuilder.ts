import * as THREE from 'three';
import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import type { StageAssets } from './AssetLoader';

export interface ArenaBuildResult {
  spotLights: THREE.SpotLight[];
  pedalPads: Array<{ preset: PresetKey; x: number; z: number; led: THREE.Mesh }>;
}

/**
 * Builds a grounded, realistic concert club/arena venue using real scanned PBR
 * oak stage planks, brushed concrete flooring, Poly Haven floodlights, vintage Tweed amps,
 * bolted matte rigging trusses, floor monitors, and realistic pedalboard hardware.
 * Zero neon arcade lines, zero light beam cylinders, and zero floating text sprites.
 */
export function buildConcertArena(
  scene: THREE.Scene,
  stageY: number,
  assets: StageAssets
): ArenaBuildResult {
  const concreteMat = new THREE.MeshStandardMaterial({
    map: assets.arenaConcretePBR.map,
    normalMap: assets.arenaConcretePBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: assets.arenaConcretePBR.roughnessMap,
    color: 0x62605d,
    roughness: 0.92,
    metalness: 0.04,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: assets.stageWoodPBR.map,
    normalMap: assets.stageWoodPBR.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: assets.stageWoodPBR.roughnessMap,
    color: 0xb8a38d,
    roughness: 0.78,
    metalness: 0.04,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x202226,
    metalness: 0.82,
    roughness: 0.42,
  });

  const aluTrussMat = new THREE.MeshStandardMaterial({
    color: 0x52565e,
    metalness: 0.86,
    roughness: 0.34,
  });

  const darkAcousticWallMat = new THREE.MeshStandardMaterial({
    color: 0x0d0d0f,
    normalMap: assets.arenaConcretePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.94,
    metalness: 0.04,
  });

  // 1. Concert Floor & Subtle Tiered Auditorium (no neon strips)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), concreteMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  for (let tier = 0; tier < 4; tier++) {
    const stepH = 1.05 * (tier + 1);
    const zTier = 14.8 + tier * 2.5;
    const step = new THREE.Mesh(new THREE.BoxGeometry(36, stepH, 2.5), concreteMat);
    step.position.set(0, stepH / 2, zTier);
    step.receiveShadow = true;
    scene.add(step);

    // Subtle dark safety guardrails & vertical aisle stanchions breaking up long horizontal edges
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 34, 8), darkSteelMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, stepH + 0.55, zTier - 1.18);
    scene.add(rail);
  }

  // Architectural Balcony Pillars, Overhead Mezzanine Deck & Warm Venue Sconces
  const mezzBeam = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 1.2), darkSteelMat);
  mezzBeam.position.set(0, 6.9, 23.2);
  scene.add(mezzBeam);

  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0xffd7a6,
    emissive: 0xffb35c,
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });

  for (let px = -14; px <= 14; px += 7) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.5, 0.7), darkSteelMat);
    pil.position.set(px, 6.2, 23.4);
    const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.14), sconceMat);
    sconce.position.set(px, 5.4, 22.95);
    scene.add(pil, sconce);
  }

  // Side Mezzanine Trusses & Acoustic Curtains
  for (let rx = -10; rx <= 10; rx += 5) {
    const ceilTruss = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 28), aluTrussMat);
    ceilTruss.position.set(rx, 9.6, 11.5);
    scene.add(ceilTruss);
  }

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 15, 42), darkAcousticWallMat);
    wall.position.set(side * 18.2, 7.5, 6);
    scene.add(wall);

    for (let zCol = -5; zCol <= 21; zCol += 6.5) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 14, 0.55), darkSteelMat);
      col.position.set(side * 17.4, 7, zCol);
      scene.add(col);
    }
  }

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(38, 15, 1.0), darkAcousticWallMat);
  backWall.position.set(0, 7.5, -7.8);
  const rearGalleryWall = new THREE.Mesh(new THREE.BoxGeometry(38, 14, 1.0), darkAcousticWallMat);
  rearGalleryWall.position.set(0, 7, 25.5);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), darkAcousticWallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 12.2, 8);
  scene.add(backWall, rearGalleryWall, ceiling);

  // Subtle dim warm architectural auditorium sconces high along balcony pillars (replaces flat black top third)
  const houseWarm = new THREE.PointLight(0xd9b38c, 22, 40, 1.2);
  houseWarm.position.set(0, 8.6, 18.0);
  const houseCeilingWarm = new THREE.PointLight(0x8a7968, 12, 34, 1.3);
  houseCeilingWarm.position.set(0, 10.6, 11.0);
  scene.add(houseWarm, houseCeilingWarm);

  // 2. Oak-Plank Stage Deck with Brushed Steel Edge Nosing & Side Steps
  const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(17.6, stageY, 10.4), woodMat);
  stageDeck.position.set(0, stageY / 2, 0);
  stageDeck.receiveShadow = true;
  stageDeck.castShadow = true;
  scene.add(stageDeck);

  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(17.72, 0.14, 0.16), darkSteelMat);
  frontLip.position.set(0, stageY - 0.05, 5.22);
  const leftLip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 10.52), darkSteelMat);
  leftLip.position.set(-8.82, stageY - 0.05, 0);
  const rightLip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 10.52), darkSteelMat);
  rightLip.position.set(8.82, stageY - 0.05, 0);
  scene.add(frontLip, leftLip, rightLip);

  for (const side of [-1, 1]) {
    for (let s = 0; s < 3; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 1.8), darkSteelMat);
      tread.position.set(side * (9.5 + s * 0.42), stageY - 0.22 - s * 0.34, 2.0);
      tread.castShadow = true;
      tread.receiveShadow = true;
      scene.add(tread);
    }
  }

  // Coiled XLR / Instrument Cables on Stage
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.56, metalness: 0.08 });
  for (const pts of [
    [
      new THREE.Vector3(0, stageY + 0.014, 3.6),
      new THREE.Vector3(-0.7, stageY + 0.014, 2.1),
      new THREE.Vector3(-1.3, stageY + 0.014, 0.45),
      new THREE.Vector3(-2.3, stageY + 0.014, -0.75),
    ],
    [
      new THREE.Vector3(-4.7, stageY + 0.014, -0.75),
      new THREE.Vector3(-5.9, stageY + 0.014, -1.2),
      new THREE.Vector3(-6.8, stageY + 0.014, -2.0),
    ],
    [
      new THREE.Vector3(4.7, stageY + 0.014, -0.75),
      new THREE.Vector3(5.9, stageY + 0.014, -1.2),
      new THREE.Vector3(6.8, stageY + 0.014, -2.0),
    ],
  ]) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.014, 7, false), cableMat);
    cable.castShadow = true;
    scene.add(cable);
  }

  // Floor Wedge Monitors & Crowd Barrier
  const wedgeCabMat = new THREE.MeshStandardMaterial({
    color: 0x161618,
    normalMap: assets.arenaConcretePBR.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.85,
    metalness: 0.08,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    color: 0x26282c,
    normalMap: assets.stageWoodPBR.normalMap,
    roughness: 0.65,
    metalness: 0.45,
  });
  for (const wx of [-5.2, -2.0, 2.0, 5.2]) {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 0.46), wedgeCabMat);
    wedge.position.set(wx, stageY + 0.13, 4.86);
    wedge.rotation.x = -0.44;
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.2, 0.03), grilleMat);
    grille.position.set(0, 0.02, -0.22);
    wedge.add(grille);
    scene.add(wedge);
  }

  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 18.8, 12), darkSteelMat);
  topRail.rotation.z = Math.PI / 2;
  topRail.position.set(0, 1.05, 6.0);
  topRail.castShadow = true;
  scene.add(topRail);
  for (let bx = -8.4; bx <= 8.4; bx += 2.1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.22), darkSteelMat);
    post.position.set(bx, 0.52, 6.0);
    post.castShadow = true;
    scene.add(post);
  }

  // 3. Real Photorealistic Vintage Tweed Amps (amp_cab.glb) on Stage Backline
  const ampBox = new THREE.Box3().setFromObject(assets.ampCab);
  const ampSz = new THREE.Vector3();
  ampBox.getSize(ampSz);
  const ampScale = 0.85 / Math.max(ampSz.x, ampSz.y, ampSz.z, 0.01);

  for (const [ax, az, ayaw] of [
    [-6.2, -2.5, 0.32],
    [-4.8, -2.85, 0.24],
    [4.8, -2.85, -0.24],
    [6.2, -2.5, -0.32],
  ] as const) {
    const amp = assets.ampCab.clone();
    amp.scale.setScalar(ampScale);
    const ab = new THREE.Box3().setFromObject(amp);
    amp.position.set(ax, stageY - ab.min.y, az);
    amp.rotation.y = ayaw;
    scene.add(amp);
  }

  // 4. Overhead Box-Truss Rigging & Poly Haven Floodlights (Real Fixture Meshes, Zero Neon Cones)
  const buildVerticalTruss = (x: number, z: number, height: number): void => {
    const group = new THREE.Group();
    group.position.set(x, stageY, z);
    const half = 0.18;
    for (const cx of [-half, half]) {
      for (const cz of [-half, half]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, height, 8), aluTrussMat);
        pole.position.set(cx, height / 2, cz);
        group.add(pole);
      }
    }
    scene.add(group);
  };
  buildVerticalTruss(-8.4, -4.4, 7.0);
  buildVerticalTruss(8.4, -4.4, 7.0);
  buildVerticalTruss(-8.4, 4.4, 7.0);
  buildVerticalTruss(8.4, 4.4, 7.0);

  for (const tz of [-4.4, -0.5, 4.4]) {
    for (const dy of [-0.15, 0.15]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 17.2, 8), aluTrussMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 8.2 + dy, tz);
      scene.add(rail);
    }
  }

  // Hanging PA Line-Array Speakers (subtle dark matte enclosures)
  for (const side of [-1, 1]) {
    const cluster = new THREE.Group();
    cluster.position.set(side * 7.6, 5.75, 1.3);
    cluster.rotation.y = side * -0.18;
    const hoist = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.6, 8), darkSteelMat);
    hoist.position.y = 1.3;
    cluster.add(hoist);
    for (let b = 0; b < 4; b++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 0.62), wedgeCabMat);
      box.position.set(0, -0.28 - b * 0.38, b * 0.04);
      box.rotation.x = b * 0.06;
      box.castShadow = true;
      cluster.add(box);
    }
    scene.add(cluster);
  }

  // Real Poly Haven Stage Floodlight Fixtures & Warm Halogen Spotlights
  const floodBox = new THREE.Box3().setFromObject(assets.floodLight);
  const floodSz = new THREE.Vector3();
  floodBox.getSize(floodSz);
  const floodScale = 0.65 / Math.max(floodSz.x, floodSz.y, floodSz.z, 0.01);

  for (const [fx, fz, fyaw] of [
    [-6.9, 4.4, -0.35],
    [6.9, 4.4, 0.35],
  ] as const) {
    const fl = assets.floodLight.clone();
    fl.scale.setScalar(floodScale);
    const fb = new THREE.Box3().setFromObject(fl);
    fl.position.set(fx, stageY - fb.min.y, fz);
    fl.rotation.y = fyaw;
    scene.add(fl);
  }

  const spotLights: THREE.SpotLight[] = [];
  const spotPalette = [0xffe4c4, 0xffdfb8, 0xfff0dd];
  for (let i = 0; i < 3; i++) {
    const sx = -4.2 + i * 4.2;
    const light = new THREE.SpotLight(spotPalette[i], 28, 22, Math.PI / 5, 0.72, 1.35);
    light.position.set(sx, 8.0, 0.8);
    light.target.position.set(sx * 0.35, stageY, 1.9);
    scene.add(light, light.target);
    spotLights.push(light);
  }

  // 5. Realistic Low-Profile Pedalboard (Metal Chassis + Chrome Switches + Tiny LEDs, Zero Sprites)
  const board = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.045, 0.72), darkSteelMat);
  board.position.set(0, stageY + 0.022, -0.75);
  board.receiveShadow = true;
  scene.add(board);

  const presets: Array<{ key: PresetKey; x: number }> = [
    { key: 'clean', x: -4.4 },
    { key: 'acoustic', x: -2.2 },
    { key: 'crunch', x: 0 },
    { key: 'metal', x: 2.2 },
    { key: 'lead', x: 4.4 },
  ];

  const pedalPads: Array<{ preset: PresetKey; x: number; z: number; led: THREE.Mesh }> = [];
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.18 });

  for (const item of presets) {
    const p = AMP_PRESETS[item.key];
    const col = new THREE.Color(p.color);

    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.055, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.65, roughness: 0.38 })
    );
    chassis.position.set(item.x, stageY + 0.055, -0.75);
    chassis.castShadow = true;

    const footswitch = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.025, 12), chromeMat);
    footswitch.position.set(item.x, stageY + 0.095, -0.66);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 8),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.8 })
    );
    led.position.set(item.x, stageY + 0.09, -0.75);

    scene.add(chassis, footswitch, led);
    pedalPads.push({ preset: item.key, x: item.x, z: -0.75, led });
  }

  return { spotLights, pedalPads };
}
