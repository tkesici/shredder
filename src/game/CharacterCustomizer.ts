import * as THREE from 'three';

export type CharacterId = 'alex' | 'devon' | 'chloe' | 'maya';
export type HairColorId = 'default' | 'black' | 'brown' | 'auburn' | 'blonde' | 'crimson' | 'silver';
export type OutfitColorId = 'default' | 'black' | 'crimson' | 'indigo' | 'olive' | 'charcoal' | 'cream';
export type HeadwearId = 'none' | 'swept' | 'beanie' | 'cap';
export type EyewearId = 'none' | 'shades';

export interface CharacterAppearance {
  charId: CharacterId;
  hairColor: HairColorId;
  outfitColor: OutfitColorId;
  headwear: HeadwearId;
  eyewear: EyewearId;
}

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  charId: 'alex',
  hairColor: 'default',
  outfitColor: 'default',
  headwear: 'none',
  eyewear: 'none',
};

export const HAIR_COLORS: readonly { id: HairColorId; label: string; hex: number }[] = [
  { id: 'default', label: 'Natural', hex: 0x3f2d21 },
  { id: 'black', label: 'Raven Black', hex: 0x16161a },
  { id: 'brown', label: 'Espresso', hex: 0x4b3022 },
  { id: 'auburn', label: 'Copper', hex: 0x8b3a22 },
  { id: 'blonde', label: 'Blonde', hex: 0xc29e5a },
  { id: 'crimson', label: 'Crimson', hex: 0x881337 },
  { id: 'silver', label: 'Silver', hex: 0xa1a1aa },
];

export const OUTFIT_COLORS: readonly { id: OutfitColorId; label: string; hex: number }[] = [
  { id: 'default', label: 'Original', hex: 0x222226 },
  { id: 'black', label: 'Obsidian', hex: 0x151518 },
  { id: 'crimson', label: 'Crimson', hex: 0x7f1d1d },
  { id: 'indigo', label: 'Denim Blue', hex: 0x1e3a5f },
  { id: 'olive', label: 'Olive', hex: 0x364531 },
  { id: 'charcoal', label: 'Slate Gray', hex: 0x474b54 },
  { id: 'cream', label: 'Off-White', hex: 0xc7c2b8 },
];

interface OrigMatState {
  color: number;
  map: THREE.Texture | null;
}

const tintedTextureCache = new Map<string, THREE.CanvasTexture>();

