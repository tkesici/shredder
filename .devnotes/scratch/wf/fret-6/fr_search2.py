from fr_lib import *
R = rows()
PTS = HAND_L + HAND_R
def pts_tan(r, pitch, turn):
    e = eyes(r, pitch, turn); fr = frame(pitch, turn); out = []
    for ch in ('F','E'):
        for n in PTS:
            out.append(tan_xy(e, fr, r['live'][ch][n]))
    return np.array(out)
sel = [r for r in R if r['g'] in ('strat','classical')]
LOW = math.radians(-103)
for a in (0.486, 0.6, 0.75, 1.0, 1.3):
    # symmetric: minimal vfov such that margin >= 0.03 with bottom edge above LOW
    worst_sym = 0; worst_shift = 0; info = []
    for r in sel:
        best_sym = None; best_shift = None
        for pd in range(-66, -9, 2):
            for td in range(10, 41, 5):
                P = pts_tan(r, math.radians(pd), math.radians(td))
                if np.isnan(P).any(): continue
                xs = np.abs(P[:,0]).max(); ymin = P[:,1].min(); ymax = P[:,1].max()
                # symmetric
                tv = max(xs/a, -ymin, ymax) / 0.97
                v = 2*math.degrees(math.atan(tv))
                if math.radians(pd) - math.atan(tv) >= LOW and (best_sym is None or v < best_sym[0]): best_sym = (v, pd, td)
                # shifted: bottom edge just under the lowest hand point (3 % margin), width fits x
                th = xs/0.97; tvs = th/a; yb = ymin - 0.06*tvs
                if math.radians(pd) + math.atan(yb) >= LOW:
                    top = pd + math.degrees(math.atan(yb + 2*tvs))
                    offaxis = math.degrees(math.atan(yb + 2*tvs))
                    if best_shift is None or offaxis < best_shift[0]: best_shift = (offaxis, pd, td, top)
        info.append(f"{r['ch'][:2]}/{r['g'][:3]} sym v{best_sym[0]:.0f}@p{best_sym[1]}t{best_sym[2]} shift top{best_shift[0]:.0f}off@p{best_shift[1]}t{best_shift[2]} elev{best_shift[3]:+.0f}" if best_sym and best_shift else f"{r['ch'][:2]}/{r['g'][:3]} none")
    print(f'a={a}: ' + ' | '.join(info))
