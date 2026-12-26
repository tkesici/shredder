# Compact summary of measure.json files: python3 msum.py file.json [file.json ...]
import json, sys, math, collections
def summ(fn):
    rows = json.load(open(fn)); six = [r for r in rows if r['guitar'] != 'bass']; bass = [r for r in rows if r['guitar'] == 'bass']
    o = collections.OrderedDict()
    o['poses'] = len(rows)
    o['fellBack'] = sum(1 for r in rows if r['fellBack'])
    o['ov>1 six'] = sum(r['overlap'] > 0.001 for r in six); o['ov>1.5 six'] = sum(r['overlap'] > 0.0015 for r in six); o['ov>3 six'] = sum(r['overlap'] > 0.003 for r in six); o['ovmax six'] = round(max(r['overlap'] for r in six)*1000, 1) if six else 0
    o['ov>1 bass'] = sum(r['overlap'] > 0.001 for r in bass); o['ovmax bass'] = round(max([r['overlap'] for r in bass] or [0])*1000, 1)
    fs = [f for r in rows for f in r['fingers']]
    o['pads'] = len([f for f in fs if not f['barre']])
    o['tgt>2.5'] = sum(1 for f in fs if not f['barre'] and f['targetErr'] > 0.0025)
    o['padOut'] = sum(1 for f in fs if not f['barre'] and not f['padInSpace'])
    o['gap>1'] = sum(1 for f in fs if f['gap'] > 0.001)
    o['sunk'] = sum(1 for f in fs if f['gapMin'] < -0.0015)
    o['pen>1'] = sum(r['pen'] > 0.001 for r in rows); o['penmax'] = round(max(r['pen'] for r in rows)*1000, 1)
    o['flex>65'] = sum(abs(r['wristFlex'])*180/math.pi > 65 for r in rows); o['flexmax'] = round(max(abs(r['wristFlex']) for r in rows)*180/math.pi)
    fl = sorted(abs(r['wristFlex'])*180/math.pi for r in rows); o['flexmed'] = round(fl[len(fl)//2]); o['flex>=59'] = sum(x >= 59 for x in fl)
    o['open<0'] = sum(1 for r in rows if r['openClear'] is not None and r['openClear'] < 0)
    o['muted<0'] = sum(1 for r in rows if r['mutedClear'] is not None and r['mutedClear'] < 0)
    o['thumbGap>1.5'] = sum(1 for r in rows if r['thumbGap'] is not None and r['thumbGap'] > 0.0015)
    idle = collections.Counter(); idleposes = 0; low = 0
    for r in rows:
        bad = False
        for f in r['idle']:
            c = f['clear']; a = [x*180/math.pi for x in f['angles']]; over = c is not None and c < 1e6
            k = 'hover' if over and a[1] > -8 else ('back' if a[1] <= -8 else 'beside'); idle[k] += 1; bad = bad or k != 'hover'
            if over and c < 0.004: low += 1
        idleposes += bad
    o['idle hover/back/beside'] = f"{idle['hover']}/{idle['back']}/{idle['beside']}"; o['idle bad poses'] = idleposes; o['idle<4mm'] = low
    ms = sorted(r['solveMs'] for r in rows); o['solve med/max ms'] = f"{ms[len(ms)//2]:.0f}/{ms[-1]:.0f}"
    return o
S = [summ(f) for f in sys.argv[1:]]
names = [f.split('/')[-1].replace('.json', '') for f in sys.argv[1:]]
print(f"{'':24s}" + ''.join(f"{n[:14]:>15s}" for n in names))
for k in S[0]: print(f"{k:24s}" + ''.join(f"{str(s[k]):>15s}" for s in S))