function getNormalizedAlbedoTexture(sourceMap: THREE.Texture, tintHex: number): THREE.CanvasTexture | THREE.Texture {
  const img = sourceMap.image as { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height) return sourceMap;

  const key = `${sourceMap.uuid}_${tintHex.toString(16)}`;
  const cached = tintedTextureCache.get(key);
  if (cached) return cached;

  const size = Math.min(256, img.width);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return sourceMap;

  try {
    ctx.drawImage(img as CanvasImageSource, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;

    // Compute average luminance so originally pitch-dark textures still accept vibrant garment/hair dyes
    let lumSum = 0;
    const pixelCount = size * size;
    for (let i = 0; i < data.length; i += 16) {
      lumSum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    }
    const avgLum = Math.max(0.08, lumSum / Math.max(1, pixelCount / 4));
    const boost = avgLum < 0.45 ? 0.58 / avgLum : 1.0;

    const c = new THREE.Color(tintHex);
    for (let i = 0; i < data.length; i += 4) {
      const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      const shade = THREE.MathUtils.clamp(lum * boost * 0.85 + 0.25, 0.22, 1.15);
      data[i] = Math.min(255, Math.round(c.r * 255 * shade));
      data[i + 1] = Math.min(255, Math.round(c.g * 255 * shade));
      data[i + 2] = Math.min(255, Math.round(c.b * 255 * shade));
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    return sourceMap;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = sourceMap.flipY;
  tex.wrapS = sourceMap.wrapS;
  tex.wrapT = sourceMap.wrapT;
  tex.needsUpdate = true;
  tintedTextureCache.set(key, tex);
  return tex;
}

interface HeadFit {
  eyeY: number;
  eyeFrontZ: number;
  cuffY: number;
  crownCenterZ: number;
  rx: number;
  rz: number;
  domeH: number;
}

function analyzeHeadFit(root: THREE.Object3D, headBone: THREE.Object3D): HeadFit {
  if (headBone.userData.__headFit) {
    return headBone.userData.__headFit as HeadFit;
  }

  root.updateMatrixWorld(true);
  const headPos = new THREE.Vector3();
  headBone.getWorldPosition(headPos);
  const invHead = new THREE.Matrix4().copy(headBone.matrixWorld).invert();

  const lEye = headBone.getObjectByName('LeftEye');
  const rEye = headBone.getObjectByName('RightEye');
  let eyeY = 0.072;
  let eyeBoneZ: number | null = null;
  if (lEye && rEye) {
    const le = new THREE.Vector3();
    const re = new THREE.Vector3();
    lEye.getWorldPosition(le).applyMatrix4(invHead);
    rEye.getWorldPosition(re).applyMatrix4(invHead);
    eyeY = (le.y + re.y) * 0.5;
    eyeBoneZ = Math.max(le.z, re.z);
  }

  let crownMaxY = eyeY + 0.125;
  let crownFrontZ = 0.13;
  let crownBackZ = -0.10;
  let skullHalfW = 0.092;
  let eyelidZ = eyeBoneZ !== null ? eyeBoneZ + 0.022 : 0.11;

  const v = new THREE.Vector3();
  const toHead = new THREE.Matrix4();
  const upperVerts: THREE.Vector3[] = [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const tag = `${mesh.name} ${(mesh.material as THREE.Material)?.name || ''}`;
    if (/(hair|ponytail|teeth|tongue|eyeball|eyelash)/i.test(tag)) return;
    const posAttr = mesh.geometry?.attributes?.position;
    if (!posAttr) return;

    toHead.multiplyMatrices(invHead, mesh.matrixWorld);
    const skinned = mesh as THREE.SkinnedMesh;
    const step = Math.max(1, Math.floor(posAttr.count / 1200));

    for (let i = 0; i < posAttr.count; i += step) {
      if (skinned.isSkinnedMesh) {
        skinned.getVertexPosition(i, v).applyMatrix4(toHead);
      } else {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(invHead);
      }
      if (v.y < -0.02) continue;

      // Measure over orbital eye socket (|x| in 0.022..0.046) so nose tip never skews shades forward
      if (eyeBoneZ === null && Math.abs(v.y - eyeY) < 0.015 && Math.abs(v.x) > 0.022 && Math.abs(v.x) < 0.046) {
        eyelidZ = Math.max(eyelidZ, v.z);
      }
      if (v.y >= eyeY + 0.015) {
        crownMaxY = Math.max(crownMaxY, v.y);
        crownFrontZ = Math.max(crownFrontZ, v.z);
        crownBackZ = Math.min(crownBackZ, v.z);
        skullHalfW = Math.max(skullHalfW, Math.abs(v.x));
        if (v.y >= eyeY + 0.032) {
          upperVerts.push(v.clone());
        }
      }
    }
  });

  const cuffY = eyeY + 0.036;
  const crownCenterZ = (crownFrontZ + crownBackZ) * 0.5;
  let rx = Math.max(0.098, skullHalfW + 0.008);
  let rz = Math.max(0.114, (crownFrontZ - crownBackZ) * 0.5 + 0.01);
  let domeH = Math.max(0.102, crownMaxY - cuffY + 0.012);

  // Fit sleek knit beanie / cap snugly over upper skull without ballooning into a giant helmet
  const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.16);
  const localP = new THREE.Vector3();
  let worstNorm = 0.96;
  for (const p of upperVerts) {
    localP.set(p.x, p.y - cuffY, p.z - crownCenterZ).applyQuaternion(qTilt);
    if (localP.y < 0.02) continue;
    const n = Math.hypot(localP.x / rx, localP.y / domeH, localP.z / rz);
    if (n > worstNorm) worstNorm = n;
  }
  if (worstNorm > 0.96) {
    const k = Math.min(1.12, worstNorm / 0.96);
    rx *= k;
    rz *= k;
    domeH *= k;
  }

  const fit: HeadFit = {
    eyeY,
    eyeFrontZ: eyelidZ,
    cuffY,
    crownCenterZ,
    rx,
    rz,
    domeH,
  };
  headBone.userData.__headFit = fit;
  return fit;
}

function createRockerHairMesh(colorHex: number, fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomHairAttachment';

  const hairMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.72,
    metalness: 0.04,
  });

  const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  crown.scale.set(fit.rx * 0.96, fit.domeH * 0.92, fit.rz * 0.96);
  crown.castShadow = true;
  grp.add(crown);

  for (let i = -3; i <= 3; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 7), hairMat);
    spike.position.set(
      i * 0.022,
      fit.domeH * 0.72 - Math.abs(i) * 0.008,
      fit.rz * 0.45 - Math.abs(i) * 0.008
    );
    spike.rotation.x = 0.58 - Math.abs(i) * 0.06;
    spike.rotation.z = -i * 0.22;
    grp.add(spike);
  }

  for (let i = -2; i <= 2; i++) {
    const backLock = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 7), hairMat);
    backLock.position.set(i * 0.026, -0.025, -fit.rz * 0.88);
    backLock.rotation.x = -2.42;
    backLock.rotation.z = -i * 0.12;
    grp.add(backLock);
  }
  return grp;
}

