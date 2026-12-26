# Reviewer's chord-change summary. usage: python3 sumC.py file.json ...  (groups by char/guitar/cam)
import json, sys, collections
for fn in sys.argv[1:]:
    rows = json.load(open(fn)); g = collections.defaultdict(list)
    for r in rows: g[(r['char'], r['guitar'], r['cam'])].append(r)
    for k, rs in g.items():
        below = below25 = drag = rise20 = 0; mesh = mesh3 = 0; meshmax = 0; risemax = 0; step = 0; lowmin = 0
        for r in rs:
            for f in r['fingers']:
                if not f['moving']: continue
                if f['minMid'] is not None and f['minMid'] < -0.001: below += 1
                if f['minMid'] is not None and f['minMid'] < -0.0025: below25 += 1
                if f['minMid'] is not None: lowmin = min(lowmin, f['minMid'])
                if f['through'] > 0: drag += 1
                if f['lift'] is not None:
                    risemax = max(risemax, f['lift']); rise20 += f['lift'] > 0.020
            extra = r['pen']['finger'] - r['penEnds']['finger']
            if extra > 0.001: mesh += 1
            if extra > 0.003: mesh3 += 1
            meshmax = max(meshmax, extra); step = max(step, r['maxAngleStepDeg'])
        print(f"{fn.split('/')[-1]:22s} {'/'.join(map(str,k)):24s} n={len(rs):3d} below>1mm {below:3d} (>2.5 {below25:2d}, min {lowmin*1000:5.1f}) drag {drag:3d} meshChg {mesh:2d} (>3 {mesh3:2d}, max {meshmax*1000:4.1f}) rise>20 {rise20:2d} max {risemax*1000:4.1f} step {step:5.1f}")
