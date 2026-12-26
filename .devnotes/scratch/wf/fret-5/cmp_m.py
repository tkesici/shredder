import json, sys
a=json.load(open(sys.argv[1])); b=json.load(open(sys.argv[2]))
kb={(r['char'],r['guitar'],r['chord']):r for r in b}
print('pen > 1 mm in', sys.argv[1], '(with', sys.argv[2], 'value):')
for r in a:
    k=(r['char'],r['guitar'],r['chord']); o=kb[k]
    if (r['pen'] or 0) > 0.001: print('  ', *k, 'pen %.2f mm slot %s | other %.2f'%(r['pen']*1000, r['penSlot'], (o['pen'] or 0)*1000))
print('fellBack/idle differences:')
for r in a:
    k=(r['char'],r['guitar'],r['chord']); o=kb[k]
    if r['fellBack']!=o['fellBack'] or r['idle']!=o['idle']: print('  ', *k, 'fellBack', r['fellBack'], o['fellBack'], 'idle', r['idle'], o['idle'])
import statistics
print('wrist flex median/max: %s %.1f/%.1f | %s %.1f/%.1f'%(sys.argv[1], statistics.median(r['wristFlex'] for r in a), max(r['wristFlex'] for r in a), sys.argv[2], statistics.median(r['wristFlex'] for r in b), max(r['wristFlex'] for r in b)))
print('flex > 80:', sum(1 for r in a if r['wristFlex']>80), '> 90:', sum(1 for r in a if r['wristFlex']>90))
