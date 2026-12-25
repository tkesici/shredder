import json,sys
N=['index','middle','ring','little','thumb']
def idx(f): 
    d={}
    for r in json.load(open(f)): d[(r['ctx'],r['guitar'],r['chord'])]=r
    return d
T=idx(sys.argv[1]); C=idx(sys.argv[2]); guitars=sys.argv[3].split(',')
def desc(r):
    out=[]
    for f in r['idle']:
        a=r['angles'][f['f']]
        clr = 'n/a' if f.get('clear') is None else f"{f['clear']*1000:.1f}"
        out.append(f"{N[f['f']]}:{'over' if f['over']>0 else 'OFF'} clr {clr} k{a['knuckle']:.0f} m{a['middle']:.0f}")
    return '; '.join(out)
stats={}
for (c,gg,ch),r in C.items():
    t=T.get((c,gg,ch))
    if not t: continue
    dt,dc=desc(t),desc(r)
    for nm,rr in (('T',t),('C',r)):
        for f in rr['idle']:
            k=(nm,c); s=stats.setdefault(k,{'n':0,'off':0,'lt2':0,'lt4':0,'gt12':0,'gt15':0,'neg':0,'max':0})
            s['n']+=1
            if f['over']<=0: s['off']+=1
            elif f.get('clear') is not None:
                cl=f['clear']*1000
                s['lt2']+=cl<2; s['lt4']+=cl<4; s['gt12']+=cl>12.5; s['gt15']+=cl>16; s['neg']+=cl<0; s['max']=max(s['max'],round(cl,1))
    if gg in guitars and (dt.count('OFF')!=dc.count('OFF') or r['fellBack']!=t['fellBack']):
        print(f" {c:4s} {gg:9s} {ch:10s} T[{'FB ' if t['fellBack'] else ''}{dt}]\n {'':25s} C[{'FB ' if r['fellBack'] else ''}{dc}]")
for k in sorted(stats): print(k,stats[k])
