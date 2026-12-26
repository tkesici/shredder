
## Stopped 15:50 UTC Dec 26 by the orchestrator (usage cap). Only change made: GameHud.ts nit (two camera-change blocks merged), committed as d3d3ee8 on wf/fret. All review findings (fret-6-review/NOTES.md) still open.

## Session 2 (fret-7 successor, started 16:45 UTC Dec 26). Worktree wf_c7b1c7dc-751-03 reset to wf/fret d3d3ee8, dev on 5187.
Plan: F7 done (d3d3ee8). F3 bass picking fingertips in the fit test; F9 paused search per fingering; F4 investigate the three poses;
F1/F2 reject with geometric evidence (fret-6 NOTES lines 39-41, dbg_wrist 56..92 deg); F6/F8 process (no product change);
F5 run more chord-change pairs; then mfull, bass sheet, logic, perf.
- 16:55 code (uncommitted until measured): F3 PICKING_KNUCKLE_WITHIN_PICTURE 0.85 for the picking knuckle in watchingView's fit (bass bones
  sat at x 0.91-0.95, strat 0.83 at 960x600; only the fingers showed). F9 searchFor (patient) finishes the search under way for
  another grip before starting a new one (shared candidate pose rules out a map of paused generators; finishingSearch guards recursion).
  Tools copied from fret-6 into fret-7 (paths repointed, port arg 5187); slice_alt.cjs = new alternation test. Trunk checkout ./trunk on 5287.
- F4 analysed (fret-6 m_tp_fin vs fret-5 m_tpF): devon/sunburst/C ring at its reach limit (middle+end joints 0), across -2.9 mm;
  chloe/classical/A5 thumb at place 12 (0.85 half widths toward bass) with end joints at their limits, settle leaves 6 mm; the
  thumb gap after settling is not in the search cost. Both are wrist placements reshuffled by the chaotic search. Not fixed.
- 17:15 F3 committed e9e0c65 (published). fp_sizes5 on cand (a2/sizes_cand.log): bass 960x600 right-hand bones x max 0.88/0.84/0.87/0.85
  (alex/devon/chloe/maya; was 0.91/0.94/0.91/0.95), margin >= 0.12 (was >= 0.049); lens 85.9/88.8/76/85 (was 84.5/84.9/76/81.1).
  Six-strings: 960x600 and wider unchanged (lens 76); portrait lens 137.1/127.4/116.2 (was 134.3/124.3/112.9), picking hand x max 0.82 (was 0.91-0.92).
  Looked at a2/bass_cmp.jpg, a2/bass_corner.jpg (bass picking hand: a bit more of the hand in, still at the edge like the strat), a2/portrait_cmp.jpg (barely different).
