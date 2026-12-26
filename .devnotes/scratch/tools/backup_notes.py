# Copies the session's working notes (briefs, state, stage notes and scripts) into the repo's .devnotes/ directory.
# Pictures, logs, builds and raw data are skipped; the co-author name is abbreviated in the copies.
import os, shutil
S = '/tmp/claude-0/s/767637191183/scratchpad'
D = '/home/user/shredder/.devnotes'
W = '/root/.claude/projects/-home-user-shredder/290ca719-265f-573b-9f7f-15c4f2ecbfb8/workflows/scripts'
KEEP_WF = ('shredder-look-lane-7-wf_fb29440c-86d.js', 'shredder-release-gate-5-wf_a90cf358-b7f.js', 'shredder-fret-lane-6-wf_c7b1c7dc-751.js', 'shredder-release-gate-4-wf_6d11ad31-4ab.js', 'shredder-release-gate-3-wf_dcc6e965-eba.js', 'shredder-release-gate-2-wf_addd371b-f0e.js', 'shredder-fret-lane-4-wf_ee6bf1b7-46c.js', 'shredder-look-lane-4-wf_c62a2955-57f.js', 'shredder-audit-lane-wf_ba76ec9c-a0f.js', 'shredder-release-fixes-wf_fb0f3c37-a3f.js')
EXT = {'.md', '.cjs', '.js', '.mjs', '.mts', '.py', '.sh', '.txt'}
SKIP = ('/dist/', '/basebuild/', '/rel/', '/node_modules/', '/live/', '/hdr/', '/.vite', '/out/', '/trunk/', '/before/', '/after/')
readme = open(os.path.join(D, 'README.md')).read() if os.path.exists(os.path.join(D, 'README.md')) else ''
for sub in ('scratch', 'workflows'):
    shutil.rmtree(os.path.join(D, sub), ignore_errors=True)
n = 0
def want(rel, size):
    if os.path.splitext(rel)[1] not in EXT or size > 150 * 1024: return False
    if rel.startswith('wf/loadaudit/out/') and rel.endswith('.txt'): return True
    return not any(k in '/' + rel for k in SKIP)
for top in ('tools', 'wf', 'rc1'):
    for dp, dn, fn in os.walk(os.path.join(S, top)):
        for f in fn:
            src = os.path.join(dp, f); rel = os.path.relpath(src, S)
            if os.path.islink(src) or not want(rel, os.path.getsize(src)): continue
            dst = os.path.join(D, 'scratch', rel); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(src, dst); n += 1
for f in os.listdir(S):
    src = os.path.join(S, f)
    if os.path.isfile(src) and os.path.splitext(f)[1] in EXT and os.path.getsize(src) <= 150 * 1024:
        shutil.copy2(src, os.path.join(D, 'scratch', f)); n += 1
os.makedirs(os.path.join(D, 'workflows'), exist_ok=True)
for f in KEEP_WF:
    if os.path.exists(os.path.join(W, f)): shutil.copy2(os.path.join(W, f), os.path.join(D, 'workflows', f)); n += 1
for dp, dn, fn in os.walk(D):
    for f in fn:
        p = os.path.join(dp, f)
        try: t = open(p, encoding='utf-8').read()
        except Exception: continue
        t2 = t.replace('<MODEL>', '<MODEL>')
        if t2 != t: open(p, 'w', encoding='utf-8').write(t2)
print('copied', n, 'files')
