#!/usr/bin/env python3
"""cmp.py <dir> [<dir> ...] — luma statistics of views2.cjs runs side by side (from each run's log.json, lossless).
Per view and run: mean / median luma, share of pixels with luma < 0.04 (dark%), share with max channel <= 2/255 (le2%).
Runs that carry a neutral-grade twin of each frame also print dark% and le2% of that twin (plain)."""
import json, sys, os
runs = [(os.path.basename(d.rstrip('/')), json.load(open(os.path.join(d, 'log.json')))) for d in sys.argv[1:]]
names = [n for n in runs[0][1]['stats'] if all(n in r[1]['stats'] for r in runs)]
head = f"{'view':20s}"
for tag, r in runs:
    head += f" | {tag + ' mean  med  dark%  le2%':30s}" + ("  plain dark% le2%" if r.get('plain') else '')
print(head)
for n in names:
    line = f"{n:20s}"
    for tag, r in runs:
        s = r['stats'][n]
        line += f" | {s['mean']:.3f} {s['med']:.3f} {s['dark']:5.1f} {s['le2']:5.1f}".ljust(33)
        p = r.get('plain', {}).get(n)
        if r.get('plain'):
            line += f"  {p['dark']:5.1f} {p['le2']:5.1f}    " if p else ' ' * 17
    print(line)
if len(runs) >= 2:
    print('\nplayer views (tps, pov) vs first run: mean ratio / median ratio')
    base = runs[0][1]['stats']
    for n in names:
        if not (n.endswith('_tps') or n.endswith('_pov')) or n.startswith('hype'):
            continue
        line = f"{n:20s}"
        for tag, r in runs[1:]:
            s = r['stats'][n]
            line += f" | {tag}: {s['mean'] / base[n]['mean']:.2f} / {s['med'] / max(base[n]['med'], 1e-4):.2f}"
        print(line)
