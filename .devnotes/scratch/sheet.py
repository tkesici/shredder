import sys
from PIL import Image
out,cols=sys.argv[1],int(sys.argv[2]); ims=[Image.open(n).convert('RGB').resize((640,480)) for n in sys.argv[3:]]
S=Image.new('RGB',(640*cols,480*((len(ims)+cols-1)//cols)))
for i,im in enumerate(ims): S.paste(im,((i%cols)*640,(i//cols)*480))
S.save(out,quality=88)
