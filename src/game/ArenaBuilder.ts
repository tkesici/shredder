import * as THREE from 'three';
import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import type { StageAssets, VenueId } from './AssetLoader';
import { getSpeakerGrilleTextures } from './StageTextures';

export interface ArenaBuildResult {
  spotLights: THREE.SpotLight[];
  pedalPads: Array<{ preset: PresetKey; x: number; z: number; led: THREE.Mesh }>;
  backgroundHex: number;
  fogDensity: number;
}

/**
 * Builds one of three realistic 3D concert venues ('hall', 'club', 'festival')
 * using real scanned Poly Haven PBR textures, vintage Tweed amps, single floodlight
 * stands, and architectural framing. Zero toy shapes or showcase debris.
 */
export function buildConcertArena(
  venueRoot: THREE.Group,
  stageY: number,
  assets: StageAssets,
  venueId: VenueId
): ArenaBuildResult {
  const concreteMat = new THREE.MeshStandardMaterial({
    map: assets.arenaConcretePBR.map,
    normalMap: assets.arenaConcretePBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: assets.arenaConcretePBR.roughnessMap,
    color: venueId === 'club' ? 0x4b4642 : 0x62605d,
    roughness: 0.92,
    metalness: 0.04,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: assets.stageWoodPBR.map,
    normalMap: assets.stageWoodPBR.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: assets.stageWoodPBR.roughnessMap,
    color: venueId === 'club' ? 0x997c62 : 0xb8a38d,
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

  const darkWallMat = new THREE.MeshStandardMaterial({
    color: venueId === 'club' ? 0x16110e : 0x0d0d0f,
    normalMap: assets.arenaConcretePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.94,
    metalness: 0.04,
  });

  // 1. Ground Floor (Concrete Hall / Dark Club Floor / Open Air Grass-Asphalt Field)
  const floorMat =
    venueId === 'festival'
      ? new THREE.MeshStandardMaterial({
          map: assets.arenaConcretePBR.map,
          normalMap: assets.arenaConcretePBR.normalMap,
          color: 0x232d22,
          roughness: 0.95,
          metalness: 0.0,
        })
      : concreteMat;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  venueRoot.add(floor);

  // 2. Venue-Specific Architecture & Atmosphere
  if (venueId === 'hall') {
    for (let tier = 0; tier < 4; tier++) {
      const stepH = 1.05 * (tier + 1);
      const zTier = 14.8 + tier * 2.5;
      const step = new THREE.Mesh(new THREE.BoxGeometry(36, stepH, 2.5), concreteMat);
      step.position.set(0, stepH / 2, zTier);
      step.receiveShadow = true;
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 34, 8), darkSteelMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, stepH + 0.55, zTier - 1.18);
      venueRoot.add(step, rail);
    }

    const mezzBeam = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 1.2), darkSteelMat);
    mezzBeam.position.set(0, 6.9, 23.2);
    venueRoot.add(mezzBeam);

    const sconceMat = new THREE.MeshStandardMaterial({
      color: 0xffd7a6,
      emissive: 0xffb35c,
      emissiveIntensity: 1.1,
    });
    for (let px = -14; px <= 14; px += 7) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.5, 0.7), darkSteelMat);
      pil.position.set(px, 6.2, 23.4);
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.14), sconceMat);
      sconce.position.set(px, 5.4, 22.95);
      venueRoot.add(pil, sconce);
    }

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 15, 42), darkWallMat);
      wall.position.set(side * 18.2, 7.5, 6);
      venueRoot.add(wall);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(38, 15, 1.0), darkWallMat);
    backWall.position.set(0, 7.5, -7.8);
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(38, 14, 1.0), darkWallMat);
    rearWall.position.set(0, 7, 25.5);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), darkWallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 12.2, 8);
    venueRoot.add(backWall, rearWall, ceiling);

    for (let rx = -10; rx <= 10; rx += 5) {
      const ceilTruss = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 28), aluTrussMat);
      ceilTruss.position.set(rx, 9.6, 11.5);
      venueRoot.add(ceilTruss);
    }

    const houseWarm = new THREE.PointLight(0xd9b38c, 22, 40, 1.2);
    houseWarm.position.set(0, 8.6, 18.0);
    venueRoot.add(houseWarm);
  } else if (venueId === 'club') {
    // Intimate low-ceiling Underground Rock Club
    const brickMat = new THREE.MeshStandardMaterial({
      color: 0x3b231d,
      normalMap: assets.arenaConcretePBR.normalMap,
      roughness: 0.9,
      metalness: 0.04,
    });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.5, 28), brickMat);
      wall.position.set(side * 10.2, 3.75, 4.5);
      venueRoot.add(wall);
    }
    const rearBrick = new THREE.Mesh(new THREE.BoxGeometry(22, 7.5, 0.8), brickMat);
    rearBrick.position.set(0, 3.75, 16.5);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 7.5, 0.8), darkWallMat);
    backWall.position.set(0, 3.75, -7.2);
    const lowRoof = new THREE.Mesh(new THREE.PlaneGeometry(24, 26), darkWallMat);
    lowRoof.rotation.x = Math.PI / 2;
    lowRoof.position.set(0, 7.2, 4.5);
    venueRoot.add(rearBrick, backWall, lowRoof);

    // Low exposed timber ceiling rafters & warm Edison club bulbs
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffd29d,
      emissive: 0xff9d3b,
      emissiveIntensity: 1.5,
    });
    for (let z = -2; z <= 14; z += 4) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(20, 0.28, 0.28), woodMat);
      beam.position.set(0, 6.8, z);
      venueRoot.add(beam);
      for (let bx = -6; bx <= 6; bx += 4) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.8, 6), darkSteelMat);
        cord.position.set(bx, 6.3, z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), bulbMat);
        bulb.position.set(bx, 5.9, z);
        venueRoot.add(cord, bulb);
      }
    }
    const clubWarm = new THREE.PointLight(0xffb36b, 18, 28, 1.3);
    clubWarm.position.set(0, 5.2, 10.5);
    venueRoot.add(clubWarm);
  } else {
    // Open-Air Night Festival Stadium (dusk sky, tall PA towers, field boundary, distant stadium stands)
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 256;
    skyCanvas.height = 128;
    const ctx = skyCanvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#070b14');
    grad.addColorStop(0.55, '#111b2e');
    grad.addColorStop(0.88, '#1f293b');
    grad.addColorStop(1.0, '#0d1118');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(68, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    venueRoot.add(skyDome);

    // Tall outdoor stadium light towers in the distance
    for (const [tx, tz] of [
      [-18, 26],
      [18, 26],
      [-24, 12],
      [24, 12],
    ] as const) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.65, 16, 0.65), aluTrussMat);
      mast.position.set(tx, 8, tz);
      const bank = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.1, 0.4),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffe4bd, emissiveIntensity: 1.2 })
      );
      bank.position.set(tx, 15.8, tz);
      bank.lookAt(0, stageY, 2);
      venueRoot.add(mast, bank);
    }
    const moonSky = new THREE.DirectionalLight(0x94a3b8, 0.48);
    moonSky.position.set(-10, 18, 22);
    venueRoot.add(moonSky);
  }

  // 3. Stage Deck & Steel Steps
  const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(17.6, stageY, 10.4), woodMat);
  stageDeck.position.set(0, stageY / 2, 0);
  stageDeck.receiveShadow = true;
  stageDeck.castShadow = true;
  venueRoot.add(stageDeck);

  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(17.72, 0.14, 0.16), darkSteelMat);
  frontLip.position.set(0, stageY - 0.05, 5.22);
  const leftLip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 10.52), darkSteelMat);
  leftLip.position.set(-8.82, stageY - 0.05, 0);
  const rightLip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 10.52), darkSteelMat);
  rightLip.position.set(8.82, stageY - 0.05, 0);
  venueRoot.add(frontLip, leftLip, rightLip);

  for (const side of [-1, 1]) {
    for (let s = 0; s < 3; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 1.8), darkSteelMat);
      tread.position.set(side * (9.5 + s * 0.42), stageY - 0.22 - s * 0.34, 2.0);
      tread.castShadow = true;
      tread.receiveShadow = true;
      venueRoot.add(tread);
    }
  }

  // Coiled XLR Cables wired cleanly between Mic Stand -> Pedalboard -> Amps
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.56, metalness: 0.08 });
  for (const pts of [
    [
      new THREE.Vector3(0, stageY + 0.014, 3.6),
      new THREE.Vector3(-0.35, stageY + 0.014, 3.35),
      new THREE.Vector3(-0.1, stageY + 0.014, 2.95),
    ],
    [
      new THREE.Vector3(-1.02, stageY + 0.014, 2.86),
      new THREE.Vector3(-2.6, stageY + 0.014, 1.4),
      new THREE.Vector3(-3.8, stageY + 0.014, -0.9),
      new THREE.Vector3(-4.8, stageY + 0.014, -2.75),
    ],
    [
      new THREE.Vector3(1.02, stageY + 0.014, 2.86),
      new THREE.Vector3(2.6, stageY + 0.014, 1.4),
      new THREE.Vector3(3.8, stageY + 0.014, -0.9),
      new THREE.Vector3(4.8, stageY + 0.014, -2.75),
    ],
  ]) {
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.014, 7, false), cableMat);
    cable.castShadow = true;
    venueRoot.add(cable);
  }

  // Textured Floor Monitors & Crowd Barricade
  const grilleMaps = getSpeakerGrilleTextures();
  const wedgeCabMat = new THREE.MeshStandardMaterial({
    color: 0x161618,
    normalMap: assets.arenaConcretePBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.85,
    metalness: 0.08,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleMaps.map,
    normalMap: grilleMaps.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: grilleMaps.roughnessMap,
    roughness: 0.52,
    metalness: 0.72,
  });
  for (const wx of [-5.2, -2.0, 2.0, 5.2]) {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.29, 0.48), wedgeCabMat);
    wedge.position.set(wx, stageY + 0.13, 4.86);
    wedge.rotation.x = -0.44;
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.03), grilleMat);
    grille.position.set(0, 0.02, -0.23);
    const logoTag = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.03, 0.01),
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.2 })
    );
    logoTag.position.set(0, -0.07, -0.246);
    wedge.add(grille, logoTag);
    venueRoot.add(wedge);
  }

  const barrierZ = venueId === 'club' ? 5.65 : 6.0;
  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 18.8, 12), darkSteelMat);
  topRail.rotation.z = Math.PI / 2;
  topRail.position.set(0, 1.05, barrierZ);
  topRail.castShadow = true;
  venueRoot.add(topRail);
  for (let bx = -8.4; bx <= 8.4; bx += 2.1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.22), darkSteelMat);
    post.position.set(bx, 0.52, barrierZ);
    post.castShadow = true;
    venueRoot.add(post);
  }

  // 4. Real Vintage Tweed Amps (amp_cab.glb)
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
    venueRoot.add(amp);
  }

  // 5. Overhead Rigging Trusses & Hanging PA Speakers + Single Stage Floodlights
  const trussH = venueId === 'club' ? 5.2 : 7.0;
  const trussY = stageY + trussH;
  for (const [tx, tz] of [
    [-8.4, -4.4],
    [8.4, -4.4],
    [-8.4, 4.4],
    [8.4, 4.4],
  ] as const) {
    const group = new THREE.Group();
    group.position.set(tx, stageY, tz);
    const half = 0.18;
    for (const cx of [-half, half]) {
      for (const cz of [-half, half]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, trussH, 8), aluTrussMat);
        pole.position.set(cx, trussH / 2, cz);
        group.add(pole);
      }
    }
    venueRoot.add(group);
  }

  for (const tz of [-4.4, -0.5, 4.4]) {
    for (const dy of [-0.15, 0.15]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 17.2, 8), aluTrussMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, trussY + dy, tz);
      venueRoot.add(rail);
    }
  }

  for (const side of [-1, 1]) {
    const cluster = new THREE.Group();
    cluster.position.set(side * 7.6, Math.min(5.75, trussY - 1.2), 1.3);
    cluster.rotation.y = side * -0.18;
    const hoist = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.0, 8), darkSteelMat);
    hoist.position.y = 1.0;
    cluster.add(hoist);
    for (let b = 0; b < 4; b++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 0.62), wedgeCabMat);
      box.position.set(0, -0.28 - b * 0.38, b * 0.04);
      box.rotation.x = b * 0.06;
      const frontMesh = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.28, 0.025), grilleMat);
      frontMesh.position.set(0, 0, 0.31);
      box.add(frontMesh);
      cluster.add(box);
    }
    venueRoot.add(cluster);
  }

  // Single standing Poly Haven Stage Floodlight Tripods on Left/Right wings (NO scattered showcase mesh!)
  const flBox = new THREE.Box3().setFromObject(assets.stageFloodlight);
  const flSz = new THREE.Vector3();
  const flCt = new THREE.Vector3();
  flBox.getSize(flSz);
  flBox.getCenter(flCt);
  const flScale = 1.35 / Math.max(flSz.y, 0.01);

  for (const [fx, fz, fyaw] of [
    [-7.1, 4.1, 0.38],
    [7.1, 4.1, -0.38],
  ] as const) {
    const standPivot = new THREE.Group();
    const fl = assets.stageFloodlight.clone();
    fl.position.set(-flCt.x, -flBox.min.y, -flCt.z);
    standPivot.add(fl);
    standPivot.scale.setScalar(flScale);
    standPivot.position.set(fx, stageY, fz);
    standPivot.rotation.y = fyaw;
    venueRoot.add(standPivot);
  }

  // Subtle Spotlight Rig
  const spotLights: THREE.SpotLight[] = [];
  const spotColors = venueId === 'club' ? [0xffc088, 0xffd19e, 0xffa873] : [0xffe4c4, 0xffdfb8, 0xfff0dd];
  for (let i = 0; i < 3; i++) {
    const sx = -4.2 + i * 4.2;
    const light = new THREE.SpotLight(spotColors[i], 24, 22, Math.PI / 5, 0.72, 1.35);
    light.position.set(sx, trussY - 0.25, 0.8);
    light.target.position.set(sx * 0.35, stageY, 1.9);
    venueRoot.add(light, light.target);
    spotLights.push(light);
  }

  // 6. Realistic Boutique Stompbox Pedalboard right in front of center guitarist
  const boardZ = 2.92;
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 0.44), darkSteelMat);
  board.position.set(0, stageY + 0.022, boardZ);
  board.rotation.x = 0.08;
  board.receiveShadow = true;
  board.castShadow = true;
  venueRoot.add(board);

  const presets: Array<{ key: PresetKey; x: number }> = [
    { key: 'clean', x: -0.78 },
    { key: 'acoustic', x: -0.39 },
    { key: 'crunch', x: 0 },
    { key: 'metal', x: 0.39 },
    { key: 'lead', x: 0.78 },
  ];

  const pedalPads: Array<{ preset: PresetKey; x: number; z: number; led: THREE.Mesh }> = [];
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.18 });

  for (const item of presets) {
    const p = AMP_PRESETS[item.key];
    const col = new THREE.Color(p.color);
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.048, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.65, roughness: 0.38 })
    );
    chassis.position.set(item.x, stageY + 0.055, boardZ);
    chassis.castShadow = true;
    const footswitch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.022, 12), chromeMat);
    footswitch.position.set(item.x, stageY + 0.088, boardZ + 0.07);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 8),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.8 })
    );
    led.position.set(item.x, stageY + 0.084, boardZ - 0.04);
    venueRoot.add(chassis, footswitch, led);
    pedalPads.push({ preset: item.key, x: item.x, z: boardZ, led });
  }

  return {
    spotLights,
    pedalPads,
    backgroundHex: venueId === 'festival' ? 0x0a101b : venueId === 'club' ? 0x0b0807 : 0x090807,
    fogDensity: venueId === 'festival' ? 0.0085 : venueId === 'club' ? 0.021 : 0.016,
  };
}
