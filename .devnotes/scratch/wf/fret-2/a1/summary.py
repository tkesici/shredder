# One-line summary of a measure log: fail counts per check
import sys,re
for f in sys.argv[1:]:
    out=[]
    for line in open(f):
        m=re.match(r'(PASS|FAIL) (.*?)\s+(\d+) ok\s+(\d+) fail',line)
        if m: out.append(f"{m.group(2).split('(')[0].strip()[:22]}:{m.group(4)}")
        m=re.match(r'first-play.*median ([\d.]+) ms, p90 ([\d.]+) ms, max ([\d.]+)',line)
        if m: out.append(f"ms {m.group(1)}/{m.group(2)}/{m.group(3)}")
    print(f, ' | '.join(out))
