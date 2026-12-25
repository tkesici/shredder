"""cmp.py dirA dirB [names...] — per-picture difference of two looks.cjs runs: mean abs diff, share of pixels differing by > 8/255 and > 24/255."""
import sys, os
from PIL import Image
import numpy as np
a, b = sys.argv[1], sys.argv[2]
names = sys.argv[3:] or sorted(f for f in os.listdir(a) if f.endswith('.jpg') and os.path.exists(os.path.join(b, f)))
for n in names:
    x = np.asarray(Image.open(os.path.join(a, n)).convert('RGB')).astype(int); y = np.asarray(Image.open(os.path.join(b, n)).convert('RGB')).astype(int)
    if x.shape != y.shape: print(f'{n:22s} size differs {x.shape} {y.shape}'); continue
    d = np.abs(x - y).max(axis=2)
    print(f'{n:22s} mean {d.mean():6.2f}  >8: {100*(d>8).mean():6.2f} %  >24: {100*(d>24).mean():6.2f} %  max {d.max()}')
