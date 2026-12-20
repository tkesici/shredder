import * as THREE from 'three';

export interface PbrMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const cache = new Map<string, PbrMaterialMaps | THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX !== 1 || repeatY !== 1) tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates radial height-derived normal map directly from an intensity grayscale canvas.
 */
function buildNormalFromHeight(heightData: Uint8ClampedArray, w: number, h: number, strength: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  const out = ctx.createImageData(w, h);
  const d = out.data;

  const sample = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return heightData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return finalizeTexture(c, false);
}

/**
 * Cast B20 bronze cymbal textures with fine concentric lathing rings & hammered bell.
 */
export function getCymbalTextures(): PbrMaterialMaps {
  const key = 'cymbal';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 512;
  const cx = S / 2;
  const [colC, colCtx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);

  const grad = colCtx.createRadialGradient(cx, cx, 8, cx, cx, cx);
  grad.addColorStop(0.0, '#c29248');
  grad.addColorStop(0.22, '#ddb368');
  grad.addColorStop(0.35, '#cfa054');
  grad.addColorStop(0.78, '#dfb96e');
  grad.addColorStop(1.0, '#b5843c');
  colCtx.fillStyle = grad;
  colCtx.fillRect(0, 0, S, S);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, S, S);

  // Fine concentric lathe tonal grooves
  for (let rad = 14; rad < cx - 2; rad += 2.2) {
    const groov = 0.5 + 0.5 * Math.sin(rad * 1.45);
    colCtx.strokeStyle = `rgba(${groov > 0.5 ? 255 : 95}, ${groov > 0.5 ? 230 : 65}, ${groov > 0.5 ? 165 : 25}, ${0.08 + groov * 0.08})`;
    colCtx.lineWidth = 1.1;
    colCtx.beginPath();
    colCtx.arc(cx, cx, rad, 0, Math.PI * 2);
    colCtx.stroke();

    const hv = Math.round(96 + groov * 80);
    hCtx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.lineWidth = 1.2;
    hCtx.beginPath();
    hCtx.arc(cx, cx, rad, 0, Math.PI * 2);
    hCtx.stroke();

    const rv = Math.round(52 + (1 - groov) * 44);
    rCtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.lineWidth = 1.2;
    rCtx.beginPath();
    rCtx.arc(cx, cx, rad, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // Subtle hand-hammered radial dimples
  for (let i = 0; i < 160; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rr = 34 + (i / 160) * (cx - 56);
    const hx = cx + Math.cos(ang) * rr;
    const hy = cx + Math.sin(ang) * rr;
    const dg = hCtx.createRadialGradient(hx, hy, 0, hx, hy, 7);
    dg.addColorStop(0, 'rgba(55,55,55,0.45)');
    dg.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = dg;
    hCtx.beginPath();
    hCtx.arc(hx, hy, 7, 0, Math.PI * 2);
    hCtx.fill();
  }

  const hPixels = hCtx.getImageData(0, 0, S, S).data;
  const maps: PbrMaterialMaps = {
    map: finalizeTexture(colC, true),
    normalMap: buildNormalFromHeight(hPixels, S, S, 2.8),
    roughnessMap: finalizeTexture(rC, false),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Coated batter drumhead with realistic mylar grain and subtle center stick-wear spot.
 */
export function getCoatedDrumheadTextures(): PbrMaterialMaps {
  const key = 'coated_head';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);

  ctx.fillStyle = '#ece6db';
  ctx.fillRect(0, 0, S, S);
  const wear = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, 76);
  wear.addColorStop(0, 'rgba(145,136,122,0.28)');
  wear.addColorStop(1, 'rgba(236,230,219,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, S, S);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, S, S);

  // Fine coated sand grain texture
  const img = ctx.getImageData(0, 0, S, S);
  const hImg = hCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
    const hv = Math.round(128 + n * 2.5);
    hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv;
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);

  const maps: PbrMaterialMaps = {
    map: finalizeTexture(c, true),
    normalMap: buildNormalFromHeight(hImg.data, S, S, 1.4),
    roughnessMap: finalizeTexture(rC, false),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Custom matte ebony front kick drumhead featuring Shredder emblem and mic sound hole trim.
 */
export function getKickFrontHeadTexture(): THREE.CanvasTexture {
  const key = 'kick_front_head';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const cx = S / 2;

  const bg = ctx.createRadialGradient(cx, cx, 30, cx, cx, cx);
  bg.addColorStop(0, '#18181b');
  bg.addColorStop(1, '#09090b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = 'rgba(244,244,245,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cx, cx - 22, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e4e4e7';
  ctx.font = '700 44px Inter, Segoe UI, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHREDDER', cx, cx - 44);

  ctx.fillStyle = 'rgba(212,212,216,0.45)';
  ctx.font = '600 16px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('LIVE TOUR SERIES', cx, cx - 10);

  // Off-center resonant port hole + chrome reinforcement ring
  ctx.fillStyle = '#040405';
  ctx.beginPath();
  ctx.arc(cx + 88, cx + 82, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a1a1aa';
  ctx.lineWidth = 5;
  ctx.stroke();

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * Stitched full-grain leather strap texture + normal map.
 */
export function getLeatherStrapTextures(): PbrMaterialMaps {
  const key = 'leather_strap';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const W = 256;
  const H = 512;
  const [c, ctx] = makeCanvas(W, H);
  const [, hCtx] = makeCanvas(W, H);
  const [rC, rCtx] = makeCanvas(W, H);

  ctx.fillStyle = '#68381c';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#3a1e0e';
  ctx.fillRect(0, 0, 18, H);
  ctx.fillRect(W - 18, 0, 18, H);
  hCtx.fillStyle = '#787878';
  hCtx.fillRect(0, 0, W, H);
  rCtx.fillStyle = '#9c9c9c';
  rCtx.fillRect(0, 0, W, H);

  // Subtle leather pebble grain
  const img = ctx.getImageData(0, 0, W, H);
  const hImg = hCtx.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const cell = Math.sin(x * 0.45) * Math.cos(y * 0.45) * 6 + (Math.random() - 0.5) * 10;
      img.data[idx] = Math.max(0, Math.min(255, img.data[idx] + cell));
      img.data[idx + 1] = Math.max(0, Math.min(255, img.data[idx + 1] + cell * 0.8));
      img.data[idx + 2] = Math.max(0, Math.min(255, img.data[idx + 2] + cell * 0.7));
      const hv = Math.round(120 + cell * 3);
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = Math.max(0, Math.min(255, hv));
    }
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);

  // Contrast saddle-stitch seams down both left & right edges
  for (const sx of [22, W - 22]) {
    ctx.strokeStyle = '#c49a6c';
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, H);
    ctx.stroke();

    hCtx.strokeStyle = '#e0e0e0';
    hCtx.lineWidth = 4;
    hCtx.setLineDash([16, 12]);
    hCtx.beginPath();
    hCtx.moveTo(sx, 0);
    hCtx.lineTo(sx, H);
    hCtx.stroke();
  }

  const maps: PbrMaterialMaps = {
    map: finalizeTexture(c, true, 1, 6),
    normalMap: buildNormalFromHeight(hCtx.getImageData(0, 0, W, H).data, W, H, 2.2),
    roughnessMap: finalizeTexture(rC, false, 1, 6),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Woven steel speaker grille texture + normal map for monitors and line arrays.
 */
export function getSpeakerGrilleTextures(): PbrMaterialMaps {
  const key = 'speaker_grille';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);

  ctx.fillStyle = '#0e0f12';
  ctx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#252525';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#a0a0a0';
  rCtx.fillRect(0, 0, S, S);

  const step = 12;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const ox = (Math.floor(y / step) % 2) * (step * 0.5);
      ctx.fillStyle = '#282c34';
      ctx.beginPath();
      ctx.arc((x + ox) % S, y + step * 0.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#07080a';
      ctx.beginPath();
      ctx.arc((x + ox) % S, y + step * 0.5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      hCtx.fillStyle = '#c8c8c8';
      hCtx.beginPath();
      hCtx.arc((x + ox) % S, y + step * 0.5, 4.4, 0, Math.PI * 2);
      hCtx.fill();
      hCtx.fillStyle = '#181818';
      hCtx.beginPath();
      hCtx.arc((x + ox) % S, y + step * 0.5, 2.4, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  const maps: PbrMaterialMaps = {
    map: finalizeTexture(c, true, 5, 3),
    normalMap: buildNormalFromHeight(hCtx.getImageData(0, 0, S, S).data, S, S, 2.5),
    roughnessMap: finalizeTexture(rC, false, 5, 3),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Rich pleated acoustic backstage velvet drape texture + normal map.
 */
export function getStageCurtainTextures(): PbrMaterialMaps {
  const key = 'stage_curtain';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);

  const img = ctx.createImageData(S, S);
  const hImg = hCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    const vShade = 0.85 + 0.15 * Math.sin((y / S) * Math.PI);
    for (let x = 0; x < S; x++) {
      const wave = 0.5 + 0.5 * Math.sin((x / S) * Math.PI * 22);
      const col = Math.round((16 + wave * 18) * vShade);
      const idx = (y * S + x) * 4;
      img.data[idx] = col + 2;
      img.data[idx + 1] = col + 1;
      img.data[idx + 2] = col + 3;
      img.data[idx + 3] = 255;

      const hv = Math.round(60 + wave * 145);
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      const rv = Math.round(215 - wave * 25);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const maps: PbrMaterialMaps = {
    map: finalizeTexture(c, true, 3, 1),
    normalMap: buildNormalFromHeight(hImg.data, S, S, 3.2),
    roughnessMap: finalizeTexture(rC, false, 3, 1),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Generates and caches all procedural PBR stage maps upfront during the loading bar
 * so entering the stage never triggers synchronous canvas pixel generation.
 */
export function prewarmStageTextures(): void {
  getCymbalTextures();
  getCoatedDrumheadTextures();
  getKickFrontHeadTexture();
  getLeatherStrapTextures();
  getSpeakerGrilleTextures();
  getStageCurtainTextures();
}
