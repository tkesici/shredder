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
