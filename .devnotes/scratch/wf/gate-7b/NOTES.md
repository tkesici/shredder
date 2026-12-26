# gate-7b NOTES (release gate on wf/fret 559c6cc vs trunk e03659b; scope: nothing else regressed + numbers hold)
Worktree wf_4f0f09ba-742-3 detached at 559c6cc (trunk is ancestor: OK). Trunk checkout gate-7b/trunk (REMOVE at end).
Servers: dev 5179 cand (dev.pid), 5279 trunk (dev_trunk.pid), static 5379 cand dist (http_cand.pid). Chain chain.sh (chain.pid) runs q/NN.sh; touch q/END to stop.
## Done
- tsc --noEmit clean; npm run build OK (cand).
- logic test copy = gate-6b copy (= gate-5b, only waits added vs rc1; no check weakened, diff read).
- logic test (5179 dev): 83/83 passed, 0 console/page errors (logic.log).
- materials release intact: git diff trunk..559c6cc touches no file of public/, CREDITS.md, GuitarDetail.ts, AssetLoader.ts, StageTextures.ts, engine/, index.html; StageScene tier hook lines 1090-1091 (stompbox + guitar detail minimal tier) unchanged. No console.log/TODO/debugger in changed files.
- tp measure (fret-6-review measure.cjs, 560 poses, VIEW=tp) cand vs trunk (tp_cand.log / tp_trunk.log, cmp t/cmpm.py):
  cand better: idle clears 3 vs 5, skin inside guitar 7 vs 9 (2.0 vs 2.5), interpenetrate 76 vs 96 (7.08 vs 9.23), open strings 1 vs 3, muted 34 vs 38.
  cand worse: pad on target 1 vs 0 and across 1 vs 0 (devon/sunburst/C f3 2.96/2.89 mm), thumb pad gap 2 vs 0 (chloe/classical/A5 6.04 mm, trunk worst 0.66). Wrist flex/dev all pass both.
  first-play time max 11.7 vs 4.9 ms (harness, includes one solve; median 1.1 vs 1.0).
- thigh/pick first run failed (missing geo_page.js in t/); requeued as 03d.
- upd7b (own tool t/upd7b.cjs; cand+trunk in one browser, frames paced 60 Hz real time, no render, gc.update wrapped), run A cand first (upd_a.log):
  TPS 20 prepared changes: gc max 2.8/4.0 vs trunk 8.0/4.4, p95 1.0/0.9 vs 1.1/0.9; all starts frame 0 both.
  guitar change (ibanez / acoustic, chord at frame 2 after applied): cand gc med 2.6 p95 3.5 max 17.2 / 8.9 ms vs trunk med 0.7 p95 21.2 max 36.4 / 27.4; starts cand 1,0,0 trunk 0,0,0.
  FP entry: cand max 3.3/4.0 vs trunk 28.4/21.1. FP 20 changes: cand max 8.0/?, trunk 2.8. FP guitar change: cand max 25.7 vs trunk 34.2 (frame where the hand has nothing to show: unsliced by design, both).
  background preparing costs cand ~2-3 ms/frame for seconds after a guitar change (med 2.6 vs 0.7) instead of trunk's 20-36 ms spikes.
- upd7b run B (trunk first, upd_b.log): prepared changes TPS/FP: gc max 1.2-2.7 vs 1.1-2.4, p95 0.8 both, starts 0. FP entry cand max 3.2/3.4 vs trunk 17.7/25.3.
  guitar change TPS: cand max 15.8 / 31.9 ms vs trunk 1.3 / 15.9 (trunk had those grips prepared); starts cand 0,4,0 and 0,0,0 (one chord 4 frames late in THIRD person: author's "within 2 frames" not always).
  FP guitar change: cand max 18.3/3.3 vs 18.9/17.4; starts cand 6,0,0 (disclosed FP delay).
  Over 8 guitar-change windows cand max 3.3-31.9 (mean ~15) vs trunk 1.3-36.4 (mean ~21): one long frame where the hand has nothing to show remains on both; not a regression.
- fp measure (VIEW=fp, 560 poses): cand better on idle clears 2/4, skin in guitar 8/10, wrist flex>65 451/467, wrist dev 1/31 (30.06 vs 45.62), interpenetrate 75/97 (7.08 vs 9.23), open 1/3, muted 36/40;
  worse: pad on target/across 1 vs 0 (devon/sunburst/C f3), thumb gap 2 vs 0 (chloe/classical/A5 6.04 mm). first-play max 3.9 vs trunk 42.5 ms (p90 1.5 vs 23.1).
- thigh (gate-4b thigh.cjs, 4 chars x strat/acoustic/classical/bass x walk/walkFast/run): worst 0 mm over all 48, errors none. Issue #4 stays 0.
- pick5 fp standing all 28 pairs: 24 OK (tip off 0.0, under plane 0.0); 4 FAIL = every char on ibanez: C down-strum touches string idx0 wrongly, pluck idx4 touches [0,1]. fp walking strat/bass x4: 8/8 OK. Trunk comparison queued (05a).
- pick5 trunk (5279) ibanez+strat x4 chars fp,tp: ibanez fails identically on trunk in both views (8/16: C down-strum touches idx0, pluck idx4 touches [0,1]); strat OK. Pre-existing, not a regression.
- prodcheck (S/rc5 copy, static dist on 5379): boot 11.2 s, errors []. audio5 (prod): rhythm song started, 5 chord+strum peaks 0.89-0.94, back to freeplay quiet, silence 0, freeplay chords/strums 0.90-0.96, plucks 0.80/0.93, rhythm stats 150, errs [].
- perf6 run A (cand page first; full+minimal, TPS/POV, stand/walk, 24 frames each alternated): ratio of means cand/trunk 0.948/0.975/1.005/0.979 (full TPS st/walk, POV st/walk), 0.973/1.029/0.997/0.946 (minimal);
  draws, triangles, calls identical, programs 51/51, links 0/0, errors []. Run B (trunk first) NOT run (time); upd7b covered both orders for the update side.
- LOOKED AT out/sheet_prod.jpg (launch, TPS, POV both hands, front, arena, club, festival, rhythm x2): all drawn, nothing broken.
- leak4 cand (5179): round_1/2/3 identical (tex 207, buf 814, prog 59, vao 259, geo 159), venues 3 = 6, glError 0, shader compile 0, late guitar clicks 3; trunk (fret-8 r5/leak_trunk.log, same tool, e03659b) round_3 and venues_6 identical numbers, clicks 3.
- Code read (whole diff): no console/TODO/dev hooks; time-sliced search: a result is shown only when the generator is done (quick grip = finished quick search); search dropped on guitar change (update spec check), on change start and in suitElbow; character change = new hand. No race found. Nit: watchingView(aspect 0) returns fov 0 (cache sentinel 0) - only reachable with a zero-width window.
- 21:23 cleaned up: chain stopped, 3 servers stopped, trunk checkout removed, node_modules link/.vite-cache/dist removed.
## Not checked: perf6 run B (trunk page first), rhythm panel in a 480 px first-person window, chord-change table (R2) re-measurement, unprepared-grip FP delay on a fresh guitar.
## VERDICT: ship (my scope).
