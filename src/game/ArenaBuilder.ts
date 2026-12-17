import * as THREE from 'three';
import { AMP_PRESETS, type PresetKey } from '../audio/AmpPresets';
import { TextureSynth } from '../engine/TextureSynth';

export interface ArenaBuildResult {
  wooferCones: THREE.Mesh[];
  spotCones: THREE.Mesh[];
  spotLights: THREE.SpotLight[];
  pedalPads: Array<{ preset: PresetKey; x: number; z: number; led: THREE.Mesh }>;
}

/**
 * Constructs an enclosed architectural 3D Concert Arena using multi-channel
 * procedural PBR textures (normal, roughness, diffuse), beveled stage corners,
 * hanging Line-Array PA speakers, bolted box-truss grid, Marshall 4x12 stacks,
 * coiled floor cables, tiered concrete stadium bleachers, and detailed pedalboard.
 */
export function buildConcertArena(scene: THREE.Scene, stageY: number): ArenaBuildResult {
  const stageDeckPBR = TextureSynth.createStageDeckPBR();
  const steelPBR = TextureSynth.createSteelPlatePBR();
  const tolexPBR = TextureSynth.createTolexLeatherPBR();
  const grillePBR = TextureSynth.createSpeakerGrillePBR();
  const concretePBR = TextureSynth.createConcreteArenaPBR();

  const concreteMat = new THREE.MeshStandardMaterial({
    map: concretePBR.map,
    normalMap: concretePBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.06,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    map: steelPBR.map,
    normalMap: steelPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: steelPBR.roughnessMap,
    metalness: 0.84,
    roughness: 0.34,
  });

  const darkWallMat = new THREE.MeshStandardMaterial({
    color: 0x0c0f17,
    normalMap: concretePBR.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.88,
    metalness: 0.12,
  });

  // 1. Arena Concrete Pit Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), concreteMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 2. Enclosed Tiered Stadium Bowl / Concrete Bleachers & Backstage Acoustic Walls
  // Back bleachers (z = 14.5 .. 25)
  for (let tier = 0; tier < 4; tier++) {
    const riserH = 1.15;
    const step = new THREE.Mesh(new THREE.BoxGeometry(36, riserH * (tier + 1), 2.4), concreteMat);
    step.position.set(0, (riserH * (tier + 1)) / 2, 15.2 + tier * 2.4);
    step.receiveShadow = true;
    step.castShadow = true;
    scene.add(step);

    // Warm aisle LED strip under step overhang
    const aisleLight = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.04, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    aisleLight.position.set(0, riserH * (tier + 1) - 0.04, 15.2 + tier * 2.4 - 1.21);
    scene.add(aisleLight);
  }

  // Upper Stadium Architectural Lights & Roof Truss Beams (illuminates upper 35% of arena!)
  const bleacherWashL = new THREE.PointLight(0x38bdf8, 34, 38, 1.25);
  bleacherWashL.position.set(-10, 9.5, 19);
  const bleacherWashR = new THREE.PointLight(0xf59e0b, 34, 38, 1.25);
  bleacherWashR.position.set(10, 9.5, 19);
  const bleacherWashC = new THREE.PointLight(0x64748b, 28, 38, 1.2);
  bleacherWashC.position.set(0, 10.5, 22);
  scene.add(bleacherWashL, bleacherWashR, bleacherWashC);

  // Back Stadium Press/Lighting Gallery Ribbon + Architectural Steel Columns above bleachers
  const galleryStrip = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.16, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  galleryStrip.position.set(0, 7.6, 24.5);
  scene.add(galleryStrip);

  for (let cx = -15; cx <= 15; cx += 6) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.5, 0.55), steelMat);
    pillar.position.set(cx, 10.5, 24.2);
    scene.add(pillar);
  }
  const upperBalconyBeam = new THREE.Mesh(new THREE.BoxGeometry(36, 0.45, 0.7), steelMat);
  upperBalconyBeam.position.set(0, 10.2, 24.2);
  scene.add(upperBalconyBeam);

  // Side stadium walls & upper balconies (x = +/- 16.5)
  for (const side of [-1, 1]) {
    const sideTier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.8, 34), concreteMat);
    sideTier.position.set(side * 16.5, 1.9, 10);
    sideTier.receiveShadow = true;
    scene.add(sideTier);

    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 14, 42), darkWallMat);
    upperWall.position.set(side * 18.8, 7, 6);
    scene.add(upperWall);

    // Steel structural arena columns along walls
    for (let zCol = -6; zCol <= 22; zCol += 7) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 14, 0.65), steelMat);
      col.position.set(side * 17.8, 7, zCol);
      scene.add(col);
    }
  }

  // Backstage wall behind LED screen (z = -7.6)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(38, 15, 1.0), darkWallMat);
  backWall.position.set(0, 7.5, -7.8);
  scene.add(backWall);

  // Overhead Arena Roof Deck & Steel Girders (frames top of POV/TPS cleanly)
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), darkWallMat);
  roof.rotation.x = Math.PI / 2;
  roof.position.set(0, 12.6, 8);
  scene.add(roof);

  for (let gz = -4; gz <= 20; gz += 6) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(38, 0.45, 0.36), steelMat);
    girder.position.set(0, 12.2, gz);
    scene.add(girder);
  }

  // 3. Multi-Layered Beveled 3D Stage Platform
  const stageDeck = new THREE.Mesh(
    new THREE.BoxGeometry(18.0, stageY, 10.6),
    new THREE.MeshStandardMaterial({
      map: stageDeckPBR.map,
      normalMap: stageDeckPBR.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: stageDeckPBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  stageDeck.position.set(0, stageY / 2, 0);
  stageDeck.receiveShadow = true;
  stageDeck.castShadow = true;
  scene.add(stageDeck);

  // Brushed Steel Stage Edge Nosing + Corner Gussets
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(18.18, 0.16, 0.18), steelMat);
  frontLip.position.set(0, stageY - 0.06, 5.33);
  frontLip.castShadow = true;
  const leftLip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 10.74), steelMat);
  leftLip.position.set(-9.03, stageY - 0.06, 0);
  const rightLip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 10.74), steelMat);
  rightLip.position.set(9.03, stageY - 0.06, 0);
  scene.add(frontLip, leftLip, rightLip);

  // Stage Side Steps (left & right)
  for (const side of [-1, 1]) {
    for (let s = 0; s < 3; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 1.9), steelMat);
      tread.position.set(side * (9.7 + s * 0.45), stageY - 0.22 - s * 0.34, 2.2);
      tread.castShadow = true;
      tread.receiveShadow = true;
      scene.add(tread);
    }
  }

  // Coiled XLR / Guitar Stage Cables lying on deck
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.52, metalness: 0.1 });
  for (const pts of [
    [
      new THREE.Vector3(0, stageY + 0.015, 3.6),
      new THREE.Vector3(-0.7, stageY + 0.015, 2.2),
      new THREE.Vector3(-1.4, stageY + 0.015, 0.4),
      new THREE.Vector3(-2.4, stageY + 0.015, -0.75),
    ],
    [
      new THREE.Vector3(-4.8, stageY + 0.015, -0.75),
      new THREE.Vector3(-6.2, stageY + 0.015, -1.2),
      new THREE.Vector3(-7.1, stageY + 0.015, -2.1),
    ],
    [
      new THREE.Vector3(4.8, stageY + 0.015, -0.75),
      new THREE.Vector3(6.2, stageY + 0.015, -1.2),
      new THREE.Vector3(7.1, stageY + 0.015, -2.1),
    ],
  ]) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.016, 8, false), cableMat);
    cable.castShadow = true;
    scene.add(cable);
  }

  // 4. Pro Audio Wedge Monitors with Steel Corner Bumpers
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grillePBR.map,
    normalMap: grillePBR.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: grillePBR.roughnessMap,
    roughness: 0.85,
    metalness: 0.25,
  });
  const tolexMat = new THREE.MeshStandardMaterial({
    map: tolexPBR.map,
    normalMap: tolexPBR.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: tolexPBR.roughnessMap,
    roughness: 0.78,
    metalness: 0.1,
  });

  for (const wx of [-5.2, -1.8, 1.8, 5.2]) {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.56), tolexMat);
    wedge.position.set(wx, stageY + 0.16, 4.86);
    wedge.rotation.x = -0.42;
    wedge.castShadow = true;
    wedge.receiveShadow = true;

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.24, 0.03), grilleMat);
    grille.position.set(0, 0.03, -0.27);
    wedge.add(grille);

    const frameRim = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.04, 0.58), steelMat);
    frameRim.position.set(0, -0.15, 0);
    wedge.add(frameRim);
    scene.add(wedge);
  }

  // Heavy Steel Crowd Barricade
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 19.6, 12), steelMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 1.06, 6.1);
  topBar.castShadow = true;
  scene.add(topBar);
  for (let bx = -9; bx <= 9; bx += 2.25) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.06, 0.24), steelMat);
    post.position.set(bx, 0.53, 6.1);
    post.castShadow = true;
    scene.add(post);
  }

  // 5. Marshall 4x12 Stacks with Pebbled Tolex & Woven Grille Normal Maps
  const wooferCones: THREE.Mesh[] = [];
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x151821, roughness: 0.52, metalness: 0.18 });
  const pipingMat = new THREE.MeshStandardMaterial({ color: 0xa1a1aa, metalness: 0.72, roughness: 0.3 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc2934b, metalness: 0.86, roughness: 0.24 });

  for (const [sx, syaw] of [
    [-7.35, 0.36],
    [7.35, -0.36],
  ] as const) {
    const stack = new THREE.Group();
    stack.position.set(sx, stageY, -2.55);
    stack.rotation.y = syaw;

    for (let tier = 0; tier < 2; tier++) {
      const yCenter = 0.7 + tier * 1.38;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.32, 0.84), tolexMat);
      cab.position.y = yCenter;
      cab.castShadow = true;
      cab.receiveShadow = true;
      stack.add(cab);

      const piping = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.24, 0.03), pipingMat);
      piping.position.set(0, yCenter, 0.42);
      stack.add(piping);

      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.16, 0.04), grilleMat);
      cloth.position.set(0, yCenter, 0.43);
      stack.add(cloth);

      for (const cx of [-0.36, 0.36]) {
        for (const cy of [-0.26, 0.26]) {
          const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.06, 18), coneMat);
          cone.rotation.x = Math.PI / 2;
          cone.position.set(cx, yCenter + cy, 0.45);
          stack.add(cone);
          wooferCones.push(cone);
        }
      }
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.5, 0.74), tolexMat);
    head.position.y = 3.04;
    head.castShadow = true;
    stack.add(head);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 0.04), brassMat);
    panel.position.set(0, 3.0, 0.375);
    stack.add(panel);

    const powerJewel = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff3b30,
        emissiveIntensity: 3.2,
      })
    );
    powerJewel.position.set(0.6, 3.0, 0.4);
    stack.add(powerJewel);
    scene.add(stack);
  }

  // 6. Bolted Overhead Aluminum Box-Truss Grid & Hanging PA Line-Array Speakers
  const aluMat = new THREE.MeshStandardMaterial({ color: 0x717b8a, metalness: 0.9, roughness: 0.24 });
  const buildVerticalTruss = (x: number, z: number, height: number): void => {
    const group = new THREE.Group();
    group.position.set(x, stageY, z);
    const half = 0.2;
    for (const cx of [-half, half]) {
      for (const cz of [-half, half]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, height, 8), aluMat);
        pole.position.set(cx, height / 2, cz);
        pole.castShadow = true;
        group.add(pole);
      }
    }
    for (let y = 0.4; y < height; y += 0.65) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6), aluMat);
      bar.rotation.z = Math.PI / 4;
      bar.position.set(0, y, half);
      const barBack = bar.clone();
      barBack.position.z = -half;
      group.add(bar, barBack);
    }
    scene.add(group);
  };

  buildVerticalTruss(-8.6, -4.5, 7.2);
  buildVerticalTruss(8.6, -4.5, 7.2);
  buildVerticalTruss(-8.6, 4.5, 7.2);
  buildVerticalTruss(8.6, 4.5, 7.2);

  // Horizontal truss spans (front, mid, back, and side box rails)
  for (const tz of [-4.5, -0.5, 4.5]) {
    for (const dy of [-0.18, 0.18]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 17.6, 8), aluMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 8.4 + dy, tz);
      scene.add(rail);
    }
  }
  for (const sx of [-8.6, 8.6]) {
    for (const dy of [-0.18, 0.18]) {
      const sideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 9.2, 8), aluMat);
      sideRail.rotation.x = Math.PI / 2;
      sideRail.position.set(sx, 8.4 + dy, 0);
      scene.add(sideRail);
    }
  }

  // Hanging PA Line-Array Speaker Clusters (Left & Right mid-stage visibly below roof truss)
  for (const side of [-1, 1]) {
    const cluster = new THREE.Group();
    cluster.position.set(side * 7.8, 5.75, 1.4);
    cluster.rotation.y = side * -0.18;

    const hoist = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.8, 8), steelMat);
    hoist.position.y = 1.4;
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.72), aluMat);
    bumper.position.y = -0.05;
    cluster.add(hoist, bumper);

    for (let b = 0; b < 5; b++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.65), tolexMat);
      box.position.set(0, -0.28 - b * 0.38, b * 0.05);
      box.rotation.x = b * 0.065;
      box.castShadow = true;
      const g = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.28, 0.03), grilleMat);
      g.position.z = 0.33;
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.66), aluMat);
      sideBar.position.x = side * 0.56;
      const oppBar = sideBar.clone();
      oppBar.position.x = -side * 0.56;
      box.add(g, sideBar, oppBar);
      cluster.add(box);
    }
    scene.add(cluster);
  }

  // Overhead Moving-Head Spotlights & Subtle Volumetric Cones
  const spotCones: THREE.Mesh[] = [];
  const spotLights: THREE.SpotLight[] = [];
  const spotColors = [0x38bdf8, 0xf59e0b, 0x818cf8, 0xf43f5e, 0x22d3ee, 0xfde68a];
  const coneGeo = new THREE.ConeGeometry(2.1, 8.8, 20, 1, true);
  coneGeo.translate(0, -4.4, 0);

  for (let i = 0; i < 6; i++) {
    const x = -6.5 + i * 2.6;
    const col = spotColors[i];

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.3, 12), steelMat);
    housing.position.set(x, 8.15, -0.5);
    scene.add(housing);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 12),
      new THREE.MeshBasicMaterial({ color: col })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, 7.99, -0.5);
    scene.add(lens);

    const coneMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.03,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(x, 8.0, -0.5);
    scene.add(cone);
    spotCones.push(cone);

    if (i % 2 === 0) {
      const light = new THREE.SpotLight(col, 24, 26, Math.PI / 6, 0.65, 1.4);
      light.position.set(x, 8.0, -0.4);
      light.target.position.set(x * 0.4, stageY, 1.8);
      scene.add(light, light.target);
      spotLights.push(light);
    }
  }

  // 7. Brushed-Steel Guitar Pedalboard with Stompboxes & Knobs
  const board = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.06, 0.88), steelMat);
  board.position.set(0, stageY + 0.03, -0.75);
  board.receiveShadow = true;
  scene.add(board);

  const presets: Array<{ key: PresetKey; x: number }> = [
    { key: 'clean', x: -4.8 },
    { key: 'acoustic', x: -2.4 },
    { key: 'crunch', x: 0 },
    { key: 'metal', x: 2.4 },
    { key: 'lead', x: 4.8 },
  ];

  const pedalPads: Array<{ preset: PresetKey; x: number; z: number; led: THREE.Mesh }> = [];
  const chromeKnobMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });

  for (const item of presets) {
    const p = AMP_PRESETS[item.key];
    const col = new THREE.Color(p.color);

    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.075, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x1a1e28, metalness: 0.7, roughness: 0.35 })
    );
    chassis.position.set(item.x, stageY + 0.07, -0.75);
    chassis.castShadow = true;

    const footswitch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.03, 12), chromeKnobMat);
    footswitch.position.set(item.x, stageY + 0.12, -0.66);

    for (const kx of [-0.14, 0, 0.14]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.03, 10), chromeKnobMat);
      knob.position.set(item.x + kx, stageY + 0.12, -0.84);
      scene.add(knob);
    }

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 8),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 3.0 })
    );
    led.position.set(item.x, stageY + 0.115, -0.74);

    // Subtle crisp etched nameplate
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.88)';
    ctx.fillRect(8, 8, 240, 48);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 240, 48);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label.toUpperCase(), 128, 33);
    const labelTex = new THREE.CanvasTexture(c);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true, opacity: 0.9 }));
    sprite.position.set(item.x, stageY + 0.34, -0.75);
    sprite.scale.set(0.88, 0.22, 1);

    scene.add(chassis, footswitch, led, sprite);
    pedalPads.push({ preset: item.key, x: item.x, z: -0.75, led });
  }

  return { wooferCones, spotCones, spotLights, pedalPads };
}
