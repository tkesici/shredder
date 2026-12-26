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

## Resumed Dec 26 12:39 UTC (successor). State at resume: wf/look = 403ed8c (checkpoint of the above; type check clean).
Looked at out/a2/pairs_*.jpg (predecessor's before|after of the guitars): boards have grain, chrome reads as chrome, maple/spruce grain. Kept.
Clear coat decision (out/a3/cc.jpg, strat with MeshPhysicalMaterial clearcoat against the re-baked low roughness): the coat lies over the
whole single material (pick guard, pickups go milky), the body gains almost nothing over roughness 0.085 -> NO clearcoat program. Les Paul keeps
its own KHR clearcoat (its program existed already).
Spec check (spec.cjs, out/spec_trunk.json vs out/spec_mine.json): GuitarGeometrySpec identical for all 7, scan vertex hash identical, procedural
detail vertex count / index count / position sum identical.

### Done after the resume (uncommitted until a commit is named)
- bass re-bake: board 0.6 rough (lumps of the fused strings glint less), strings darker nickel. (bake_all.py bass write)
- Pedals: STOMPBOX geometry (chamfered enclosure + 3 knobs merged, one instanced batch) + getStompboxTextures (512x1024 atlas: top view with
  screen print, knob caps, bezel rings, jack walls, knurled skirts; black/white, enamel colour = instance tint). Knob cylinders left the rubber batch.
- Cabinets (wedges, PA): getCabinetCoatingTextures (256 stipple, map+n+r) on cabMat.
- Mic ball: getWireMeshTextures (64 px woven mesh) (StageScene.buildMicStand: 6-line hunk in the other track's file).
- Cymbals: new getCymbalTextures (grooves 3.4 px wide in bands, roughness 0.20-0.36 absolute, normal 2.0) -> no glitter, a streak toward the bell.
- Truss: aluminium 0xc3c7cc metal 1 rough 0.42.
- Programs: reveal/stage/after venue switches: trunk 46/52/57, predecessor state 44/50, now 45/51/56. The +1 = DEPTH program "instanced + map"
  (three copies material.map onto its depth material, also onto a customDepthMaterial: WebGLShadowMap.getDepthMaterial): cabMat and pedalMat are
  textured instanced shadow casters. Lit programs: none new (pedal/cab run on the grille's instanced map+n+r program, mic ball on concrete's).
- Env probes (out/b2/sheet_e.jpg): mirror ball hall = warm hall interior, club = room with bright panels, festival = night sky with lamps (chrome
  mostly dark there, as it would be). Believable in all three; not changed.
- Pictures: out/b1/pairs_deck.jpg, out/b1/pairs_kr.jpg, out/b2/sheet_e.jpg (looked at).

### Published: wf/look = 74e9303 (Dec 26 ~13:00 UTC): guitars (predecessor) + bass re-bake + pedals, cabinets, mic, cymbals, truss.
Uncommitted after it: roundRect replaced by arcs in getStompboxTextures (old browsers), ibanez re-bake body roughness 0.09 -> 0.15 (the black
body threw a white bloom blob in the launch close-up, out/c1/accept_guitars_launch_front.jpg).

### Numbers (trunk bcb6266 against 74e9303; tools: load-3/boot.cjs on production builds served from dist_trunk (5495) / dist_cand (5395),
t/perf5m.cjs on the dev servers 5295 / 5195, t/logic_test.cjs, t/prodcheck.cjs, load-3/mem.cjs) — out/m/*
- logic test 83/83, 0 console errors (out/m/logic.log). prodcheck on the production build: boot 12.6 s, errors [] (out/m/sheet_prod.jpg looked at).
- boots with spinner, Enter automatic, 3 alternated pairs: reveal cand 13125/12146/11832 ms vs trunk 13930/12634/12562; stage painted
  17856/17324/16408 vs 18845/17548/17091. programs reveal 45 vs 46, stage 51 vs 52. GL compile/link after stage entry 0 vs 0.
  textures at reveal 151 live / 211.8 MiB vs 140 / 194.8 MiB (+17.0 MiB; budget +25). requests before reveal 33 vs 30, bytes 8.17 vs 7.96 MB raw (+0.21).
- dist total 12.116 MB vs 11.591 MB (+525 KB; budget 1.5 MB): six guitar GLBs +441 KB, three detail maps +75.5 KB, JS +8.8 KB.
- frame cost cand/trunk, ratio of means (ratio of fastest quartiles), 24 frames each, alternated chunks:
  full TPS stand 1.067 (1.038), full TPS walk 1.038 (1.008), full POV stand 0.956 (0.980), full POV walk 1.010 (1.016),
  minimal TPS stand 0.983 (1.006), minimal TPS walk 1.030 (1.012), minimal POV stand 1.003 (0.983), minimal POV walk 0.922 (0.953).
  draw calls 191 vs 193 (TPS full), 183 vs 184 (POV full), 137 vs 139 / 129 vs 130 (minimal); triangles +0.3 %; links during frames 0/0.
  Run-to-run noise on this machine is +-10 % (gate-5b); repeat of full TPS with 36 frames: out/m/perf2.log.
- GuitarGeometrySpec identical (see above).
- Acceptance sheets (looked at): out/c1/accept_guitars_pov.jpg, accept_guitars_launch_front.jpg, accept_venues.jpg (after column shows the
  12-string, before the strat: the job's guitar), out/b1/pairs_deck.jpg, out/b1/pairs_kr.jpg, out/b2/sheet_e.jpg; not opened but written:
  out/c1/accept_deck.jpg, accept_drums.jpg, accept_rig.jpg (same cameras as b1).

### Published: wf/look = 97a4f4f (Dec 26 ~13:38 UTC) = 74e9303 + 643975e (arcs instead of roundRect, Ibanez body roughness 0.15) + 97a4f4f
(anisotropy 1 on cabinet coating / wire mesh / pedal normal+roughness, 4 on the pedal print).
- Why the anisotropy commit: full-tier TPS frame cost, cand/trunk mean ratio (fastest quartile), before it: cand-first 1.067 (1.038) and
  1.059 (1.008) stand, 1.038 / 1.035 walk; trunk-first (t/perf5s.cjs) 1.013 (1.046) stand, 0.986 (0.997) walk -> the page measured first
  pays about 2.5 %, the real cost was about +3.6 % standing. After it (54 frames each): cand-first 1.027 (1.020) stand, 1.006 (1.025) walk;
  trunk-first 0.998 (1.014) stand, 1.022 (1.001) walk -> mean of both orders 1.013 stand, 1.014 walk. out/m/perf{,2,3,4,5}.{log,json}.
- memory (load-3/mem.cjs on 5195, state 74e9303): 3 launch rounds + 3 stage rounds flat: geometries 183, textures 234, programs 64,
  GL textures 238 / 369.9 MiB, heap 42.2-42.6 MB launch, 54.8-55.0 stage, glError 0, GL create/compile/link after entry 0, errors []
  (trunk per load-3 notes: 227 GL textures / 352.9 MiB, programs 65).
- small gate items (t/small.cjs on 5195, out/m/small): thumbnail 404 -> that img visibility hidden, other six visible (naturalWidth 324);
  crowd_woman.glb aborted + Enter: button "Could not load the stage. Try again", pill "Stage not loaded" with a rose dot.
  racechar (gate-5b tool, dev servers): trunk keeps ["devon"] busy while Alex is active, Enter 4205 ms; cand busy list [], Enter 4142 ms
  (one run each: the pulse is gone, the Enter wait is not measurably different). Tower platform 1.72 m (towerSide + 0.12).
- minimal tier pictures: out/min/sheet_min.jpg (looked at: nothing broken). Reduced tier: not looked at.
- final state 97a4f4f: tsc clean, npm run build ok (build_final.log), prodcheck on that build boot 11.6 s errors [] (out/m/prod_final),
  logic test: see out/m/logic_final.log.
- FINAL: logic test on 97a4f4f 83/83, 0 errors (out/m/logic_final.log). Boot of the final production build: reveal 11.3 s, programs 45/51,
  GL after stage entry 0, textures 151 / 211.8 MiB (out/m/boot_final.json).
- 13:48 UTC cleaned up: chain ended, dev servers 5195/5295 and static servers 5395/5495 stopped, trunk checkout removed and pruned, dist
  removed from the worktree. Baseline server 5173 untouched.

### Not done / left as it was (with the reason)
- amp (scan already reads as tolex and cloth: out/before/d_amp.jpg), strap (leather grain and stitching exist), cables, drum shells
  (already a clear-coated physical material), heads, hardware, rug, moving heads, backdrops, LED wall, brick, seats: no change.
- Clear coat on the five single-material guitars: rejected (see above). Env maps: checked, not changed.
- Known: launch close-up burns a white disc on glossy bodies under the key light (strat had it on the trunk too; the Ibanez has it now);
  all five pedals carry the same print; generated guitars' tuners/bridges are lumpy geometry; the bass's strings are fused into its scan;
  festival chrome reflects a nearly black sky; reduced tier not looked at; the venue sheet's after column shows the 12-string.
