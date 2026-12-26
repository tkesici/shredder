import sys, json, math
# usage: exp_show.py file [pitch turn fov]
rows=[json.loads(l) for l in open(sys.argv[1]) if l.startswith('{')]
fov=float(sys.argv[2]) if len(sys.argv)>2 else 76; asp=float(sys.argv[3]) if len(sys.argv)>3 else 1.6
def dist(a,b): return math.sqrt(sum((a[i]-b[i])**2 for i in range(3)))
def proj(eye,p,pitch,turn,fov):
    h=math.radians(turn); pt=math.radians(pitch)
    f=(math.sin(h)*math.cos(pt), math.sin(pt), math.cos(h)*math.cos(pt))
    # right = f x up (camera looks along f; three.js: +X left of player is world +X; screen right = -X when facing +Z)
    up0=(0,1,0)
    r=(f[1]*up0[2]-f[2]*up0[1], f[2]*up0[0]-f[0]*up0[2], f[0]*up0[1]-f[1]*up0[0])
    rl=math.sqrt(sum(x*x for x in r)); r=tuple(x/rl for x in r)
    u=(r[1]*f[2]-r[2]*f[1], r[2]*f[0]-r[0]*f[2], r[0]*f[1]-r[1]*f[0])
    d=tuple(p[i]-eye[i] for i in range(3)); z=sum(d[i]*f[i] for i in range(3))
    if z<=1e-6: return (9,9)
    t=math.tan(math.radians(fov/2))
    x=sum(d[i]*r[i] for i in range(3))/z/(t*asp); y=sum(d[i]*u[i] for i in range(3))/z/t
    return (0.5+x/2, 0.5-y/2)
for r in rows:
    g=r['geo']; pitch,turn=r['gaze']; P=lambda k: '%.2f,%.2f'%proj(g['eye'],g[k],pitch,turn,fov)
    print(f"{r['ch'][:2]} {r['g'][:6]:6} {r['c']:5} face {r['face']:.2f} sight {r['sight']:5.1f} gaze {pitch:5.1f} {turn:4.1f} | pick errT {r['pk']['errT']:4.1f} walk {r['pk']['errTw']:4.1f} run {r['pk']['errTr']:4.1f} errB {r['pk']['errB']:3.1f} rT {r['pk']['rT']:.3f} rB {r['pk']['rB']:.3f} | fret {r['kinds']['borrowed']}b {r['kinds']['own']}o {r['kinds']['simpler']}s {r['kinds']['idle']}i rL {r['rL']:.3f} flex {r['flexMax']} >80:{r['over80']} [{r['who']}] | nut {P('nut')} f1 {P('f1')} lw {P('lw')} pick {P('pick')} rk {P('rk')} rw {P('rw')} | eye-nut {dist(g['eye'],g['nut']):.2f} f25 {dist(g['eye'],g['f25']):.2f} bridge {dist(g['eye'],g['bridge']):.2f}")
