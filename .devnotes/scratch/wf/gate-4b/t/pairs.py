#!/usr/bin/env python3
"""pairs.py out.jpg cellWidth cols dirT dirC name...  -> sheet of trunk|candidate pairs (T left, C right), label on each."""
import sys, os
from PIL import Image, ImageDraw
out, cw, cols, dt, dc = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]; names = sys.argv[6:]
ims = []
for n in names:
    for lab, d in (('T', dt), ('C', dc)):
        f = f"{d}/{n}.jpg"
        if os.path.exists(f): ims.append((f"{lab} {n}", Image.open(f).convert('RGB')))
        else: ims.append((f"{lab} {n} MISSING", Image.new('RGB', (960, 600), (60, 0, 0))))
crop = os.environ.get('CROP')
if crop:
    x0, y0, x1, y1 = [float(v) for v in crop.split(',')]
    ims = [(l, im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))) for l, im in ims]
ch = int(cw * ims[0][1].height / ims[0][1].width); per = cols * 2; rows = (len(ims) + per - 1) // per
sheet = Image.new('RGB', (per * cw, rows * ch), (20, 20, 20)); d = ImageDraw.Draw(sheet)
for i, (lab, im) in enumerate(ims):
    x, y = (i % per) * cw, (i // per) * ch
    sheet.paste(im.resize((cw, ch)), (x, y)); d.rectangle([x, y, x + 7 * len(lab) + 6, y + 13], fill=(0, 0, 0)); d.text((x + 3, y + 1), lab, fill=(255, 255, 0) if lab[0] == 'C' else (120, 255, 255))
sheet.save(out, quality=88); print('wrote', out, sheet.size)
