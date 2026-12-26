import json, sys, collections
files = sys.argv[1:]
T = []
for fn in files:
    rows = json.load(open(fn)); by = collections.defaultdict(list)
    for r in rows:
        if r['guitar'] != 'bass': by[r['chord']].append(r['overlap']*1000)
    T.append(by)
print('six-string, per chord: n>1.5 / max   ' + '   '.join(f.split('/')[-1][:12] for f in files))
for c in T[0]:
    print(f"{c:10s} " + '   '.join(f"{sum(x>1.5 for x in t[c]):2d} / {max(t[c]):4.1f}" for t in T))
