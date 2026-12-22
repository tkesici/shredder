import * as THREE from 'three';

/** Side of the square face patch in metres, and how far its lower edge sits below the head joint. */
const PATCH_SIZE = 0.22;
const PATCH_BELOW_HEAD = 0.04;
const TEXTURE_SIZE = 512;
const PX = TEXTURE_SIZE / PATCH_SIZE;

/** Landmarks in metres relative to the head joint, measured on the Avaturn head that ships untextured. */
const EYE = { x: 0.0325, y: 0.0805, halfWidth: 0.0145, halfHeight: 0.0052 };
const BROW_Y = 0.0965;
const MOUTH = { y: 0.0085, halfWidth: 0.024 };

const toX = (x: number): number => TEXTURE_SIZE / 2 + x * PX;
const toY = (y: number): number => TEXTURE_SIZE - (y + PATCH_BELOW_HEAD) * PX;

function softSpot(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rgb: string, alpha: number): void {
  ctx.save();
  ctx.translate(toX(x), toY(y));
  ctx.scale(rx * PX, ry * PX);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function drawEye(ctx: CanvasRenderingContext2D, side: number): void {
  const { halfWidth, halfHeight } = EYE;
  const cx = EYE.x * side;
  const almond = (): void => {
    ctx.beginPath();
    ctx.moveTo(toX(cx - halfWidth), toY(EYE.y));
    ctx.quadraticCurveTo(toX(cx), toY(EYE.y + halfHeight * 2), toX(cx + halfWidth), toY(EYE.y));
    ctx.quadraticCurveTo(toX(cx), toY(EYE.y - halfHeight * 1.7), toX(cx - halfWidth), toY(EYE.y));
    ctx.closePath();
  };

  softSpot(ctx, cx, EYE.y + 0.003, 0.022, 0.013, '70,38,28', 0.42);
  ctx.save();
  almond();
  ctx.fillStyle = '#e6ddd6';
  ctx.fill();
  ctx.clip();
  const disc = (radius: number, color: string): void => {
    ctx.beginPath();
    ctx.arc(toX(cx), toY(EYE.y + 0.0006), radius * PX, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  disc(0.0062, '#2b1a10');
  disc(0.0054, '#6b4526');
  disc(0.0026, '#080605');
  ctx.beginPath();
  ctx.arc(toX(cx + 0.0018), toY(EYE.y + 0.0026), 0.0011 * PX, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // Shadow the upper lid casts on the eyeball
  softSpot(ctx, cx, EYE.y + halfHeight, halfWidth, halfHeight * 0.9, '30,16,12', 0.55);
  ctx.restore();

  ctx.strokeStyle = '#21130e';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.0017 * PX;
  ctx.beginPath();
  ctx.moveTo(toX(cx - halfWidth), toY(EYE.y));
  ctx.quadraticCurveTo(toX(cx), toY(EYE.y + halfHeight * 2), toX(cx + halfWidth), toY(EYE.y));
  ctx.stroke();

  // Brow: short strokes fanned toward the temple
  ctx.lineWidth = 0.0011 * PX;
  ctx.strokeStyle = 'rgba(38,24,17,0.85)';
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = side * (0.0145 + t * 0.036);
    const y = BROW_Y + Math.sin(t * Math.PI * 0.72) * 0.0055 - t * 0.0025;
    const height = 0.0062 * (1 - t * 0.6);
    ctx.beginPath();
    ctx.moveTo(toX(x), toY(y - height / 2));
    ctx.lineTo(toX(x + side * (0.002 + t * 0.003)), toY(y + height / 2));
    ctx.stroke();
  }
}

function drawFace(skinTone: THREE.Color): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = `#${skinTone.getHexString()}`;
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

  // Everything fades out before the patch border: outside it the edge texels repeat over the whole body.
  for (const side of [-1, 1]) {
    softSpot(ctx, side * 0.042, 0.045, 0.026, 0.022, '176,84,66', 0.22);
    softSpot(ctx, side * 0.036, 0.004, 0.034, 0.03, '62,46,40', 0.26);
    drawEye(ctx, side);
  }
  softSpot(ctx, 0, -0.012, 0.036, 0.022, '62,46,40', 0.3);
  softSpot(ctx, 0, 0.024, 0.026, 0.008, '62,46,40', 0.26);

  const { y, halfWidth } = MOUTH;
  ctx.fillStyle = 'rgba(150,72,64,0.75)';
  ctx.beginPath();
  ctx.moveTo(toX(-halfWidth), toY(y));
  ctx.quadraticCurveTo(toX(-halfWidth * 0.35), toY(y + 0.0085), toX(0), toY(y + 0.0045));
  ctx.quadraticCurveTo(toX(halfWidth * 0.35), toY(y + 0.0085), toX(halfWidth), toY(y));
  ctx.quadraticCurveTo(toX(0), toY(y - 0.0165), toX(-halfWidth), toY(y));
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,24,22,0.85)';
  ctx.lineWidth = 0.0012 * PX;
  ctx.beginPath();
  ctx.moveTo(toX(-halfWidth), toY(y));
  ctx.quadraticCurveTo(toX(0), toY(y - 0.0015), toX(halfWidth), toY(y));
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Paints a face on a head mesh that ships without UVs or textures, by projecting a patch from the
 * front. The mesh must be in its bind pose, facing +Z.
 */
export function applyProceduralFace(mesh: THREE.SkinnedMesh, headBone: THREE.Object3D, skinTone: number): void {
  mesh.updateWorldMatrix(true, false);
  const head = headBone.getWorldPosition(new THREE.Vector3());
  const geometry = mesh.geometry.clone();
  const count = geometry.attributes.position.count;
  const uv = new Float32Array(count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(head);
    // The back of the head would mirror the face: send it below the patch, onto plain skin.
    uv[i * 2] = v.x / PATCH_SIZE + 0.5;
    uv[i * 2 + 1] = v.z > 0 ? (v.y + PATCH_BELOW_HEAD) / PATCH_SIZE : -1;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  mesh.geometry = geometry;

  const material = mesh.material as THREE.MeshStandardMaterial;
  material.map = drawFace(new THREE.Color(skinTone));
  material.color.setHex(0xffffff);
}
