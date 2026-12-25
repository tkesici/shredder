#!/usr/bin/env python3
"""Before/after sheet: pair.py out.jpg cellWidth beforeDir afterDir name1 name2 ...  (each row: before | after)"""
import sys, os
from PIL import Image, ImageDraw
out, cw, bdir, adir = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]; names = sys.argv[5:]
cols = 2 if len(names) <= 4 else 4
first = Image.open(os.path.join(adir, names[0] + '.jpg'))
ch = int(cw * first.height / first.width)
rows = (len(names) * 2 + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), (20, 20, 20)); d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    for j, (tag, dr) in enumerate((('before', bdir), ('after', adir))):
        k = i * 2 + j; x, y = (k % cols) * cw, (k // cols) * ch
        f = os.path.join(dr, n + '.jpg')
        if os.path.exists(f): sheet.paste(Image.open(f).convert('RGB').resize((cw, ch)), (x, y))
        label = f'{n} {tag}'
        d.rectangle([x, y, x + 7 * len(label) + 6, y + 14], fill=(0, 0, 0)); d.text((x + 3, y + 1), label, fill=(255, 255, 0))
sheet.save(out, quality=88); print('wrote', out, sheet.size)
