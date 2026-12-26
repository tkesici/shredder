"""Shared tools for re-baking the generated guitars' maps from per-texel positions (see raster.py)."""
import numpy as np, io, os
from PIL import Image, ImageFilter
from raster import rasterise, load_tex, dilate_fill

def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def sat(c):
    mx = c.max(-1); mn = c.min(-1); return (mx - mn) / np.maximum(mx, 1e-4)
def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def blur(a, r=1.0):
    """Gaussian blur of a float map in texture space (separable, edges clamped)."""
    if a.ndim == 3: return np.stack([blur(a[..., k], r) for k in range(a.shape[2])], -1)
    n = max(1, int(np.ceil(r * 2.5))); k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2); k /= k.sum()
    p = np.pad(a.astype(np.float32), ((0, 0), (n, n)), mode='edge')
    h = sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * n + 1))
    p = np.pad(h, ((n, n), (0, 0)), mode='edge')
    return sum(k[i] * p[i:i + a.shape[0], :] for i in range(2 * n + 1)).astype(np.float32)

def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + (seed * 2654435761 & 0xFFFFFFFF)) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF).astype(np.float32) / 65535.0

def vnoise(x, y, seed=0):
    """Value noise at arbitrary coordinates (lattice spacing 1)."""
    x0 = np.floor(x); y0 = np.floor(y); fx = x - x0; fy = y - y0
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a = _hash(x0, y0, seed); b = _hash(x0 + 1, y0, seed); c = _hash(x0, y0 + 1, seed); d = _hash(x0 + 1, y0 + 1, seed)
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def fbm(x, y, seed=0, octaves=3):
    out = 0; amp = 1; tot = 0
    for o in range(octaves):
        out = out + amp * vnoise(x * 2 ** o, y * 2 ** o, seed + o * 17); tot += amp; amp *= 0.5
    return out / tot

def straight_grain(P, spacing_m, seed, wander=0.35, along=0, across=1):
    """0..1 late-wood lines running along axis `along`, one every `spacing_m` across axis `across` (softwood tops, maple)."""
    u = P[..., along]; v = P[..., across]
    phase = v / spacing_m + wander * (fbm(u * 6, v * 30, seed) - 0.5) * 4 + 2.0 * (vnoise(u * 1.5, v * 8, seed + 5) - 0.5)
    line = 0.5 + 0.5 * np.cos(2 * np.pi * phase)
    width = 0.75 + 0.5 * vnoise(np.floor(phase) * 0.37, u * 3, seed + 9)       # every ring its own darkness
    return np.clip(line ** 3 * width, 0, 1)

def figured(P, seed, along=0, across=1, stretch=40, freq=90):
    """-1..1 streaky hardwood figure running along `along` (rosewood, mahogany backs and sides)."""
    u = P[..., along]; v = P[..., across]
    a = fbm(u * freq / stretch, v * freq, seed, 4)
    b = vnoise(u * freq / stretch * 3, v * freq * 3.1, seed + 3)
    return np.clip((a - 0.5) * 3.2 + (b - 0.5) * 0.9, -1, 1)

class Bake:
    def __init__(self, gid, size=1024):
        self.gid = gid
        self.P, self.N, self.M, self.T = rasterise(gid, size)
        self.d = load_tex(gid, 0); self.o = load_tex(gid, 1); self.n = load_tex(gid, 2)
        self.alb = self.d.copy()
        self.rough = self.o[..., 1].copy(); self.metal = self.o[..., 2].copy()
        self.nflat = np.ones(self.M.shape, np.float32)      # 1 keeps the baked normal, 0 flattens it
        self.front = self.N[..., 2] > 0.35; self.back = self.N[..., 2] < -0.35
        self.x = self.P[..., 0]; self.y = self.P[..., 1]; self.z = self.P[..., 2]
        self.lum = lum(self.d); self.sat = sat(self.d)
        self.label = np.zeros(self.M.shape, np.uint8)
        cover = np.maximum(blur(self.M.astype(np.float32), 1.5), 1e-3)
        # the bake's own metalness, smoothed inside the charts only (the atlas background is noise)
        self.metal0 = np.where(self.M, blur(self.o[..., 2] * self.M, 1.5) / cover, 0)

    def soft(self, mask, r=1.2):
        """A hard mask with its texel staircase taken off."""
        return blur(mask.astype(np.float32), r)

    def apply(self, mask, rough=None, metal=None, albedo=None, tint=None, nflat=None, label=0, r=1.0):
        w = self.soft(mask & self.M, r) if mask.dtype == bool else mask
        if rough is not None: self.rough = self.rough * (1 - w) + rough * w
        if metal is not None: self.metal = self.metal * (1 - w) + metal * w
        if albedo is not None: self.alb = self.alb * (1 - w[..., None]) + albedo * w[..., None]
        if tint is not None: self.alb = self.alb * (1 - w[..., None]) + (self.alb * tint) * w[..., None]
        if nflat is not None: self.nflat = self.nflat * (1 - w) + nflat * w
        if label: self.label[w > 0.5] = label
        return w

    def chrome(self, mask, color=0xdfe1e4, rough=0.16, keep=0.35, label=9):
        """Plated hardware: full metal, bright base colour that keeps a little of the baked shading."""
        shade = np.clip(self.lum / max(1e-3, np.median(self.lum[mask & self.M])) if (mask & self.M).any() else 1.0, 0.55, 1.25)
        col = hexc(color)[None, None, :] * (1 - keep + keep * shade[..., None])
        return self.apply(mask, rough=rough, metal=1.0, albedo=np.clip(col, 0, 1), label=label)

    def finish(self, out_dir, q=(88, 86, 86)):
        M = self.M
        alb = dilate_fill(np.clip(self.alb, 0, 1), M, 10); alb[~M & (alb.sum(-1) == 0)] = self.d[~M & (alb.sum(-1) == 0)]
        rough = dilate_fill(np.clip(self.rough, 0.045, 1), M, 10); metal = dilate_fill(np.clip(self.metal, 0, 1), M, 10)
        n = self.n * 2 - 1; k = dilate_fill(self.nflat, M, 10)
        n[..., 0] *= k; n[..., 1] *= k; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-5)
        orm = np.stack([np.ones_like(rough), rough, metal], -1)
        res = {}
        for name, arr, qq in (('diff', alb, q[0]), ('orm', orm, q[1]), ('nor', n * 0.5 + 0.5, q[2])):
            im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8))
            buf = io.BytesIO(); im.save(buf, 'WEBP', quality=qq, method=6); res[name] = buf.getvalue()
            im.save(os.path.join(out_dir, f'{self.gid}_{name}.png'))
        self.out_alb, self.out_rough, self.out_metal = alb, rough, metal
        return res
