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
