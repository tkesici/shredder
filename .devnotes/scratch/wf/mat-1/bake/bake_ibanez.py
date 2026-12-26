import numpy as np, sys, os, shutil, io
from PIL import Image
from bakelib import *
from raster import load_mesh
from view import ortho, save
from repack import repack
MODELS = '/home/user/shredder/.claude/worktrees/wf_fb29440c-86d-1/public/models'

def bake():
    b = Bake('ibanez')            # image 1 is occlusion only: roughness and metalness are painted from scratch
    pos, nrm, uv, idx, mat = load_mesh('ibanez')
    part = np.where(b.T >= 0, mat[np.clip(b.T, 0, None)], 255)
    x, y, z = b.x, b.y, b.z
    ao = b.o[..., 0].copy()
    b.rough[:] = 0.4; b.metal[:] = 0.0
    nut, fb_end, board_z, string_z = 0.2937, -0.2, 0.0246, 0.02746
    on_neck = (x > fb_end) & (x < nut + 0.004) & (np.abs(y) < 0.031) & b.front
    strings = (z > string_z - 0.0006) & (np.abs(y) < 0.032) & (x > -0.37) & (x < 0.47) & (b.lum < 0.6) & b.front & (z < 0.034)
    body = x < -0.05
    head = x > nut
    guard = (b.lum > 0.55) & (b.sat < 0.2) & body & b.front
    # anything dark that stands proud of the top is plated hardware or a pickup
    top_z = 0.0217
    proud = body & b.front & (z > top_z + 0.0035) & ~guard & ~strings
    paint = (b.lum < 0.3) & (body | head) & ~proud & ~strings & ~on_neck
    wear = sstep(0.07, 0.3, b.lum)
    w = b.apply(paint, metal=0.0, nflat=0.5, label=1)
    b.rough = b.rough * (1 - w) + (0.15 + 0.5 * wear + 0.03 * sstep(0.45, 0.9, fbm(x * 18, y * 18, 3))) * w
    b.alb = b.alb * (1 - w[..., None]) + b.alb * 0.6 * w[..., None]
    b.apply(guard, rough=0.22, metal=0.0, label=2)
    b.apply(proud & (b.lum < 0.35), rough=0.34, metal=0.9, albedo=np.clip(b.d * 1.6 + 0.07, 0, 1), label=3)
    frets = on_neck & (b.lum > 0.36) & (b.sat < 0.3) & ~strings
    board = on_neck & ~frets & ~strings
    fig = figured(b.P, 41, stretch=40, freq=110)
    pores = sstep(0.80, 0.9, vnoise(x * 900, y * 2600, 7))
    w = b.apply(board, metal=0.0, label=4)
    b.alb = b.alb * (1 - w[..., None]) + b.alb * 0.8 * (1 + 0.12 * fig[..., None]) * (1 - 0.3 * pores[..., None]) * w[..., None]
    b.rough = b.rough * (1 - w) + (0.46 + 0.2 * pores + 0.05 * fig) * w
    b.apply(frets, rough=0.24, metal=1.0, albedo=hexc(0xd6d2c4)[None, None, :] * np.clip(b.lum / 0.6, 0.7, 1.1)[..., None], label=5, r=0.6)
    neck_wood = b.M & ~body & ~head & ~on_neck & ~strings
    b.apply(neck_wood, rough=0.3, metal=0.0, label=6)
    b.apply((head & b.back) | (head & ~b.front & ~b.back), rough=0.3, metal=0.0)
    b.apply(strings, rough=0.3, metal=1.0, albedo=hexc(0xc4c6c9)[None, None, :] * np.ones_like(b.d), label=8, r=0.6)
    b.apply(head & b.front & (z > 0.03) & (b.lum < 0.3), rough=0.34, metal=0.9, albedo=np.clip(b.d * 1.6 + 0.07, 0, 1), label=3)
    b.apply((part == 0) & b.M, rough=0.26, metal=1.0, albedo=hexc(0xb9bbbf)[None, None, :] * np.ones_like(b.d), label=9, r=0.6)
    b.ao = ao
    return b

if __name__ == '__main__':
    b = bake(); M = b.M
    alb = dilate_fill(np.clip(b.alb, 0, 1), M, 10); miss = ~M & (alb.sum(-1) == 0); alb[miss] = b.d[miss]
    rough = dilate_fill(np.clip(b.rough, 0.045, 1), M, 10); metal = dilate_fill(np.clip(b.metal, 0, 1), M, 10)
    orm = np.stack([b.ao, rough, metal], -1)
    out = {}
    for name, arr, q in (('diff', alb, 88), ('orm', orm, 86)):
        im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)); buf = io.BytesIO(); im.save(buf, 'WEBP', quality=q, method=6); out[name] = buf.getvalue()
    g3 = lambda a: np.repeat(a[..., None], 3, 2)
    f = ortho(b.P, b.N, M, alb, True, ppm=1000); bk = ortho(b.P, b.N, M, alb, False, ppm=1000)
    r = ortho(b.P, b.N, M, g3(rough) * 2, True, ppm=1000); m = ortho(b.P, b.N, M, g3(metal), True, ppm=1000)
    save(np.concatenate([np.concatenate([f, bk], 1), np.concatenate([r, m], 1)], 0), 'baked_ibanez.jpg')
    def patch(j):
        for m in j['materials']:
            p = m['pbrMetallicRoughness']; p['metallicRoughnessTexture'] = {'index': m['occlusionTexture']['index']}; p['metallicFactor'] = 1; p['roughnessFactor'] = 1
    src = f'{MODELS}/guitar_ibanez.glb'; orig = 'orig_guitar_ibanez.glb'
    if not os.path.exists(orig): shutil.copy(src, orig)
    print('ibanez', {k: len(v) for k, v in out.items()}, os.path.getsize(orig), '->', repack(orig, src if 'write' in sys.argv else 'new_guitar_ibanez.glb', {0: out['diff'], 1: out['orm']}, patch))
