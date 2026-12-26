import json, math, numpy as np
NECK_SHARE = 0.4
def rows(path='fr1.jsonl'):
    return [json.loads(l) for l in open(path)]
def quat_yxz(x, y):
    # THREE Euler(x, y, 0, 'YXZ') -> rotation matrix R = Ry * Rx
    cx, sx, cy, sy = math.cos(x), math.sin(x), math.cos(y), math.sin(y)
    Rx = np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]); Ry = np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    return Ry @ Rx
def slerp_from_identity(R, t):
    # rotation matrix power t via axis-angle
    ang = math.acos(max(-1, min(1, (np.trace(R) - 1) / 2)))
    if ang < 1e-9: return np.eye(3)
    ax = np.array([R[2,1]-R[1,2], R[0,2]-R[2,0], R[1,0]-R[0,1]]) / (2*math.sin(ang))
    a = ang * t; K = np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]])
    return np.eye(3) + math.sin(a)*K + (1-math.cos(a))*(K@K)
def eyes(r, pitch, turn):
    G = quat_yxz(-pitch, turn); N = slerp_from_identity(G, NECK_SHARE)
    return np.array(r['rest']['joint']) + N @ np.array(r['rest']['headFromNeck']) + G @ np.array(r['rest']['eyeOffset'])
def frame(pitch, turn):
    lvl = math.cos(pitch); f = np.array([math.sin(turn)*lvl, math.sin(pitch), math.cos(turn)*lvl])
    right = np.cross(f, [0,1,0]); right /= np.linalg.norm(right); up = np.cross(right, f)
    return f, right, up
def tan_xy(eye, fr, p):
    f, right, up = fr; d = np.array(p) - eye; a = d @ f
    if a < 1e-4: return (float('nan'), float('nan'))
    return (d @ right / a, d @ up / a)
HAND_L = ['lk0','lt0','lk1','lt1','lk2','lt2','lk3','lt3','lth']
HAND_R = ['rk0','rt0','rk1','rt1','rk2','rt2','rk3','rt3','rth','pickMesh']
def ndc(r, pitch, turn, vfov_deg, aspect, names, chord='F'):
    e = eyes(r, pitch, turn); fr = frame(pitch, turn); tv = math.tan(math.radians(vfov_deg)/2); th = tv*aspect
    out = {}
    for n in names:
        p = r['rest'].get(n) if n in r['rest'] else r['live'][chord][n]
        x, y = tan_xy(e, fr, p); out[n] = (x/th, y/tv)
    return out
