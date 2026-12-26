# gate-6b NOTES (release gate on rc/6 = 16755a5 vs trunk bcb6266; scope: nothing else regressed + announced numbers)
Worktree wf_489e13a2-550-2 detached at rc/6. Trunk checkout gate-6b/trunk (REMOVE at end). Servers: dev 5179 cand, 5279 trunk, static 5379 cand dist, 5479 trunk dist (pids *.pid). Chain: chain.sh (chain.pid) runs q/NN.sh in order; touch q/END to stop.
## Done
- tsc --noEmit exit 0; vite build exit 0 both. dist 12,112,540 vs 11,591,298 B = +521 KB (author +525 KB: ~confirmed).
- boots (own boot6 + probe6 with GL texture byte tally; prod, 3 alternated pairs, Enter at reveal):
  reveal cand 10729/11946/11854 vs trunk 12732/12386/10900 (no regression); painted 14907/16902/16905 vs 17544/17239/15228.
  programs reveal/stage 45/51 vs 46/52 CONFIRMED. GL texture at reveal 151 tex / 211.8 MiB vs 140 / 194.8 = +17.0 MiB CONFIRMED (stage 257.1 vs 240.1).
  bytes requested before reveal raw 8.68 vs 8.47 MB = +0.21 CONFIRMED. GL compile/link in 4 s after entry 0/0. errors none.
- GLB check: meshopt re-encoding changes compressed bytes, so static mesh equality inconclusive; spec compare at runtime (mem6). Les Paul: only clearcoat 0.24->1.0, rough 0.28->0.06 changed (CC BY model; CREDITS does not say it was modified: nit).
- logic test copy = gate-5b copy with OUT path changed only (waits added vs rc1, no check weakened).
- logic test (5179 dev): 83/83 passed, 0 console/page errors (logic.log).
- mem6 (dev cand): 3 rounds of 7 guitars + 3 venues: geo 171, tex 210, programs 64, GL tex 214 / 361.3 MiB, buffers 923, VAO 273, FB 28, RB 10, heap 60.3 MB, glErr 0 — identical all rounds.
  tier switches minimal/reduced/full/minimal/full with 4 cams each: compile 0, link 0; GL tex 215 (one more after first switch, then flat), 349.3 MiB minimal / 361.3 full. errors [].
- GuitarGeometrySpec cand vs trunk (dev, each guitar applied on stage via lib5.pickGuitar): all 7 identical, 0 differing fields of 2513-4262.
- perf (perf6 = gate-5b perf5 + ORDER=rev; dev servers, one browser, alternated chunks, 24 frames each), mean ratio cand/trunk run A (cand page first) / run B (trunk first):
  full TPS stand 1.025/0.984, walk 0.993/0.983; full POV stand 1.006/1.001, walk 1.004/0.959;
  minimal TPS stand 1.031/0.947, walk 1.003/0.969; minimal POV stand 0.990/0.980, walk 1.027/1.037 (fastQ 1.009/1.002, med 1.105/1.078) -> repeat queued (05c).
  draw calls cand 2 fewer (191/193 TPS full, 137/139 minimal), triangles +0.3 %, links 0/0, errors [].
- focused minimal repeats (48 frames each): TPS stand 0.971 (cand first) / 0.968 (trunk first); POV stand 1.027/0.989; POV walk 1.024/0.974.
  minimal POV walk over 4 runs: 1.027, 1.037, 1.024, 0.974 = mean +1.5 % (noise +-4 %); other minimal conditions average 0.98-1.00. Full averages 0.97-1.00. Verdict: no frame regression measurable beyond noise.
- tourprod (prod, club+Les Paul prepared on launch, enter, 4 cams, guitar+venue change, 4 cams, chord, back) minimal/reduced/full: GL create/compile/link after stage entry 0/0/0, requests after entry none, errors []. programs reveal 45, stage 60/60/64.
- prodcheck (prod): boot 10.8 s, errors []. audio (prod): rhythm song started right after entering, progress bar advances, 5 chord+strum peaks 0.95, freeplay chords/strums 0.93-0.96, plucks 0.80/0.91, silence 0. Rhythm score 0 (tool presses fixed chords without following the chart; trunk gate got 90 by luck) - not a regression signal.
- LOOKED AT out/sheet_prod.jpg (launch, TPS, POV, Front, club, festival, rhythm, tour full/minimal) and out/sheet_boot.jpg: all drawn, nothing broken.
- 17:36 cleaned up: chain, 4 servers stopped, trunk checkout removed, node_modules link and .vite-cache removed.
## VERDICT: ship (my scope). Nits: CREDITS does not note that the CC BY Les Paul GLB was modified (clearcoat); dist +521 KB measured vs +525 KB stated.
