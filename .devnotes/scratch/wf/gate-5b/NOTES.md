# gate-5b NOTES (release gate on rc/5 = bcb6266 against trunk 9e1096f; scope: nothing else regressed + announced numbers)
Worktree /home/user/shredder/.claude/worktrees/wf_a90cf358-b7f-2 (detached at rc/5). Trunk checkout gate-5b/trunk (REMOVE at end). No product edits, no commits.
Servers: cand dev 5179 (dev.pid), trunk dev 5279 (dev_trunk.pid), cand dist static 5379 (http_cand.pid), trunk dist static 5479 (http_trunk.pid). Chain: chain.sh (chain.pid) = batchA..E.sh, one slot acquisition each.
NOTE: the VM clock only advances while a tool call runs; three parties share two browser slots (gate-5a, fret-6), load 1.6-3.5 during all timings.
## Done
- tsc --noEmit exit 0, npm run build exit 0 (dist_cand); trunk built (dist_trunk).
- logic test copy (load-3) differs from rc1 only by OUT path, port argument and three added waits (launch hidden after Enter; no .is-loading after PageDown; no .is-loading after stage venue/guitar click). No check weakened.
- prodcheck adapted (t/prodcheck.cjs: wait for launchScreen hidden after Enter, wait for no .is-loading after a stage venue click): cand dist boot 10.8 s, errors []. LOOKED AT out/sheet_prod.jpg: launch (stills in the dock), TPS, POV, Front, Arena, club, festival all drawn.
- audio on the production build (t/audio5.cjs, audio.log): Enter clicked at the reveal, rhythm song started right after entering: context running, song plays, 5 chord+strum pairs peak 0.93-0.97 at the destination, score 90, bar advances; freeplay chords, strums, plucks 0.90-0.94; silence 0 in between; errors []. LOOKED AT out/sheet_audio.jpg.
- boots (t/boot5.cjs + probe5.js, own tools; boot.log; 3 alternated pairs each mode, Enter at the reveal):
  spinner: reveal cand 10139/11425/11695 vs trunk 21074/21158/21666 (-46 %); painted stage 14590/16002/15988 vs 23184/23206/23656.
  frames held: reveal cand 12328/11242/10719 vs trunk 13677/13685/15420 (pairs -9.9/-17.9/-30.5 %, medians -17.9 %): 30 % NOT confirmed. painted 16285/15762/15344 vs 15783/15849/17467 (median equal; pair 1 cand 0.5 s behind).
  wait after the click 3.0-3.6 s vs 0.9-1.1. programs 46 at reveal / 52 at stage vs 81 / 82. GL create/compile/link in 4 s after entry 0 vs 42.
  long tasks before reveal: held max 174-232 vs 880-1151; spinner max 307/347/329 (2-4 over 250) vs 1225-1510 (20-24 over 250). Between reveal and painted max 897-1103 vs 1021-1191.
  bytes before the reveal: 29 files, raw 7.95 MB vs 11.49 MB (27 files); text-only gzip 7.22 vs 10.77; every file gzipped 6.22 vs 9.24 (= the author's model). No URL requested twice.
- code read: StagePreparation, MaterialClasses, main.ts, AssetLoader, StageScene, ConcertRenderer, ViewCulling diffs. dev-only code (?thumbs route, __shredder) behind import.meta.env.DEV and absent from dist JS; no unreferenced files added to dist.
- logic test (t/logic_test.cjs on 5179, logic.log): 83/83 checks passed, 0 console/page errors.
- tour (own t/tour.cjs, dev, out/tour_cand, out/tour_trunk, log.json each; deterministic frames through render-review's S2.det, palette/grain/lead+bass mixers pinned):
  36 game views (3 tiers x 3 venues x 4 cams) cand vs trunk: mean abs diff 0.06-0.69 of 255, 0.00 % of pixels off by more than 24, worst 32 px block <= 3.4 (same build twice: 0.00-0.03, worst block <= 3.5).
  close-ups (lead, face, neck, body, bassist + face, crowd x4, floors x3, back walls x3, amps): <= 0.72, worst block <= 5.6. Drummer close-ups 9.5 / 10.9: animation phase of the drummer (not pinned by my tool), same shading (LOOKED AT out/sheet_pairs.jpg).
  Front camera: 188 vs 231 draw calls, 521k vs 848k triangles (crowd culled exactly), picture equal. Other cameras equal calls and triangles.
  LOOKED AT out/sheet_cand_full.jpg (12 views), out/sheet_cand_cu.jpg (15 close-ups), out/sheet_pairs.jpg (drummer, launch, first person, lead face, crowd: cand next to trunk).
  GL create/link/compile after stage entry on cand, everything prepared: 0 through 3 tiers x 3 venues x 4 cams (first switch to first person included), close-ups, 3 rounds of 7 guitars + 3 venues, 20 camera switches.
  memory cand: launch rounds 1/2/3: geometries 185/185/185, textures 223, programs 65, GL tex 227, buf 1009, vao 300/312/312, heap 40.4/40.9/41.1 MB; stage rounds 1-3 and after 20 camera switches identical (224 textures, heap 53.0-53.1), glError 0.
  memory trunk: launch geometries 188, textures 209, programs 94, buf 958, vao 312/324/324, heap 50.2/50.5/50.4; stage flat (191, 210, 94, heap 62.2-62.3).
  Playwright clicks take 5-11 s on both builds at ~1 fps (tool latency, not the game).
- SUSPECT (read in main.ts refreshLookPreview): pick an unprepared character, pick the shown one again -> no ensurePicked call, the first pick stays urgent and busy; Enter then waits for it (stopPreparingAhead waits for urgent items). t/racechar.cjs in batch E measures it.
- perf (t/perf5.cjs = gate-4b perf3 + stage wait + triangles; cand+trunk in one browser, alternated chunks; perf.log, perf2.log): draw calls and triangles identical in all 8 conditions (TPS/POV x stand/walk x full/minimal), links 0/0.
  whole frame cand/trunk, mean ratio (fastest quartile ratio): full TPS stand 1.120 (1.066) -> repeat with 36 frames each 1.000 (1.011); full TPS walk 0.963 (0.998); full POV stand 1.128 (1.102) -> repeat 1.009 (1.020); full POV walk 1.019 (0.989);
  minimal TPS stand 1.016 (1.015); minimal TPS walk 0.945 (1.014); minimal POV stand 0.928 (1.023); minimal POV walk 0.980 (1.009). Load 2.3-2.6 from other agents: +-10 % run to run. No frame cost regression found (fastest quartile within +2 %).
- racechar (prod, racechar.log): Devon clicked, Alex clicked 200 ms later, Enter 200 ms later: Devon's card keeps pulsing (is-loading) while Alex is active; Enter held 4.06 s (plain immediate Enter 3.0-3.6 s) and the Devon busy state ends with the stage entry. CONFIRMED minor: an abandoned character pick is not released (main.ts refreshLookPreview skips ensurePicked when charId === activeCharId).
- tourprod (prod build, ?quality=minimal and full; tourprod.log): club and Les Paul prepared on the launch screen (busy 4.1-4.3 s and 2.8-3.1 s), Enter, 4 cameras, guitar + venue change, 4 cameras, chord, back: GL create/compile/link after stage entry 0, requests after stage entry 0, errors []. programs 46 at reveal, 61 at stage. LOOKED AT out/sheet_prodtour.jpg.
- 07:32 cleaned up: chain ended, dev servers 5179/5279 and static servers 5379/5479 stopped, trunk checkout removed and pruned, node_modules link, dist and .vite-cache removed (HEAD bcb6266 detached, status clean).
- NOT done: throttled network, hidden tab, failed downloads/retries, texture bytes at the reveal, draws per launch frame, ?boot=1 readout, /?thumbs route in dev, reduced tier on the prod tour (dev tour covered it), real GPU, narrow window, whether the host gzips glb/hdr.
## VERDICT: ship. Minor: abandoned character pick stays busy and holds Enter (+0.5-1 s here); the "30 % without spinner" figure is not confirmed (9.9/17.9/30.5 %), the spinner figure (-46 %) is; 6.2 MB only if the host compresses binary files (raw 7.95 vs 11.49 MB).
Adapted prodcheck for the orchestrator: /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t/prodcheck.cjs
