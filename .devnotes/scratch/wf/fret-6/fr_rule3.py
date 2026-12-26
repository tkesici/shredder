from fr_lib import *
import sys
R = rows()
K = float(sys.argv[1]) if len(sys.argv) > 1 else 1/0.95
VERB = sys.argv[2] if len(sys.argv) > 2 else ''
TURN_HI_WIDE = math.radians(float(sys.argv[3])) if len(sys.argv) > 3 else math.radians(30)
TV0 = math.tan(math.radians(38)); LOW_EDGE = math.radians(-65-38)
TURN_LO = math.radians(10)
def gpoint(r, dx, dy, dz):
    o = np.array(r['rest']['o']); ex = np.array(r['rest']['ex'])-o; ey = np.array(r['rest']['ey'])-o; ez = np.array(r['rest']['ez'])-o
    return np.array(r['rest']['pick']) + ex*dx + ey*dy + ez*dz
def ext(r, pitch, turn, kn):
    e = eyes(r, pitch, turn); fr = frame(pitch, turn)
    return -tan_xy(e, fr, r['rest']['nut'])[0], tan_xy(e, fr, kn)[0]
def below(r, pitch, turn, kn):
    e = eyes(r, pitch, turn); fr = frame(pitch, turn)
    return -tan_xy(e, fr, kn)[1]
def rule(r, a):
    kn = gpoint(r, -0.065, 0.01, 0.065)
    pitch0, turn0 = r['gaze']; pitch = pitch0; tv = TV0; turn = turn0
    for rnd in range(4):
        l, rr = ext(r, pitch, turn0, kn)
        avail = TV0*a
        if K*max(l, rr) <= avail: turn = turn0; th = avail
        else:
            lo, hi = TURN_LO, TURN_HI_WIDE
            for h in range(10):
                tb = (lo+hi)/2; l, rr = ext(r, pitch, tb, kn)
                if rr > l: hi = tb   # looking further left moves both to the right
                else: lo = tb
            l, rr = ext(r, pitch, tb, kn)
            if K*max(l, rr) >= avail: turn = tb; th = K*max(l, rr)
            else:
                u0, u1 = 0.0, 1.0
                for h in range(10):
                    u = (u0+u1)/2; t = turn0 + (tb-turn0)*u; l, rr = ext(r, pitch, t, kn)
                    if K*max(l, rr) <= avail: u1 = u
                    else: u0 = u
                turn = turn0 + (tb-turn0)*u1; th = avail
        tv = max(TV0, th/a, K*below(r, pitch, turn, gpoint(r, 0.0, 0.055, 0.045)))
        pitch = max(pitch0, LOW_EDGE + math.atan(tv))
    return pitch, turn, 2*math.degrees(math.atan(tv))
SIZES = [(360,740),(480,800),(768,1024),(960,600),(1400,560),(1920,1080)]
for (w,h) in SIZES:
    a = w/h; worst = 9; out = 0; vs = []; lines = []
    for r in R:
        p, t, v = rule(r, a)
        m = 9; why = ''
        for ch in ('F','E'):
            n = ndc(r, p, t, v, a, HAND_L+HAND_R, ch)
            for k, (x, y) in n.items():
                mm = min(1-abs(x), 1-abs(y))
                if mm < m: m, why = mm, f'{ch}:{k}'
        nn = ndc(r, p, t, v, a, ['nut','pick','rw','lw'])
        worst = min(worst, m); out += m < 0; vs.append(v)
        lines.append(f"  {r['ch'][:2]}/{r['g'][:5]:5s} v{v:5.1f} p{math.degrees(p):+.1f} t{math.degrees(t):.1f} (was {math.degrees(r['gaze'][1]):.1f}) margin {m:+.3f} {why} nut {nn['nut'][0]:+.2f},{nn['nut'][1]:+.2f} pick {nn['pick'][0]:+.2f},{nn['pick'][1]:+.2f} rw {nn['rw'][0]:+.2f},{nn['rw'][1]:+.2f}")
    print(f'{w}x{h} a={a:.2f}: out {out}/28, worst margin {worst:+.3f}, vfov {min(vs):.0f}..{max(vs):.0f}')
    if VERB and f'{w}x{h}' in VERB: print('\n'.join(l for l in lines if any(g in l for g in ('strat','class','bass'))))
