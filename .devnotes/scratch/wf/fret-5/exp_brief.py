import sys, json, math
exec(open('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-5/exp_show.py').read().split("for r in rows:")[0])
for r in rows:
    g=r['geo']; pitch,turn=r['gaze']; P=lambda k: '%.2f,%.2f'%proj(g['eye'],g[k],pitch,turn,fov)
    k=r['kinds']
    print(f"{r['ch'][:2]} {r['g'][:6]:6} tip {r['face']:.2f} sight {r['sight']:5.1f} gaze {pitch:5.1f} {turn:4.1f} | pickerr {r['pk']['errT']:.1f}/{r['pk']['errTw']:.1f}/{r['pk']['errTr']:.1f} rT {r['pk']['rT']:.3f} | {k['borrowed']}b {k['own']}o {k['simpler']}s {k['idle']}i rL {r['rL']:.3f} flex {r['flexMax']} >80:{r['over80']} [{r['who']}] | nut {P('nut')} f1 {P('f1')} pick {P('pick')} rk {P('rk')} | d {dist(g['eye'],g['nut']):.2f} {dist(g['eye'],g['f25']):.2f} {dist(g['eye'],g['bridge']):.2f}")
