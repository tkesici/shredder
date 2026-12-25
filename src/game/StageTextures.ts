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
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  return [c, ctx];
}

/** Deterministic PRNG so procedural surfaces look identical on every load. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

function makeTileable(tex: THREE.CanvasTexture): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates radial height-derived normal map directly from an intensity grayscale canvas.
 */
function buildNormalFromHeight(
  heightData: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number,
  tileable = false,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  const out = ctx.createImageData(w, h);
  const d = out.data;
  const k = strength / 255;

  for (let y = 0; y < h; y++) {
    // Tileable maps sample across the seam; clamped maps repeat the edge texel
    const yUp = y > 0 ? y - 1 : tileable ? h - 1 : 0;
    const yDn = y < h - 1 ? y + 1 : tileable ? 0 : h - 1;
    for (let x = 0; x < w; x++) {
      const xL = x > 0 ? x - 1 : tileable ? w - 1 : 0;
      const xR = x < w - 1 ? x + 1 : tileable ? 0 : w - 1;
      const nx = (heightData[(y * w + xL) * 4] - heightData[(y * w + xR) * 4]) * k;
      const ny = (heightData[(yUp * w + x) * 4] - heightData[(yDn * w + x) * 4]) * k;
      const invLen = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      const idx = (y * w + x) * 4;
      d[idx] = nx * invLen + 127.5;
      d[idx + 1] = ny * invLen + 127.5;
      d[idx + 2] = invLen + 127.5;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return finalizeTexture(c, false, repeatX, repeatY);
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
 * Stitched saddle-leather strap. U runs across the strap and V along it; the texture tiles along V
 * (one tile covers a length of two strap widths), so the stitch pitch divides the tile height.
 */
export function getLeatherStrapTextures(): PbrMaterialMaps {
  const key = 'leather_strap';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const W = 256;
  const H = 512;
  const EDGE = 26;
  const STITCH_X = 21;
  const STITCH_PITCH = 32;
  const STITCH_LENGTH = 19;
  const random = seededRandom(0x57a9);
  const [colorCanvas, colorCtx] = makeCanvas(W, H);
  const [, heightCtx] = makeCanvas(W, H);
  const [roughCanvas, roughCtx] = makeCanvas(W, H);

  const color = colorCtx.createImageData(W, H);
  const height = heightCtx.createImageData(W, H);
  const rough = roughCtx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const fromEdge = Math.min(x, W - 1 - x);
      // Burnished, slightly rounded edges and a faint centre wear band.
      const edge = Math.max(0, 1 - fromEdge / EDGE);
      const wear = Math.exp(-(((x - W / 2) / (W * 0.28)) ** 2));
      const grain = random() - 0.5;
      const shade = 1 - 0.42 * edge * edge + 0.07 * wear + 0.1 * grain;
      color.data[i] = 104 * shade;
      color.data[i + 1] = 58 * shade;
      color.data[i + 2] = 30 * shade;
      color.data[i + 3] = 255;
      const h = 150 - 70 * edge * edge * edge + 26 * grain;
      height.data[i] = height.data[i + 1] = height.data[i + 2] = h;
      height.data[i + 3] = 255;
      const r = 178 - 50 * edge - 22 * wear + 30 * grain;
      rough.data[i] = rough.data[i + 1] = rough.data[i + 2] = r;
      rough.data[i + 3] = 255;
    }
  }
  colorCtx.putImageData(color, 0, 0);
  heightCtx.putImageData(height, 0, 0);
  roughCtx.putImageData(rough, 0, 0);

  // Pores and short creases; wrapped vertically so the tile seam stays invisible.
  for (let n = 0; n < 900; n++) {
    const x = random() * W;
    const y = random() * H;
    const size = 0.6 + random() * 1.3;
    for (const wrap of [0, -H, H]) {
      colorCtx.fillStyle = 'rgba(30, 14, 6, 0.28)';
      colorCtx.fillRect(x, y + wrap, size, size);
      heightCtx.fillStyle = 'rgba(70, 70, 70, 0.5)';
      heightCtx.fillRect(x, y + wrap, size, size);
    }
  }
  for (let n = 0; n < 70; n++) {
    const x = EDGE + random() * (W - 2 * EDGE);
    const y = random() * H;
    const dx = (random() - 0.5) * 46;
    const dy = (random() - 0.5) * 12;
    for (const wrap of [0, -H, H]) {
      for (const ctx of [colorCtx, heightCtx]) {
        ctx.strokeStyle = ctx === colorCtx ? 'rgba(40, 18, 8, 0.2)' : 'rgba(96, 96, 96, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y + wrap);
        ctx.quadraticCurveTo(x + dx * 0.5, y + wrap + dy * 2, x + dx, y + wrap + dy);
        ctx.stroke();
      }
    }
  }

  // Saddle stitching in a pressed groove along both edges.
  for (const x of [STITCH_X, W - STITCH_X]) {
    colorCtx.fillStyle = 'rgba(28, 12, 5, 0.45)';
    colorCtx.fillRect(x - 3.5, 0, 7, H);
    heightCtx.fillStyle = 'rgba(84, 84, 84, 0.85)';
    heightCtx.fillRect(x - 3.5, 0, 7, H);
    for (let y = (STITCH_PITCH - STITCH_LENGTH) / 2; y < H; y += STITCH_PITCH) {
      colorCtx.fillStyle = '#d2b483';
      colorCtx.fillRect(x - 2, y, 4, STITCH_LENGTH);
      colorCtx.fillStyle = 'rgba(90, 60, 30, 0.5)';
      colorCtx.fillRect(x + 0.8, y, 1.2, STITCH_LENGTH);
      heightCtx.fillStyle = '#e4e4e4';
      heightCtx.fillRect(x - 2, y + 1, 4, STITCH_LENGTH - 2);
      roughCtx.fillStyle = '#d8d8d8';
      roughCtx.fillRect(x - 2, y, 4, STITCH_LENGTH);
    }
  }

  const tileAlong = (texture: THREE.CanvasTexture): THREE.CanvasTexture => {
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  };
  const maps: PbrMaterialMaps = {
    map: tileAlong(finalizeTexture(colorCanvas, true)),
    normalMap: tileAlong(buildNormalFromHeight(heightCtx.getImageData(0, 0, W, H).data, W, H, 1.6, true)),
    roughnessMap: tileAlong(finalizeTexture(roughCanvas, false)),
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
    normalMap: buildNormalFromHeight(hCtx.getImageData(0, 0, S, S).data, S, S, 2.5, true, 5, 3),
    roughnessMap: finalizeTexture(rC, false, 5, 3),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Pleated backstage velvet drape. The folds only vary horizontally, so the maps are
 * a thin tileable strip (cheap to generate) stretched over the full drape height.
 */
export function getStageCurtainTextures(): PbrMaterialMaps {
  const key = 'stage_curtain';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const W = 256;
  const H = 8;
  const PLEATS = 8;
  const REPEAT_X = 6;
  const [c, ctx] = makeCanvas(W, H);
  const [rC, rCtx] = makeCanvas(W, H);

  const img = ctx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const height = new Uint8ClampedArray(W * H * 4);
  const rand = seededRandom(77);
  const pleatJitter = Array.from({ length: PLEATS }, () => 0.75 + rand() * 0.5);

  for (let x = 0; x < W; x++) {
    const t = (x / W) * PLEATS;
    const fold = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    // Sharpened crest + soft valley reads as heavy fabric rather than a sine wave
    const wave = Math.pow(fold, 1.6) * pleatJitter[Math.floor(t) % PLEATS];
    const col = 70 + wave * 150;
    const hv = Math.min(255, 40 + wave * 190);
    const rv = 235 - wave * 40;
    for (let y = 0; y < H; y++) {
      const idx = (y * W + x) * 4;
      img.data[idx] = col;
      img.data[idx + 1] = col;
      img.data[idx + 2] = col;
      img.data[idx + 3] = 255;
      height[idx] = hv;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const maps: PbrMaterialMaps = {
    map: finalizeTexture(c, true, REPEAT_X, 1),
    normalMap: buildNormalFromHeight(height, W, H, 3.0, true, REPEAT_X, 1),
    roughnessMap: finalizeTexture(rC, false, REPEAT_X, 1),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Tileable running-bond brick wall (albedo is neutral so the material colour tints it).
 * One tile covers 8 x 16 courses; map it at roughly 1.9 m x 1.2 m per repeat.
 */
export function getBrickWallTextures(): PbrMaterialMaps {
  const key = 'brick_wall';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 256;
  const COLS = 8;
  const ROWS = 16;
  const bw = S / COLS;
  const bh = S / ROWS;
  const MORTAR = 2;
  const [c, ctx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);
  const rand = seededRandom(4242);

  ctx.fillStyle = '#4a4541';
  ctx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#303030';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#f0f0f0';
  rCtx.fillRect(0, 0, S, S);

  for (let row = 0; row < ROWS; row++) {
    const offset = row % 2 === 0 ? 0 : bw / 2;
    const y = row * bh + MORTAR / 2;
    for (let col = 0; col < COLS; col++) {
      const shade = 150 + Math.floor(rand() * 80);
      const warm = Math.floor(rand() * 26);
      const hv = 170 + Math.floor(rand() * 60);
      const rv = 185 + Math.floor(rand() * 50);
      // Offset courses overhang the right edge; draw them again one tile to the left so the map wraps
      for (const x of [col * bw + offset + MORTAR / 2, col * bw + offset + MORTAR / 2 - S]) {
        ctx.fillStyle = `rgb(${shade + warm},${shade},${shade - warm})`;
        ctx.fillRect(x, y, bw - MORTAR, bh - MORTAR);
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x, y, bw - MORTAR, bh - MORTAR);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, bw - MORTAR, bh - MORTAR);
      }
    }
  }

  // Fired-clay pitting so the wall never reads as flat colour up close
  const img = ctx.getImageData(0, 0, S, S);
  const hImg = hCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 26;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
    hImg.data[i] += n * 1.6;
  }
  ctx.putImageData(img, 0, 0);

  // Repeat stays 1:1 -- the arena maps these with world-scaled UVs
  const maps: PbrMaterialMaps = {
    map: makeTileable(finalizeTexture(c, true)),
    normalMap: makeTileable(buildNormalFromHeight(hImg.data, S, S, 2.4, true)),
    roughnessMap: makeTileable(finalizeTexture(rC, false)),
  };
  cache.set(key, maps);
  return maps;
}

/**
 * Dusk-to-night sky gradient with a warm horizon glow for the open-air festival dome
 * (stars are real points in the arena so they stay pin-sharp).
 */
export function getNightSkyTexture(): THREE.CanvasTexture {
  const key = 'night_sky';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  // Purely vertical gradient: a few columns are enough
  const W = 4;
  const H = 256;
  const [c, ctx] = makeCanvas(W, H);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#03050c');
  grad.addColorStop(0.3, '#0a1226');
  grad.addColorStop(0.44, '#1b2447');
  grad.addColorStop(0.5, '#4a3257');
  grad.addColorStop(0.535, '#8a4a44');
  grad.addColorStop(0.56, '#161624');
  grad.addColorStop(1.0, '#07080d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * Tour backdrop banner: distressed band logotype on black scrim (used as colour + emissive map).
 */
export function getTourBannerTexture(): THREE.CanvasTexture {
  const key = 'tour_banner';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const W = 512;
  const H = 256;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4f4f5';
  ctx.font = '900 italic 92px Impact, "Arial Black", Arial, sans-serif';
  ctx.save();
  ctx.translate(W / 2, H / 2 - 14);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.fillText('SHREDDER', 0, 0, W - 56);
  ctx.restore();

  // Lightning-slash underline + tour strapline
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.moveTo(52, 178);
  ctx.lineTo(470, 164);
  ctx.lineTo(462, 176);
  ctx.lineTo(60, 190);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '700 20px Arial, sans-serif';
  ctx.fillText('L I V E   W O R L D   T O U R', W / 2, 218);

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * Soft radial falloff sprite (white core -> transparent black) for additive light pools and lens flares.
 */
export function getSoftGlowTexture(): THREE.CanvasTexture {
  const key = 'soft_glow';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, 'rgb(255,255,255)');
  g.addColorStop(0.35, 'rgb(150,150,150)');
  g.addColorStop(0.7, 'rgb(40,40,40)');
  g.addColorStop(1.0, 'rgb(0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * Sum of tileable value-noise octaves into `out` (row-major, `width` x `height`). Each octave is a
 * lattice of `cellsX` x `cellsY` random values, smoothly interpolated; unequal cell counts stretch
 * the noise into streaks.
 */
function addValueNoise(
  out: Float32Array,
  width: number,
  height: number,
  octaves: ReadonlyArray<{ cellsX: number; cellsY: number; weight: number }>,
  random: () => number
): void {
  for (const { cellsX, cellsY, weight } of octaves) {
    const lattice = Float32Array.from({ length: cellsX * cellsY }, () => random());
    for (let y = 0; y < height; y++) {
      const gy = (y / height) * cellsY;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      // Lattice indices wrap, which is what makes the result tile
      const row0 = y0 * cellsX;
      const row1 = ((y0 + 1) % cellsY) * cellsX;
      for (let x = 0; x < width; x++) {
        const gx = (x / width) * cellsX;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const x1 = (x0 + 1) % cellsX;
        const top = lattice[row0 + x0] * (1 - sx) + lattice[row0 + x1] * sx;
        const bottom = lattice[row1 + x0] * (1 - sx) + lattice[row1 + x1] * sx;
        out[y * width + x] += (top * (1 - sy) + bottom * sy) * weight;
      }
    }
  }
}

let hazeNoiseTexture: THREE.DataTexture | null = null;

/**
 * Tileable cloudy noise (one channel, 0..1 around 0.5) that light shafts are modulated with, so
 * the haze they cut through drifts instead of hanging in the air like glass.
 */
export function getHazeNoiseTexture(): THREE.DataTexture {
  if (hazeNoiseTexture) return hazeNoiseTexture;

  const SIZE = 128;
  const sum = new Float32Array(SIZE * SIZE);
  addValueNoise(
    sum,
    SIZE,
    SIZE,
    [
      { cellsX: 4, cellsY: 4, weight: 0.5 },
      { cellsX: 8, cellsY: 8, weight: 0.3 },
      { cellsX: 16, cellsY: 16, weight: 0.2 },
    ],
    seededRandom(0xfade)
  );
  const data = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(sum[i] * 255);

  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RedFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  hazeNoiseTexture = texture;
  return texture;
}

/** Size of the stage deck the wear map is laid over once, edge to edge (metres). */
export const STAGE_WEAR_EXTENT = { width: 17.6, depth: 10.4 } as const;
/**
 * Metres of deck per unit of the deck top's UVs (u grows with x, v shrinks with z, from 0 at the
 * stage-right downstage corner). The plank maps repeat at this pitch.
 */
export const STAGE_DECK_UV_PITCH_M = 2.2;

let stageWearTexture: THREE.DataTexture | null = null;

/**
 * Roughness of the whole stage deck in one piece (green channel, as three.js reads roughness):
 * blotchy paint, streaks along the planks, lanes polished by feet in front of the backline, dull
 * scuffs and gaffer-tape marks. Unlike the tiling plank maps it never repeats, and it is what makes
 * a light drag a broken streak across the floor instead of an even sheen.
 */
export function getStageWearTexture(): THREE.DataTexture {
  if (stageWearTexture) return stageWearTexture;

  const W = 512;
  const H = 256;
  const BASE_ROUGHNESS = 0.56;
  const random = seededRandom(0x57a6e);
  const rough = new Float32Array(W * H);
  // Blotches a metre or two across, then streaks running along the planks (the texture's X)
  addValueNoise(rough, W, H, [{ cellsX: 7, cellsY: 5, weight: 0.34 }, { cellsX: 19, cellsY: 13, weight: 0.16 }], random);
  addValueNoise(rough, W, H, [{ cellsX: 9, cellsY: 96, weight: 0.3 }, { cellsX: 23, cellsY: 128, weight: 0.14 }], random);
  for (let i = 0; i < rough.length; i++) rough[i] = BASE_ROUGHNESS + (rough[i] - 0.47) * 0.62;

  // Rows run from the downstage edge (v = 0 of the deck's UVs) to the upstage edge
  const px = (xMetres: number): number => (xMetres / STAGE_WEAR_EXTENT.width + 0.5) * W;
  const py = (zMetres: number): number => (0.5 - zMetres / STAGE_WEAR_EXTENT.depth) * H;
  /** Adds `amount` to roughness in a soft ellipse (metres, centred on stage coordinates x, z). */
  const blob = (x: number, z: number, radiusX: number, radiusZ: number, amount: number): void => {
    const cx = px(x);
    const cy = py(z);
    const rx = (radiusX / STAGE_WEAR_EXTENT.width) * W;
    const ry = (radiusZ / STAGE_WEAR_EXTENT.depth) * H;
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(H, cy + ry); y++) {
      for (let xi = Math.max(0, Math.floor(cx - rx)); xi < Math.min(W, cx + rx); xi++) {
        const d = ((xi - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 1) rough[y * W + xi] += amount * (1 - d) * (1 - d);
      }
    }
  };
  // Where the band stands and walks the paint is worn smooth
  blob(0, 1.9, 3.4, 1.5, -0.2);
  blob(-4.6, -1.5, 1.3, 1.0, -0.16);
  blob(0, 3.4, 6.0, 0.8, -0.1);
  for (let i = 0; i < 26; i++) blob((random() - 0.5) * 16, (random() - 0.5) * 9, 0.3 + random() * 0.9, 0.2 + random() * 0.5, (random() - 0.6) * 0.22);

  // A texel of the map is some four centimetres of deck. A mark's edge fades over that distance:
  // drawn as a row of whole texels, a slanting line becomes a staircase, and magnified on the
  // floor a staircase is a string of dark beads that reads as a broken shadow.
  const EDGE_FADE_M = Math.max(STAGE_WEAR_EXTENT.width / W, STAGE_WEAR_EXTENT.depth / H);
  /** Straight mark between two stage points: `amount` is added along a band `widthM` metres wide, plus its fading edges. */
  const stroke = (x0: number, z0: number, x1: number, z1: number, widthM: number, amount: number): void => {
    const reach = widthM / 2 + EDGE_FADE_M;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const lengthSq = dx * dx + dz * dz;
    const xFrom = Math.max(0, Math.floor(px(Math.min(x0, x1) - reach)));
    const xTo = Math.min(W - 1, Math.ceil(px(Math.max(x0, x1) + reach)));
    const yFrom = Math.max(0, Math.floor(py(Math.max(z0, z1) + reach)));
    const yTo = Math.min(H - 1, Math.ceil(py(Math.min(z0, z1) - reach)));
    for (let yi = yFrom; yi <= yTo; yi++) {
      const z = (0.5 - (yi + 0.5) / H) * STAGE_WEAR_EXTENT.depth;
      for (let xi = xFrom; xi <= xTo; xi++) {
        const x = ((xi + 0.5) / W - 0.5) * STAGE_WEAR_EXTENT.width;
        const along = lengthSq > 0 ? Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / lengthSq)) : 0;
        const distance = Math.hypot(x - x0 - dx * along, z - z0 - dz * along);
        if (distance < reach) rough[yi * W + xi] += amount * Math.min(1, (reach - distance) / EDGE_FADE_M);
      }
    }
  };
  // Scuffs from cases and stands dragged across the deck
  const SCUFF_WIDTH_M = 0.04;
  for (let i = 0; i < 150; i++) {
    const x = (random() - 0.5) * 17;
    const z = (random() - 0.5) * 10;
    const heading = random() * Math.PI;
    const length = 0.25 + random() * 1.1;
    stroke(x, z, x + Math.cos(heading) * length, z + Math.sin(heading) * length * 0.6, SCUFF_WIDTH_M, 0.03 + random() * 0.07);
  }
  // Spike marks: crosses of matte gaffer tape at the players' positions
  const TAPE_WIDTH_M = 0.05;
  for (const [x, z] of [[0, 1.85], [-1.35, 3.3], [-4.6, -1.6], [2.6, 2.4], [-2.6, 2.4]] as const) {
    stroke(x - 0.16, z, x + 0.16, z, TAPE_WIDTH_M, 0.2);
    stroke(x, z - 0.16, x, z + 0.16, TAPE_WIDTH_M, 0.2);
  }

  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < rough.length; i++) {
    const value = Math.round(Math.min(0.96, Math.max(0.2, rough[i])) * 255);
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  // The deck has one UV set, at the pitch of its planks; this transform spreads the map over the whole top with it
  texture.repeat.set(STAGE_DECK_UV_PITCH_M / STAGE_WEAR_EXTENT.width, STAGE_DECK_UV_PITCH_M / STAGE_WEAR_EXTENT.depth);
  texture.needsUpdate = true;
  stageWearTexture = texture;
  return texture;
}

/**
 * Soft-edged dark patch a prop leaves on the floor it stands on (white core -> black edge, to be
 * blended as "floor colour times one minus this"). The core is a rounded box, so one texture grounds
 * flat-bottomed cabinets as well as round stand bases.
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const CORE = 0.52;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = Math.abs((x + 0.5) / S - 0.5) * 2;
      const v = Math.abs((y + 0.5) / S - 0.5) * 2;
      // Distance outside the core box, measured so the corners round off
      const outside = Math.hypot(Math.max(0, u - CORE), Math.max(0, v - CORE)) / (1 - CORE);
      const fall = Math.max(0, 1 - outside);
      const value = Math.round(fall * fall * (3 - 2 * fall) * 255);
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = value;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * Side panel of the drum riser, built like a flight case: black laminate, aluminium edge extrusion
 * with rivets, and the tour name stencilled on. Laid once along each side, so text never tiles.
 */
export function getRiserFasciaTexture(): THREE.CanvasTexture {
  const key = 'riser_fascia';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const W = 1024;
  const H = 128;
  const EDGE = 13;
  const [c, ctx] = makeCanvas(W, H);
  const random = seededRandom(0x715e);
  ctx.fillStyle = '#17171a';
  ctx.fillRect(0, 0, W, H);
  // Laminate speckle and handling scratches
  for (let i = 0; i < 2600; i++) {
    const shade = 18 + Math.floor(random() * 30);
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 2},0.5)`;
    ctx.fillRect(random() * W, random() * H, 1 + random() * 2, 1);
  }
  ctx.strokeStyle = 'rgba(120,120,126,0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const x = random() * W;
    const y = EDGE + random() * (H - 2 * EDGE);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 90, y + (random() - 0.5) * 14);
    ctx.stroke();
  }
  // Aluminium extrusion along the top and bottom edge, with a highlight line and rivets
  for (const y of [0, H - EDGE]) {
    const metal = ctx.createLinearGradient(0, y, 0, y + EDGE);
    metal.addColorStop(0, '#6f7279');
    metal.addColorStop(0.35, '#b9bcc3');
    metal.addColorStop(0.6, '#8b8e95');
    metal.addColorStop(1, '#4d4f55');
    ctx.fillStyle = metal;
    ctx.fillRect(0, y, W, EDGE);
    ctx.fillStyle = '#2c2d31';
    for (let x = 22; x < W; x += 64) {
      ctx.beginPath();
      ctx.arc(x, y + EDGE / 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(214,214,220,0.72)';
  ctx.font = '700 46px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S H R E D D E R   ·   W O R L D   T O U R', W / 2, H / 2 + 2, W - 150);

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * The rug every drummer nails the kit to: a worn oriental carpet with a border and a faded field.
 */
export function getDrumRugTexture(): THREE.CanvasTexture {
  const key = 'drum_rug';
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;

  const W = 384;
  const H = 288;
  const [c, ctx] = makeCanvas(W, H);
  const random = seededRandom(0x7a6);
  ctx.fillStyle = '#4a1a1c';
  ctx.fillRect(0, 0, W, H);
  // Borders, outermost first
  const borders: ReadonlyArray<readonly [number, string]> = [
    [10, '#1c1513'],
    [18, '#8a6a3e'],
    [24, '#241a2c'],
    [44, '#5b2022'],
    [50, '#9c7c4a'],
  ];
  for (const [inset, color] of borders) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(inset, inset, W - 2 * inset, H - 2 * inset);
  }
  // Field: a lattice of small diamond motifs around a central medallion
  for (let y = 70; y < H - 60; y += 22) {
    for (let x = 70 + ((y / 22) % 2) * 11; x < W - 60; x += 22) {
      ctx.fillStyle = random() < 0.5 ? '#7d5b36' : '#2a2034';
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  const medallion = ctx.createRadialGradient(W / 2, H / 2, 6, W / 2, H / 2, 64);
  medallion.addColorStop(0, '#a88652');
  medallion.addColorStop(0.45, '#2a2034');
  medallion.addColorStop(0.5, '#8a6a3e');
  medallion.addColorStop(1, 'rgba(74,26,28,0)');
  ctx.fillStyle = medallion;
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2, 78, 58, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pile: per-texel noise, and wear that fades the colours where the drummer's feet work
  const img = ctx.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const wear = Math.exp(-(((x - W * 0.5) / (W * 0.2)) ** 2 + ((y - H * 0.62) / (H * 0.2)) ** 2));
      const pile = 0.86 + random() * 0.28;
      for (let k = 0; k < 3; k++) {
        const faded = img.data[i + k] * (1 - wear * 0.35) + 96 * wear * 0.35;
        img.data[i + k] = Math.min(255, faded * pile);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = finalizeTexture(c, true);
  cache.set(key, tex);
  return tex;
}

/**
 * Generates and caches all procedural stage maps upfront during the loading bar, so entering the
 * stage never triggers synchronous pixel generation. `pause` is awaited between maps; pass a
 * function that hands the thread back to the browser when the current slice of work has run long.
 */
export async function prewarmStageTextures(pause: () => Promise<void>): Promise<void> {
  const generators: ReadonlyArray<() => unknown> = [
    getCymbalTextures,
    getCoatedDrumheadTextures,
    getKickFrontHeadTexture,
    getLeatherStrapTextures,
    getSpeakerGrilleTextures,
    getStageCurtainTextures,
    getBrickWallTextures,
    getNightSkyTexture,
    getTourBannerTexture,
    getSoftGlowTexture,
    getHazeNoiseTexture,
    getStageWearTexture,
    getContactShadowTexture,
    getRiserFasciaTexture,
    getDrumRugTexture,
  ];
  for (const generate of generators) {
    generate();
    await pause();
  }
}
