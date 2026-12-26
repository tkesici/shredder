# load-1 (track look, loading stage) — working notes

Worktree: /home/user/shredder/.claude/worktrees/wf_c62a2955-57f-3, dev server 5196 (pid in dev.pid).
Started from wf/look = 837ce1b ("before"). Trunk (live) = 4a04f67; wf/look does not contain the trunk's merge commit.

## Servers I started (stop at the end)
- dev.pid: vite 5196 (my worktree)
- dev_before.pid: vite 5297 serving $L/before (detached worktree of 837ce1b, the state before this stage)
- http5296.pid: static prod build of 837ce1b ($L/before/dist)
- http5190.pid: static prod build of the baseline f29fe67 (loadaudit/rel/dist) — was gone after a reboot, restarted by me
Remove the worktree $L/before at the end (git worktree remove).

## Step 0 — inventory before (837ce1b), 1280x720, software GL, spinner dropped in the probe
- out/before_prod_1.json: reveal 18.86 s, launch-painted 19.83, buttons-enabled 59.7 s; 81 programs before reveal, 94 after streaming;
  216 textures / 360 MiB allocated before reveal; long tasks before reveal 27, sum 13.3 s, longest 1654 ms, 22 over 250 ms; 27 requests.
- out/base_prod_1.json (baseline f29fe67, same session): reveal 16.35 s, 73 programs, 186 textures / 323 MiB, longest task 1842 ms.
- out/before_dev.json (+ before_programs_c.txt = compact program table): launch frame 230 draws (202 without thumbnails), 904 ms.
- The 81 programs before reveal: spinner rig 3 | inset composite 1 | stray depth program from the spinner's stand-in (no shadow
  lights in that scene, never drawn with) 1 | PMREM 2 | stage lit 27 | crowd 14 | bassist 7 | haze volume 1 + post passes 5 |
  shadow depth 10 | thumbnail rig 10. Streaming adds 13: Les Paul 5 + 1 depth, Ibanez 2, club 1, festival 4.
- Programs the render work added to the plan's baseline count: inset composite, haze volume, 5 post passes = 7
  -> target before reveal = plan's 42 + 7 = 49.
