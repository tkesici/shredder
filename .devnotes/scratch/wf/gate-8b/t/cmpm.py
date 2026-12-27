import re,sys
def parse(p):
    d={}
    for l in open(p):
        m=re.match(r'(PASS|FAIL) (.+?)\s+(\d+) ok\s+(\d+) fail\s+worst: (\S+)',l)
        if m: d[m.group(2).strip()]=(int(m.group(4)),m.group(5))
    return d
a,b=parse(sys.argv[1]),parse(sys.argv[2])
for k in a:
    fa,wa=a[k]; fb,wb=b.get(k,(None,None))
    flag = 'WORSE' if fb is not None and fa>fb else ('better' if fb is not None and fa<fb else '')
    print(f"{k[:48]:48s} cand {fa:4d} (worst {wa:>7s}) | trunk {fb!s:>4s} (worst {wb!s:>7s}) {flag}")
