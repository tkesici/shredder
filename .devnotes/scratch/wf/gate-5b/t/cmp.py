#!/usr/bin/env python3
"""cmp.py dirA dirB — per-picture difference between two tours (mean abs diff over RGB 0..255, share of pixels differing by > 24, worst 32x32 block mean)."""
import sys, os, numpy as np
from PIL import Image
a, b = sys.argv[1], sys.argv[2]
def load(f): return np.asarray(Image.open(f).convert('RGB')).astype(np.int16)
def d(x, y):
    df = np.abs(x - y).mean(axis=2); h, w = df.shape; bl = df[:h // 32 * 32, :w // 32 * 32].reshape(h // 32, 32, w // 32, 32).mean(axis=(1, 3))
    return df.mean(), 100.0 * (df > 24).mean(), bl.max()
rows = []
for f in sorted(os.listdir(a)):
    if not f.endswith('.jpg') or not os.path.exists(os.path.join(b, f)): continue
    x, y = load(os.path.join(a, f)), load(os.path.join(b, f))
    if x.shape != y.shape: print(f, 'SHAPE', x.shape, y.shape); continue
    rows.append((f, *d(x, y)))
for f, m, p, w in rows: print(f"{f:32s} mean {m:5.2f}  >24: {p:5.2f} %  worst block {w:6.1f}")
print('--- noise reference (same build, same state, rendered again)')
for lab, dr in (('A', a), ('B', b)):
    for c in range(4):
        f1, f2 = os.path.join(dr, f'full_hall_{c}.jpg'), os.path.join(dr, f'again_full_hall_{c}.jpg')
        if os.path.exists(f1) and os.path.exists(f2): m, p, w = d(load(f1), load(f2)); print(f"{lab} full_hall_{c} vs again: mean {m:5.2f}  >24: {p:5.2f} %  worst block {w:6.1f}")
