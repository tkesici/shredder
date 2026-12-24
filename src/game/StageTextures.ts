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

let hazeNoiseTexture: THREE.DataTexture | null = null;

/**
 * Tileable cloudy noise (one channel, 0..1 around 0.5) that light shafts are modulated with, so
 * the haze they cut through drifts instead of hanging in the air like glass.
 */
export function getHazeNoiseTexture(): THREE.DataTexture {
  if (hazeNoiseTexture) return hazeNoiseTexture;

  const SIZE = 128;
  const OCTAVES = [
    { cells: 4, weight: 0.5 },
    { cells: 8, weight: 0.3 },
    { cells: 16, weight: 0.2 },
  ];
  const random = seededRandom(0xfade);
  const data = new Uint8Array(SIZE * SIZE);
  const sum = new Float32Array(SIZE * SIZE);
  for (const { cells, weight } of OCTAVES) {
    const lattice = Float32Array.from({ length: cells * cells }, () => random());
    const cell = SIZE / cells;
    for (let y = 0; y < SIZE; y++) {
      const gy = y / cell;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < SIZE; x++) {
        const gx = x / cell;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        // Lattice indices wrap, which is what makes the texture tile
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const top = lattice[y0 * cells + x0] * (1 - sx) + lattice[y0 * cells + x1] * sx;
        const bottom = lattice[y1 * cells + x0] * (1 - sx) + lattice[y1 * cells + x1] * sx;
        sum[y * SIZE + x] += (top * (1 - sy) + bottom * sy) * weight;
      }
    }
  }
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
  getBrickWallTextures();
  getNightSkyTexture();
  getTourBannerTexture();
  getSoftGlowTexture();
  getHazeNoiseTexture();
}
