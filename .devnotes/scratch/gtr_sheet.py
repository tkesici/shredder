import sys
from PIL import Image
# usage: gtr_sheet.py out.jpg cols img...
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f) for f in files]
w = max(i.width for i in ims); rows = (len(ims) + cols - 1) // cols
hs = [max(i.height for i in ims[r*cols:(r+1)*cols]) for r in range(rows)]
sheet = Image.new('RGB', (w * cols, sum(hs)), (0, 0, 0)); y = 0
for r in range(rows):
    for c, im in enumerate(ims[r*cols:(r+1)*cols]): sheet.paste(im, (c * w, y))
    y += hs[r]
sheet.save(out, quality=90)
