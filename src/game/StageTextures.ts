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

/**
 * For surfaces that are small in every picture or whose pattern has no direction to keep sharp:
 * anisotropic filtering buys them nothing, and a software rasteriser pays for every extra tap.
 */
function withoutAnisotropy(maps: PbrMaterialMaps): PbrMaterialMaps {
  for (const texture of [maps.map, maps.normalMap, maps.roughnessMap]) texture.anisotropy = 1;
  return maps;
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

/** Smallest and largest roughness of a lathed cymbal; see {@link getCymbalTextures}. */
const CYMBAL_ROUGHNESS = { groove: 0.36, land: 0.2 } as const;

/**
 * Cast bronze cymbal seen from above: concentric lathing in bands of different depth, a smoother
 * hammered bell, a little tarnish.
 *
 * The grooves are what gives a cymbal its look: each tilts the surface a few degrees toward and
 * away from the centre, so a lamp's reflection is drawn out into a streak that points at the bell.
 * That only works while a groove is wider than a pixel and the metal between is not a mirror.
 * Finer and glossier, every groove catches the lamp on its own and the cymbal glitters like sequins.
 */
export function getCymbalTextures(): PbrMaterialMaps {
  const key = 'cymbal';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 512;
  const half = S / 2;
  const random = seededRandom(2203);
  const [colC, colCtx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);

  // What the lathe left, along a radius: where the tool cut deep, and how the pass tinted the bronze
  const GROOVE_PITCH_PX = 3.4;
  const BELL_PX = half * 0.22;
  const depth = new Float32Array(half + 2);
  const tone = new Float32Array(half + 2);
  let bandDepth = 0.6;
  let bandTone = 0;
  let bandEnd = 0;
  for (let r = 0; r < depth.length; r++) {
    if (r >= bandEnd) {
      bandEnd = r + 4 + random() * 22;
      bandDepth = 0.35 + random() * 0.65;
      bandTone = (random() - 0.5) * 0.16;
    }
    // The bell is turned finer than the bow
    depth[r] = bandDepth * (r < BELL_PX ? 0.45 : 1);
    tone[r] = bandTone;
  }
  const tarnish = new Float32Array(S * S);
  addValueNoise(
    tarnish,
    S,
    S,
    [
      { cellsX: 5, cellsY: 5, weight: 0.6 },
      { cellsX: 17, cellsY: 17, weight: 0.4 },
    ],
    random
  );

  const col = colCtx.createImageData(S, S);
  const height = hCtx.createImageData(S, S);
  const rough = rCtx.createImageData(S, S);
  const BRONZE = [0.86, 0.68, 0.38];
  const WOBBLE_PX = 0.8;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - half;
      const dy = y + 0.5 - half;
      // A hand-guided tool does not cut perfect circles
      const r = Math.min(half, Math.hypot(dx, dy) + WOBBLE_PX * Math.sin(Math.atan2(dy, dx) * 3 + 0.7));
      const ri = Math.floor(r);
      const fr = r - ri;
      const cut = depth[ri] * (1 - fr) + depth[ri + 1] * fr;
      const groove = 0.5 + 0.5 * Math.cos((r / GROOVE_PITCH_PX) * Math.PI * 2);
      const stain = Math.max(0, tarnish[y * S + x] - 0.5);
      // Brighter toward the edge, where sticks keep the bronze polished
      const shade = 0.84 + 0.16 * (r / half) + tone[ri] - 0.09 * (1 - groove) * cut - 0.35 * stain;
      const i = (y * S + x) * 4;
      col.data[i] = BRONZE[0] * shade * 255;
      col.data[i + 1] = BRONZE[1] * shade * (1 - 0.25 * stain) * 255;
      col.data[i + 2] = BRONZE[2] * shade * (1 - 0.5 * stain) * 255;
      const h = 128 + (groove - 0.5) * 30 * cut;
      const roughness = THREE.MathUtils.lerp(CYMBAL_ROUGHNESS.land, CYMBAL_ROUGHNESS.groove, (1 - groove) * cut) + 0.3 * stain;
      for (let c = 0; c < 3; c++) {
        height.data[i + c] = h;
        rough.data[i + c] = roughness * 255;
      }
      col.data[i + 3] = height.data[i + 3] = rough.data[i + 3] = 255;
    }
  }
  colCtx.putImageData(col, 0, 0);
  hCtx.putImageData(height, 0, 0);
  rCtx.putImageData(rough, 0, 0);

  // Hammer marks: shallow dishes scattered over the bow
  const HAMMER_MARKS = 150;
  for (let i = 0; i < HAMMER_MARKS; i++) {
    const angle = random() * Math.PI * 2;
    const radius = BELL_PX + 14 + random() * (half - BELL_PX - 34);
    const hx = half + Math.cos(angle) * radius;
    const hy = half + Math.sin(angle) * radius;
    const size = 7 + random() * 7;
    const dish = hCtx.createRadialGradient(hx, hy, 0, hx, hy, size);
    dish.addColorStop(0, 'rgba(96,96,96,0.5)');
    dish.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = dish;
    hCtx.beginPath();
    hCtx.arc(hx, hy, size, 0, Math.PI * 2);
    hCtx.fill();
  }

  const maps: PbrMaterialMaps = {
    map: finalizeTexture(colC, true),
    normalMap: buildNormalFromHeight(hCtx.getImageData(0, 0, S, S).data, S, S, 2),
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
 * Woven steel mesh of a vocal microphone's ball grille: bright wires crossing over dark foam.
 */
export function getWireMeshTextures(): PbrMaterialMaps {
  const key = 'wire_mesh';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 64;
  const CELLS = 8;
  const [colC, colCtx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);
  const col = colCtx.createImageData(S, S);
  const height = hCtx.createImageData(S, S);
  const rough = rCtx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Round wires along both axes; over and under alternate from crossing to crossing
      const u = (x / S) * CELLS;
      const v = (y / S) * CELLS;
      const acrossU = Math.abs((u % 1) - 0.5) * 2;
      const acrossV = Math.abs((v % 1) - 0.5) * 2;
      const WIRE = 0.62;
      const wireU = acrossU < WIRE ? Math.sqrt(1 - (acrossU / WIRE) ** 2) : 0;
      const wireV = acrossV < WIRE ? Math.sqrt(1 - (acrossV / WIRE) ** 2) : 0;
      const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
      const liftU = wireU * (0.75 + 0.25 * (over ? 1 : -1) * Math.cos(v * Math.PI));
      const liftV = wireV * (0.75 - 0.25 * (over ? 1 : -1) * Math.cos(u * Math.PI));
      const lift = Math.max(liftU, liftV);
      const i = (y * S + x) * 4;
      const shade = lift > 0 ? 150 + lift * 90 : 16;
      col.data[i] = shade;
      col.data[i + 1] = shade;
      col.data[i + 2] = shade * 1.03;
      for (let c = 0; c < 3; c++) {
        height.data[i + c] = lift * 255;
        rough.data[i + c] = lift > 0 ? 90 : 235;
      }
      col.data[i + 3] = height.data[i + 3] = rough.data[i + 3] = 255;
    }
  }
  colCtx.putImageData(col, 0, 0);
  rCtx.putImageData(rough, 0, 0);

  const REPEAT_AROUND = 9;
  const REPEAT_ACROSS = 5;
  const maps = withoutAnisotropy({
    map: finalizeTexture(colC, true, REPEAT_AROUND, REPEAT_ACROSS),
    normalMap: buildNormalFromHeight(height.data, S, S, 1.4, true, REPEAT_AROUND, REPEAT_ACROSS),
    roughnessMap: finalizeTexture(rC, false, REPEAT_AROUND, REPEAT_ACROSS),
  });
  cache.set(key, maps);
  return maps;
}