- Render work vs plan's assumptions: lit programs now compile for an off-screen target (sceneWarmTarget), warmDraw already warms
  the post passes; depth stand-ins exist (10 programs, all used except the spinner's stray one); 3 programs still link in the first
  painted launch frame in the dev run (81 -> 84 at launch-painted) — check which.

## Decisions
- Thumbnails: static WebP rendered by the game's renderer through a dev-only route (no spin: a sprite-sheet spin at 5 fps looks
  worse than a still; a live spin needs the second light rig's programs back).
- Crowd culling: exact SAT test (src/engine/ViewCulling.ts) instead of the plan's box-face test, which would not cull the Front view.

## Log

- 21:30-22:15 Built the whole flow in one go; commit e01495c published to wf/look (first checkpoint).
  * new files: src/engine/ViewCulling.ts (SAT box/frustum), src/engine/yieldToMain.ts (MessageChannel when hidden),
    src/game/StagePreparation.ts (serial queue, urgent picks, retries, stopPreparingAhead), src/game/MaterialClasses.ts
    (neutral 1x1 slot fills + instance colours), src/ui/bootReport.ts (marks + ?boot=1), src/dev/guitarThumbs.ts (dev-only
    /?thumbs studio), public/thumbs/*.webp (7 x ~8 kB, 324x156, rendered via scratch thumbs.cjs).
  * AssetLoader: loadFirstScreenBundle (strat+selected guitar+bass, hero, band, dressing, env); fetchBytes cache (preload-compatible
    fetch), deferred getGuitar/getCrowdTemplates/prefetch; crowd files prefetched (bytes only) once the first wave is in.
  * ConcertRenderer: warmDrawLate (layer 31 camera, per-batch attach/reveal/restore), one first use per warm batch.
  * StageScene: thumbs removed; attachCrowd (sliced bake, prewarm, shown only when out of view or at the cut to the stage);
    pacing (frame cost > 100 ms while background work: one frame per 4 costs); crowd bounds padding 0.75 -> (0.4,0.3,0.4)
    so the Front camera (which sits inside the old padded box) culls the crowd.
  * main.ts: reveal after first-screen warm-up; queue order crowd, sunburst, club, ibanez, festival, devon, acoustic, chloe,
    maya, 12string, classical; picks -> ensurePicked (busy class .is-loading, toast on stage); Enter gated on crowd + selection.
  * Dev numbers (5196, with spinner, 960x600): reveal 12.0 s with 44 programs, enter-ready +1.0 s (50), background-idle +2.1 s (63).
  * First prod pair (1280x720, spinner dropped) at 56 programs (before material classes): cand 15.26 s vs before 19.61 s.
  * looks: out/looks_before, out/looks_before2 (noise floor), out/looks_2 (mine): 12 stage frames within the noise floor
    (mean 1.1-1.7/255; differences are outlines of the lead and drummer = idle animation phase, see out/diff_hall2.jpg);
    crowd culled in Front (231 -> 188 calls, 848k -> 521k tris). Launch sheet out/sheet_launch.jpg looked at.
  * acc.cjs patient (dev): 0 createProgram/linkProgram/compileShader on the stage over 3 tiers x 3 venues x 4 cams, 7 guitars,
    4 characters; no request on the stage. acc.cjs eager: Enter at reveal -> on stage 2.3 s later, 16 compile calls all inside a busy state.
  * logic_test.cjs (adapted copy in this dir: waits for the stage after Enter and for busy states): 82/83, the one failure was the
    test not waiting for the on-demand Les Paul (fixed in the copy, rerun pending).
- NEXT: Enter now drops queued ahead-items at the click (was: waited for the item that started after the crowd). Then prod A/B x3,
  network (preload, favicon, HDRI 512), spinner pacing, robustness runs (switching/abort/hidden), memory rounds, throttled run.
- 22:15-22:30 Second commit b36bb27 (NOT yet published at the time of writing; publish after series.sh steps 1-5 pass):
  * material classes brought programs before reveal to 44 (dev: reveal 44, enter-ready 50, all 63).
  * preload hints for the 8 first-wave GLBs, the hall HDR and 6 stage textures (resource timing shows each once, initiator "link").
  * HDRIs 512x256 (files from loadaudit/hdr, box-downscaled): out/env_1k vs out/env_512 (PNG, deterministic), sheet out/sheet_env.jpg
    looked at: drum shells/chrome and Les Paul lacquer identical to the eye; mean diff 0.7-0.8/255, >8: <= 0.03 % in the lacquer
    and drum close-ups (the "chrome_mic" camera missed the stand; its diffs are bassist animation). 1k files removed.
  * favicon 256x256 166 kB -> 64x64 2.8 kB.
  * FINDING: WebGL work was queued far ahead of the GPU. With the spinner drawing fewer frames the boot "finished" 3 s early and
    then froze 3.3 s in BootSpinner.finish()'s canvas readback. Fixed with fenceSync/clientWaitSync after every warm batch and
    upload slice (ConcertRenderer.whenGpuCaughtUp). Dev: longest task before reveal 3272 -> 532 ms, warm->reveal gap 1748 -> 41 ms.
    Post-reveal phases look longer now (enter-ready +3.5 s, idle +6.3 s in dev with launch frames) because they are now honest.
  * boot spinner pacing (frame interval > 33 ms -> draw once per 3 intervals).
- series.sh running in background (acc eager/switching/abort/hidden, logic test, 3x boot cand/before/base, 3x click cand/before/base,
  throttled 10 Mbit cand/before, acc patient). Progress in out/series.log. Other agents (gate-3, fret) share the two browser slots,
  so it is slow. While it runs the worktree must not be edited (dev server serves current files).
- Scripts in this dir: looks.cjs/cmp.py (looks), acc.cjs (late compiles + robustness), click.cjs (Enter at reveal, any build),
  env.cjs (reflection close-ups), mem.cjs (launch draws + memory rounds), thumbs.cjs (regenerate public/thumbs), dbg.cjs, sum.cjs.
- 22:45 b36bb27 PUBLISHED to wf/look after: acc eager / switching / abort / hidden all PASS (out/acc_*.json), logic_test 83/83.
  Uncommitted in the worktree: caps on the paced frame cost (StageScene, BootSpinner), frame-cost reset on visibilitychange,
  optional chaining in bootReport. Commit after the final patient run of series.sh.

## Series 1 results (build b36bb27; prod builds served statically, 1280x720, spinner dropped, loadavg 2.3-4.5: gate-3 and fret ran too)
- Boot only, 3 alternating rounds (out/s_cand_N, s_before_N, s_base_N .json; sum.cjs prints them):
  reveal cand 11.11 / 12.02 / 11.02 s (median 11.11) | before (837ce1b) 19.31 / 21.52 / 18.99 (19.31) | baseline f29fe67 15.66 / 17.44 / 14.21 (15.66)
  -> 42 % below before, 29 % below the production baseline.
  programs before reveal 44 | 81 | 73; textures 163 / 200 MiB | 216 / 360 | 186 / 323;
  long tasks before reveal n 19-20, sum 3.5-4.1 s, max 445-709 ms, over 250 ms: 4-8 | before n 29-35, sum 12.7-13.9 s, max 1351-1691, over 250: 21
  | baseline max 1466-2894, over 250: 14-18.
- Wire bytes before reveal (wire_bytes.py s_cand_1): 6.21 MB in 30 requests, of which 1.32 MB are the three crowd files fetched
  during the warm-up without holding the reveal -> 4.89 MB hold the reveal. before 9.38 MB.
- Enter clicked in the task that reveals (click.cjs, out/c_*.json): on stage at cand 17.3 / 17.4 / 13.8 s | before 21.2 / 19.0 / 19.5 |
  baseline 16.5 / 16.7 / 15.6. Wait after the click: cand 3.1-6.2 s (the crowd job), others ~1 s (their first frame).
  -> below the trunk, about a second above the old baseline: improved in the next build (see below).
- Throttled 10 Mbit/s + 40 ms RTT, cache off (out/t_cand, t_before): reveal 16.2 s vs 27.7 s.
- acc patient again PASS (0 compile calls on the stage), logic 83/83, eager/switching/abort/hidden PASS.
- Long tasks > 250 ms, attributed with a CPU profile on the dev server (click.cjs ... profile, out/c_prof.json):
  * one before reveal that is NOT shader work: the StageScene constructor (hand-skin preparation in HumanIK = other track's code,
    plus PMREM) 260-350 ms in prod, 495 ms in dev. PMREM moved into its own task + a yield after the constructor (next build).
  * all others before reveal are 100 % native time in GL calls (program link / first use).
  * between reveal and stage: 2-4 tasks of 0.8-1.1 s on every build = the launch screen's own frames on software GL
    (90-96 % native, the rest stage update). Same on before and baseline (max 872-1119 / 831-1007 ms).

## Build 3 (uncommitted at the time of writing; series2.sh measures it)
- warm batches: a batch with a first use no longer shrinks the batch size; late warm-up measures its fixed cost like the boot path.
- no launch frames (1 per 16 frame costs) while the player waits after clicking Enter.
- PMREM in its own task, yield after the StageScene constructor.
- caps on paced frame cost (1 s stage, 250 ms spinner), reset on visibilitychange, optional chaining in bootReport.

## Series 2 results (build 3 = b36bb27 + warm batch sizing, awaited pacing, PMREM task; loadavg 3.0-4.0)
- click (Enter in the reveal task): on stage at cand 17.1 / 14.4 / 14.4 s (median 14.4) | before 21.3 / 19.8 / 19.2 (19.8) | baseline 15.5 / 16.4 / 16.5 (16.4)
  reveal in those runs: cand 12.5 / 10.6 / 10.9 | before 20.1 / 18.7 / 18.1 | baseline 14.7 / 15.4 / 15.5. (out/c2_*.json)
- boot: reveal cand 10.94 / 11.50 / 10.77 (10.94) | before 18.88 / 17.49 / 16.86 (17.49) -> 37 % below. (out/s2_*.json)
- mem.cjs (dev, 1280x720): launch "look" frame 138 draws / 329k triangles (before 204 / 658k), guitar close-up 147 (before see below);
  renderer.info.memory after rounds 1/2/3 of 3 venues + 7 guitars + 4 characters: geometries 193/193/193, textures 235/235/235,
  programs 63/63/63, glError 0. (out/mem_cand.json, out/mem_before.json)
- acc2 switching screenshot out/acc2_switching.jpg looked at: Maya, Ibanez, festival, crowd present.
- FINDING: the > 250 ms tasks before reveal all lie after the last program was created: the first (450-700 ms) at the end of the
  texture upload phase (a hundred mip chains queued behind 7 ms of calls), the rest 260-340 ms = warm batches with a first use.
  Upload slices are now sized by the fence time (commit b24de50). series3.sh measures b24de50 (final candidate):
  acc patient/eager/hidden/abort, logic, 3 rounds boot+click cand/before, one boot each WITH the spinner, looks_3.
- 23:32 b24de50 PUBLISHED (acc3 patient/eager/hidden/abort PASS, logic3 83/83). Worktree has uncommitted merge-friendliness edits (imports moved, drawNextFrame() instead of lines in the setters, attachCrowd moved): only remaining conflict with wf/fret a2d4f68 is the 4-line doc comment of StageScene.warmupFullPipeline; merge with trunk fa1ec34 is clean.

## Series 3 results (b24de50; loadavg 2.0-3.7)
- boot: reveal cand 9.91 / 10.13 / 10.44 (median 10.13) | before 15.48 / 14.52 / 15.75 (15.48) -> 35 % below.
  long tasks before reveal: n 23-25, sum 3.2-3.4 s, max 275-426 ms, over 250 ms: 2-3 | before sum 9.7-11.5 s, max 1114-1362, over 250: 15-18.
  The upload-phase stall is gone in 2 of 3 runs; what is left over 250 ms are warm batches with a first use.
  before reveal: textures 163 / 200 MiB allocated (before 216 / 360), 122 MB uploaded (242), renderbuffers 66 MiB (66),
  GLSL 2.73 M chars (6.04 M), wire 6.21 MB = 4.89 holding the reveal + 1.32 crowd (before 9.38).
- click: on stage cand 16.6 / 13.6 / 13.3 (13.6) | before 19.0 / 14.8 / 15.3 (15.3); lower in every pair. Wait after click 4.0-4.4 s.
  long tasks reveal..stage: cand 3-4, max 747-854 ms | before 1-2, max 835-903.
- with the spinner (one pair): reveal 9.26 vs 17.93 s; longest task before reveal 237 ms (0 over 250) vs 1197 ms (19 over 250).
- looks_3 (HDR 512 etc.) vs looks_before: 12 stage frames mean diff 1.14-1.74/255 (noise floor 1.09-1.64), mean luma within 0.0002,
  > 24/255 on <= 0.08 % of pixels (outlines of the animated lead / drummer). Sheet out/sheet_final.jpg (boot screen, launch look,
  guitar close-up; before left, now right) looked at.
- prod sanity with ?boot=1 on the final dist: reveal 9.6 s (spinner on), enter-ready 12.8 s, background-idle 17.8 s, 44 / 50 / 63 programs.
- 71a395c (merge-friendly refactor) published after acc4 patient + eager PASS.

## Frame cost check (walkperf.cjs copy in this dir: before 5297 vs candidate 5196, same tier, one browser, interleaved)
- minimal tier, 71a395c: TPS stand x1.00 mean / x1.02 median / x1.01 fastest quarter; TPS walk x0.99 / x1.05 / x1.02;
  POV stand x0.99 / x1.02 / x1.02; POV walk x1.01 / x1.01 / x1.01 (out/walk_minimal.json) -> about +1-2 %.
- ablation without the prop slot fills: TPS stand x1.01 / x1.00 / x1.00, walk x1.00 / x0.99 / x0.99 (out/walk_minimal_noprop.json).
- variant kept (5b7f06f): props get albedo/normal/roughness filled but NOT metalness (floors and walls): TPS stand x1.01/x1.01/x1.01,
  walk x1.00/x1.00/x1.00 (out/walk_minimal_d.json). Costs one program (45 before reveal instead of 44).
- series4.sh running: acc5 patient + eager on 5b7f06f, 3 boot pairs, looks_4, walkperf full tier, logic. Servers restarted for it:
  vite 5196 (worktree), vite 5297 + static 5296 (before worktree re-added at load-1/before), static 5298 (dist). STOP THEM AT THE END
  (pkill by command line; the pid files are stale) and remove the before worktree.

## Series 4 results (5b7f06f = props without metalness fill; loadavg 1.7-2.4) — superseded by 4973b12 below
- boot: reveal cand 8.40 / 8.20 / 8.17 (8.20) | before 12.98 / 13.83 / 12.53 (12.98) -> 37 % below; 45 programs before reveal.
  long before reveal: sum 2.6-2.9 s, max 332-371 ms, over 250: 1-2 | before sum 9.1-10.0 s, max 994-1529, over 250: 13-17.
- acc5 patient + eager PASS, logic4 83/83, looks_4 within the noise floor.
- walkperf FULL tier (out/walk_full.log): TPS stand x1.01/x1.01/x1.01, walk x1.02/x1.01/x1.02, POV stand x1.01/x1.01/x1.01,
  walk x1.01/x1.00/x1.01 -> still about +1 %, consistent sign.
- acc5 eager showed stage-entered 1 s after enter-ready: a launch frame slipped in at the task boundary inside
  StagePreparation.stopPreparingAhead (yieldToMain). Removed.

## Final candidate 4973b12 (amended, replaces 5b7f06f; NOT published until series5 passes)
- props: only the albedo fill of vertex-coloured guitar parts; no normal/roughness/metalness fills on stage dressing
  (variant "a" of the ablation: frame cost at parity). Expect 47 programs before reveal.
- stopPreparingAhead without a task boundary.
- series5.sh: acc6 patient + eager, 3 rounds boot + click cand/before, walkperf minimal + full, looks_5, logic5,
  acc6 hidden/abort/switching, mem5. When ALL DONE and green: git branch -f wf/look HEAD, stop servers, remove before worktree.

## Interrupted Dec 26 ~00:35 UTC by the usage limit (resumed 02:10 UTC)
- Nothing uncommitted was lost. The last commit of the dead agent, 4973b12, had not been published; wf/look now points at it: treat it as unverified until you have checked it.
- Dev servers are gone (machine restarted); worktrees removed, also the "before" checkout: recreate what you need.

## Resumed Dec 26 02:06 UTC (successor)
- Series 5 on 4973b12 had finished everything except acc hidden/abort/switching and mem: acc6 patient + eager PASS, logic5 83/83,
  boot reveal cand 8.80 / 9.10 / 9.42 (median 9.10) vs before 15.17 / 13.63 / 13.72 (13.72) -> 34 % below, 47 programs before reveal,
  long tasks before reveal max 263-414 ms (1-2 over 250) vs 1005-1221 (13-17); click: on stage 12.1 / 11.5 / 11.2 vs 14.5 / 14.8 / 13.7;
  walkperf minimal x1.00-1.02, full x0.96-1.03 (median up to x1.06 in one state; noise).
- Trunk is now fa1ec34 (third release = 837ce1b + the fret track's e3e9da1). Merged it into the branch (dfb88cb, clean), then a
  comment-only commit so the only conflict with wf/fret (doc comment of warmupFullPipeline) resolves by taking this side.
- Servers started by me: vite 5196 (worktree, dev.pid), vite 5297 (before = trunk fa1ec34 at load-1/before, dev_before.pid),
  static 5296 (before/dist), 5298 (worktree dist), 5190 (baseline dist). STOP AT THE END; git worktree remove load-1/before.
- series6.sh (pid in series6.pid) verifies the merged tree: acc7 patient/eager/hidden/abort/switching, logic6, mem6, looks_6 vs
  looks_trunk, 3 rounds boot + click cand/before/base, throttled pair, spinner pair + boot shots, walkperf minimal/full.
  Progress in out/series6.log. Do not edit the worktree while it runs. Publish wf/look when acc + logic are green.
- 02:28 PUBLISHED wf/look = 5cf2e71 (4973b12 + merge of trunk fa1ec34 + comment-only commit) after, on the merged tree:
  acc7 patient PASS (0 createProgram/linkProgram/compileShader on the stage, no request), eager / hidden / abort / switching PASS,
  logic6 83/83, tsc clean, build ok. Rest of series6 (mem, looks, timing rounds, throttled, spinner, walkperf) still running.
- series6 so far (merged tree 5cf2e71): mem6 geometries 193/193/193, textures 235/235/235, programs 66/66/66 over three rounds, glError 0.
  looks_6 vs looks_trunk (trunk fa1ec34 dev 5297): 12 stage frames mean diff 1.11-1.73/255 (noise floor of two trunk runs 1.09-1.64),
  > 24/255 on <= 0.05 % of pixels, all on the outlines of the animated lead / bassist / drummer (out/sheet6_front.jpg looked at:
  hall and club Front, crowd culled, no pixel differs in the lower part of the frame). Mean luma within 0.0002, clip share equal.
  Front view 231 -> 188 calls, 848k -> 521k triangles; other views equal.
  Launch screen (out/sheet6_launch.jpg, out/strip6.png looked at): scene equal; the dock cards are still pictures of the guitars'
  fronts filling the card instead of small spinning models (intended, allowed by the brief). Players will notice they do not spin.
- mem.cjs "launchLook calls" is ONE frame of renderer.info and depends on whether that frame refreshed the stage shadow map
  (138 without, 181 with). launchdraws.cjs counts GL draws per frame over 10 frames instead (series6b.sh, runs after series6).

## FINAL (Dec 26 02:55 UTC) — wf/look = 5cf2e71, stage closed
Series 6 on the merged tree (prod builds served statically, 1280x720, spinner dropped, alternating, loadavg 2.4-3.9; before = trunk fa1ec34, base = f29fe67):
- reveal: cand 11.75 / 11.88 / 11.89 s (median 11.88) | trunk 19.05 / 18.34 / 17.59 (18.34) | baseline 14.57 / 14.62 / 12.54 (14.57)
  -> 35 % below the trunk, 18 % below the baseline. (series 5, 4973b12 vs 837ce1b, loadavg 2.3-3.4: 9.10 vs 13.72 = 34 % below.)
- programs before reveal 47 | 81 | 73 (target 42 + 7 post = 49); at enter-ready 53; everything prepared 66 | 94 | 85.
- textures before reveal 163 / 200 MiB | 216 / 360 | 186 / 323.
- long tasks before reveal: n 20-26, sum 3.7-3.9 s, max 366-541 ms, 5 over 250 | trunk sum 11.8-13.0 s, max 1351-1519, 19-21 over 250
  | baseline sum 9.7-11.6 s, max 1116-2107, 13-17 over 250. All cand tasks > 200 ms lie in the warm-draw phase (3.5 s .. reveal).
- wire before reveal 6.21 MB in 30 requests = 4.89 MB the reveal waits for + 1.32 MB crowd (low priority, during the warm-up) | trunk 9.38 | baseline 9.35.
- Enter in the reveal task: on stage at 15.47 / 15.32 / 14.67 s (15.32) | trunk 19.02 / 19.03 / 16.96 (19.02) | baseline 14.95 / 15.76 / 13.20 (14.95);
  wait after the click 3.3-3.5 s | 0.9-1.1 | 0.8-0.95; longest task reveal..stage 912-983 ms | 855-1023 | 724-899.
- throttled 10 Mbit/s + 40 ms: reveal 15.0 s vs trunk 24.6 s. With the spinner: 10.0 vs 18.4 s, longest task 403 vs 1344 ms.
- GL draws per launch frame, 10 frames (launchdraws.cjs): look 159.5 (181 / 138 alternating with the stage shadow map) | trunk 230.5 | baseline 222;
  guitar close-up 130 | 158 | 147.
- walkperf trunk dev vs cand dev (mean / median / fastest quarter): minimal TPS stand x0.98/0.98/1.00, walk x1.06/1.05/1.01, POV stand x1.02/1.01/1.00,
  walk x1.04/1.05/1.03; full TPS stand x0.98/1.01/1.00, walk x1.02/1.03/1.01, POV stand x1.01/0.98/0.99, walk x1.00/1.00/1.00. Draw counts identical.
- ?boot=1 on the prod build (out/bootreport6.log, .jpg looked at in out/sheet6_boot.jpg): table with driver, parallel compile, marks, programs.
- Boot screen pair out/boot6_before.jpg / boot6_cand.jpg looked at (same screen; the guitar is at another phase of its spin).
- Merge: trunk fa1ec34 is merged in. merge-tree with wf/fret 9e1096f: no conflict; the merged tree type-checks (not run).
- Servers 5196/5297/5296/5298/5190 stopped, load-1/before worktree removed. tsc clean, build ok.

Not done (small, each needs its own before/after): stage textures through ImageBitmap (plan 6.6.2), spinner layout read per frame (6.8b),
club/festival procedural textures built with their venue (6.12), 256 px crowd textures (6.11). Not measurable here: any real GPU.
For the next stage: after the tracks are merged, rerun acc.cjs patient on the merged tree (first person on the real body may draw
programs the warm-up has not met); gate-3 nits for this lane still open (tower platform coplanar with its legs, merged tripods as floats).