function createBeanieMesh(accentHex: number, fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomBeanieAttachment';

  const knitMat = new THREE.MeshStandardMaterial({
    color: accentHex === 0x16161a || accentHex === 0x3f2d21 ? 0x1d1f24 : accentHex,
    roughness: 0.92,
    metalness: 0.02,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), knitMat);
  dome.scale.set(fit.rx, fit.domeH, fit.rz);
  dome.rotation.x = -0.16;
  dome.castShadow = true;

  // Slim flat ribbed knit fold hugging brow cleanly without colliding into shades
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.01, 1.03, 0.028, 28, 1, false), knitMat);
  band.scale.set(fit.rx, 1, fit.rz);
  band.rotation.x = -0.16;
  band.position.set(0, 0.008, 0);
  band.castShadow = true;

  grp.add(dome, band);
  return grp;
}

function createCapMesh(accentHex: number, fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomCapAttachment';

  const fabricMat = new THREE.MeshStandardMaterial({
    color: accentHex === 0x3f2d21 ? 0x18181b : accentHex,
    roughness: 0.86,
    metalness: 0.03,
  });

  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), fabricMat);
  shell.scale.set(fit.rx, fit.domeH * 0.92, fit.rz);
  shell.rotation.x = -0.12;
  shell.castShadow = true;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(fit.rx * 0.94, fit.rx * 0.98, 0.006, 20, 1, false, -0.92, 1.84), fabricMat);
  brim.position.set(0, 0.004, fit.rz * 0.72);
  brim.rotation.x = 0.06;
  brim.scale.set(1.0, 1.0, 1.18);
  brim.castShadow = true;

  grp.add(shell, brim);
  return grp;
}

function createShadesMesh(fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomShadesAttachment';
  const widthScale = THREE.MathUtils.clamp((fit.rx - 0.008) / 0.092, 0.96, 1.1);
  grp.scale.set(widthScale, 1, 1);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.24, metalness: 0.65 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x050507,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.005), frameMat);
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.004, 0.005), frameMat);
  topBar.position.set(0, 0.011, 0);

  for (const sx of [-0.032, 0.032]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.023, 0.004), frameMat);
    rim.position.set(sx, 0, 0);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.005), lensMat);
    lens.position.set(sx, 0, 0.001);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.105), frameMat);
    arm.position.set(sx * 1.9, 0.004, -0.05);
    grp.add(rim, lens, arm);
  }
  grp.add(bridge, topBar);
  return grp;
}