/**
 * Sprayed polyurea coat of touring cabinets: a fine tileable stipple that scatters a stage light
 * into a grainy sheen instead of the even gloss of a painted box.
 */
export function getCabinetCoatingTextures(): PbrMaterialMaps {
  const key = 'cabinet_coating';
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const S = 256;
  const random = seededRandom(4127);
  const stipple = new Float32Array(S * S);
  addValueNoise(
    stipple,
    S,
    S,
    [
      { cellsX: 96, cellsY: 96, weight: 0.6 },
      { cellsX: 48, cellsY: 48, weight: 0.3 },
      { cellsX: 6, cellsY: 6, weight: 0.1 },
    ],
    random
  );
  const [colC, colCtx] = makeCanvas(S, S);
  const [, hCtx] = makeCanvas(S, S);
  const [rC, rCtx] = makeCanvas(S, S);
  const col = colCtx.createImageData(S, S);
  const height = hCtx.createImageData(S, S);
  const rough = rCtx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const bump = stipple[i];
    // Crests are rubbed a little lighter and smoother than the pits between them
    const shade = 200 + bump * 55;
    const r = 205 - bump * 70;
    for (let c = 0; c < 3; c++) {
      col.data[i * 4 + c] = shade;
      height.data[i * 4 + c] = bump * 255;
      rough.data[i * 4 + c] = r;
    }
    col.data[i * 4 + 3] = height.data[i * 4 + 3] = rough.data[i * 4 + 3] = 255;
  }
  colCtx.putImageData(col, 0, 0);
  rCtx.putImageData(rough, 0, 0);

  const COATING_REPEAT = 5;
  const maps = withoutAnisotropy({
    map: finalizeTexture(colC, true, COATING_REPEAT, COATING_REPEAT),
    normalMap: buildNormalFromHeight(height.data, S, S, 2.2, true, COATING_REPEAT, COATING_REPEAT),
    roughnessMap: finalizeTexture(rC, false, COATING_REPEAT, COATING_REPEAT),
  });
  cache.set(key, maps);
  return maps;
}

