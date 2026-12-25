#!/usr/bin/env python3
"""Contact sheet: sheet.py out.jpg cols cellWidth img1 img2 ...  (labels = file names)"""
import sys, os
from PIL import Image, ImageDraw
out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
ch = int(cw * ims[0].height / ims[0].width); rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), (20, 20, 20)); d = ImageDraw.Draw(sheet)
for i, (im, f) in enumerate(zip(ims, files)):
    x, y = (i % cols) * cw, (i // cols) * ch
    sheet.paste(im.resize((cw, ch)), (x, y))
    d.rectangle([x, y, x + 8 * len(os.path.basename(f)) + 6, y + 14], fill=(0, 0, 0)); d.text((x + 3, y + 1), os.path.basename(f), fill=(255, 255, 0))
sheet.save(out, quality=86); print('wrote', out, sheet.size)
