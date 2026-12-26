from fr_lib import *
R = rows()
for r in R:
    if r['g'] not in ('strat','classical','bass'): continue
    o = np.array(r['rest']['o']); B = np.array([np.array(r['rest'][k]) - o for k in ('ex','ey','ez')])  # rows: axes (scaled)
    sc = np.linalg.norm(B[0]); 
    def g(p): d = np.array(p) - o; return (B @ d) / sc**2
    pk = g(r['rest']['pick'])
    line = f"{r['ch'][:2]}/{r['g'][:5]:5s} scale {sc:.3f}"
    for ch in ('F','E'):
        for n in ('rk0','rk3','rth','rw','pickMesh'):
            d = (g(r['live'][ch][n]) - pk) * sc * 1000
            line += f" {ch}:{n} {d[0]:+.0f},{d[1]:+.0f},{d[2]:+.0f}"
        break
    nut = g(r['rest']['nut'])
    for n in ('lk0','lt0','lth','lw'):
        d = (g(r['live']['F'][n]) - nut) * sc * 1000
        line += f" | {n} {d[0]:+.0f},{d[1]:+.0f},{d[2]:+.0f}"
    print(line)
