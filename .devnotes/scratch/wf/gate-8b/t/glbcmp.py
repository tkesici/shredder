import json,struct,hashlib,sys
def load(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; js=json.loads(b[20:20+n]); off=20+n; bl=struct.unpack('<I',b[off:off+4])[0]; bin_=b[off+8:off+8+bl]; return js,bin_
def acc(js,bin_,i):
    a=js['accessors'][i]; bv=js['bufferViews'][a['bufferView']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0); 
    return hashlib.md5(bin_[o:o+bv['byteLength']-a.get('byteOffset',0)]).hexdigest()[:8], a['count']
def summary(p):
    js,b=load(p); out=[]
    for m in js['meshes']:
        for pr in m['primitives']:
            out.append((m.get('name'), {k:acc(js,b,v) for k,v in pr['attributes'].items() if k in('POSITION','NORMAL','TEXCOORD_0')}, acc(js,b,pr['indices']) if 'indices' in pr else None))
    mats=[(m.get('name'),{k:v for k,v in m.items() if k not in('name',)}) for m in js.get('materials',[])]
    imgs=[(i.get('mimeType'), js['bufferViews'][i['bufferView']]['byteLength']) for i in js.get('images',[])]
    nodes=[(n.get('name'),n.get('translation'),n.get('rotation'),n.get('scale')) for n in js.get('nodes',[])]
    return out,mats,imgs,nodes,js.get('extensionsUsed')
a,b=sys.argv[1],sys.argv[2]
A=summary(a);B=summary(b)
pa={(x[0],k):v for x in A[0] for k,v in x[1].items()}; pb={(x[0],k):v for x in B[0] for k,v in x[1].items()}
print('positions same:', all(pa[k]==pb.get(k) for k in pa if k[1]=='POSITION') and len(pa)==len(pb), 'indices same:', [x[2] for x in A[0]]==[x[2] for x in B[0]], 'uv same:', all(pa[k]==pb.get(k) for k in pa if k[1]=='TEXCOORD_0'), 'normals same:', all(pa[k]==pb.get(k) for k in pa if k[1]=='NORMAL'), 'nodes same:', A[3]==B[3])
print(' imgs', A[2], '->', B[2]); 
for (n1,m1),(n2,m2) in zip(A[1],B[1]):
    if m1!=m2: print(' mat', n1, {k:(m1.get(k),m2.get(k)) for k in set(m1)|set(m2) if m1.get(k)!=m2.get(k)})
print(' ext', A[4], B[4])
