import numpy as np, sys, os, shutil
from bakelib import *
from view import ortho, save
from repack import repack

MODELS = '/home/user/shredder/.claude/worktrees/wf_fb29440c-86d-3/public/models'
LACQUER = 0.085

def smudge(b, amount=0.04, seed=31):
    """Handling haze on a polished coat: roughness rises a little in soft patches."""
    n = fbm(b.x * 18, b.y * 18 + b.z * 9, seed, 3)
    return amount * sstep(0.45, 0.9, n)

def lacquer(b, mask, rough=LACQUER, nflat=0.3, label=1, haze=0.04):
    w = b.apply(mask, metal=0.0, nflat=nflat, label=label)
    b.rough = b.rough * (1 - w) + (rough + smudge(b, haze)) * w
    return w

def strat():
    b = Bake('strat'); x, d = b.x, b.d
    red = (b.sat > 0.55) & (d[..., 0] > 0.3) & (d[..., 0] > d[..., 1] * 2)
    metal = b.metal0 > 0.26
    body = x < -0.02
    guard = (b.lum > 0.72) & (b.sat < 0.2) & body & b.front & ~metal
    dark = (b.lum < 0.22) & body & b.front & ~red
    wood = (~red) & (~metal) & (x > -0.175) & ~guard
    lacquer(b, red)
    b.apply(red, tint=np.array([0.92, 0.80, 0.80], np.float32))
    b.apply(guard, rough=0.24, metal=0.0, nflat=0.8, label=2)
    b.apply(dark, rough=0.3, metal=0.0, label=3)
    # maple: amber tint, straight grain along the neck, satin on the back and gloss on the headstock face
    g = straight_grain(b.P, 0.0042, 3); fig = figured(b.P, 11, stretch=30, freq=70)
    maple = hexc(0xcf9f62)[None, None, :] * (1.0 - 0.11 * g[..., None] + 0.05 * fig[..., None])
    w = b.apply(wood, albedo=b.d * 0.15 + maple * 0.85 * (0.62 + 0.38 * np.clip(b.lum / 0.85, 0, 1.1))[..., None], metal=0.0, nflat=0.6, label=4)
    b.rough = b.rough * (1 - w) + (np.where((x > 0.325) & b.front, 0.14, 0.27) + 0.05 * g) * w
    b.chrome(metal & b.M)
    return b

def flat_top(gid, nut, fb_end, saddle, hole, top_rough, body_rough, neck_rough, spruce=0.10, back_hex=None, guard=False, head_metal=None):
    b = Bake(gid); x, y, d = b.x, b.y, b.d
    metal = b.metal0 > 0.26
    body = x < fb_end + 0.035
    head = x > nut - 0.004
    top = body & b.front & ~metal
    light = b.lum >= 0.3
    bridge = top & (b.lum < 0.32) & (np.abs(x - saddle) < 0.035) & (np.abs(y) < 0.1)
    hole_r = np.hypot(x - hole, y)
    dark_top = top & (b.lum < 0.3) & ~bridge
    # --- sound board: straight softwood grain under the finish --------------------------------
    g = straight_grain(b.P, 0.0046, 7, wander=0.25)
    silk = fbm(x * 220, y * 14, 5) - 0.5
    w = b.apply(top & light, metal=0.0, nflat=0.45, label=1)
    b.alb = b.alb * (1 - w[..., None]) + b.alb * (1.0 - spruce * g[..., None] + 0.05 * silk[..., None]) * w[..., None]
    b.rough = b.rough * (1 - w) + (top_rough + 0.05 * g + smudge(b, 0.03)) * w
    if guard:
        lacquer(b, dark_top & (hole_r > 0.05), rough=0.11, nflat=0.5, label=2, haze=0.03)
    else:
        b.apply(dark_top, rough=top_rough + 0.05, metal=0.0, label=2)
    b.apply(bridge, rough=0.46, metal=0.0, label=3)
    # --- back, sides, neck: figured hardwood ---------------------------------------------------
    rest = b.M & ~top & ~metal & ~head
    fig = figured(b.P, 23, stretch=36, freq=80)
    fig_side = figured(np.stack([b.x, b.z * 2.5 + b.y * 0.3, b.y], -1), 29, stretch=36, freq=80)
    f = np.where(b.back, fig, fig_side)
    w = b.apply(rest, metal=0.0, nflat=0.45, label=4)
    tone = b.alb if back_hex is None else (b.alb * 0.35 + hexc(back_hex)[None, None, :] * 0.65 * np.clip(b.lum / max(1e-3, np.median(b.lum[rest])), 0.6, 1.3)[..., None])
    b.alb = b.alb * (1 - w[..., None]) + tone * (1.0 + 0.16 * f[..., None]) * w[..., None]
    neck = x > fb_end + 0.035
    b.rough = b.rough * (1 - w) + (np.where(neck, neck_rough, body_rough) + 0.04 * np.abs(f) + smudge(b, 0.03)) * w
    # --- headstock: polished face veneer, satin back --------------------------------------------
    w = b.apply(head & ~metal, metal=0.0, nflat=0.6, label=5)
    b.rough = b.rough * (1 - w) + np.where(b.front, min(top_rough, 0.16), neck_rough) * w
    b.chrome(metal & b.M)
    if head_metal is not None:
        # tuner hardware keeps the colour the model was made with (gold buttons, black buttons);
        # dark buttons are plastic, the rest plated metal with a satin sheen
        hm = metal & head & b.M
        b.apply(hm & (b.lum >= 0.25), rough=head_metal, metal=1.0, albedo=np.clip(b.d * 1.2, 0, 1), label=9)
        b.apply(hm & (b.lum < 0.25), rough=0.35, metal=0.0, albedo=b.d, label=9)
    return b

