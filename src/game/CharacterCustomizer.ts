import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isNeutralTexture } from './MaterialClasses';
import { getStageCurtainTextures } from './StageTextures';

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
  tintable: boolean;
}

const tintedTextureCache = new Map<string, THREE.CanvasTexture>();

function getNormalizedAlbedoTexture(sourceMap: THREE.Texture, tintHex: number): THREE.CanvasTexture | THREE.Texture {
  const img = sourceMap.image as { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height) return sourceMap;

  const key = `${sourceMap.uuid}_${tintHex.toString(16)}`;
  const cached = tintedTextureCache.get(key);
  if (cached) return cached;

  const size = Math.min(512, img.width);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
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
    const avgLum = Math.max(0.04, lumSum / Math.max(1, pixelCount / 4));

    // Dye = tint x the source's shading relative to its own average, so folds, seams and strand
    // highlights survive at full contrast whether the original fabric was black or white.
    const tint = new THREE.Color(tintHex).convertLinearToSRGB();
    for (let i = 0; i < data.length; i += 4) {
      const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      const shade = THREE.MathUtils.clamp(0.3 + 0.7 * (lum / avgLum), 0.25, 1.9);
      data[i] = Math.min(255, tint.r * 255 * shade);
      data[i + 1] = Math.min(255, tint.g * 255 * shade);
      data[i + 2] = Math.min(255, tint.b * 255 * shade);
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

let knitNormalMap: THREE.Texture | null = null;

/** Vertical-rib normal map for knitwear: the drape pleat map re-tiled finely (shares its GPU image). */
function getKnitNormalMap(): THREE.Texture {
  if (!knitNormalMap) {
    knitNormalMap = getStageCurtainTextures().normalMap.clone();
    knitNormalMap.repeat.set(9, 1);
    knitNormalMap.needsUpdate = true;
  }
  return knitNormalMap;
}

/** Half-ellipsoid skull cap fitted to the measured cranium; `wrap` > 0.5 extends it below its equator. */
function createCrownGeometry(fit: HeadFit, wrap: number, inflate = 1): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * wrap).scale(
    fit.rx * inflate,
    fit.domeH * inflate,
    fit.rz * inflate
  );
}

function mergeAndDispose(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/**
 * Spiky rocker hair: a fitted scalp shell bristling with outward spikes that sweep up and back.
 */
function createRockerHairMesh(colorHex: number, fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomHairAttachment';

  const SPIKE_COUNT = 96;
  const GOLDEN_ANGLE = 2.39996;
  const parts: THREE.BufferGeometry[] = [createCrownGeometry(fit, 0.58, 1.02)];
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const base = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const unitScale = new THREE.Vector3(1, 1, 1);

  for (let k = 0; k < SPIKE_COUNT; k++) {
    const polar = Math.acos(1 - ((k + 0.5) / SPIKE_COUNT) * 0.92);
    const azimuth = k * GOLDEN_ANGLE;
    const sx = Math.sin(polar) * Math.cos(azimuth);
    const sy = Math.cos(polar);
    const sz = Math.sin(polar) * Math.sin(azimuth);
    base.set(sx * fit.rx, sy * fit.domeH, sz * fit.rz);
    // Ellipsoid normal, biased up and toward the back of the head for a windswept look
    dir.set(sx / fit.rx, sy / fit.domeH + 5.0, sz / fit.rz - 3.0).normalize();
    const length = 0.03 + 0.035 * Math.abs(Math.sin(k * 12.9898));
    const spike = new THREE.ConeGeometry(0.013, length, 5, 1, true);
    quat.setFromUnitVectors(up, dir);
    matrix.compose(base.addScaledVector(dir, length * 0.5 - 0.008), quat, unitScale);
    parts.push(spike.applyMatrix4(matrix));
  }

  const hair = new THREE.Mesh(
    mergeAndDispose(parts),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide })
  );
  // Tilt so the shell follows the hairline: high on the forehead, low on the nape
  hair.rotation.x = -0.3;
  hair.castShadow = true;
  grp.add(hair);
  return grp;
}

function createBeanieMesh(accentHex: number, fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomBeanieAttachment';

  const knitMat = new THREE.MeshStandardMaterial({
    color: accentHex === 0x16161a || accentHex === 0x3f2d21 ? 0x1d1f24 : accentHex,
    roughness: 0.95,
    metalness: 0.0,
    normalMap: getKnitNormalMap(),
    normalScale: new THREE.Vector2(0.9, 0.9),
    side: THREE.DoubleSide,
  });

  // Folded cuff: a slightly wider band hugging the lower edge of the dome
  const CUFF_HEIGHT = 0.042;
  const cuff = new THREE.CylinderGeometry(1, 1, CUFF_HEIGHT, 28, 1, true)
    .scale(fit.rx * 1.035, 1, fit.rz * 1.035)
    .translate(0, CUFF_HEIGHT * 0.5 - 0.012, 0);
  const cuffLip = new THREE.TorusGeometry(1, 0.006, 6, 28)
    .rotateX(Math.PI / 2)
    .scale(fit.rx * 1.03, 1, fit.rz * 1.03)
    .translate(0, CUFF_HEIGHT - 0.012, 0);

  const beanie = new THREE.Mesh(mergeAndDispose([createCrownGeometry(fit, 0.56), cuff, cuffLip]), knitMat);
  beanie.rotation.x = -0.16;
  beanie.castShadow = true;
  grp.add(beanie);
  return grp;
}