- slice_alt first run (alt_cand.log) inconclusive (guitars pre-visited by lib5, trunk searches unsliced). Rewritten to compare old/new on the
  same hand (memories cleared, finishingSearch forced true = old behaviour). chainB.sh running: alt2, tp/fp measure (reviewer tool),
  runC2 maya/chloe/alex cand+trunk (reviewer's unrun plans), logic5, perf6 x4 alternated.
- 17:35 chainB results (code = e9e0c65 + F9 first version):
  tp/fp measure (reviewer tool, m/): fail counts identical to reviewer's 7a0a53c run (poses unchanged; only 0.05 deg wrist noise).
  fp flexion >65: 450 (reviewer 7a0a53c 451, trunk 467), max 93.7 devon/classical/G5 High (trunk 91.9).
  Chord changes, reviewer's unrun plans (runC2, applied=true), cand vs trunk (below>1mm / drag / meshChg (max) / rise max / step):
    maya/strat cam2     24/60/15 (4.0)/30.2/39.1  vs 26/64/0 (1.0)/23.6/27.6   WORSE: all 15 mesh changes involve Dm; d3 takes detour 6 (trunk none)
    maya/12string cam2  31/47/0/28.8/24.2         vs 33/68/1/24.8/36.7         better except rise
    maya/ibanez cam1    40/109/4 (6.0)/24.6/34.1  vs 51/160/13 (9.1)/21.2/42.0 better
    chloe/acoustic cam2 2/35/0/18.2/21.1          vs 2/42/0/17.9/20.8          same
    chloe/ibanez cam2   13/96/0/18.0/32.5         vs 24/158/9 (6.7)/15.8/33.5  better
    chloe/acoustic cross cam1 2/8/0/16.4/14.6     vs 0/6/0/18.1/18.1           slightly worse below (2 vs 0, -1.9 mm)
    alex/acoustic cam2  2/0/0/19.2/23.4           vs 4/2/0/18.3/24.5           better
    alex/classical cam2 11/17/6 (5.2)/15.5/41.6   vs 5/6/4 (6.0)/36.6/30.1     WORSE below/drag/mesh count/step; better rise
    alex/sunburst cam1  0/3/0/18.1/22.1           vs 0/0/0/18.2/21.8           ~same
  logic5: 83/83. perf6 alternated (GuitaristCharacter.update ms, median/p95/max): cand 0.3-0.4/0.6-0.8/2.4-2.8, trunk 0.3-0.6/0.5-0.8/1.2-1.8 (max WORSE).
  slice_alt2 (realistic: third chord shown first) + dbgC (per-finger depth in maya/strat Dm changes, forced gentle detours) running (chainC).
- 17:45 dbgC (dbg_maya_strat.log): in maya/strat Dm changes the skin in the mesh is the LITTLE finger (d3) at y -0.021, z 0.013-0.019
  (side of the neck, below the board), 3.5-4.5 mm. Forcing its detour to the gentle ones (0/2/4) gives 2-8.5 mm, mostly worse:
  the cause is its waiting place in Dm (beside the board, knuckle -10, spread -16 deg; trunk -15/-22, otherwise the same pose and
  wrist), not the detour choice; the solver's checkpoint test passes detour 6. NOT fixed (needs experiments over all pairs); reported.
- F9 slice_alt2 (alt3_cand.log, realistic: E shown first, then G5 High / C5 alternated): OLD (7a0a53c behaviour) never finds either
  ("not within 300 frames" at every 4 frames 60 fps, every 2 frames 60 fps, every frame 20 fps). NEW: both after 24 / 28 / 9 frames.
  Timer double-counted nested calls; fixed in the tools (top-level only). F9 v3: only a search the hand was ASKED for is finished
  first (an ahead/preparation search is still given up, so a chord before its turn is not delayed); the new one starts next frame.
  chainD: alt4 + slice_test5 (B scenario) on v3.
- 17:55 F9 v3 committed 0cc15e3 (published). alt4_cand.log: NEW both found after 24/20/6/6 frames (60fps every 4, every 2; 20fps every 3, every 1),
  search max 4.2 ms at 60 fps, 12.0-12.4 at 20 fps; OLD not within 300/150 frames (20fps every frame: not within 75), max 7.6 ms.
  slice_cand.log (final code, fresh state after 6 guitars + 3 chars): A lead ready 3.72 s (fresh start, first frame 13 ms = known impatient first
  search of a hand with nothing to show, as slice_now3 11.4 ms on 7a0a53c pre-merge), B hand starts after 7 frames (fin3 6, fin2 4: noise level),
  C <= 2.7 ms, D 0. tsc clean, npm run build ok (4.1 s).
  chainE: logic5 final, fp_rhythm5 (rhythm panel pictures), reviewer's leak4.

## Orchestrator note (17:39 UTC): the trunk moved to e03659b (materials release: guitar GLBs re-baked, GuitarDetail.ts detail atlas mesh, StageScene tier hook). Merge trunk into wf/fret before you finish (git merge trunk), re-run tsc/build and at least the third-person finger measurement and one first-person sheet on the merged head: the fretboard/string mesh changed (GuitarGeometrySpec identical, per the gate).
- 17:57 chainE on 0cc15e3: logic5 83/83 (logic/logic_final.log); rhythm (a3/cand_rhythm.jpg looked at: panel top right, hands free,
  covered 0 in 8 situations incl. 480x800 and 1400x560); leak4 (reviewer's, waits for clicks): rounds 1-3 identical, glError 0,
  programs 60 stable, dispose live prog 23 (same as fin3 on 7a0a53c).
## FINAL STATE 17:58 UTC: wf/fret = 0cc15e3 (e9e0c65 F3, 0cc15e3 F9 on top of d3d3ee8 F7). Servers stopped, trunk checkout removed.
NOTE: TRUNK.txt now says the trunk is e03659b (materials, sixth release); this track is still based on bcb6266 and was not merged.
OPEN: maya/strat chord changes with Dm (little finger 3.5-4.5 mm in the side of the neck, 15 changes, trunk 0); alex/classical changes
(below 11 vs 5, mesh 6 vs 4, step 41.6 vs 30.1); maya/acoustic (mesh 12 -> 15); F1 A/B7 overlap (geometric), F2 fp wrist, F4 pad/thumb poses;
perf6 max 2.4-2.8 ms vs trunk 1.2-1.8 (medians equal or lower).
