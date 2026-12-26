from fr_lib import *
import sys
R = rows()
SIZES = [(360,740),(480,800),(768,1024),(960,600),(1400,560),(1920,1080)]
PTS = HAND_L + HAND_R
def margin(r, pitch, turn, vfov, a):
    e = eyes(r, pitch, turn); fr = frame(pitch, turn); tv = math.tan(math.radians(vfov)/2); th = tv*a
    m = 9
    for ch in ('F','E'):
        for n in PTS:
            x, y = tan_xy(e, fr, r['live'][ch][n])
            if x != x: return -9
            m = min(m, 1-abs(x/th), 1-abs(y/tv))
    return m
sel = [r for r in R if r['g'] in ('strat','classical','bass')]
for (w,h) in SIZES:
    a = w/h
    for r in sel:
        res = []
        for vf in (76, 84, 92, 100, 108):
            best = (-9,0,0)
            for pd in range(-70, -29, 4):
                for td in range(0, 91, 5):
                    m = margin(r, math.radians(pd), math.radians(td), vf, a)
                    if m > best[0]: best = (m, pd, td)
            res.append(f"fov{vf}: m {best[0]:+.2f} @p{best[1]} t{best[2]}")
        print(f"{w}x{h} {r['ch'][:2]}/{r['g'][:5]:5s} " + ' | '.join(res))