/** Anisotropic taps of the pedal print, which lies on the floor at a slant from every play camera. */
const STOMPBOX_PRINT_ANISOTROPY = 4;
/** In the lowest quality tier the print is allowed to blur a little sooner. */
const STOMPBOX_PRINT_ANISOTROPY_MINIMAL = 1;
let stompboxPrintAnisotropy = STOMPBOX_PRINT_ANISOTROPY;
const STOMPBOX_KEY = 'stompbox';

/**
 * Filters the pedal print for a quality tier. A texture takes a new anisotropy only with its next
 * upload, so a change uploads the print again (no shader is compiled); called when the tier changes.
 */
export function setStompboxMinimalTier(minimal: boolean): void {
  stompboxPrintAnisotropy = minimal ? STOMPBOX_PRINT_ANISOTROPY_MINIMAL : STOMPBOX_PRINT_ANISOTROPY;
  const maps = cache.get(STOMPBOX_KEY) as PbrMaterialMaps | undefined;
  const print = maps?.map;
  if (!print || print.anisotropy === stompboxPrintAnisotropy) return;
  print.anisotropy = stompboxPrintAnisotropy;
  print.needsUpdate = true;
}

/**
 * Where the parts of a stompbox lie on its atlas ({@link getStompboxTextures}), in rows from the
 * top of the picture: the view from above (far edge up), then the strips its walls and the skirts
 * of its knobs are wrapped with.
 */
export const STOMPBOX_ATLAS = {
  width: 512,
  height: 1024,
  top: { from: 0, to: 768 },
  jackWall: { from: 768, to: 896 },
  plainWall: { from: 896, to: 960 },
  knobSkirt: { from: 960, to: 1024 },
} as const;

/** What the atlas is drawn for: a 200 x 300 mm enclosure seen from above, knobs far, footswitch near. */
export const STOMPBOX_LAYOUT = {
  halfWidth: 0.1,
  halfDepth: 0.15,
  height: 0.046,
  /** Width of the chamfer round the top face; the walls end this far below it. */
  bevel: 0.007,
  /** Knob centres across the box and their distance from its middle toward the far edge. */
  knobXs: [-0.055, 0, 0.055],
  knobZ: 0.1,
  knobRadius: 0.017,
  ledZ: 0.015,
  ledRadius: 0.011,
  footswitchZ: -0.1,
  footswitchRadius: 0.02,
  /** Height of the jack sockets above the base and their place along the side walls. */
  jackY: 0.021,
  jackZ: 0.035,
} as const;

