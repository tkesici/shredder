import json, sys, math, collections
rows = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'measure.json'))
for r in rows:
    for f in r['fingers']:
        for k in ('gap', 'gapMin'):
            if f.get(k) is None: f[k] = 0.05
deg = lambda r: r * 180 / math.pi
def norm(a):
    while a > math.pi: a -= 2 * math.pi
    while a < -math.pi: a += 2 * math.pi
    return a
checks = collections.OrderedDict()
def add(name, bad, r, extra=''):
    c = checks.setdefault(name, {'n': 0, 'bad': 0, 'char': collections.Counter(), 'guitar': collections.Counter(), 'chord': collections.Counter(), 'ex': []})
    c['n'] += 1
    if bad:
        c['bad'] += 1; c['char'][r['char']] += 1; c['guitar'][r['guitar']] += 1; c['chord'][r['chord']] += 1
        if len(c['ex']) < 400: c['ex'].append(f"{r['char']}/{r['guitar']}/{r['chord']} {extra}")
slotname = lambda s: ['I0','I1','I2','M0','M1','M2','R0','R1','R2','L0','L1','L2','T0','T1','T2','palm'][s] if s is not None and s >= 0 else '?'
for r in rows:
    for f in r['fingers']:
        tag = f"f{f['f']+1}"
        if not f['barre']:
            add('target>2.5', f['targetErr'] > 0.0025, r, f"{tag} {f['targetErr']*1000:.1f}")
            add('gap>1', f['gap'] > 0.001, r, f"{tag} {f['gap']*1000:.1f}")
            add('sunk<-1.5', f['gapMin'] < -0.0015, r, f"{tag} {f['gapMin']*1000:.1f}")
            add('lean>60', deg(f['lean']) > 60, r, f"{tag} {deg(f['lean']):.0f}")
        else:
            add('barre gap>1', f['gap'] > 0.001, r, f"{tag} {f['gap']*1000:.1f}")
            add('barre sunk<-1.5', f['gapMin'] < -0.0015, r, f"{tag} {f['gapMin']*1000:.1f}")
            add('barre outside space', not f['inSpace'], r, f"{tag} {[round(u,2) if u is not None else None for u in f['pressShare']]}")
        a = [deg(norm(x)) for x in f['angles']]
        add('joints', abs(a[0]) > 22.5 or a[1] < -15.5 or a[1] > 90.5 or a[2] < -0.5 or a[2] > 110.5 or a[3] < -0.5 or a[3] > 75.5, r, f"{tag} {[round(x) for x in a]}")
    for f in r['idle']:
        if f['clear'] is not None: add('idle clear<4', f['clear'] < 0.004, r, f"f{f['f']+1} {f['clear']*1000:.1f}")
        a = [deg(norm(x)) for x in f['angles']]
        add('idle joints', abs(a[0]) > 22.5 or a[1] < -15.5 or a[1] > 90.5 or a[2] < -0.5 or a[2] > 110.5 or a[3] < -0.5 or a[3] > 75.5, r, f"f{f['f']+1} {[round(x) for x in a]}")
    add('pen>1', r['pen'] > 0.001, r, f"{slotname(r['penSlot'])} {r['pen']*1000:.1f}")
    add('wristFlex>65', abs(deg(r['wristFlex'])) > 65, r, f"{deg(r['wristFlex']):.0f}")
    add('wristDev>30', abs(deg(r['wristDev'])) > 30, r, f"{deg(r['wristDev']):.0f}")
    add('overlap>1', r['overlap'] > 0.001, r, f"{r['overlapPair']} {r['overlap']*1000:.1f}")
    add('thumbGap>1.5', r['thumbGap'] is None or r['thumbGap'] > 0.0015, r, f"{r['thumbGap']}")
    if r['openClear'] is not None: add('open touched', r['openClear'] < 0, r, f"{r['openClear']*1000:.1f}")
want = sys.argv[2].split(',') if len(sys.argv) > 2 else None
for name, c in checks.items():
    print(f"{name:20s} {c['bad']:4d}/{c['n']:<5d} char {dict(c['char'])} guitar {dict(c['guitar'])}")
    print(f"{'':20s} chord {dict(c['chord'].most_common(12))}")
    if want and name in want: print('   ' + '\n   '.join(c['ex'][:60]))
