# render-4 NOTES (track look, closing stage of the render brief, port 5195)

S = /tmp/claude-0/s/767637191183/scratchpad. Brief: S/tools/brief_render.md. Findings: the reviewer's list in the task prompt
(= "SUCCESSOR FINAL LIST" of S/wf/render-review/NOTES.md): G3 V2 P1 V1 M1 W1 M2 M3 MEM A1 Q1 Q2 Q3 H1.

## State
- Dec 25 ~13:50 UTC: started. No earlier work for this stage (wf/look == trunk f559519, no scratch dir).
- Worktree /home/user/shredder/.claude/worktrees/wf_c62a2955-57f-2 (reset to wf/look). Dev server port 5195: pid in dev.pid, config vite.mjs.
- Baseline (pre-overhaul f29fe67) on 5173 (not mine). "Before my stage" = trunk f559519: serve from S/wf/render-4/trunk on port 5295 when needed
  (REMOVE at the end: kill pid in dev_trunk.pid, `git worktree remove --force S/wf/render-4/trunk`, `git worktree prune`).

## Plan (cheapest first)
1. G3 governor reset (1 line) + sim.
2. V2 AO near fade, A1 AO epsilon, Q3 names.
3. P1 neutral-albedo diffuse term for the floor spots.
4. V1 follow-spot flare size + festival tower.
5. M1 jump redraw, M2 hero filter in minimal, W1 walking cost in minimal, MEM map sizes.
6. M3 shaft edges, Q1, Q2, H1.
7. Before/after sheets from identical cameras (trunk 5295 vs 5195), numbers, tsc, build, publish.

