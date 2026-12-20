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

function getEyeMidLocal(headBone: THREE.Object3D): THREE.Vector3 {
  const lEye = headBone.getObjectByName('LeftEye');
  const rEye = headBone.getObjectByName('RightEye');
  if (lEye && rEye) {
    return new THREE.Vector3(
      (lEye.position.x + rEye.position.x) * 0.5,
      (lEye.position.y + rEye.position.y) * 0.5,
      Math.max(lEye.position.z, rEye.position.z)
    );
  }
  return new THREE.Vector3(0, 0.068, 0.088);
}

function createRockerHairMesh(colorHex: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomHairAttachment';

  const hairMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.72,
    metalness: 0.04,
  });

  // Layered contoured rock strands across crown, temples, and swept front lock
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.098, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  crown.scale.set(0.92, 0.85, 1.06);
  crown.position.set(0, 0.028, -0.014);
  crown.castShadow = true;
  grp.add(crown);

  for (let i = -3; i <= 3; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.095, 7), hairMat);
    spike.position.set(i * 0.022, 0.096 - Math.abs(i) * 0.006, 0.036 - Math.abs(i) * 0.007);
    spike.rotation.x = 0.55 - Math.abs(i) * 0.06;
    spike.rotation.z = -i * 0.22;
    grp.add(spike);
  }

  for (let i = -2; i <= 2; i++) {
    const backLock = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 7), hairMat);
    backLock.position.set(i * 0.026, -0.005, -0.092);
    backLock.rotation.x = -2.45;
    backLock.rotation.z = -i * 0.12;
    grp.add(backLock);
  }
  return grp;
}

function createBeanieMesh(accentHex: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomBeanieAttachment';

  const knitMat = new THREE.MeshStandardMaterial({
    color: accentHex === 0x16161a || accentHex === 0x3f2d21 ? 0x1e2024 : accentHex,
    roughness: 0.92,
    metalness: 0.02,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), knitMat);
  dome.scale.set(0.95, 1.05, 1.08);
  dome.position.set(0, 0.034, -0.014);
  dome.castShadow = true;

  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.021, 10, 22), knitMat);
  cuff.rotation.x = Math.PI / 2 - 0.15;
  cuff.scale.set(0.94, 1.08, 1.1);
  cuff.position.set(0, 0.036, -0.01);
  cuff.castShadow = true;

  grp.add(dome, cuff);
  return grp;
}

function createCapMesh(accentHex: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomCapAttachment';

  const fabricMat = new THREE.MeshStandardMaterial({
    color: accentHex === 0x3f2d21 ? 0x18181b : accentHex,
    roughness: 0.86,
    metalness: 0.03,
  });

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.103, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), fabricMat);
  shell.scale.set(0.95, 0.92, 1.08);
  shell.position.set(0, 0.032, -0.014);
  shell.castShadow = true;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.1, 0.01, 16, 1, false, -0.95, 1.9), fabricMat);
  brim.position.set(0, 0.032, 0.054);
  brim.rotation.x = 0.08;
  brim.scale.set(0.98, 1, 1.22);

  grp.add(shell, brim);
  return grp;
}

function createShadesMesh(): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomShadesAttachment';

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.24, metalness: 0.6 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x050507,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.006), frameMat);
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.005, 0.006), frameMat);
  topBar.position.set(0, 0.014, 0);

  for (const sx of [-0.033, 0.033]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.031, 0.005), frameMat);
    rim.position.set(sx, -0.001, 0);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.024, 0.006), lensMat);
    lens.position.set(sx, -0.001, 0.001);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.11), frameMat);
    arm.position.set(sx * 1.9, 0.006, -0.052);
    grp.add(rim, lens, arm);
  }
  grp.add(bridge, topBar);
  return grp;
}

/**
 * Applies hair dye, outfit fabric recolor, headwear, and rock sunglasses cleanly
 * across both TPS character rigs and POV arm sleeves without corrupting skin tones.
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

  // Remove prior custom attachments safely
  for (let i = headBone.children.length - 1; i >= 0; i--) {
    const ch = headBone.children[i];
    if (ch.name.startsWith('Custom')) {
      headBone.remove(ch);
    }
  }

  const eyeMid = getEyeMidLocal(headBone);

  if (style.headwear !== 'none') {
    let headObj: THREE.Group;
    if (style.headwear === 'swept') {
      headObj = createRockerHairMesh(hairEntry.hex);
    } else if (style.headwear === 'beanie') {
      headObj = createBeanieMesh(outfitEntry.hex);
    } else {
      headObj = createCapMesh(outfitEntry.hex);
    }
    // Anchor headwear crown snugly above eyes
    headObj.position.set(0, eyeMid.y + 0.012, eyeMid.z - 0.088);
    headBone.add(headObj);
  }

  if (style.eyewear === 'shades') {
    const shades = createShadesMesh();
    shades.position.set(eyeMid.x, eyeMid.y + 0.002, eyeMid.z + 0.014);
    headBone.add(shades);
  }
}
