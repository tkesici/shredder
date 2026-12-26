# mat-1 (track look, materials) — working notes

S = /tmp/claude-0/s/767637191183/scratchpad. Brief S/tools/brief_mat.md. Worktree /home/user/shredder/.claude/worktrees/wf_fb29440c-86d-1
(branch worktree-wf_fb29440c-86d-1, published to wf/look). Dev server 5195 (dev.pid, vite.mjs). Trunk at start = wf/look = bcb6266.
Trunk production build: S/wf/mat-1/dist_trunk (built from bcb6266 before any edit).

## Tools (this dir)
- shots.cjs <port> <outdir> <parts>: deterministic pictures (palette pinned, S2.det). parts: g:<guitar> (9 views: pov_rest, pov_neck, pov_body,
  front, cu_body, cu_board, cu_head, launch, launch_b), D deck, K drums, R rig, V venues x cams, P program census. Run through chain.sh <jobs file>
  (serial, one semaphore slot per line; chain.pid, chain.log). pairs.sh <guitar> <afterdir> <out.jpg> [views]: before|after sheet.
- out/before/*: pictures of the trunk (taken from this worktree before any edit) for every part. Sheets: out/before/sheet_*.jpg.
- bake/: offline re-bake of guitar maps. meshdump.mjs (decodes meshopt GLB -> normalised-space vertex arrays, same transform as
  normalizeGuitar), raster.py (per-texel position/normal in the UV atlas), view.py (ortho front/back views of a texture), bakelib.py,
  bake_all.py <ids> [write] (strat acoustic 12string classical bass), bake_ibanez.py [write], repack.py (swaps images in a GLB, geometry bytes
  untouched: round trip verified byte-identical vertex data). orig_guitar_*.glb = originals. glbtex/ = original textures.
- gen/detail_atlas.py: writes public/textures/guitar_detail_{diff,nor,orm}.webp (1024x512, bands: rosewood, ebony, bone, pearl, nylon,
  bronze wound, nickel wound, steel, fret wire, chrome).

## Findings
- Five guitars (strat, acoustic, 12string, classical, bass) are generated meshes: ONE material, 1k diffuse/ORM/normal, chaotic atlas. Their ORM
  already separates metal parts and gloss a little (strat body rough 0.24, metal on pickups 0.5-0.8); the code scaled roughness x0.6.
  Ibanez: hand-made, base colour + AO only, metal 0.25 / rough 0.28 everywhere (the board shone like brushed metal). Les Paul ("sunburst"):
  proper model, KHR clearcoat 0.24 on the body.
- Program census (trunk, hall, stage): 52. Guitar scan + amp = one class (map+n+r+m). Procedural frets/strings = their own class 'map+vc'
  (2 programs: 1 and 27). Drum shells + pick = MeshPhysical (clearcoat) already.

## Done so far (uncommitted unless a commit is named)
- GuitarDetail: one mesh 'GuitarDetailParts' per guitar instead of wood+metal meshes; material = atlas in the scan's class (map+n+r+m, no
  vertex colours) -> programs 46/52 -> 44/50 (reveal/stage), one draw call less per guitar. UVs only; positions identical.
- Offline re-bake of the five generated guitars (lacquer 0.085 + haze, plastic guard, chrome from the bake's own metal map, maple/spruce/
  hardwood grain painted by position, normal map calmed on lacquer), ibanez AO image -> ORM (JSON patched: metallicRoughnessTexture), Les Paul
  clearcoat 0.24/0.28 -> 1.0/0.06 (JSON only). envMapIntensity of guitars 1.0 -> 1.5.

## Interrupted Dec 26 08:08 UTC (the user paused the job to keep credits for other work)
- Nothing was published. 403ed8c = checkpoint of uncommitted work (first steps), unverified.
- Servers stopped, worktrees removed (also the trunk checkout).
