import * as THREE from 'three';
import type { ConcertRenderer } from '../engine/ConcertRenderer';
import { GUITAR_CATALOG, type GuitarId, type StageAssets } from '../game/AssetLoader';

/**
 * Renders the pictures of the launch dock's guitar cards (`public/thumbs/<guitar>.webp`).
 *
 * The cards used to be seven live 3D views with a light rig of their own, which cost every visitor
 * five extra guitars and ten shader programs before the first screen. They are pictures now, taken
 * here by the game's own renderer so that they match what the stage shows. To renew them after a
 * guitar's look has changed: run the dev server, open `/?thumbs`, wait for the panel and save each
 * picture over the file of the same name. This module is only ever imported by dev builds.
 */

/** The cards are 108 x 52 CSS pixels; three times that keeps them sharp on any phone. */
const THUMB_WIDTH_PX = 324;
const THUMB_HEIGHT_PX = 156;
/** Tone-curve exposure of the thumbnails: that of a stage venue, on a plain rig. */
const THUMB_EXPOSURE = 0.92;
/** How far the guitar is turned away from face-on (radians): enough to show the body's depth. */
const THUMB_YAW = 0.45;
const THUMB_PITCH = -0.38;
const THUMB_ROLL = 0.22;
/** Vertical field of view of the studio camera (degrees): long enough a lens to keep the neck from looming. */
const THUMB_FOV_DEG = 29;
/** Share of the frame the guitar's bounds may fill; the rest is margin. */
const THUMB_FILL = 0.94;
const WEBP_QUALITY = 0.92;

function buildStudio(engine: ConcertRenderer, assets: StageAssets): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; pivot: THREE.Group } {
  const scene = new THREE.Scene();
  scene.environment = engine.getEnvironmentMap(assets.envTexture);
  scene.environmentIntensity = 0.85;

  const ambient = new THREE.HemisphereLight(0xfff6eb, 0x383d4d, 1.75);
  const keyFront = new THREE.DirectionalLight(0xfff4e2, 2.5);
  keyFront.position.set(1.2, 2.0, 2.8);
  const keyBack = new THREE.DirectionalLight(0xffe0c4, 2.2);
  keyBack.position.set(-1.4, 1.6, -2.6);
  const rim = new THREE.DirectionalLight(0x9ec5ff, 1.65);
  rim.position.set(-2.4, 1.2, 1.4);
  const fill = new THREE.DirectionalLight(0xffbe7b, 1.05);
  fill.position.set(0.6, -1.6, 1.4);
  scene.add(ambient, keyFront, keyBack, rim, fill);

  const camera = new THREE.PerspectiveCamera(THUMB_FOV_DEG, THUMB_WIDTH_PX / THUMB_HEIGHT_PX, 0.05, 10);

  const pivot = new THREE.Group();
  pivot.rotation.order = 'YXZ';
  pivot.rotation.set(THUMB_PITCH, THUMB_YAW, THUMB_ROLL);
  scene.add(pivot);
  return { scene, camera, pivot };
}

/**
 * Centres the posed guitar on the camera's axis and backs the camera off until every vertex is
 * inside the frame, so that each card shows a whole instrument as large as it can be.
 */
function frame(camera: THREE.PerspectiveCamera, pivot: THREE.Group): void {
  pivot.position.set(0, 0, 0);
  pivot.updateMatrixWorld(true);
  pivot.position.sub(new THREE.Box3().setFromObject(pivot, true).getCenter(new THREE.Vector3()));
  pivot.updateMatrixWorld(true);

  const tanVertical = Math.tan(THREE.MathUtils.degToRad(THUMB_FOV_DEG / 2)) * THUMB_FILL;
  const tanHorizontal = tanVertical * camera.aspect;
  const vertex = new THREE.Vector3();
  let distance = 0;
  pivot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      // A vertex nearer the camera is enlarged by perspective and needs the camera further back
      distance = Math.max(distance, vertex.z + Math.max(Math.abs(vertex.x) / tanHorizontal, Math.abs(vertex.y) / tanVertical));
    }
  });
  camera.position.set(0, 0, distance);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
}