/**
 * Painted die-cast effect pedal. Everything is drawn in black and white: the enclosure is white
 * and takes its enamel colour from the instance, the screen print, knobs and sockets stay black.
 */
export function getStompboxTextures(): PbrMaterialMaps {
  const key = STOMPBOX_KEY;
  const hit = cache.get(key) as PbrMaterialMaps | undefined;
  if (hit) return hit;

  const { width: W, height: H, top, jackWall, knobSkirt } = STOMPBOX_ATLAS;
  const L = STOMPBOX_LAYOUT;
  const random = seededRandom(9031);
  const [colC, col] = makeCanvas(W, H);
  const [, hgt] = makeCanvas(W, H);
  const [rC, rgh] = makeCanvas(W, H);

  const ENAMEL_ROUGHNESS = 0.24;
  const INK_ROUGHNESS = 0.5;
  const KNOB_ROUGHNESS = 0.38;
  const grey = (value: number): string => {
    const v = Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);
    return `rgb(${v},${v},${v})`;
  };
  const INK = grey(0.05);

  col.fillStyle = '#ffffff';
  col.fillRect(0, 0, W, H);
  hgt.fillStyle = grey(0.5);
  hgt.fillRect(0, 0, W, H);
  rgh.fillStyle = grey(ENAMEL_ROUGHNESS);
  rgh.fillRect(0, 0, W, H);

  // Orange peel of a sprayed enamel, and the haze of a floor's dust where the gloss has gone
  const peel = new Float32Array(W * H);
  addValueNoise(
    peel,
    W,
    H,
    [
      { cellsX: 64, cellsY: 128, weight: 0.7 },
      { cellsX: 8, cellsY: 16, weight: 0.3 },
    ],
    random
  );
  const haze = new Float32Array(W * H);
  addValueNoise(
    haze,
    W,
    H,
    [
      { cellsX: 5, cellsY: 10, weight: 0.65 },
      { cellsX: 20, cellsY: 40, weight: 0.35 },
    ],
    random
  );
  const peelImage = hgt.getImageData(0, 0, W, H);
  const hazeImage = rgh.getImageData(0, 0, W, H);
  for (let i = 0; i < W * H; i++) {
    const h = 128 + (peel[i] - 0.5) * 22;
    const r = (ENAMEL_ROUGHNESS + Math.max(0, haze[i] - 0.45) * 0.3) * 255;
    for (let c = 0; c < 3; c++) {
      peelImage.data[i * 4 + c] = h;
      hazeImage.data[i * 4 + c] = r;
    }
  }
  hgt.putImageData(peelImage, 0, 0);
  rgh.putImageData(hazeImage, 0, 0);

  // --- View from above ---------------------------------------------------------------------------
  const topRows = top.to - top.from;
  const pxPerM = W / (2 * L.halfWidth);
  // The player reads the print from the near edge, looking along +Z: the picture's right is -X
  const px = (x: number): number => (L.halfWidth - x) * pxPerM;
  const py = (z: number): number => top.from + ((L.halfDepth - z) / (2 * L.halfDepth)) * topRows;
  const each = (draw: (ctx: CanvasRenderingContext2D, isColor: boolean) => void): void => {
    draw(col, true);
    draw(rgh, false);
  };
  /** Screen print: black on the enamel, and duller than it. */
  const print = (draw: (ctx: CanvasRenderingContext2D) => void): void =>
    each((ctx, isColor) => {
      ctx.fillStyle = ctx.strokeStyle = isColor ? INK : grey(INK_ROUGHNESS);
      draw(ctx);
    });

  // Scuffs from shoes around the footswitch
  rgh.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = px((random() - 0.5) * 0.17);
    const y = py(L.footswitchZ + (random() - 0.5) * 0.09);
    const angle = (random() - 0.5) * 1.2;
    const length = 6 + random() * 26;
    rgh.strokeStyle = `rgba(150,150,150,${0.12 + random() * 0.2})`;
    rgh.lineWidth = 0.6 + random() * 1.6;
    rgh.beginPath();
    rgh.moveTo(x, y);
    rgh.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    rgh.stroke();
  }

  // Drawn from arcs: the canvas's own rounded rectangle is missing in browsers only a few years old
  const frame = (ctx: CanvasRenderingContext2D, inset: number, radius: number): void => {
    const x0 = inset;
    const y0 = top.from + inset;
    const x1 = W - inset;
    const y1 = top.to - inset;
    ctx.beginPath();
    ctx.moveTo(x0 + radius, y0);
    ctx.arcTo(x1, y0, x1, y1, radius);
    ctx.arcTo(x1, y1, x0, y1, radius);
    ctx.arcTo(x0, y1, x0, y0, radius);
    ctx.arcTo(x0, y0, x1, y0, radius);
    ctx.closePath();
    ctx.stroke();
  };
  print((ctx) => {
    ctx.lineWidth = 4;
    frame(ctx, 30, 26);
    ctx.lineWidth = 1.5;
    frame(ctx, 39, 19);
  });

  const knobPx = L.knobRadius * pxPerM;
  const KNOB_LABELS = ['LEVEL', 'TONE', 'GAIN'];
  const SCALE_FROM = Math.PI * 0.75;
  const SCALE_SWEEP = Math.PI * 1.5;
  const SCALE_TICKS = 11;
  L.knobXs.forEach((x, k) => {
    const cx = px(x);
    const cy = py(L.knobZ);
    print((ctx) => {
      for (let t = 0; t < SCALE_TICKS; t++) {
        const a = SCALE_FROM + (t / (SCALE_TICKS - 1)) * SCALE_SWEEP;
        const major = t % 5 === 0;
        ctx.lineWidth = major ? 3.2 : 2;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (knobPx + 9), cy + Math.sin(a) * (knobPx + 9));
        ctx.lineTo(cx + Math.cos(a) * (knobPx + (major ? 21 : 16)), cy + Math.sin(a) * (knobPx + (major ? 21 : 16)));
        ctx.stroke();
      }
      ctx.font = '700 19px "Arial Narrow", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(KNOB_LABELS[k], cx, cy + knobPx + 40);
    });
    // The knob itself: a black cap whose pointer takes the enamel's colour
    const pointer = SCALE_FROM + SCALE_SWEEP * [0.72, 0.5, 0.34][k];
    each((ctx, isColor) => {
      ctx.fillStyle = isColor ? grey(0.045) : grey(KNOB_ROUGHNESS);
      ctx.beginPath();
      ctx.arc(cx, cy, knobPx + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isColor ? '#ffffff' : grey(0.3);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(pointer) * knobPx * 0.3, cy + Math.sin(pointer) * knobPx * 0.3);
      ctx.lineTo(cx + Math.cos(pointer) * knobPx * 0.86, cy + Math.sin(pointer) * knobPx * 0.86);
      ctx.stroke();
    });
    // A shallow dish in the cap, so that it does not shade like a coin
    const dish = hgt.createRadialGradient(cx, cy, 0, cx, cy, knobPx);
    dish.addColorStop(0, grey(0.4));
    dish.addColorStop(0.8, grey(0.5));
    dish.addColorStop(1, grey(0.62));
    hgt.fillStyle = dish;
    hgt.beginPath();
    hgt.arc(cx, cy, knobPx + 1.5, 0, Math.PI * 2);
    hgt.fill();
  });

  // Lamp bezel and the nut under the footswitch: black rings the separate lamp and switch sit in
  for (const [z, radius, rim] of [
    [L.ledZ, L.ledRadius, 9],
    [L.footswitchZ, L.footswitchRadius, 13],
  ] as const) {
    const cx = px(0);
    const cy = py(z);
    const r = radius * pxPerM;
    each((ctx, isColor) => {
      ctx.fillStyle = isColor ? grey(0.07) : grey(0.32);
      ctx.beginPath();
      ctx.arc(cx, cy, r + rim, 0, Math.PI * 2);
      ctx.fill();
    });
    const ring = hgt.createRadialGradient(cx, cy, r, cx, cy, r + rim);
    ring.addColorStop(0, grey(0.78));
    ring.addColorStop(0.7, grey(0.74));
    ring.addColorStop(1, grey(0.5));
    hgt.fillStyle = ring;
    hgt.beginPath();
    hgt.arc(cx, cy, r + rim, 0, Math.PI * 2);
    hgt.fill();
  }

  print((ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const logoY = (py(L.ledZ) + py(L.footswitchZ)) / 2 - 6;
    ctx.font = 'italic 900 62px "Arial Black", Arial, sans-serif';
    ctx.fillText('SHREDDER', W / 2, logoY, W - 110);
    ctx.beginPath();
    ctx.moveTo(74, logoY + 44);
    ctx.lineTo(W - 62, logoY + 36);
    ctx.lineTo(W - 66, logoY + 46);
    ctx.lineTo(72, logoY + 52);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText('S T A G E   S E R I E S', W / 2, logoY + 78);
    ctx.font = '700 17px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('CHECK', W / 2, py(L.ledZ) - L.ledRadius * pxPerM - 24);
    const jackRow = py(L.jackZ);
    ctx.textAlign = 'left';
    ctx.fillText('OUTPUT', 52, jackRow);
    ctx.textAlign = 'right';
    ctx.fillText('INPUT', W - 52, jackRow);
  });

  // --- Walls -------------------------------------------------------------------------------------
  // Side walls: the picture's width is the box's depth, far edge on the left
  const jackRows = jackWall.to - jackWall.from;
  const jackX = ((L.halfDepth - L.jackZ) / (2 * L.halfDepth)) * W;
  const wallHeight = L.height - L.bevel;
  const jackY = jackWall.to - (L.jackY / wallHeight) * jackRows;
  const wallPxX = W / (2 * L.halfDepth);
  const wallPxY = jackRows / wallHeight;
  for (const [radius, tone, roughness, level] of [
    [0.0095, 0.07, 0.34, 0.8],
    [0.0048, 0.01, 0.6, 0.2],
  ] as const) {
    for (const [ctx, style] of [
      [col, grey(tone)],
      [rgh, grey(roughness)],
      [hgt, grey(level)],
    ] as const) {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.ellipse(jackX, jackY, radius * wallPxX, radius * wallPxY, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Knob skirts: black, knurled
  col.fillStyle = grey(0.045);
  col.fillRect(0, knobSkirt.from, W, knobSkirt.to - knobSkirt.from);
  rgh.fillStyle = grey(KNOB_ROUGHNESS + 0.08);
  rgh.fillRect(0, knobSkirt.from, W, knobSkirt.to - knobSkirt.from);
  const KNURLS = 32;
  for (let k = 0; k < KNURLS; k++) {
    const x0 = (k / KNURLS) * W;
    const ridge = hgt.createLinearGradient(x0, 0, x0 + W / KNURLS, 0);
    ridge.addColorStop(0, grey(0.3));
    ridge.addColorStop(0.5, grey(0.75));
    ridge.addColorStop(1, grey(0.3));
    hgt.fillStyle = ridge;
    hgt.fillRect(x0, knobSkirt.from, W / KNURLS, knobSkirt.to - knobSkirt.from);
  }
  const maps: PbrMaterialMaps = {
    map: finalizeTexture(colC, true),
    normalMap: buildNormalFromHeight(hgt.getImageData(0, 0, W, H).data, W, H, 1.6),
    roughnessMap: finalizeTexture(rC, false),
  };
  // A pedal on the floor is seen at a slant, but only its print needs to stay sharp
  maps.map.anisotropy = stompboxPrintAnisotropy;
  maps.normalMap.anisotropy = maps.roughnessMap.anisotropy = 1;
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
