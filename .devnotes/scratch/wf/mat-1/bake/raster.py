"""UV-space rasteriser: per-texel position / normal / material index of a dumped guitar mesh (see meshdump.mjs)."""
import numpy as np, json, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))

def load_mesh(gid):
    p = os.path.join(HERE, gid)
    pos = np.fromfile(p + '.pos.f32', np.float32).reshape(-1, 3)
    nrm = np.fromfile(p + '.nrm.f32', np.float32).reshape(-1, 3)
    uv = np.fromfile(p + '.uv.f32', np.float32).reshape(-1, 2)
    idx = np.fromfile(p + '.idx.u32', np.uint32).reshape(-1, 3)
    mat = np.fromfile(p + '.mat.u8', np.uint8)
    return pos, nrm, uv, idx, mat

def rasterise(gid, size=1024, only_mat=None):
    cache = os.path.join(HERE, f'{gid}_{size}_{only_mat}.npz')
    if os.path.exists(cache):
        z = np.load(cache); return z['pos'], z['nrm'], z['mask'], z['tri']
    pos, nrm, uv, idx, mat = load_mesh(gid)
    P = np.zeros((size, size, 3), np.float32); N = np.zeros((size, size, 3), np.float32)
    M = np.zeros((size, size), bool); T = np.full((size, size), -1, np.int32)
    # glTF: v = 0 is the top row of the image; wrap UVs into 0..1
    for t in range(len(idx)):
        if only_mat is not None and mat[t] != only_mat: continue
        a, b, c = idx[t]
        u = uv[[a, b, c]] * size
        off = np.floor(u.min(axis=0) / size) * size
        u = u - off
        x0 = max(int(np.floor(u[:, 0].min() - 0.5)), 0); x1 = min(int(np.ceil(u[:, 0].max() + 0.5)), size - 1)
        y0 = max(int(np.floor(u[:, 1].min() - 0.5)), 0); y1 = min(int(np.ceil(u[:, 1].max() + 0.5)), size - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (u[1, 1] - u[2, 1]) * (u[0, 0] - u[2, 0]) + (u[2, 0] - u[1, 0]) * (u[0, 1] - u[2, 1])
        if abs(d) < 1e-9: continue
        w0 = ((u[1, 1] - u[2, 1]) * (xs - u[2, 0]) + (u[2, 0] - u[1, 0]) * (ys - u[2, 1])) / d
        w1 = ((u[2, 1] - u[0, 1]) * (xs - u[2, 0]) + (u[0, 0] - u[2, 0]) * (ys - u[2, 1])) / d
        w2 = 1 - w0 - w1
        e = -0.35 / max(1.0, np.sqrt(abs(d)))  # conservative: half a texel of slack on small triangles
        inside = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not inside.any(): continue
        yy, xx = np.nonzero(inside); Y = yy + y0; X = xx + x0
        strict = (w0[yy, xx] >= 0) & (w1[yy, xx] >= 0) & (w2[yy, xx] >= 0)
        keep = strict | ~M[Y, X]
        Y, X, yy, xx = Y[keep], X[keep], yy[keep], xx[keep]
        W = np.stack([w0[yy, xx], w1[yy, xx], w2[yy, xx]], axis=1)
        P[Y, X] = W @ pos[[a, b, c]]
        n = W @ nrm[[a, b, c]]
        N[Y, X] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        M[Y, X] = True; T[Y, X] = t
    np.savez_compressed(cache, pos=P, nrm=N, mask=M, tri=T)
    return P, N, M, T

def dilate_fill(values, mask, rounds=12):
    """Spreads covered texels into uncovered neighbours (padding for bilinear filtering and mip-maps)."""
    v = values.copy(); m = mask.copy()
    for _ in range(rounds):
        if m.all(): break
        acc = np.zeros_like(v, dtype=np.float32); cnt = np.zeros(m.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sm = np.roll(m, (dy, dx), (0, 1)); sv = np.roll(v, (dy, dx), (0, 1))
            acc += sv * sm[..., None] if v.ndim == 3 else sv * sm
            cnt += sm
        new = (~m) & (cnt > 0)
        if v.ndim == 3: v[new] = (acc[new] / cnt[new][:, None]).astype(v.dtype)
        else: v[new] = (acc[new] / cnt[new]).astype(v.dtype)
        m |= new
    return v

def load_tex(gid, i):
    return np.asarray(Image.open(os.path.join(HERE, '..', 'glbtex', f'guitar_{gid}_{i}.webp')).convert('RGB')).astype(np.float32) / 255

if __name__ == '__main__':
    import sys
    for g in sys.argv[1:]:
        P, N, M, T = rasterise(g)
        print(g, 'coverage', M.mean())
