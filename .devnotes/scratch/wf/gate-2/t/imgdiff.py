import sys, os
from PIL import Image
import numpy as np
a_dir,b_dir=sys.argv[1],sys.argv[2]
names=sorted(f for f in os.listdir(a_dir) if f.endswith('.jpg') and os.path.exists(os.path.join(b_dir,f)))
print(f"{'view':24s} meanT  meanC  ratio | mean|d| p99|d| max|d| | %px >4/255 >12/255 >30/255 | darker-in-cand% brighter%   where (bbox of >12 px, in % of frame)")
for n in names:
    A=np.asarray(Image.open(os.path.join(a_dir,n)).convert('RGB')).astype(np.float32); B=np.asarray(Image.open(os.path.join(b_dir,n)).convert('RGB')).astype(np.float32)
    if A.shape!=B.shape: print(n,'shape differs',A.shape,B.shape); continue
    la=A@np.array([0.2126,0.7152,0.0722]); lb=B@np.array([0.2126,0.7152,0.0722]); d=lb-la; ad=np.abs(d)
    m=ad>12; bbox=''
    if m.any():
        ys,xs=np.where(m); h,w=m.shape; bbox=f"x {100*xs.min()//w}-{100*xs.max()//w} y {100*ys.min()//h}-{100*ys.max()//h}"
    print(f"{n[:-4]:24s} {la.mean()/255:.3f}  {lb.mean()/255:.3f}  {lb.mean()/max(la.mean(),1e-3):.3f} | {ad.mean():5.2f} {np.percentile(ad,99):5.1f} {ad.max():5.0f} | {100*(ad>4).mean():6.2f} {100*(ad>12).mean():6.2f} {100*(ad>30).mean():6.2f} | {100*(d<-12).mean():5.2f} {100*(d>12).mean():5.2f}   {bbox}")
