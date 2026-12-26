# pairs.py out.jpg cols cell dirA dirB name... : trunk | cand contact sheet; optional crop via name@x0,y0,x1,y1 (fractions)
import os, sys
from PIL import Image, ImageDraw
out, cols, cell, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
R = '/tmp/claude-0/s/767637191183/scratchpad/wf/mat-review/out'
ims = []
for spec in sys.argv[6:]:
    n, _, crop = spec.partition('@')
    pa, pb = f'{R}/{a}/{n}.jpg', f'{R}/{b}/{n}.jpg'
    if not (os.path.exists(pa) and os.path.exists(pb)): print('missing', n); continue
    A, B = Image.open(pa), Image.open(pb)
    if crop:
        x0, y0, x1, y1 = [float(v) for v in crop.split(',')]
        box = (int(x0 * A.width), int(y0 * A.height), int(x1 * A.width), int(y1 * A.height)); A, B = A.crop(box), B.crop(box)
    h = int(cell * A.height / A.width)
    im = Image.new('RGB', (cell * 2 + 4, h + 13), 'black'); im.paste(A.resize((cell, h), Image.LANCZOS), (0, 13)); im.paste(B.resize((cell, h), Image.LANCZOS), (cell + 4, 13))
    ImageDraw.Draw(im).text((2, 1), n + '   trunk | cand', fill='yellow'); ims.append(im)
rows = (len(ims) + cols - 1) // cols; W = ims[0].width; H = max(i.height for i in ims)
sh = Image.new('RGB', (cols * (W + 6), rows * (H + 6)), (40, 40, 40))
for i, im in enumerate(ims): sh.paste(im, ((i % cols) * (W + 6), (i // cols) * (H + 6)))
sh.save(out, quality=90); print(out, sh.size, len(ims))
