import json,sys,math
for fn in sys.argv[1:]:
    rows=json.load(open(fn))
    hi=[];lo=[];claw=[];n=0
    for r in rows:
        who=f"{r['char']}/{r['guitar']}/{r['chord']}"
        for f in r['idle']:
            n+=1
            c=f['clear']
            if c is None or c>1e6: continue
            if c>0.015: hi.append((c*1000,who,f['f']+1,[round(a*180/math.pi) for a in f['angles']]))
            if c<0.004: lo.append((c*1000,who,f['f']+1))
        for f in r['fingers']:
            a=[x*180/math.pi for x in f['angles']]
            if a[1]<=-12 and a[2]>=88: claw.append((who,f['f']+1,[round(x) for x in a]))
    ov=[r for r in rows if r['overlap']>0.001]
    print(fn.split('/')[-1], 'idle fingers',n,'| >15mm:',len(hi),'| <4mm:',len(lo),'| clawed fretting fingers:',len(claw),'| overlap>1mm poses:',len(ov), 'max %.1f'%(max(r['overlap'] for r in rows)*1000))
    hi.sort(reverse=True)
    for h in hi[:12]: print('   high %.1f mm %s f%d angles %s'%h)
    by={}
    for r in ov:
        k=r['overlapPair']; by[k]=by.get(k,0)+1
    print('   overlap pairs:',sorted(by.items(),key=lambda x:-x[1])[:10])
