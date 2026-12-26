import numpy as np, sys
from bakelib import *
from view import ortho, save
from repack import repack

def bake():
    b = Bake('strat')
    x, y, d = b.x, b.y, b.d
    red = (b.sat > 0.55) & (d[..., 0] > 0.3) & (d[..., 0] > d[..., 1] * 2)
    metal = b.metal0 > 0.26
    body = x < -0.02
    white = (b.lum > 0.72) & (b.sat < 0.2)
    guard = white & body & b.front & ~metal
    dark = (b.lum < 0.22) & body & b.front & ~red
    wood = (~red) & (~metal) & (x > -0.175) & ~guard & (b.sat > 0.12)
    # polyurethane over solid colour: the mirror-like top coat is what makes the body read as lacquered
    b.apply(red, rough=0.085, metal=0.0, nflat=0.3, label=1)
    # a touch deeper and cleaner red than the bake's flat poster colour
    b.apply(red, tint=np.array([0.92, 0.80, 0.80], np.float32))
    b.apply(guard, rough=0.24, metal=0.0, nflat=0.8, label=2)
    b.apply(dark, rough=0.3, metal=0.0, label=3)
    # maple: amber tint, straight grain along the neck, satin on the back and gloss on the headstock face
    g = straight_grain(b.P, 0.0042, 3)
    fig = figured(b.P, 11, stretch=30, freq=70)
    maple = hexc(0xddb47c)[None, None, :] * (1.0 - 0.10 * g[..., None] + 0.05 * fig[..., None])
    w = b.apply(wood, albedo=b.d * 0.35 + maple * 0.65 * (0.6 + 0.4 * (b.lum / 0.85))[..., None], metal=0.0, nflat=0.6, label=4)
    b.rough = b.rough * (1 - w) + (np.where(x > 0.325, 0.16, 0.27) + 0.05 * g) * w
    b.chrome(metal & b.M, label=9)
    return b

if __name__ == '__main__':
    b = bake(); res = b.finish('.')
    print({k: len(v) for k, v in res.items()})
    f = ortho(b.P, b.N, b.M, b.out_alb, True, ppm=1100); r = ortho(b.P, b.N, b.M, np.repeat(b.out_rough[..., None], 3, 2), True, ppm=1100)
    m = ortho(b.P, b.N, b.M, np.repeat(b.out_metal[..., None], 3, 2), True, ppm=1100); bk = ortho(b.P, b.N, b.M, b.out_alb, False, ppm=1100)
    save(np.concatenate([np.concatenate([f, bk], 1), np.concatenate([r, m], 1)], 0), 'baked_strat.jpg')
    if len(sys.argv) > 1:
        src = '/home/user/shredder/.claude/worktrees/wf_fb29440c-86d-1/public/models/guitar_strat.glb'
        import subprocess, shutil, os
        orig = 'orig_guitar_strat.glb'
        if not os.path.exists(orig): shutil.copy(src, orig)
        print('glb', repack(orig, src, {0: res['diff'], 1: res['orm'], 2: res['nor']}))
