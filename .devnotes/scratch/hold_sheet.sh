#!/bin/bash
# usage: hold_sheet.sh out.jpg cols scale files...
out=$1; cols=$2; scale=$3; shift 3
python3 - "$out" "$cols" "$scale" "$@" <<'PY'
import sys
from PIL import Image, ImageDraw
out, cols, scale, files = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), sys.argv[4:]
ims=[]
for f in files:
    im=Image.open(f); im=im.resize((int(im.width*scale), int(im.height*scale)))
    d=ImageDraw.Draw(im); d.rectangle([0,0,im.width,12],fill=(0,0,0)); d.text((3,1), f.split('/')[-1][:-4], fill=(255,255,0)); ims.append(im)
w=ims[0].width; h=ims[0].height; rows=(len(ims)+cols-1)//cols
sheet=Image.new('RGB',(w*cols,h*rows))
for i,im in enumerate(ims): sheet.paste(im,((i%cols)*w,(i//cols)*h))
sheet.save(out,quality=88)
PY
