import sys, glob, os
from PIL import Image
import numpy as np
def stats(f):
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255
    l = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    mx = a.max(-1); mn = a.min(-1); sat = np.where(mx > 0.05, (mx - mn) / np.maximum(mx, 1e-3), 0)
    return dict(mean=l.mean(), med=float(np.median(l)), dark=float((l < 0.04).mean()), clip=float((mx > 0.98).mean()), sat=float(sat.mean()))
names = sys.argv[3:]
print(f"{'view':22s} | {'before mean/med/dark%/clip%/sat':38s} | after")
for n in names:
    b = stats(f'{sys.argv[1]}/{n}.jpg'); a = stats(f'{sys.argv[2]}/{n}.jpg')
    fmt = lambda s: f"{s['mean']:.3f} {s['med']:.3f} {100*s['dark']:5.1f} {100*s['clip']:5.2f} {s['sat']:.3f}"
    print(f"{n:22s} | {fmt(b):38s} | {fmt(a)}  ratio mean {a['mean']/b['mean']:.2f}")