def acoustic(): return flat_top('acoustic', 0.336, -0.108, -0.305, -0.16, 0.13, 0.15, 0.30, guard=True, back_hex=0x7a4a2c, head_metal=0.3)
def twelve(): return flat_top('12string', 0.32, -0.108, -0.295, -0.155, 0.14, 0.16, 0.30)
def classical(): return flat_top('classical', 0.336, -0.095, -0.297, -0.14, 0.40, 0.36, 0.40, spruce=0.12, head_metal=0.3)

def bass():
    b = Bake('bass'); x, y, d = b.x, b.y, b.d
    nut, fb_end = 0.352, -0.185
    metal = b.metal0 > 0.3
    body = (x < fb_end + 0.02) | ((np.abs(y) > 0.04) & (x < 0.03))
    on_neck = (x > fb_end - 0.01) & (x < nut) & (np.abs(y) < 0.034)
    board = on_neck & b.front
    strings = board & (b.metal0 > 0.12)
    hard = metal & ~on_neck
    guard = body & b.front & (b.lum < 0.09) & ~hard
    paint = body & ~guard & ~hard & ~board
    lacquer(b, paint)
    lacquer(b, guard, rough=0.16, nflat=0.25, label=2, haze=0.03)
    # rosewood board under the fused strings: open pores, an oiled satin
    fig = figured(b.P, 41, stretch=40, freq=110)
    pores = sstep(0.80, 0.9, vnoise(x * 900, y * 2600, 7))
    w = b.apply(board & ~strings, metal=0.0, nflat=0.2, label=3)
    b.alb = b.alb * (1 - w[..., None]) + b.alb * (1 + 0.14 * fig[..., None]) * (1 - 0.3 * pores[..., None]) * w[..., None]
    b.rough = b.rough * (1 - w) + (0.6 + 0.2 * pores + 0.05 * fig) * w
    b.apply(strings, rough=0.5, metal=1.0, nflat=0.2, albedo=hexc(0x8f9196)[None, None, :] * np.clip(b.lum / 0.6, 0.6, 1.1)[..., None], label=8)
    # maple neck and headstock: tinted satin with straight grain
    wood = b.M & ~body & ~board & ~metal
    g = straight_grain(b.P, 0.0042, 3)
    w = b.apply(wood, metal=0.0, nflat=0.6, label=4)
    b.alb = b.alb * (1 - w[..., None]) + b.alb * (1 - 0.10 * g[..., None]) * w[..., None]
    b.rough = b.rough * (1 - w) + (np.where((x > nut) & b.front, 0.14, 0.27) + 0.05 * g) * w
    b.chrome(hard & b.M)
    return b

ALL = {'strat': strat, 'acoustic': acoustic, '12string': twelve, 'classical': classical, 'bass': bass}
if __name__ == '__main__':
    write = 'write' in sys.argv
    for gid in [a for a in sys.argv[1:] if a in ALL]:
        b = ALL[gid](); res = b.finish('.')
        g3 = lambda a: np.repeat(a[..., None], 3, 2)
        f = ortho(b.P, b.N, b.M, b.out_alb, True, ppm=1000); bk = ortho(b.P, b.N, b.M, b.out_alb, False, ppm=1000)
        r = ortho(b.P, b.N, b.M, g3(b.out_rough) * 2, True, ppm=1000); rb = ortho(b.P, b.N, b.M, g3(b.out_rough) * 2, False, ppm=1000)
        m = ortho(b.P, b.N, b.M, g3(b.out_metal), True, ppm=1000)
        save(np.concatenate([np.concatenate([f, bk], 1), np.concatenate([r, rb], 1)], 0), f'baked_{gid}.jpg')
        src = f'{MODELS}/guitar_{gid}.glb'; orig = f'orig_guitar_{gid}.glb'
        if not os.path.exists(orig): shutil.copy(src, orig)
        size = repack(orig, src if write else f'new_guitar_{gid}.glb', {0: res['diff'], 1: res['orm'], 2: res['nor']})
        print(gid, {k: len(v) for k, v in res.items()}, 'glb', os.path.getsize(orig), '->', size)
