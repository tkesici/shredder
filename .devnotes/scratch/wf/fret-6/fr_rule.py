from fr_lib import *
import sys
R = rows()
K = float(sys.argv[1]) if len(sys.argv) > 1 else 0.97
VERB = len(sys.argv) > 2
TV0 = math.tan(math.radians(38)); LOW_EDGE = math.radians(-65-38); HIGH_EDGE = math.radians(25+38)
TURN_LO, TURN_HI = math.radians(10), math.radians(30)
def right(r, pitch, turn, name):
    e = eyes(r, pitch, turn); return tan_xy(e, frame(pitch, turn), r['rest'][name])[0]
def rule(r, a):
    pitch0, turn = r['gaze']; pitch = pitch0; tv = TV0
    for rnd in range(4):
        lo, hi = TURN_LO, TURN_HI
        for h in range(10):
            turn = (lo+hi)/2
            if right(r, pitch, turn, 'nut') + right(r, pitch, turn, 'pickHand') > 0: hi = turn
            else: lo = turn
        s = (right(r, pitch, turn, 'pickHand') - right(r, pitch, turn, 'nut'))/2
        th = max(TV0*a, K*s); tv = max(TV0, th/a)
        pitch = max(pitch0, LOW_EDGE + math.atan(tv))
    return pitch, turn, 2*math.degrees(math.atan(tv)), s
SIZES = [(360,740),(480,800),(768,1024),(960,600),(1400,560),(1920,1080)]
for (w,h) in SIZES:
    a = w/h; worst = 9; out = 0; vs = []; lines = []
    for r in R:
        p, t, v, s = rule(r, a)
        m = 9; why = ''
        for ch in ('F','E'):
            n = ndc(r, p, t, v, a, HAND_L+HAND_R, ch)
            for k, (x, y) in n.items():
                mm = min(1-abs(x), 1-abs(y))
                if mm < m: m, why = mm, f'{ch}:{k}'
        nn = ndc(r, p, t, v, a, ['nut','pick','rw','lw'])
        worst = min(worst, m); out += m < 0; vs.append(v)
        lines.append(f"  {r['ch'][:2]}/{r['g'][:5]:5s} v{v:5.1f} p{math.degrees(p):+.1f} t{math.degrees(t):.1f} s{s:.2f} margin {m:+.3f} {why} nut {nn['nut'][0]:+.2f},{nn['nut'][1]:+.2f} pick {nn['pick'][0]:+.2f},{nn['pick'][1]:+.2f} rw {nn['rw'][0]:+.2f},{nn['rw'][1]:+.2f}")
    print(f'{w}x{h} a={a:.2f}: out {out}/28, worst margin {worst:+.3f}, vfov {min(vs):.0f}..{max(vs):.0f}')
    if VERB and (w,h) in [(360,740),(960,600)]: print('\n'.join(lines))