/**
 * Applies hair dye, outfit fabric recolor, headwear, and rock sunglasses cleanly
 * across both TPS character rigs and POV arm sleeves without corrupting skin tones
 * or clipping through hairstyles.
 */
export function applyCharacterAppearance(
  root: THREE.Object3D,
  style: CharacterAppearance,
  options: { skipHeadAccessories?: boolean } = {}
): void {
  const hairEntry = HAIR_COLORS.find((c) => c.id === style.hairColor) ?? HAIR_COLORS[0];
  const outfitEntry = OUTFIT_COLORS.find((c) => c.id === style.outfitColor) ?? OUTFIT_COLORS[0];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat) return;

    const tag = `${mat.name} ${mesh.name}`.toLowerCase();

    // Keep ponytail/scalp base on Maya visible under hats/beanies so sides/nape stay covered naturally;
    // hide wide bulky Avaturn hair on Chloe/Devon whenever covered by beanie/cap/spiky
    if (!options.skipHeadAccessories && /hair/i.test(tag) && !/(eyebrow|eyelash|head|body|ponytail)/i.test(tag)) {
      mesh.visible = style.headwear === 'none';
    }

    const isHair = /(hair|ponytail|eyebrow)/i.test(tag);
    const isOutfit = /(outfit_top|look_0|casualsuit|outfit_bottom|top)/i.test(tag);
    const isPants = /outfit_bottom/i.test(tag);
    if (!isHair && !isOutfit) return;

    if (!mat.userData.__origAppearance) {
      mat.userData.__origAppearance = {
        color: mat.color ? mat.color.getHex() : 0xffffff,
        map: mat.map ?? null,
      } satisfies OrigMatState;
    }
    const orig = mat.userData.__origAppearance as OrigMatState;

    if (isHair) {
      if (style.hairColor === 'default') {
        mat.map = orig.map;
        mat.color.setHex(orig.color);
      } else if (orig.map) {
        mat.map = getNormalizedAlbedoTexture(orig.map, hairEntry.hex);
        mat.color.setHex(0xffffff);
      } else {
        mat.color.setHex(hairEntry.hex);
      }
      mat.needsUpdate = true;
    } else if (isOutfit && !isPants) {
      if (style.outfitColor === 'default') {
        mat.map = orig.map;
        mat.color.setHex(orig.color);
      } else if (orig.map) {
        mat.map = getNormalizedAlbedoTexture(orig.map, outfitEntry.hex);
        mat.color.setHex(0xffffff);
      } else {
        mat.color.setHex(outfitEntry.hex);
      }
      mat.needsUpdate = true;
    }
  });

  if (options.skipHeadAccessories) return;

  const headBone = root.getObjectByName('Head');
  if (!headBone) return;

  for (let i = headBone.children.length - 1; i >= 0; i--) {
    const ch = headBone.children[i];
    if (ch.name.startsWith('Custom')) {
      headBone.remove(ch);
    }
  }

  const fit = analyzeHeadFit(root, headBone);

  if (style.headwear !== 'none') {
    let headObj: THREE.Group;
    if (style.headwear === 'swept') {
      headObj = createRockerHairMesh(hairEntry.hex, fit);
    } else if (style.headwear === 'beanie') {
      headObj = createBeanieMesh(outfitEntry.hex, fit);
    } else {
      headObj = createCapMesh(outfitEntry.hex, fit);
    }
    headObj.position.set(0, fit.cuffY, fit.crownCenterZ);
    headBone.add(headObj);
  }

  if (style.eyewear === 'shades') {
    const shades = createShadesMesh(fit);
    shades.position.set(0, fit.eyeY + 0.002, fit.eyeFrontZ + 0.015);
    headBone.add(shades);
  }
}

/**
 * Pre-computes and caches cranial skull fit on a character template during loading.
 */
export function prewarmCharacterHeadFit(root: THREE.Object3D): void {
  const headBone = root.getObjectByName('Head');
  if (headBone) {
    analyzeHeadFit(root, headBone);
  }
}
