#!/usr/bin/env python3
"""stage.py FILE PATTERN... : stage the -U1 hunks of FILE whose text contains any PATTERN ('*' = all)."""
import subprocess, sys
f = sys.argv[1]; pats = sys.argv[2:]
d = subprocess.run(['git', 'diff', '-U1', '--', f], capture_output=True, text=True, check=True).stdout
if not d: sys.exit(0)
lines = d.splitlines(keepends=True)
head = []; hunks = []; cur = None
for l in lines:
    if l.startswith('@@'):
        cur = [l]; hunks.append(cur)
    elif cur is None:
        head.append(l)
    else:
        cur.append(l)
sel = [h for h in hunks if '*' in pats or any(p in ''.join(h) for p in pats)]
if not sel: print('no hunk matched', f, pats); sys.exit(1)
patch = ''.join(head) + ''.join(''.join(h) for h in sel)
subprocess.run(['git', 'apply', '--cached', '-'], input=patch, text=True, check=True)
print(f'{f}: staged {len(sel)}/{len(hunks)} hunks')
