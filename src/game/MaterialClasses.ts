import * as THREE from 'three';

/**
 * Keeps the number of shader programs down without changing a pixel.
 *
 * three.js builds a program per combination of texture slots a material fills (and of sidedness,
 * blending, vertex colours, instancing ...), and a lit program is the most expensive thing a first
 * visit pays for. Scanned props, three character families and procedural parts bring dozens of
 * combinations that mean nothing: one has a roughness map, its neighbour does not. Filling an
 * empty slot with a texture that leaves the surface exactly as it was makes such neighbours share
 * one program, at the price of a fetch from a one-pixel texture.
 *
 * Rules that keep it that way: a new lit material should go through one of the functions below,
 * and an instanced batch always carries instance colours.
 */

const WHITE = new THREE.Color(0xffffff);

function onePixelTexture(r: number, g: number, b: number, colorSpace: THREE.ColorSpace): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** White albedo: the material's own colour stays what it is. */
const NEUTRAL_ALBEDO = onePixelTexture(255, 255, 255, THREE.SRGBColorSpace);
/** A normal map that tilts nothing; see {@link fillNormalSlot}. */
const NEUTRAL_NORMAL = onePixelTexture(128, 128, 255, THREE.NoColorSpace);
/** Full occlusion, roughness and metalness channels: the material's own factors stay what they are. */
const NEUTRAL_ORM = onePixelTexture(255, 255, 255, THREE.NoColorSpace);

/** Whether a texture is one of the fillers above rather than a picture of something. */
export function isNeutralTexture(texture: THREE.Texture | null): boolean {
  return texture === NEUTRAL_ALBEDO || texture === NEUTRAL_NORMAL || texture === NEUTRAL_ORM;
}

function fillNormalSlot(material: THREE.MeshStandardMaterial): void {
  if (material.normalMap) return;
  material.normalMap = NEUTRAL_NORMAL;
  // Eight bits cannot hold an exactly upright normal; a scale of zero removes what is left of the tilt
  material.normalScale.set(0, 0);
}

/** Materials whose shader is edited or keyed by hand are their own class already. */
function hasOwnProgram(material: THREE.Material): boolean {
  return (
    material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ||
    material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile
  );
}

function isStandard(material: THREE.Material): material is THREE.MeshStandardMaterial {
  return (material as THREE.MeshStandardMaterial).isMeshStandardMaterial === true;
}

/**
 * People (leads, band, audience): opaque double-sided materials end up either with colour and
 * normal maps or, where they bring a packed roughness / metalness / occlusion map, with that set
 * complete. Blended layers and single-sided cut-outs are few and keep the shape they came in.
 */
export function joinPersonMaterialClass(material: THREE.Material): void {
  if (!isStandard(material) || hasOwnProgram(material)) return;
  if (material.transparent || material.side !== THREE.DoubleSide) return;
  material.map ??= NEUTRAL_ALBEDO;
  fillNormalSlot(material);
  if (material.roughnessMap === null && material.metalnessMap === null && material.aoMap === null) return;
  material.roughnessMap ??= NEUTRAL_ORM;
  material.metalnessMap ??= NEUTRAL_ORM;
  material.aoMap ??= NEUTRAL_ORM;
}

/**
 * Props and stage dressing: an opaque single-sided standard material that has any of the four
 * common maps gets all four; one that only adds vertex colours to its albedo gets the albedo.
 * Plain materials, which cover most of the stage, are left without a single fetch.
 */
export function joinPropMaterialClass(material: THREE.Material): void {
  if (!isStandard(material) || material.type !== 'MeshStandardMaterial' || hasOwnProgram(material)) return;
  if (material.transparent || material.alphaTest > 0 || material.side !== THREE.FrontSide) return;
  if (material.emissiveMap || material.aoMap || material.alphaMap || material.lightMap || material.bumpMap || material.displacementMap) return;
  const hasSurfaceMap = material.normalMap !== null || material.roughnessMap !== null || material.metalnessMap !== null;
  if (!hasSurfaceMap && material.map === null && !material.vertexColors) return;
  material.map ??= NEUTRAL_ALBEDO;
  if (!hasSurfaceMap && material.vertexColors) return;
  fillNormalSlot(material);
  material.roughnessMap ??= NEUTRAL_ORM;
  material.metalnessMap ??= NEUTRAL_ORM;
}

/**
 * Applies {@link joinPropMaterialClass} to every rigid mesh below `root` and gives instanced
 * batches that have no instance colours white ones: a batch without them needs a second program,
 * in the picture and in the shadow pass. Skinned meshes are left alone; people are classed when
 * they are loaded.
 */
export function joinPropMaterialClasses(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    const instanced = mesh as THREE.InstancedMesh;
    if (instanced.isInstancedMesh) {
      // Setting one creates the whole set, white
      if (instanced.instanceColor === null && instanced.count > 0) instanced.setColorAt(0, WHITE);
      return;
    }
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) joinPropMaterialClass(material);
  });
}
