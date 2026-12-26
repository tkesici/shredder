# What got worse/better between two measure files: python3 mdiff.py base.json new.json
import json, sys, math
a = {(r['char'],r['guitar'],r['chord']): r for r in json.load(open(sys.argv[1]))}
b = {(r['char'],r['guitar'],r['chord']): r for r in json.load(open(sys.argv[2]))}
mm = lambda v: round(v*1000, 1)
worse = []; better = 0
for k in b:
    x, y = a[k], b[k]; notes = []
    if y['openClear'] is not None and y['openClear'] < 0 and (x['openClear'] is None or y['openClear'] < x['openClear'] - 0.0003): notes.append(f"open {mm(y['openClear'])} (was {mm(x['openClear']) if x['openClear'] is not None else None})")
    if y['mutedClear'] is not None and y['mutedClear'] < 0 and (x['mutedClear'] is None or y['mutedClear'] < x['mutedClear'] - 0.001): notes.append(f"muted {mm(y['mutedClear'])} (was {mm(x['mutedClear']) if x['mutedClear'] is not None else None})")
    if y['pen'] > 0.001 and y['pen'] > x['pen'] + 0.0005: notes.append(f"pen {mm(y['pen'])} slot {y['penSlot']} (was {mm(x['pen'])})")
    if y['overlap'] > 0.0015 and y['overlap'] > x['overlap'] + 0.0005: notes.append(f"overlap {mm(y['overlap'])} {y['overlapPair']} (was {mm(x['overlap'])})")
    if y['fellBack'] and not x['fellBack']: notes.append('FELL BACK (new)')
    if abs(y['wristFlex']) > abs(x['wristFlex']) + 5/57.3 and abs(y['wristFlex'])*57.3 > 60: notes.append(f"flex {round(abs(y['wristFlex'])*57.3)} (was {round(abs(x['wristFlex'])*57.3)})")
    for f in y['fingers']:
        g = [q for q in x['fingers'] if q['f'] == f['f']]
        if f['gap'] > 0.001 and (not g or f['gap'] > g[0]['gap'] + 0.0003): notes.append(f"gap f{f['f']+1} {mm(f['gap'])}")
        if not f['barre'] and f['targetErr'] > 0.0025: notes.append(f"target f{f['f']+1} {mm(f['targetErr'])}")
    if y['thumbGap'] is not None and y['thumbGap'] > 0.0015 and (x['thumbGap'] is None or y['thumbGap'] > x['thumbGap'] + 0.0005): notes.append(f"thumb gap {mm(y['thumbGap'])}")
    for f in y['idle']:
        if f['clear'] is not None and f['clear'] < 0.004:
            g = [q for q in x['idle'] if q['f'] == f['f']]
            if not g or g[0]['clear'] is None or f['clear'] < g[0]['clear'] - 0.0005: notes.append(f"idle f{f['f']+1} clear {mm(f['clear'])}")
    if notes: worse.append('/'.join(k) + ': ' + '; '.join(notes))
    if x['fellBack'] and not y['fellBack']: better += 1
print(len(worse), 'poses with something worse:'); print('\n'.join('  ' + w for w in worse))
print('no longer falling back:', better)
