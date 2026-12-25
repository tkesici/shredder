import sys
from PIL import Image, ImageDraw
out=sys.argv[1]; cols=int(sys.argv[2]); files=sys.argv[3:]
ims=[Image.open(f) for f in files]; w,h=ims[0].size; s=float(__import__('os').environ.get('S','0.6')); w2,h2=int(w*s),int(h*s)
rows=(len(ims)+cols-1)//cols; sh=Image.new('RGB',(cols*w2,rows*h2))
for i,(im,f) in enumerate(zip(ims,files)):
    im=im.resize((w2,h2)); d=ImageDraw.Draw(im); d.text((4,h2-14),f.split('/')[-1],fill=(255,255,0)); sh.paste(im,((i%cols)*w2,(i//cols)*h2))
sh.save(out,quality=88)