function createCapMesh(accentHex: number, fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomCapAttachment';

  const fabricMat = new THREE.MeshStandardMaterial({
    color: accentHex === 0x3f2d21 ? 0x18181b : accentHex,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const BRIM_REACH = 0.078;
  // Visor: a flat sector sharing the crown's centre, so it always meets the front rim; the part
  // inside the skull is hidden by the head itself.
  const brim = new THREE.CylinderGeometry(1, 1, 0.007, 24, 1, false, -0.95, 1.9)
    .scale(fit.rx * 0.97, 1, fit.rz + BRIM_REACH)
    // Dip the visor about the front rim (not the crown centre) so it stays attached to the crown
    .translate(0, 0, -fit.rz)
    .rotateX(0.12)
    .translate(0, 0.004, fit.rz);
  const button = new THREE.SphereGeometry(0.009, 8, 6).translate(0, fit.domeH, 0);
  const sweatband = new THREE.CylinderGeometry(1, 1, 0.018, 28, 1, true)
    .scale(fit.rx * 1.012, 1, fit.rz * 1.012)
    .translate(0, 0.006, 0);

  const cap = new THREE.Mesh(mergeAndDispose([createCrownGeometry(fit, 0.52), brim, button, sweatband]), fabricMat);
  cap.rotation.x = -0.05;
  cap.castShadow = true;
  grp.add(cap);
  return grp;
}

function createShadesMesh(fit: HeadFit): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'CustomShadesAttachment';

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 0.3, metalness: 0.6 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x050507,
    roughness: 0.06,
    metalness: 0.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const LENS_RADIUS = 0.0225;
  const LENS_X = 0.0315;
  const WRAP = 0.16;
  const frameParts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.018, 0.0045, 0.004).translate(0, 0.005, 0.001)];
  const lensParts: THREE.BufferGeometry[] = [];
  const hinge = new THREE.Vector3();
  const ear = new THREE.Vector3();
  const lookMatrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);

  for (const side of [-1, 1]) {
    // Slightly wide, flattened lenses that wrap around the face
    lensParts.push(
      new THREE.CylinderGeometry(LENS_RADIUS, LENS_RADIUS, 0.002, 22)
        .rotateX(Math.PI / 2)
        .scale(1.14, 0.84, 1)
        .rotateY(side * WRAP)
        .translate(side * LENS_X, 0, -0.003)
    );
    frameParts.push(
      new THREE.TorusGeometry(LENS_RADIUS, 0.0024, 6, 24)
        .scale(1.14, 0.84, 1)
        .rotateY(side * WRAP)
        .translate(side * LENS_X, 0, -0.003)
    );
    // Temple arm from the hinge straight back to just above the ear
    hinge.set(side * (LENS_X + LENS_RADIUS * 1.14), 0.004, -0.007);
    ear.set(side * Math.max(fit.rx - 0.006, hinge.x * side + 0.004), 0.006, -0.105);
    const armLength = hinge.distanceTo(ear);
    lookMatrix.lookAt(ear, hinge, up).setPosition(hinge.clone().lerp(ear, 0.5));
    frameParts.push(new THREE.BoxGeometry(0.003, 0.0045, armLength).applyMatrix4(lookMatrix));
  }

  grp.add(new THREE.Mesh(mergeAndDispose(frameParts), frameMat), new THREE.Mesh(mergeAndDispose(lensParts), lensMat));
  return grp;
}

/** Detaches previously generated head accessories and frees their GPU resources. */
export function removeHeadAccessories(headBone: THREE.Object3D): void {
  for (let i = headBone.children.length - 1; i >= 0; i--) {
    const child = headBone.children[i];
    if (!child.name.startsWith('Custom')) continue;
    headBone.remove(child);
    child.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }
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

    // Bulky Avaturn hair cards would pierce any headwear, so they are tucked away. The MakeHuman
    // ponytail mesh also carries the whole scalp, so it must stay or the head goes bald under the rim.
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
        // A filler in the albedo slot (see MaterialClasses) is no picture to recolour: such a material is tinted
        tintable: mat.map !== null && !isNeutralTexture(mat.map),
      } satisfies OrigMatState;
    }
    const orig = mat.userData.__origAppearance as OrigMatState;

    if (isHair) {
      if (style.hairColor === 'default') {
        mat.map = orig.map;
        mat.color.setHex(orig.color);
      } else if (orig.map && orig.tintable) {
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
      } else if (orig.map && orig.tintable) {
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

  removeHeadAccessories(headBone);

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
