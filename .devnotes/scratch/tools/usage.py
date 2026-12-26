# Sums the tokens this job used between two UTC instants: the session's own turns and every workflow agent.
# usage: python3 usage.py <since ISO> [<until ISO>]   prints cost units (price-weighted tokens) and the raw sums.
import json, sys, glob, os
P = '/root/.claude/projects/-home-user-shredder'
since = sys.argv[1]; until = sys.argv[2] if len(sys.argv) > 2 else '9999'
files = glob.glob(P + '/*.jsonl') + glob.glob(P + '/*/subagents/**/*.jsonl', recursive=True)
seen = set(); tot = dict(inp=0, cw=0, cr=0, out=0)
for f in files:
    if f.endswith('journal.jsonl'): continue
    try:
        if os.path.getmtime(f) < __import__('datetime').datetime.fromisoformat(since.replace('Z', '+00:00')).timestamp() - 60: continue
    except Exception: pass
    for line in open(f, errors='ignore'):
        if '"usage"' not in line: continue
        try: e = json.loads(line)
        except Exception: continue
        ts = e.get('timestamp', '')
        if not (since <= ts < until): continue
        m = e.get('message') or {}
        u = m.get('usage')
        if not u: continue
        k = (m.get('id'), e.get('requestId'))
        if k in seen: continue
        seen.add(k)
        tot['inp'] += u.get('input_tokens', 0) or 0
        tot['cw'] += u.get('cache_creation_input_tokens', 0) or 0
        tot['cr'] += u.get('cache_read_input_tokens', 0) or 0
        tot['out'] += u.get('output_tokens', 0) or 0
units = tot['inp'] + 1.25 * tot['cw'] + 0.1 * tot['cr'] + 5 * tot['out']
print(json.dumps(dict(units_M=round(units / 1e6, 2), requests=len(seen), **{k: round(v / 1e6, 2) for k, v in tot.items()})))
