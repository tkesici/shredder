#!/usr/bin/env python3
"""pairs.py out.jpg cellW crop(x0,y0,x1,y1 fractions or 'full') name1 name2 ... : rows of trunk|cand (|diff x4) with labels; prints mad/clip."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
G = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-6a/out'
out, cw, crop = sys.argv[1], int(sys.argv[2]), sys.argv[3]; names = sys.argv[4:]
rows = []
for n in names:
    a = Image.open(f'{G}/trunk/{n}.jpg').convert('RGB'); b = Image.open(f'{G}/cand/{n}.jpg').convert('RGB')
    if crop != 'full':
        x0, y0, x1, y1 = [float(v) for v in crop.split(',')]; W, H = a.size; box = (int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)); a = a.crop(box); b = b.crop(box)
    A = np.asarray(a).astype(np.int16); B = np.asarray(b).astype(np.int16)
    d = np.abs(A - B); mad = d.mean(); ca = (A.max(2) >= 250).mean() * 100; cb = (B.max(2) >= 250).mean() * 100
    print(f'{n:40s} mad {mad:6.2f}  clip trunk {ca:5.2f}%  cand {cb:5.2f}%  meanL {A.mean():6.1f} {B.mean():6.1f}')
    diff = Image.fromarray(np.clip(d.max(2) * 4, 0, 255).astype(np.uint8)).convert('RGB')
    rows.append((n, a, b, diff))
ch = int(cw * rows[0][1].height / rows[0][1].width)
sheet = Image.new('RGB', (3 * cw, len(rows) * ch), (20, 20, 20)); dr = ImageDraw.Draw(sheet)
for i, (n, a, b, d) in enumerate(rows):
    for j, im in enumerate((a, b, d)):
        sheet.paste(im.resize((cw, ch)), (j * cw, i * ch))
    lab = n + '  trunk | cand | diff x4'
    dr.rectangle([0, i * ch, 7 * len(lab) + 6, i * ch + 13], fill=(0, 0, 0)); dr.text((3, i * ch + 1), lab, fill=(255, 255, 0))
sheet.save(out, quality=88); print('wrote', out, sheet.size)
