import sys, json, math
# usage: frame.py file cand fov [pickY] : per pair, the entry gaze that puts the pick at pickY of the frame height and balances f1 / right knuckle
rows=[json.loads(l) for l in open(sys.argv[1]) if l.startswith('{')]
cand=sys.argv[2]; fov=float(sys.argv[3]); pickY=float(sys.argv[4]); PMIN=float(sys.argv[5]); TMAX=float(sys.argv[6]); asp=float(sys.argv[7]) if len(sys.argv)>7 else 1.6
def basis(pitch,turn):
    h=math.radians(turn); pt=math.radians(pitch)
    f=(math.sin(h)*math.cos(pt), math.sin(pt), math.cos(h)*math.cos(pt))
    r=(f[1]*0-f[2]*1, f[2]*0-f[0]*0, f[0]*1-f[1]*0); rl=math.sqrt(sum(x*x for x in r)); r=tuple(x/rl for x in r)
    u=(r[1]*f[2]-r[2]*f[1], r[2]*f[0]-r[0]*f[2], r[0]*f[1]-r[1]*f[0])
    return f,r,u
def proj(eye,p,pitch,turn):
    f,r,u=basis(pitch,turn); d=tuple(p[i]-eye[i] for i in range(3)); z=sum(d[i]*f[i] for i in range(3))
    if z<=1e-6: return (9,9)
    t=math.tan(math.radians(fov/2))
    return (0.5+sum(d[i]*r[i] for i in range(3))/z/(t*asp)/2, 0.5-sum(d[i]*u[i] for i in range(3))/z/t/2)
worst=[]
for r in rows:
    if r['c']!=cand: continue
    g=r['geo']; eye=g['eye']; turn=25.0
    for it in range(6):
        lo,hi=-75.0,-30.0
        for k in range(30):
            mid=(lo+hi)/2
            if proj(eye,g['pick'],mid,turn)[1] > pickY: hi=mid
            else: lo=mid
        pitch=max(PMIN,min(-40,(lo+hi)/2))
        lo,hi=0.0,45.0
        for k in range(30):
            mid=(lo+hi)/2
            a=proj(eye,g['f1'],pitch,mid)[0]; b=proj(eye,g['rk'],pitch,mid)[0]
            if a+b > 1.0: hi=mid   # both too far right -> turn less left... (screen right = player's right)
            else: lo=mid
        turn=max(10,min(TMAX,(lo+hi)/2))
    P=lambda k: '%.2f,%.2f'%proj(eye,g[k],pitch,turn)
    crowd=0.5-math.tan(math.radians(-14-pitch))/math.tan(math.radians(fov/2))/2
    rail=0.5-math.tan(math.radians(-23-pitch))/math.tan(math.radians(fov/2))/2
    print(f"{r['ch'][:2]} {r['g'][:6]:6} sight {r['sight']:5.1f} pitch {pitch:6.1f} turn {turn:5.1f} | head {P('head')} nut {P('nut')} f1 {P('f1')} lw {P('lw')} pick {P('pick')} rk {P('rk')} rw {P('rw')} | heads y {crowd:.2f} rail y {rail:.2f}")
