from fr_lib import *
import sys
R = rows()
SIZES = [(360,740),(480,800),(768,1024),(960,600),(1400,560),(1920,1080)]
print('check eye', R[0]['rest']['eyeCheck'], eyes(R[0], *R[0]['gaze']).round(4))
for (w,h) in SIZES:
    a = w/h; bad = 0; lines=[]
    for r in R:
        p, t = r['gaze']
        n = ndc(r, p, t, 76, a, ['nut','f0.5','pick','headEnd','bridge']+HAND_L+HAND_R+['lw','rw'])
        lx = min(n[k][0] for k in HAND_L); rx = max(n[k][0] for k in HAND_R); by = min(n[k][1] for k in HAND_R); ty = max(n[k][1] for k in HAND_L)
        ok = lx > -1 and rx < 1 and by > -1 and ty < 1
        bad += not ok
        lines.append(f"{r['ch'][:2]}/{r['g'][:5]:5s} nut {n['nut'][0]:+.2f},{n['nut'][1]:+.2f} Lmin {lx:+.2f} Rmax {rx:+.2f} Rlow {by:+.2f} rw {n['rw'][0]:+.2f},{n['rw'][1]:+.2f} head {n['headEnd'][0]:+.2f} {'ok' if ok else 'OUT'}")
    print(f'== {w}x{h} aspect {a:.2f}: pairs with a hand point outside: {bad}/28')
    if len(sys.argv) > 1 or (w,h) in [(960,600)]:
        print('\n'.join(lines))
