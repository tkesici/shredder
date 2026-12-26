import json, sys, math, collections
for fn in sys.argv[1:]:
    rows = json.load(open(fn)); cnt = collections.Counter(); poses = collections.Counter(); bych = collections.defaultdict(collections.Counter); ex = collections.defaultdict(list); byf = collections.Counter()
    for r in rows:
        if r.get('fellBack'): pass
        bad = False
        for f in r['idle']:
            c = f['clear']; a = [x*180/math.pi for x in f['angles']]
            over = c is not None and c < 1e6
            kind = 'hover' if over and a[1] > -8 else ('bentback' if a[1] <= -8 else 'beside')
            cnt[kind] += 1; bych[r['char']][kind] += 1
            if kind != 'hover': bad = True; byf[(kind, f['f']+1)] += 1; ex[kind].append(f"{r['char']}/{r['guitar']}/{r['chord']} f{f['f']+1} {[round(x) for x in a]}")
        if bad: poses[r['char']] += 1
    print(fn.split('/')[-1], dict(cnt), '| poses with a finger beside the neck or bent back, by char:', dict(poses), 'of', len(rows)//max(1,len(set(r['char'] for r in rows))), 'each')
    print('   by finger:', sorted(byf.items()))
    for k, v in ex.items(): print('  ', k, v[:6])
