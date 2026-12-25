"""Bytes on the wire for the requests a run made before a mark, as GitHub Pages + Cloudflare would send them:
gzip for everything except already-compressed images. usage: python3 -I wire_bytes.py <run.json> <dist dir> [mark=launch]"""
import sys, json, gzip, os
run = json.load(open(sys.argv[1])); dist = sys.argv[2]; mark = sys.argv[3] if len(sys.argv) > 3 else 'launch'
t_mark = next((m[0] for m in run['marks'] if m[1] == mark), float('inf'))
NO_GZIP = ('.webp', '.png', '.jpg', '.jpeg', '.woff2', '.ktx2')
rows = []
for r in run['resources']:
    if r['start'] > t_mark or r['name'].startswith('http'): continue          # cross-origin (fonts) not counted
    p = os.path.join(dist, r['name'].split('?')[0].lstrip('/'))
    if not os.path.isfile(p): continue
    raw = os.path.getsize(p)
    wire = raw if p.endswith(NO_GZIP) else len(gzip.compress(open(p, 'rb').read(), 6))
    rows.append((r['name'], raw, wire, r['start']))
html = os.path.join(dist, 'index.html'); rows.append(('/index.html', os.path.getsize(html), len(gzip.compress(open(html, 'rb').read(), 6)), 0))
fav = os.path.join(dist, 'favicon.png')
if os.path.isfile(fav): rows.append(('/favicon.png (not in resource timing)', os.path.getsize(fav), os.path.getsize(fav), 0))
for name, raw, wire, start in sorted(rows, key=lambda x: -x[2]): print(f'{wire:9d} {raw:9d} {start:6d} ms  {name}')
print(f'requests before "{mark}" (t={t_mark} ms): {len(rows)}   raw {sum(r[1] for r in rows)/1e6:.2f} MB   wire {sum(r[2] for r in rows)/1e6:.2f} MB')
for mbit in (10, 50, 200): print(f'  {mbit:3d} Mbit/s: {sum(r[2] for r in rows)*8/(mbit*1e6):.2f} s of transfer')
