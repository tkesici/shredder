import json,sys,glob,collections
# own summary of runC2 rows: string cuts (moving finger through >1 mm), mesh cuts (finger pen >1 mm beyond ends), palm, worst step, deepest
def summ(files):
    g=collections.defaultdict(list)
    for f in files:
        for r in json.load(open(f)): g[(r['char'],r['guitar'])].append(r)
    out={}
    for k,rows in g.items():
        mv=[x for r in rows for x in r['fingers'] if x['moving'] and x['lift'] is not None]
        th=[x['through'] for x in mv if x['through']>0.001]
        mesh=[r['pen']['finger'] for r in rows if r['pen']['finger']>0.001 and r['pen']['finger']-r['penEnds']['finger']>0.0005]
        palm=[r for r in rows if r['pen']['palm']>0.001 and r['pen']['palm']-r['penEnds']['palm']>0.0005]
        out[k]=dict(n=len(rows),below=len(th),bmax=round(max(th or [0])*1000,1),mesh=len(mesh),mmax=round(max(mesh or [0])*1000,1),palm=len(palm),step=max(r['maxAngleStepDeg'] for r in rows),rise=round(max(x['lift'] for x in mv)*1000,1))
    return out
c=summ(glob.glob(sys.argv[1])); t=summ(glob.glob(sys.argv[2]))
for k in sorted(c):
    a=c[k]; b=t.get(k,{})
    print(f"{k[0]}/{k[1]:10s} n{a['n']} | cand below {a['below']}({a['bmax']}) mesh {a['mesh']}({a['mmax']}) palm {a['palm']} rise {a['rise']} step {a['step']} || trunk below {b.get('below')}({b.get('bmax')}) mesh {b.get('mesh')}({b.get('mmax')}) palm {b.get('palm')} rise {b.get('rise')} step {b.get('step')}")
