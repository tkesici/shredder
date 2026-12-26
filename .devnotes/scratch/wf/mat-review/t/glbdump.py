import json,struct,sys,io,os
from PIL import Image
import numpy as np
def load(p):
    b=open(p,'rb').read()
    l=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+l]); off=20+l
    bl=struct.unpack('<I',b[off:off+4])[0]; bin_=b[off+8:off+8+bl]
    return j,bin_
def img(j,bin_,i):
    bv=j['bufferViews'][j['images'][i]['bufferView']]
    return Image.open(io.BytesIO(bin_[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']]))
for p in sys.argv[1:]:
    j,bin_=load(p); print('==',p)
    for m in j['materials']:
        pb=m.get('pbrMetallicRoughness',{})
        def tex(t):
            if not t: return None
            tt=j['textures'][t['index']]; return tt.get('source', tt.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))
        mr=tex(pb.get('metallicRoughnessTexture'))
        print(' mat',m.get('name'),'mf',pb.get('metallicFactor'),'rf',pb.get('roughnessFactor'),'base',tex(pb.get('baseColorTexture')),'mr',mr,'occ',tex(m.get('occlusionTexture')),'nor',tex(m.get('normalTexture')),'ext',list(m.get('extensions',{}).keys()))
        if mr is not None:
            a=np.asarray(img(j,bin_,mr).convert('RGB')).astype(float)/255
            g=a[...,1]*pb.get('roughnessFactor',1); bm=a[...,2]*pb.get('metallicFactor',1)
            print('   rough pct5/50/95 %.3f %.3f %.3f  metal pct50/90/99 %.3f %.3f %.3f  frac metal>0.5 %.3f'%(*np.percentile(g,[5,50,95]),*np.percentile(bm,[50,90,99]),(bm>0.5).mean()))
