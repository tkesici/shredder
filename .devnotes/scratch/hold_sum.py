import sys,json
rows=[]; cur=None
for line in open(sys.argv[1]):
    line=line.rstrip()
    if line.startswith('   PEN'):
        pen=json.loads(line[7:]); cur['pen']=pen; rows.append(cur)
    elif '{' in line and not line.startswith('ERR'):
        k,j=line.split(' ',1); cur={'k':k,**json.loads(j)}
    elif line: print('LOG',line[:200])
bad=0
for r in rows:
    tips=[t[0] for t in r['tipAboveString']]
    flags=[]
    pen={k:v for k,v in r['pen'].items() if v['max']>=0.004}
    if pen: flags.append('PEN '+' '.join(f"{k}:{v['max']*1000:.0f}mm/{v['n']}" for k,v in pen.items()))
    if abs(r['pickTip'][2])>1.5: flags.append(f"pickZ {r['pickTip'][2]}")
    if min(tips)<3 or sorted(tips)[2]>12: flags.append(f"tips {tips}")
    if r['lWrist']>62 or r['rWrist']>55: flags.append(f"wrist {r['lWrist']}/{r['rWrist']}")
    if r['lElbow']<20 or r['rElbow']<20: flags.append(f"elbowStraight {r['lElbow']}/{r['rElbow']}")
    if flags: bad+=1; print(r['k'].ljust(26), ' | '.join(flags))
print(len(rows),'rows',bad,'flagged')
