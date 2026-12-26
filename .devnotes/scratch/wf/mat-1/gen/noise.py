import numpy as np

def smooth(t): return t * t * (3 - 2 * t)

def value_noise(w, h, cells_x, cells_y, rng, tile_x=True, tile_y=False):
    """Value noise on a w x h grid with cells_x x cells_y lattice cells, periodic where asked."""
    gx = cells_x + (0 if tile_x else 1); gy = cells_y + (0 if tile_y else 1)
    lat = rng.random((gy, gx)).astype(np.float32)
    x = (np.arange(w) + 0.5) / w * cells_x; y = (np.arange(h) + 0.5) / h * cells_y
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = smooth(x - x0)[None, :]; fy = smooth(y - y0)[:, None]
    x1 = x0 + 1; y1 = y0 + 1
    if tile_x: x0 %= cells_x; x1 %= cells_x
    else: x1 = np.minimum(x1, gx - 1)
    if tile_y: y0 %= cells_y; y1 %= cells_y
    else: y1 = np.minimum(y1, gy - 1)
    a = lat[np.ix_(y0, x0)]; b = lat[np.ix_(y0, x1)]; c = lat[np.ix_(y1, x0)]; d = lat[np.ix_(y1, x1)]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def fbm(w, h, cx, cy, rng, octaves=4, gain=0.5, tile_x=True, tile_y=False):
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        out += amp * value_noise(w, h, max(1, int(cx * 2 ** o)), max(1, int(cy * 2 ** o)), rng, tile_x, tile_y)
        tot += amp; amp *= gain
    return out / tot

def normal_from_height(hgt, strength, tile_x=True, tile_y=False):
    """Tangent-space normal map (OpenGL convention, +Y up in the image = towards row 0) from a height field in texels."""
    hx = np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)
    hy = np.roll(hgt, 1, 0) - np.roll(hgt, -1, 0)   # image row 0 is v = 1 for flipY textures; see caller
    if not tile_x: hx[:, 0] = hx[:, 1]; hx[:, -1] = hx[:, -2]
    if not tile_y: hy[0] = hy[1]; hy[-1] = hy[-2]
    nx = -hx * strength; ny = -hy * strength; nz = np.ones_like(nx)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / l, ny / l, nz / l], -1) * 0.5 + 0.5

def srgb(hexv):
    return np.array([(hexv >> 16) & 255, (hexv >> 8) & 255, hexv & 255], np.float32) / 255
