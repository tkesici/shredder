import numpy as np
from PIL import Image
from raster import rasterise, load_tex

def ortho(P, N, M, color, front=True, ppm=1100, pad=0.02, ylim=0.22):
    """Splat texels facing +Z (front) or -Z (back) into an X/Y picture; nearest-to-viewer texel wins."""
    sel = M & ((N[..., 2] > 0.15) if front else (N[..., 2] < -0.15))
    p = P[sel]; c = color[sel]
    xmin, xmax = P[M][:, 0].min() - pad, P[M][:, 0].max() + pad
    W = int((xmax - xmin) * ppm); H = int(2 * ylim * ppm)
    img = np.zeros((H, W, 3), np.float32); zb = np.full((H, W), -9.0, np.float32)
    X = ((p[:, 0] - xmin) * ppm).astype(int); Y = ((ylim - p[:, 1]) * ppm).astype(int)
    if not front: X = W - 1 - X
    z = p[:, 2] if front else -p[:, 2]
    ok = (X >= 0) & (X < W) & (Y >= 0) & (Y < H)
    order = np.argsort(z[ok])
    X, Y, c, z = X[ok][order], Y[ok][order], c[ok][order], z[ok][order]
    for dy in (0, 1):
        for dx in (0, 1):
            yy = np.clip(Y + dy, 0, H - 1); xx = np.clip(X + dx, 0, W - 1)
            img[yy, xx] = c; zb[yy, xx] = z
    return img

def save(img, path):
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(path, quality=90)

if __name__ == '__main__':
    import sys
    for g in sys.argv[1:]:
        P, N, M, T = rasterise(g)
        d = load_tex(g, 0)
        f = ortho(P, N, M, d, True); b = ortho(P, N, M, d, False)
        save(np.concatenate([f, b], axis=0), f'view_{g}.jpg')
        print(g, f.shape)