/**
 * One picture with transparency. The renderer lays a small scene over whatever the canvas holds,
 * so the guitar is drawn over black and over white: where the two differ the backdrop shows
 * through, and by how much is the transparency.
 */
function capture(engine: ConcertRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): HTMLCanvasElement {
  const renderer = engine.renderer;
  const source = renderer.domElement;
  const ratio = renderer.getPixelRatio();
  const rect = new THREE.Vector4(0, 0, THUMB_WIDTH_PX / ratio, THUMB_HEIGHT_PX / ratio);
  const picture = document.createElement('canvas');
  picture.width = THUMB_WIDTH_PX;
  picture.height = THUMB_HEIGHT_PX;
  const context = picture.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas unavailable');

  const over = (backdrop: number): Uint8ClampedArray => {
    renderer.setRenderTarget(null);
    renderer.setClearColor(backdrop, 1);
    renderer.clear();
    engine.renderInset(scene, camera, rect, THUMB_EXPOSURE);
    // Read in the same task: the drawing buffer is only guaranteed to hold the picture until the next composite
    context.clearRect(0, 0, THUMB_WIDTH_PX, THUMB_HEIGHT_PX);
    context.drawImage(source, 0, source.height - THUMB_HEIGHT_PX, THUMB_WIDTH_PX, THUMB_HEIGHT_PX, 0, 0, THUMB_WIDTH_PX, THUMB_HEIGHT_PX);
    return context.getImageData(0, 0, THUMB_WIDTH_PX, THUMB_HEIGHT_PX).data;
  };
  const onBlack = over(0x000000);
  const onWhite = over(0xffffff);

  const result = context.createImageData(THUMB_WIDTH_PX, THUMB_HEIGHT_PX);
  for (let i = 0; i < onBlack.length; i += 4) {
    const shownThrough = (onWhite[i] - onBlack[i] + onWhite[i + 1] - onBlack[i + 1] + onWhite[i + 2] - onBlack[i + 2]) / 3;
    const alpha = Math.max(0, Math.min(255, 255 - shownThrough));
    for (let channel = 0; channel < 3; channel++) {
      result.data[i + channel] = alpha > 0 ? Math.min(255, Math.round((onBlack[i + channel] * 255) / alpha)) : 0;
    }
    result.data[i + 3] = Math.round(alpha);
  }
  context.putImageData(result, 0, 0);
  return picture;
}

/** Renders every guitar's card picture and lists them in a panel, each with a link that saves it. */
export async function showGuitarThumbs(engine: ConcertRenderer, assets: StageAssets): Promise<void> {
  const { scene, camera, pivot } = buildStudio(engine, assets);
  const pictures: Partial<Record<GuitarId, string>> = {};

  const panel = document.createElement('div');
  panel.id = 'guitarThumbStudio';
  panel.style.cssText =
    'position:fixed;right:12px;top:76px;z-index:70;display:flex;flex-direction:column;gap:6px;padding:10px;' +
    'border-radius:8px;background:#3f3f46;color:#e4e4e7;font:11px/1.4 ui-monospace,monospace;pointer-events:auto';
  document.body.appendChild(panel);

  for (const item of GUITAR_CATALOG) {
    const guitar = await assets.getGuitar(item.id);
    const model = guitar.root.clone();
    model.traverse((obj) => {
      obj.castShadow = false;
      obj.receiveShadow = false;
    });
    pivot.clear();
    pivot.add(model);
    frame(camera, pivot);
    await engine.createPrograms([scene], camera, scene);
    await engine.uploadTextures([scene]);
    await engine.whenProgramsLinked();

    const address = capture(engine, scene, camera).toDataURL('image/webp', WEBP_QUALITY);
    pictures[item.id] = address;
    const link = document.createElement('a');
    link.href = address;
    link.download = `${item.id}.webp`;
    link.style.cssText = 'display:flex;align-items:center;gap:8px;color:inherit';
    const image = document.createElement('img');
    image.src = address;
    image.width = THUMB_WIDTH_PX / 3;
    image.height = THUMB_HEIGHT_PX / 3;
    link.append(image, `save ${item.id}.webp`);
    panel.appendChild(link);
  }
  (window as unknown as Record<string, unknown>).__guitarThumbs = pictures;
}
