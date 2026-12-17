import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates a real tangent-space normal map from a scalar heightfield using a 3x3 Sobel filter.
 */
function heightToNormalDataTexture(
  heights: Float32Array,
  width: number,
  height: number,
  strength: number
): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return heights[wy * width + wx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * width + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

/**
 * Procedural HD PBR Texture & Normal Map Synthesizer for stage wood, steel,
 * Marshall tolex/grille, concrete arena floors, and human micro-skin/fabric detail.
 */
export class TextureSynth {
  public static createStageDeckPBR(): PBRTextureSet {
    const size = 1024;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    const heights = new Float32Array(size * size);
    const plankH = 128;

    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const plankRow = Math.floor(y / plankH);
      const localY = y % plankH;
      const seamDistY = Math.min(localY, plankH - localY);
      const seamMaskY = seamDistY < 4 ? seamDistY / 4 : 1.0;

      const xShift = (plankRow % 2) * 512;

      for (let x = 0; x < size; x++) {
        const localX = (x + xShift) % 512;
        const seamDistX = Math.min(localX, 512 - localX);
        const seamMaskX = seamDistX < 3 ? seamDistX / 3 : 1.0;
        const bevel = Math.min(seamMaskX, seamMaskY);

        const grain =
          Math.sin((y + Math.sin(x * 0.015 + plankRow) * 6) * 0.14) * 0.5 + 0.5;
        const micro = hash2D(Math.floor(x * 0.35), Math.floor(y * 0.35));
        const plankTone = 0.88 + hash2D(plankRow, Math.floor((x + xShift) / 512)) * 0.24;

        const base = (17 + grain * 7 + micro * 3) * plankTone * (0.45 + 0.55 * bevel);
        const idx = (y * size + x) * 4;

        cImg.data[idx] = Math.round(base * 1.05);
        cImg.data[idx + 1] = Math.round(base * 1.02);
        cImg.data[idx + 2] = Math.round(base * 1.1);
        cImg.data[idx + 3] = 255;

        // Smooth satin-matte stage wood (prevents grazing specular moire)
        const rough = Math.round((185 + micro * 25 - grain * 12) * (bevel < 1 ? 1.1 : 1.0));
        rImg.data[idx] = Math.min(255, rough);
        rImg.data[idx + 1] = Math.min(255, rough);
        rImg.data[idx + 2] = Math.min(255, rough);
        rImg.data[idx + 3] = 255;

        heights[y * size + x] = bevel * (0.85 + grain * 0.1 + micro * 0.05);
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    // Add realistic black gaffer tape cable runs
    cCtx.fillStyle = 'rgba(28, 30, 36, 0.85)';
    cCtx.fillRect(0, 250, size, 18);
    rCtx.fillStyle = 'rgb(210, 210, 210)';
    rCtx.fillRect(0, 250, size, 18);

    const normalMap = heightToNormalDataTexture(heights, size, size, 0.75);
    normalMap.repeat.set(4, 3);
    normalMap.anisotropy = 8;

    return {
      map: finalizeCanvasTexture(colorCanvas, 4, 3, true),
      normalMap,
      roughnessMap: finalizeCanvasTexture(roughCanvas, 4, 3, false),
    };
  }

  public static createSteelPlatePBR(): PBRTextureSet {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    const heights = new Float32Array(size * size);
    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const brushLine = hash2D(0, y * 1.3);
      for (let x = 0; x < size; x++) {
        const micro = hash2D(x * 0.5, y * 0.5);
        const val = 34 + brushLine * 14 + micro * 6;
        const idx = (y * size + x) * 4;
        cImg.data[idx] = Math.round(val);
        cImg.data[idx + 1] = Math.round(val * 1.04);
        cImg.data[idx + 2] = Math.round(val * 1.12);
        cImg.data[idx + 3] = 255;

        const rough = Math.round(68 + brushLine * 40 + micro * 25);
        rImg.data[idx] = rough;
        rImg.data[idx + 1] = rough;
        rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;

        heights[y * size + x] = brushLine * 0.65 + micro * 0.35;
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const normalMap = heightToNormalDataTexture(heights, size, size, 1.3);
    normalMap.repeat.set(2, 2);

    return {
      map: finalizeCanvasTexture(colorCanvas, 2, 2, true),
      normalMap,
      roughnessMap: finalizeCanvasTexture(roughCanvas, 2, 2, false),
    };
  }

  public static createTolexLeatherPBR(): PBRTextureSet {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    const heights = new Float32Array(size * size);
    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cellX = Math.floor(x / 6);
        const cellY = Math.floor(y / 6);
        const fx = (x % 6) / 6 - 0.5;
        const fy = (y % 6) / 6 - 0.5;
        const pebble = Math.max(0, 1 - Math.hypot(fx, fy) * 1.9);
        const jitter = hash2D(cellX, cellY);
        const h = pebble * (0.65 + jitter * 0.35);

        const col = Math.round(12 + h * 14);
        const idx = (y * size + x) * 4;
        cImg.data[idx] = col;
        cImg.data[idx + 1] = col;
        cImg.data[idx + 2] = Math.round(col * 1.08);
        cImg.data[idx + 3] = 255;

        const rough = Math.round(185 - h * 55);
        rImg.data[idx] = rough;
        rImg.data[idx + 1] = rough;
        rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;

        heights[y * size + x] = h;
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const normalMap = heightToNormalDataTexture(heights, size, size, 2.8);
    normalMap.repeat.set(3, 3);

    return {
      map: finalizeCanvasTexture(colorCanvas, 3, 3, true),
      normalMap,
      roughnessMap: finalizeCanvasTexture(roughCanvas, 3, 3, false),
    };
  }

  public static createSpeakerGrillePBR(): PBRTextureSet {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    const heights = new Float32Array(size * size);
    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wx = Math.sin((x / 8) * Math.PI * 2);
        const wy = Math.sin((y / 8) * Math.PI * 2);
        const weave = (wx * wy) * 0.5 + 0.5;
        const val = Math.round(18 + weave * 20);
        const idx = (y * size + x) * 4;
        cImg.data[idx] = val;
        cImg.data[idx + 1] = val;
        cImg.data[idx + 2] = Math.round(val * 1.05);
        cImg.data[idx + 3] = 255;

        const rough = Math.round(215 - weave * 35);
        rImg.data[idx] = rough;
        rImg.data[idx + 1] = rough;
        rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;

        heights[y * size + x] = weave;
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const normalMap = heightToNormalDataTexture(heights, size, size, 2.2);
    normalMap.repeat.set(5, 5);

    return {
      map: finalizeCanvasTexture(colorCanvas, 5, 5, true),
      normalMap,
      roughnessMap: finalizeCanvasTexture(roughCanvas, 5, 5, false),
    };
  }

  public static createConcreteArenaPBR(): PBRTextureSet {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    const heights = new Float32Array(size * size);
    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const seam = x % 256 < 3 || y % 256 < 3 ? 0.35 : 1.0;
        const n = hash2D(Math.floor(x * 0.25), Math.floor(y * 0.25));
        const macro = Math.sin(x * 0.02) * Math.cos(y * 0.02) * 0.5 + 0.5;
        const base = Math.round((14 + n * 5 + macro * 5) * seam);
        const idx = (y * size + x) * 4;
        cImg.data[idx] = base;
        cImg.data[idx + 1] = base;
        cImg.data[idx + 2] = Math.round(base * 1.12);
        cImg.data[idx + 3] = 255;

        const rough = Math.round(195 + n * 35 - macro * 15);
        rImg.data[idx] = rough;
        rImg.data[idx + 1] = rough;
        rImg.data[idx + 2] = rough;
        rImg.data[idx + 3] = 255;

        heights[y * size + x] = seam * (0.8 + n * 0.12 + macro * 0.08);
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const normalMap = heightToNormalDataTexture(heights, size, size, 0.7);
    normalMap.repeat.set(10, 10);

    return {
      map: finalizeCanvasTexture(colorCanvas, 12, 12, true),
      normalMap,
      roughnessMap: finalizeCanvasTexture(roughCanvas, 12, 12, false),
    };
  }

  /**
   * High-frequency micro-normal map applied to human skin/cloth GLB materials so
   * fabric weave and skin grain react crisply to stage rim & spotlights.
   */
  public static createHumanMicroNormal(): THREE.DataTexture {
    const size = 256;
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const weave = Math.sin(x * 1.6) * Math.sin(y * 1.6) * 0.35;
        const pore = hash2D(x * 1.1, y * 1.1) * 0.65;
        heights[y * size + x] = weave + pore;
      }
    }
    const normalMap = heightToNormalDataTexture(heights, size, size, 0.75);
    normalMap.repeat.set(8, 8);
    return normalMap;
  }
}
