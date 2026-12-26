import json,sys,re
def load(f): return json.load(open(f))
def lines(log):
    out={}
    for l in open(log):
        m=re.match(r'(PASS|FAIL) (.{42}) +(\d+) ok +(\d+) fail +worst: (.*)',l.rstrip())
        if m: out[m.group(2).strip()]=(int(m.group(4)),m.group(5)[:90])
    return out
a=lines(sys.argv[1]); b=lines(sys.argv[2])
for k in a:
    fa,wa=a[k]; fb,wb=b.get(k,(None,''))
    flag='' if fb is None or fa==fb else (' WORSE' if fa>fb else ' better')
    print(f"{k[:40]:40s} cand {fa:4d} | trunk {fb if fb is not None else '-':>4} {flag}\n     cand: {wa}\n    trunk: {wb[:90]}")
A=load(sys.argv[3]); B=load(sys.argv[4])
def cnt(R,t): return sum(1 for r in R if r['overlap']>t)
print('overlap >1.5mm', cnt(A,.0015), cnt(B,.0015), ' >3mm', cnt(A,.003), cnt(B,.003), ' max', round(max(r['overlap'] for r in A)*1000,1), round(max(r['overlap'] for r in B)*1000,1))
print('unsettled/searching at measure (cand):', sum(1 for r in A if r.get('searching') or r.get('prog',1)<1), 'max settle frames', max(r.get('settle',0) for r in A))