## Tools (this dir; every browser run through ../../tools/gpu-run.sh; helpers from ../render-review/s2_lib.cjs + rv.cjs)
- census.cjs <port>: which objects each pass of one frame draws (hall TPS, both maps fresh) -> out/census_<port>.json
- gov/: run.sh <FrameGovernor.ts> <tag> (render-3 suites sim/sim2/sim3), run_reset.sh (reviewer's G3 sweep), resize.mts (reset + real load change)

## Done (each line = one published commit)
- dda71cb G3: FrameGovernor.reset() no longer zeroes descentSteps. Reproduced on the trunk class (gov/trunk_reset.txt: 40 of 70
  reset offsets end degraded, down to 0.55/T2; same when the cap arrives later) and fixed (gov/fix_reset.txt: 70/70 end 1.00/T0,
  D 70/70, E 120/120 = the no-reset result). render-3 suites: sim + sim2 identical to trunk, sim3 20 PASS 0 FAIL.
  Extra (gov/*_resize.txt): a resize that really changes the load mid-descent (area x2, x0.5, 4 machine types, 60 and 30 Hz,
  1280 runs): capped machines 100 % back at 1.00/T0 (trunk: half pinned); runs ending elsewhere than a machine that started
  at the new size 416 -> 191, all of them GPU-bound machines on a 30 Hz display (never calm, so never probed up: old trait).

## Census of one full-tier frame, hall TPS, both maps fresh (out/census_5195.json, tree f559519)
- 231 calls: main 125 (crowd 43, venue 36, lead 15, bassist 13, drummer 10, rig 5, mic 3), hero map 34, stage map 59, post 13.
- tris: main 473k (crowd 327k), hero 76k, stage 191k.
- WASTE found: (1) 2 floodlight tripods = 18 draws in the stage map (9 meshes each, 2 materials) and in main when in view;
  (2) 4 amps = 4 x 18.9k tris = 75.6k of the stage map's 191k; (3) bassist drawn into the hero map (11 draws, 20.7k tris)
  although outside the follow cone, and bassist + drummer drawn in main in TPS/POV (23 draws, 39k tris) although behind the
  camera: human meshes have frustumCulled = false (AssetLoader.configureHumanMaterials).
- shots.cjs <port> <outdir> <parts> [query] (env VW/VH viewport, AO_SHOTS): deterministic pictures + numbers from identical
  cameras on any build (trunk 5295, mine 5195, baseline 5173). Part A = AO set with AO-on/AO-off ratios.

- (commit 2) V2 + A1 + Q3(PostEffects): AO fades with diskTexels / radiusTexels (smoothstep 0.07..0.24) = the reviewer's (b) at
  600 rows / fov 48, but tied to the cause (kernel cut at the clamped disk), so it follows resolution and lens. NB play
  cameras are fov 60 (setPreviewMode), not 48: fade 0.27..0.94 m at 600 rows, 0.45..1.56 m at 1000 rows.
  eps 0.004 -> 0.02 (AO_NEAR_SOFTENING_M2). Named: AO_BIAS_M, AO_BIAS_PER_M, AO_BLUR_DEPTH_TOLERANCE, VIGNETTE_START/END.
  Measured (shots.cjs A, AO on vs off, grain off; trunk -> mine): first-person hand box (right-bottom third of the frame)
  darkened >10 %: 42.5 -> 10.1 % of pixels, >25 %: 30.0 -> 3.9 %; 0.8 m guitar close-up 14.1 -> 0.4 %, 9.6 -> 0.2 %.
  At 1600x1000: hand box 35.5 -> 9.4 %, 25.7 -> 5.2 %; guitar 7.5 -> 0.4 %. Elsewhere AO is a little weaker through eps
  (>10 %: feet 14.2 -> 7.7, lead front 11.7 -> 9.8, amp 18.0 -> 13.8, drums 28.3 -> 25.6, mic base near 9.3 -> 3.5).
  LOOKED AT: out/sheet_ao1.jpg (hand, guitar, mic base crops trunk | mine), out/sheet_ao1_wide.jpg (feet, lead, amp, drums,
  mic), out/sheet_ao1_1600.jpg (hand + guitar at 1600x1000): halo gone at both sizes, feet still grounded, mic soot much less.

## Interrupted Dec 25 14:11 UTC (the user paused the job until Dec 26 00:00 UTC)
- Published and on wf/look: dda71cb (G3) and b12c31f (V2 near fade, A1, Q3). Nothing uncommitted was lost.
- Left of the plan: P1 floor pools, V1 follow-spot flare + festival tower, M1, M2, W1, MEM, M3, Q1, Q2, H1, closing sheets.
- Dev servers stopped, worktrees removed (also the trunk reference checkout on 5295: recreate it if needed).

## Resumed Dec 25 20:10 UTC (successor). Servers: mine 5195 (dev.pid), trunk f559519 on 5295 (dev_trunk.pid, checkout ./trunk: REMOVE at end)
- 84974c9 P1 + V1 + Q1 (published). StageLighting: FLOOR_POOL_ALBEDO_GAIN 2 (the reviewer's term, same program 'floor-spots'),
  FOLLOW_FLARE_DIRECT_HALF_SIZE_M 0.5 (movers keep 1.15), flare numbers named (Q3 rest), tintRim() (Q1),
  getFollowSpotHangPoint() exported; ArenaBuilder: festival scaffold tower under the lamp (boxes + tubes of trussMat/skirtMat:
  existing instance batches, 0 new draw calls, 0 new programs, trussMat/skirtMat cast no shadow), far-crowd keep-out round its legs
  (rand() order unchanged, so the rest of the crowd is identical).
  shots.cjs parts P (play views, 4 palette steps) and W (wide), trunk 5295 -> mine 5195, 960x600, logs out/p1_trunk.log, out/p1_mine.log:
  deck band rows 430-600, share of pixels with chroma > 60/255, palette steps 0..3:
    hall TPS 4.4 44.4 3.8 43.2 -> 17.8 46.4 22.2 43.6; festival TPS 1.1 1.6 1.1 18.1 -> 25.3 12.2 3.3 33.0 (step 2 = green/white/pink heads);
    club TPS 53.1 44.9 54.1 50.3 -> 57.6 51.5 58.8 55.5; POV hall 13.5 -> 16; festival 8.9 -> 12; club 28.5 -> 34.
  follow-spot disc (>=200/255, widest row): TPS 36/39/34 px -> 19/19/19 (hall/festival/club), POV 47/58/47 -> 24/32/24; halo (>=120) TPS 56/76/62 -> 29/48/31.
  wide views mean luma / clipped %: hall front .1924/.11 -> .1983/.11, hall arena .1357/.02 -> .1386/.02, festival front .2339/.08 -> .2398/.08,
    festival arena .1404/.01 -> .1438/0, club front .1799/.68 -> .1837/.69, club arena .1194/.14 -> .1210/.14. Draw calls identical in all 12 views.
  LOOKED AT: out/sheet_p1_tps.jpg, out/sheet_p1_pov.jpg (trunk | mine, hall/festival/club): pools coloured, lamp reads as a lamp, tower stands under it.
- Q2 left on purpose: the import block of StageScene.ts is where the parallel fret track adds imports; a nit is not worth a merge conflict.
- NEXT: W1 + MEM (minimal tier: 1024 stage map? walking cost), then closing sheets (baseline 5173 | trunk 5295 | mine), tsc, build, publish, stop servers, remove ./trunk.
- (uncommitted at 21:25, tsc clean) W1 by removing waste instead of letting a map lag: StageScene.boundBandMember (fixed bounding sphere +
  frustumCulled for drummer/bassist skinned meshes; 2 call lines after scene.add(bassist), method before cullCrowd, 2 constants after
  THUMB_EXPOSURE: away from the fret track's hunks at 19, 100, 470-484, 967-980), ArenaBuilder: both work-light tripods merged per
  material (18 -> 3 draws), DrumKitBuilder.mergeStaticMeshesByMaterial: unpacks quantised attributes to floats (the tripod GLB is
  quantised: first attempt threw in mergeGeometries, second drew the tripods clamped under the deck = they vanished: seen in
  out/diff_tripod.jpg) and buckets by material + attribute set.
  census (full tier, TPS, both maps fresh): 231 -> 191 calls, 741k -> 704k tris (out/census_after.log).
  walkperf.cjs (reviewer's script; its walk ran the lead into the wing at x = -8, fixed in my copy: calibrates the input sign, wraps).
- MEM: decided NOT to shrink maps blind; shots part M compares stage map 2048 vs 1024 and hero 2048 vs 1024 on the same frame (see fin_mine.log).
- Chain 2 running in background: fin/mine PWMC, fin/trunk C, perf4_after, mem, fin/base P -> then closing sheets, commit, publish.

## From the orchestrator, Dec 25 21:10 UTC: second release is live (trunk = main = 4a04f67)

An independent release gate passed the candidate (trunk f559519 + dda71cb + b12c31f + e3e9da1) and it was deployed. The
branches of both tracks contain those commits already; `cat S/wf/TRUNK.txt` now gives 4a04f67. The gate found minor
regressions against the old trunk (details, data and patched tools in S/wf/gate-2/NOTES.md and S/wf/gate-2/t/; the
reviewers' original tools crash on the new hand internals, the patched copies run):
- fret (a) after a guitar change the lead's chords are ready after 6 s or more instead of 3 s, because the first-person
  hand takes every other preparation turn: on-demand searches on hit frames 4 -> 9 in a five-second burst;
- fret (b) chord changes: a few fingers pass 1-3.6 mm below a string top or drag across the strings (5 of 200 changes);
- fret (c) more idle fingers wait beside the neck or bent back (alex 13 -> 34 third person, devon 1 -> 12); alex/bass/Em
  idle index 1.5 mm below the string tops;
- fret (d) the first-person hand redoes all its searches on every guitar selection, also of the same guitar
  (PovViewmodel.setGuitar sets stance = null; worst frame 45.7 ms against 4.4 ms);
- fret (f) the frame of a guitar change costs about 10 ms more in third person (stance measurement, 36 rig poses);
- look (e) ambient occlusion is a little weaker everywhere, not only near the camera (AO_NEAR_SOFTENING 0.004 -> 0.02:
  mic stand base +5.6 %, shoes +2.9 %).
Not checked by the gate: chloe (idle fingers), the jump sweep, the reduced tier, the general fingering rule, settle-on-show.
Whoever owns the track: take these with your stage if they fit its scope, otherwise list them as known issues.
- COMMITTED + PUBLISHED (see git log wf/look): W1 commit "Stop drawing the band and the work lights where nobody sees them".
  Verified: out/sheet_cull.jpg (trunk | mine: tripod close-up identical after the float unpack; band view identical apart from the P1 pools) LOOKED AT.
  Draw calls full tier hall (fin_mine.log vs p1_trunk.log): TPS 231 -> 192, POV 199 -> 160, Front 263 -> 231, Arena 275 -> 232; festival TPS 226 -> 187; club TPS 231 -> 192.
  walkperf (out/walkperf_after2.json, machine heavily loaded by other agents, frames ~500 ms, 80 frames each, baseline vs minimal):
    TPS stand x0.98 mean / x0.96 med / x0.97 fastQ, draws 137 vs 188; TPS walk x1.04 / x1.05 / x1.04, draws 181 (max 193) vs 188;
    POV stand x1.02 / x1.06 / x0.98, draws 107 vs 155; POV walk x1.01 / x1.07 / x1.06, draws 149 (max 161) vs 160.
    => draw calls now at or below the baseline in all four states; frame time while walking still ~4-5 % above on software GL (inside the ~10 % noise);
    what is left is the fill and the 190k triangles of the 2048 stage map every walking frame. Next step if wanted: box shadow proxies for the 4 amps (75k of those tris).
- MEM test (fin_mine.log part M, full tier, same frame): stage map 2048 -> 1024: amp close-up max diff 63/255, 1924 px > 8 (bassist's shadow on the grille goes soft);
  hero 2048 -> 1024: lead_front max 44, 182 px > 8 (hardly visible at 3 m). out/sheet_mapsize.jpg LOOKED AT. NOT changed: the 2048 hero map is what the brief
  reserves for the first-person view at 0.4 m (new view model of the fret track pending), and M2 measured 3x the edge crawl at 1024.

## FINISHED Dec 25 ~22:30 UTC. Final commit on wf/look: 837ce1b (tsc clean, npm run build ok, merge-tree with trunk 4a04f67 and with wf/fret: no conflicts)
- Closing sheets LOOKED AT: out/closing_tps.jpg, out/closing_pov.jpg (baseline 5173 | trunk f559519 | mine; hall, festival, club),
  out/closing_wide.jpg (trunk | mine: hall front, festival arena, club front, floor at a grazing angle), out/sheet_cull.jpg, out/sheet_mapsize.jpg,
  out/sheet_smoke.jpg (launch screen with 7 thumbnails, festival TPS + Arena with HUD on the live loop: 94 programs, glError 0, no errors).
- Baseline deck chroma share (fin_base.log), palette steps 0..3: hall TPS 14.4 47.5 15.9 46.2, festival 15.6 11.2 2.0 22.2, club 44.2 41.1 44.9 36.1
  -> mine 17.8 46.4 22.2 43.6 / 25.3 12.2 3.3 33.0 / 57.6 51.4 58.8 55.5: at or above the baseline except hall steps 1 and 3 (-1.1, -2.6 points).
- perf4 (out/perf4_after.log; standing, hall, 16 frames per camera and page, machine heavily loaded, frames 450-700 ms): ratio of means to baseline
  full 1.28/1.17/1.08/1.12, reduced 1.13/1.10/0.99/1.07, minimal 1.03/1.01/0.93/0.99 (TPS/POV/Front/Arena); medians minimal 1.09/1.06/0.98/0.99.
- memory.cjs (out/mem.log): venues_3 == venues_12 == resizes_10 (tex 225, fb 30, rb 13, buf 913, prog 94, geometries 182), glError 0;
  teardown geometries 0, rb 0, fb 3, tex 55, programs 18 (same script on the earlier trunk: 17). teardown.cjs (short identical sequence on both builds):
  17 == 17, identical names (human templates). The 18th program of the long sequence is NOT attributed.
- Left open (see final report): M1 (needs the jump height from GuitaristCharacter, a fret file), M2 (nine taps for the lead in minimal: one constant, but
  dearer in the tier that must not exceed the baseline), M3, MEM (tested, not changed), Q2, H1; walking in minimal still ~4-5 % over baseline in frame time on software GL.
- Servers stopped, ./trunk checkout removed.

## From the orchestrator, Dec 25 23:05 UTC: third release is live (trunk = main = fa1ec34)

The render stage (84974c9, 837ce1b) passed an independent gate (S/wf/gate-3/NOTES.md) and is deployed; TRUNK.txt = fa1ec34.
Nits left by the gate for this track: the doc comment of cullCrowd is stranded above boundBandMember (StageScene.ts:859-866);
the festival tower platform is coplanar with the leg faces (make it 1.72 m wide); the merged tripods hold float vertex data.
