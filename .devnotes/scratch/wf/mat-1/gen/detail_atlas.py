"""Guitar detail atlas: horizontal bands, each tileable along U. Writes guitar_detail_{diff,nor,orm}.webp + preview."""
import numpy as np, json, sys
from PIL import Image
from noise import value_noise, fbm, normal_from_height, srgb

W, H = 1024, 512
rng = np.random.default_rng(20241)
alb = np.zeros((H, W, 3), np.float32); hgt = np.zeros((H, W), np.float32)
rough = np.full((H, W), 0.5, np.float32); metal = np.zeros((H, W), np.float32)
nstr = np.ones((H, W), np.float32)   # per-texel normal strength
bands = {}

def band(name, rows):
    r0 = band.cursor; band.cursor += rows; bands[name] = (r0, r0 + rows); return slice(r0, r0 + rows)
band.cursor = 0

def wood(sl, base, dark, light, pore_density, rough_base, streak=0.5, pore_depth=1.0):
    h = sl.stop - sl.start
    # long figure: bands of early/late wood running along U, wandering slowly
    streaks = fbm(W, h, 3, h // 5, rng, 3, 0.55)
    fine = value_noise(W, h, 48, h // 2, rng)
    ray = value_noise(W, h, 200, h, rng)
    t = np.clip((streaks - 0.5) * 2.4 * streak + (fine - 0.5) * 0.5 + (ray - 0.5) * 0.18, -1, 1)
    col = base[None, None, :] * (1 + 0.0 * t[..., None])
    col = np.where(t[..., None] > 0, col + (light - base) * t[..., None], col + (base - dark) * t[..., None])
    # pores: short open vessels along the grain, darker and recessed
    p1 = value_noise(W, h, 300, int(h / 1.3), rng); p2 = value_noise(W, h, 170, int(h / 1.5), rng)
    pores = np.clip((np.maximum(p1, p2 * 0.97) - (1 - pore_density)) / 0.08, 0, 1)
    col = col * (1 - 0.38 * pores[..., None])
    alb[sl] = col
    hgt[sl] = -pores * 0.5 * pore_depth + (fine - 0.5) * 0.2
    rough[sl] = np.clip(rough_base + 0.10 * (streaks - 0.5) * 2 + 0.22 * pores + (ray - 0.5) * 0.06, 0.05, 1)
    metal[sl] = 0

ROSEWOOD = wood(band('rosewood', 192), srgb(0x4a2c20), srgb(0x2a1710), srgb(0x6b4532), 0.085, 0.44)
EBONY = wood(band('ebony', 112), srgb(0x1c1715), srgb(0x100d0c), srgb(0x2e2622), 0.05, 0.36, streak=0.35, pore_depth=0.7)

def flat(name, rows, color, r, m, var=0.0, cells=(64, 4)):
    sl = band(name, rows); h = rows
    n = value_noise(W, h, cells[0], cells[1], rng)
    alb[sl] = color[None, None, :] * (1 + var * (n[..., None] - 0.5))
    rough[sl] = r; metal[sl] = m
    return sl

# bone: ivory with faint long streaks
sl = flat('bone', 32, srgb(0xe6dcc4), 0.42, 0, 0.10, (12, 6))
rough[sl] += (value_noise(W, 32, 40, 8, rng) - 0.5) * 0.12
# pearl: cloudy nacre, bands of slightly different tint, glossy
sl = band('pearl', 32)
c1 = fbm(W, 32, 24, 3, rng, 3); c2 = fbm(W, 32, 30, 4, rng, 3)
alb[sl] = srgb(0xdcd9d0)[None, None, :] * (0.86 + 0.22 * c1[..., None]) + np.stack([(c2 - 0.5) * 0.10, (c1 - 0.5) * 0.06, (0.5 - c2) * 0.10], -1)
rough[sl] = 0.16 + 0.14 * c2; metal[sl] = 0
# nylon treble strings: clear monofilament, smooth
sl = flat('nylon', 32, srgb(0xe9e4d2), 0.22, 0, 0.03)

def wound(name, color, groove, r):
    sl = band(name, 32)
    # 128 windings per tile, 8 texels each; U is along the string
    x = (np.arange(W) + 0.5) / 8.0
    ridge = 0.5 - 0.5 * np.cos(2 * np.pi * x)            # 0 in the groove, 1 on the wire's crown
    ridge = np.tile(ridge[None, :], (32, 1))
    alb[sl] = color[None, None, :] * (groove + (1 - groove) * ridge[..., None])
    hgt[sl] = ridge * 1.3
    rough[sl] = r + 0.18 * (1 - ridge); metal[sl] = 1
    return sl
wound('bronze', srgb(0xc79a5c), 0.42, 0.34)
wound('nickel', srgb(0xc4c6c9), 0.45, 0.32)
# plain steel strings and fret wire share a strip of polished nickel-silver / steel
sl = flat('steel', 16, srgb(0xd9dbde), 0.20, 1, 0.02)
sl = flat('fretwire', 16, srgb(0xd6d2c4), 0.24, 1, 0.03, (400, 2))
rough[sl] += (value_noise(W, 16, 400, 2, rng) - 0.5) * 0.10   # polishing marks across the wire
sl = flat('chrome', band_rows := H - band.cursor, srgb(0xe4e6ea), 0.14, 1, 0.0)

nor = normal_from_height(hgt, 0.55)
orm = np.stack([np.ones_like(rough), np.clip(rough, 0.04, 1), metal], -1)
out = sys.argv[1] if len(sys.argv) > 1 else '.'
def save(a, name, q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(f'{out}/{name}.webp', quality=q, method=6); im.save(f'{out}/{name}.png')
save(alb, 'guitar_detail_diff', 88); save(nor, 'guitar_detail_nor', 86); save(orm, 'guitar_detail_orm', 86)
json.dump({k: [v[0], v[1]] for k, v in bands.items()}, open(f'{out}/bands.json', 'w'))
print(bands)
import os
for n in ('diff', 'nor', 'orm'): print(n, os.path.getsize(f'{out}/guitar_detail_{n}.webp'))
