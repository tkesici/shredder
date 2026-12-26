#!/bin/bash
# quick overlap measurement on a subset: msub.sh tag [chars] [guitars]
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node measure.cjs 5184 ${2:-alex,maya} ${3:-strat,classical} "A,B7,E,Em,Am,G,F,E5,A5,G5 (High),C,D" $PWD/ms_$1.json > ms_$1.log 2>&1
python3 - "$1" <<'PY'
import json, sys, collections
rows = json.load(open(f'ms_{sys.argv[1]}.json'))
by = collections.defaultdict(list)
for r in rows: by[r['chord']].append(r)
print('chord: overlaps mm per pose | worst targetErr mm | pads out of space | unmet')
for c, v in by.items():
    print(f"{c:10s} " + ' '.join(f"{r['overlap']*1000:4.1f}" for r in v) + ' | ' + f"{max([f['targetErr'] for r in v for f in r['fingers'] if not f['barre']] or [0])*1000:.1f}" + ' | ' + str(sum(1 for r in v for f in r['fingers'] if not f['barre'] and not f['padInSpace'])) + ' | ' + ' '.join(f"{r['solver']['unmet']:.0f}" for r in v) + (' FELLBACK' if any(r['fellBack'] for r in v) else ''))
print('poses', len(rows), '>1mm', sum(r['overlap']>0.001 for r in rows), '>1.5mm', sum(r['overlap']>0.0015 for r in rows), 'max', round(max(r['overlap'] for r in rows)*1000,1), 'wristFlex>65', sum(abs(r['wristFlex'])*57.3>65 for r in rows), 'pen>1', sum(r['pen']>0.001 for r in rows), 'gap>1', sum(1 for r in rows for f in r['fingers'] if f['gap']>0.001), 'open touched', sum(1 for r in rows if r['openClear'] is not None and r['openClear']<0), 'muted touched', sum(1 for r in rows if r['mutedClear'] is not None and r['mutedClear']<0))
PY
grep "first-play\|^errors\|rror" ms_$1.log | head -3
