# fret-8 NOTES (repair fret regressions, merge materials, measure all pairs)
Worktree wf_4f0f09ba-742-1, dev 5188, trunk e03659b checkout ./trunk on 5288.
- R0 DONE: merged trunk e03659b into wf/fret without conflicts -> 262e806 (published). tsc clean, build ok. Resize handler keeps followWatchedGuitar; tier hooks present.
- R1 (commit after 262e806): cause confirmed with probes (probe1-7.cjs): maya/strat Dm little finger waits curled beside/below the
  treble edge [spread -16, knuckle -10, middle 85]; EVERY detour (0-9) and every timing variant of its angles still cuts the neck
  side 2-14 mm on the solver's own skin (probe2/probe7 logs), so no "how it is reached" fix exists; the waiting place must change.
  hoverFinger's way-out test looked at joint centres only (0 mm) while the skin goes 4-6 mm in. Fix: way-out test on the skin
  (poseSkin + skinDepthInNeck, after the cheap early exit), also for hover places beside the board (beyondEdge>0); KNUCKLE_MIN
  added to IDLE_KNUCKLES. (A flesh-rod approximation was tried and rejected: ~6 mm for every option, radii 8 mm.)
  maya/strat open cam2: mesh 15 (4.5) -> 0, step 39.1 -> 19.9, rise max 30.2 -> 19.1, below 8 (2.0) same. maya/acoustic mesh 0.
- R2 run 1 (h1 = 1563382, trunk e03659b; runC2 open pairs cam2, all 56 runs applied=true, no page errors), tool sumG.cjs/table.cjs, files c/h1_* c/trunk_*:
```
pair | HEAD below>1mm(max) | mesh(max) | palm | drag | riseMax | step || TRUNK same | flags
alex/12string    | 2(1.7) | 0(0) | 0 | 4 | 19 | 21.3 || 0(0) | 0(0) | 0 | 10 | 18.3 | 20.9 | below+2 belowMax+
alex/acoustic    | 0(0) | 0(0) | 0 | 0 | 19.2 | 23.4 || 0(0) | 0(0) | 0 | 6 | 19.7 | 24.5 | 
alex/bass        | 0(0) | 0(0) | 0 | 0 | 20.9 | 17.7 || 10(2.2) | 18(14.6) | 2 | 17 | 23.2 | 40.3 | 
alex/classical   | 3(1.6) | 0(0) | 0 | 10 | 15.1 | 23.3 || 0(0) | 0(0) | 0 | 12 | 17.7 | 25.7 | below+3 belowMax+
alex/ibanez      | 38(3.4) | 0(0) | 0 | 36 | 21.2 | 21.4 || 26(2.8) | 0(0) | 0 | 33 | 14.8 | 24.5 | below+12 belowMax+
alex/strat       | 0(0) | 0(0) | 0 | 20 | 16.4 | 19.5 || 14(2.3) | 5(3) | 0 | 20 | 17.7 | 40.3 | 
alex/sunburst    | 0(0) | 0(0) | 0 | 8 | 18.1 | 22.1 || 0(0) | 0(0) | 0 | 10 | 18.1 | 21.8 | 
chloe/12string   | 9(1.8) | 0(0) | 0 | 15 | 16.1 | 20.3 || 11(1.8) | 0(0) | 0 | 12 | 19.1 | 20.1 | 
chloe/acoustic   | 7(1.7) | 0(0) | 0 | 11 | 18.2 | 21.1 || 6(1.5) | 0(0) | 0 | 22 | 17.6 | 20.8 | below+1 belowMax+
chloe/bass       | 0(0) | 0(0) | 0 | 0 | 16.3 | 16.3 || 0(0) | 0(0) | 0 | 4 | 18.5 | 16.4 | 
chloe/classical  | 0(0) | 0(0) | 0 | 18 | 12.9 | 21.1 || 17(3.7) | 11(7.1) | 0 | 61 | 14.2 | 38.6 | 
chloe/ibanez     | 41(3.4) | 0(0) | 0 | 43 | 18 | 32.5 || 61(5.1) | 13(7.1) | 0 | 55 | 12.4 | 32.5 | 
chloe/strat      | 38(3.2) | 0(0) | 0 | 30 | 18.6 | 21 || 30(3.7) | 13(7) | 0 | 27 | 27.8 | 27.9 | below+8
chloe/sunburst   | 8(1.4) | 0(0) | 0 | 10 | 16.4 | 33.8 || 21(2.7) | 0(0) | 0 | 25 | 15.8 | 34 | 
devon/12string   | 0(0) | 0(0) | 0 | 8 | 14.3 | 23.5 || 5(3.6) | 4(3.7) | 0 | 18 | 35.4 | 28.5 | 
devon/acoustic   | 2(1.4) | 0(0) | 0 | 2 | 17.1 | 23.1 || 4(3.4) | 6(4) | 0 | 19 | 26.3 | 27 | 
devon/bass       | 0(0) | 0(0) | 0 | 0 | 24.8 | 17.4 || 0(0) | 0(0) | 0 | 2 | 27.2 | 17.5 | 
devon/classical  | 4(2) | 0(0) | 0 | 12 | 14.7 | 26.5 || 8(2.1) | 2(2.5) | 0 | 28 | 37.4 | 30.3 | 
devon/ibanez     | 29(2.9) | 0(0) | 0 | 15 | 14 | 32.9 || 53(5.1) | 5(6.5) | 0 | 26 | 30.8 | 32.8 | 
devon/strat      | 5(1.5) | 0(0) | 0 | 4 | 14.8 | 27.3 || 13(2) | 0(0) | 0 | 36 | 16.9 | 25.2 | 
devon/sunburst   | 3(1.5) | 0(0) | 0 | 14 | 14.4 | 31 || 6(1.4) | 0(0) | 0 | 24 | 15.1 | 30.5 | belowMax+
maya/12string    | 14(1.9) | 0(0) | 0 | 43 | 18.2 | 24.2 || 19(2) | 3(2) | 3 | 79 | 24.8 | 36.7 | 
maya/acoustic    | 17(2.5) | 0(0) | 5 | 52 | 19.2 | 20.5 || 20(3.6) | 9(7.5) | 1 | 49 | 17.5 | 38.7 | palm+
maya/bass        | 11(1.5) | 0(0) | 0 | 6 | 19.3 | 16.3 || 10(1.6) | 0(0) | 0 | 8 | 22.2 | 15.2 | below+1
maya/classical   | 10(3.3) | 0(0) | 2 | 42 | 17.2 | 24.5 || 11(3.7) | 9(5) | 0 | 51 | 22.4 | 27.1 | palm+
maya/ibanez      | 55(3.2) | 0(0) | 0 | 56 | 17.7 | 19.7 || 92(5.1) | 14(9.4) | 0 | 87 | 21.2 | 39.9 | 
maya/strat       | 8(2) | 0(0) | 0 | 45 | 19.1 | 19.9 || 10(2.3) | 2(1.5) | 0 | 40 | 23.6 | 27.6 | 
maya/sunburst    | 4(2.7) | 0(0) | 0 | 39 | 19.3 | 21.3 || 15(2.7) | 0(0) | 0 | 70 | 19.2 | 21 | 
```
  mesh 0 on all 28 pairs (trunk: 12 pairs with mesh). Below worse: alex/ibanez +12, chloe/strat +8, alex/classical +3, alex/12string +2, chloe/acoustic +1, maya/bass +1; palm worse maya/acoustic 5 vs 1, maya/classical 2 vs 0.
- R2 fix 2 (commit 0b608e8): probe8 showed alex/classical A>G ring finger: gentle detours all 2.5-4.2 mm below the strings, detour 5/6 clear (4.6/10.5 mm); detourFor kept gentle whenever the neck was clear. Now gentle only while bestRoom >= -(CHANGE_CLEARANCE+1 mm). Run h2 (head only, trunk = run 1):
```
pair | HEAD below>1mm(max) | mesh(max) | palm | drag | riseMax | step || TRUNK same | flags
alex/12string    | 0(0) | 0(0) | 0 | 2 | 19 | 21.3 || 0(0) | 0(0) | 0 | 10 | 18.3 | 20.9 | 
alex/acoustic    | 0(0) | 0(0) | 0 | 0 | 19.2 | 23.4 || 0(0) | 0(0) | 0 | 6 | 19.7 | 24.5 | 
alex/bass        | 0(0) | 0(0) | 0 | 0 | 20.9 | 17.7 || 10(2.2) | 18(14.6) | 2 | 17 | 23.2 | 40.3 | 
alex/classical   | 1(1.2) | 0(0) | 0 | 8 | 17.1 | 23.3 || 0(0) | 0(0) | 0 | 12 | 17.7 | 25.7 | below+1 belowMax+
alex/ibanez      | 30(2.5) | 0(0) | 0 | 28 | 22.1 | 21.4 || 26(2.8) | 0(0) | 0 | 33 | 14.8 | 24.5 | below+4
alex/strat       | 0(0) | 0(0) | 0 | 20 | 16.4 | 19.5 || 14(2.3) | 5(3) | 0 | 20 | 17.7 | 40.3 | 
alex/sunburst    | 0(0) | 0(0) | 0 | 8 | 18.1 | 22.1 || 0(0) | 0(0) | 0 | 10 | 18.1 | 21.8 | 
chloe/12string   | 7(1.8) | 0(0) | 0 | 11 | 19.2 | 20.3 || 11(1.8) | 0(0) | 0 | 12 | 19.1 | 20.1 | 
chloe/acoustic   | 3(1.2) | 0(0) | 0 | 9 | 18.2 | 32.1 || 6(1.5) | 0(0) | 0 | 22 | 17.6 | 20.8 | step+
chloe/bass       | 0(0) | 0(0) | 0 | 0 | 16.3 | 16.3 || 0(0) | 0(0) | 0 | 4 | 18.5 | 16.4 | 
chloe/classical  | 0(0) | 0(0) | 0 | 18 | 12.9 | 21.1 || 17(3.7) | 11(7.1) | 0 | 61 | 14.2 | 38.6 | 
chloe/ibanez     | 33(3.4) | 0(0) | 0 | 37 | 22 | 32.6 || 61(5.1) | 13(7.1) | 0 | 55 | 12.4 | 32.5 | 
chloe/strat      | 34(3.2) | 0(0) | 0 | 26 | 18.6 | 21 || 30(3.7) | 13(7) | 0 | 27 | 27.8 | 27.9 | below+4
chloe/sunburst   | 8(1.4) | 0(0) | 0 | 8 | 17.9 | 33.8 || 21(2.7) | 0(0) | 0 | 25 | 15.8 | 34 | 
devon/12string   | 0(0) | 0(0) | 0 | 8 | 14.3 | 23.5 || 5(3.6) | 4(3.7) | 0 | 18 | 35.4 | 28.5 | 
devon/acoustic   | 0(0) | 0(0) | 0 | 0 | 17.1 | 23.1 || 4(3.4) | 6(4) | 0 | 19 | 26.3 | 27 | 
devon/bass       | 0(0) | 0(0) | 0 | 0 | 24.8 | 17.4 || 0(0) | 0(0) | 0 | 2 | 27.2 | 17.5 | 
devon/classical  | 0(0) | 0(0) | 0 | 8 | 14.7 | 26.5 || 8(2.1) | 2(2.5) | 0 | 28 | 37.4 | 30.3 | 
devon/ibanez     | 27(2.9) | 0(0) | 0 | 13 | 14.1 | 32.9 || 53(5.1) | 5(6.5) | 0 | 26 | 30.8 | 32.8 | 
devon/strat      | 3(1.5) | 0(0) | 0 | 2 | 14.8 | 27.3 || 13(2) | 0(0) | 0 | 36 | 16.9 | 25.2 | 
devon/sunburst   | 3(1.5) | 0(0) | 0 | 14 | 15.9 | 31 || 6(1.4) | 0(0) | 0 | 24 | 15.1 | 30.5 | belowMax+
maya/12string    | 4(1.3) | 0(0) | 0 | 29 | 18.2 | 24.2 || 19(2) | 3(2) | 3 | 79 | 24.8 | 36.7 | 
maya/acoustic    | 3(1.2) | 1(3.5) | 5 | 40 | 19.2 | 33.8 || 20(3.6) | 9(7.5) | 1 | 49 | 17.5 | 38.7 | palm+
maya/bass        | 11(1.5) | 0(0) | 0 | 6 | 19.3 | 16.3 || 10(1.6) | 0(0) | 0 | 8 | 22.2 | 15.2 | below+1
maya/classical   | 4(1.7) | 0(0) | 2 | 35 | 17.2 | 24.5 || 11(3.7) | 9(5) | 0 | 51 | 22.4 | 27.1 | palm+
maya/ibanez      | 29(2.4) | 0(0) | 0 | 34 | 18.8 | 19.7 || 92(5.1) | 14(9.4) | 0 | 87 | 21.2 | 39.9 | 
maya/strat       | 4(1.3) | 0(0) | 0 | 35 | 19.1 | 19.9 || 10(2.3) | 2(1.5) | 0 | 40 | 23.6 | 27.6 | 
maya/sunburst    | 2(2.7) | 0(0) | 0 | 35 | 19.3 | 21.3 || 15(2.7) | 0(0) | 0 | 70 | 19.2 | 21 | 
```
  Remaining flags: alex/ibanez below 30 vs 26 (max 2.5 vs 2.8), chloe/strat 34 vs 30 (max 3.2 vs 3.7; index root on the low E in changes with B7/F, the same kind as the trunk's 18 index cases), alex/classical 1 (1.2) vs 0, maya/bass 11 vs 10 (max 1.5 vs 1.6); palm maya/acoustic 5 vs 1, maya/classical 2 vs 0; step chloe/acoustic 32.1 vs 20.8 (a swing-out). mesh: maya/acoustic 1 (3.5, G>A ring detour 9) vs trunk 9 (7.5); all other pairs 0.
- R3 (commit above): before.cjs (own tool: 6 guitars loaded first, then per trial guitar click + 3 paced frames + strum of a
  power chord not prepared yet, 60 fps paced, s.update only). Head third person (before_h7.log): starts after 2/0/0/0(prepared)/0/1
  frames, search max per frame 8.0/7.8/7.9/-/6.8/8.0 ms; full grip taken 5-10 frames later, joint step max 9.6 deg (trunk 5-12),
  step at the retarget 2.5-7.4 deg. Before R3 (0cc15e3 code, fret-7 slice_cand B): 7 frames with 4 ms slices. Trunk (before_t4.log): 0 frames, one 21 ms search frame (classical C; others prepared).
  First person NOT done: still 4-10 frames late with 4 ms slices (before_h7fp.log), same as before R3. A version that borrowed
  the quick grip for the first-person hold (borrowQuick) left sunburst G5 (High) unstarted for 90 frames in one trial
  (before_tr2.log: an asked idle search and ahead searches interleave) -> reverted, not shipped.
  hoverFinger's skin way-out moved after the other costs (exact same choice, fewer skin poses): G5 (High) hoverFinger 21.5 -> 16.8 ms.
  searchprof (harness, alex/strat, full searches): avg 17.5 ms head (E 31 ms) vs 16.9 trunk; evaluate 13 ms of it.
- R4: perfwhy.cjs (perf6 scenario unpaced, per-frame breakdown): the head's worst frames (2.1-2.9 ms) are grip-search slices in
  hit frames and the hand started only 0 and 2 of 20 changes (trunk 20/20): perf6 runs frames back to back, so the sliced search
  (25 % of real time) starves and never finishes; the trunk searches in one go. Not a product cost. perf7.cjs = perf6 paced at
  60 fps in real time (alternated h,t,h,t): no search frames on either, 20/20 changes, median 0.5/0.5 ms, p95 0.7-0.9 both,
  max noisy on both (head 1.9-7.8, trunk 1.7-7.6; timer/GC spikes). No product change for R4.

## R2 final table (h3 = 559c6cc, head on 5188 vs trunk e03659b run 1; runC2, 4 chars x 7 guitars, open:2, applied=true in all 16 logs)
Identical to h2 (0b608e8) on every pair: the R3 quick search does not touch runC2 changes (grips prepared).
```
pair | HEAD below>1mm(max) | mesh(max) | palm | drag | riseMax | step || TRUNK same | flags
alex/12string    | 0(0) | 0(0) | 0 | 2 | 19 | 21.3 || 0(0) | 0(0) | 0 | 10 | 18.3 | 20.9 | 
alex/acoustic    | 0(0) | 0(0) | 0 | 0 | 19.2 | 23.4 || 0(0) | 0(0) | 0 | 6 | 19.7 | 24.5 | 
alex/bass        | 0(0) | 0(0) | 0 | 0 | 20.9 | 17.7 || 10(2.2) | 18(14.6) | 2 | 17 | 23.2 | 40.3 | 
alex/classical   | 1(1.2) | 0(0) | 0 | 8 | 17.1 | 23.3 || 0(0) | 0(0) | 0 | 12 | 17.7 | 25.7 | below+1 belowMax+
alex/ibanez      | 30(2.5) | 0(0) | 0 | 28 | 22.1 | 21.4 || 26(2.8) | 0(0) | 0 | 33 | 14.8 | 24.5 | below+4
alex/strat       | 0(0) | 0(0) | 0 | 20 | 16.4 | 19.5 || 14(2.3) | 5(3) | 0 | 20 | 17.7 | 40.3 | 
alex/sunburst    | 0(0) | 0(0) | 0 | 8 | 18.1 | 22.1 || 0(0) | 0(0) | 0 | 10 | 18.1 | 21.8 | 
chloe/12string   | 7(1.8) | 0(0) | 0 | 11 | 19.2 | 20.3 || 11(1.8) | 0(0) | 0 | 12 | 19.1 | 20.1 | 
chloe/acoustic   | 3(1.2) | 0(0) | 0 | 9 | 18.2 | 32.1 || 6(1.5) | 0(0) | 0 | 22 | 17.6 | 20.8 | step+
chloe/bass       | 0(0) | 0(0) | 0 | 0 | 16.3 | 16.3 || 0(0) | 0(0) | 0 | 4 | 18.5 | 16.4 | 
chloe/classical  | 0(0) | 0(0) | 0 | 18 | 12.9 | 21.1 || 17(3.7) | 11(7.1) | 0 | 61 | 14.2 | 38.6 | 
chloe/ibanez     | 33(3.4) | 0(0) | 0 | 37 | 22 | 32.6 || 61(5.1) | 13(7.1) | 0 | 55 | 12.4 | 32.5 | 
chloe/strat      | 34(3.2) | 0(0) | 0 | 26 | 18.6 | 21 || 30(3.7) | 13(7) | 0 | 27 | 27.8 | 27.9 | below+4
chloe/sunburst   | 8(1.4) | 0(0) | 0 | 8 | 17.9 | 33.8 || 21(2.7) | 0(0) | 0 | 25 | 15.8 | 34 | 
devon/12string   | 0(0) | 0(0) | 0 | 8 | 14.3 | 23.5 || 5(3.6) | 4(3.7) | 0 | 18 | 35.4 | 28.5 | 
devon/acoustic   | 0(0) | 0(0) | 0 | 0 | 17.1 | 23.1 || 4(3.4) | 6(4) | 0 | 19 | 26.3 | 27 | 
devon/bass       | 0(0) | 0(0) | 0 | 0 | 24.8 | 17.4 || 0(0) | 0(0) | 0 | 2 | 27.2 | 17.5 | 
devon/classical  | 0(0) | 0(0) | 0 | 8 | 14.7 | 26.5 || 8(2.1) | 2(2.5) | 0 | 28 | 37.4 | 30.3 | 
devon/ibanez     | 27(2.9) | 0(0) | 0 | 13 | 14.1 | 32.9 || 53(5.1) | 5(6.5) | 0 | 26 | 30.8 | 32.8 | 
devon/strat      | 3(1.5) | 0(0) | 0 | 2 | 14.8 | 27.3 || 13(2) | 0(0) | 0 | 36 | 16.9 | 25.2 | 
devon/sunburst   | 3(1.5) | 0(0) | 0 | 14 | 15.9 | 31 || 6(1.4) | 0(0) | 0 | 24 | 15.1 | 30.5 | belowMax+
maya/12string    | 4(1.3) | 0(0) | 0 | 29 | 18.2 | 24.2 || 19(2) | 3(2) | 3 | 79 | 24.8 | 36.7 | 
maya/acoustic    | 3(1.2) | 1(3.5) | 5 | 40 | 19.2 | 33.8 || 20(3.6) | 9(7.5) | 1 | 49 | 17.5 | 38.7 | palm+
maya/bass        | 11(1.5) | 0(0) | 0 | 6 | 19.3 | 16.3 || 10(1.6) | 0(0) | 0 | 8 | 22.2 | 15.2 | below+1
maya/classical   | 4(1.7) | 0(0) | 2 | 35 | 17.2 | 24.5 || 11(3.7) | 9(5) | 0 | 51 | 22.4 | 27.1 | palm+
maya/ibanez      | 29(2.4) | 0(0) | 0 | 34 | 18.8 | 19.7 || 92(5.1) | 14(9.4) | 0 | 87 | 21.2 | 39.9 | 
maya/strat       | 4(1.3) | 0(0) | 0 | 35 | 19.1 | 19.9 || 10(2.3) | 2(1.5) | 0 | 40 | 23.6 | 27.6 | 
maya/sunburst    | 2(2.7) | 0(0) | 0 | 35 | 19.3 | 21.3 || 15(2.7) | 0(0) | 0 | 70 | 19.2 | 21 | 
```
Totals: below>1mm head 206 vs trunk 462; mesh head 1 (3.5 mm, maya/acoustic G>A ring on detour 9) vs trunk 133 (max 14.6).
Pairs where below count is higher: alex/ibanez 30 vs 26 (max 2.5 vs 2.8; spread over fingers 8/10/11/1, trunk 14/6/5/1), chloe/strat 34 vs 30 (max 3.2 vs 3.7;
index 30 of them: index root on the low E when going to B7 and F; trunk index 18 + little 8), alex/classical 1 vs 0 (1.2 mm), maya/bass 11 vs 10 (1.5 vs 1.6).
devon/sunburst max 1.5 vs 1.4 (count 3 vs 6). Palm: maya/acoustic 5 vs 1, maya/classical 2 vs 0. Step: chloe/acoustic 32.1 vs 20.8 (one change).
Drag lower or equal on all 28; riseMax higher on alex/ibanez 22.1 vs 14.8, chloe/ibanez 22 vs 12.4 (wider detours instead of cutting through strings).

## R5 (head 559c6cc), r5/
- tp/fp measure (fret-6-review measure.cjs, 560 poses; msum vs 0cc15e3 = fret-7 m/*_cand.json, and vs trunk e03659b run now):
  worse than 0cc15e3: ov>1/1.5/3 six +1 each in tp and fp (maya/strat/Dm idle little finger Pinky2>Ring 4.1 mm, was 0: R1's pose,
  bent back clear of the neck, lies against the ring finger; tp also devon/12string/G5 (High) Ring1>Middle 0.4 -> 1.5 mm),
  open<0 0 -> 1 (maya/ibanez/A open string clearance +0.03 -> -0.03 mm, noise). All other counts equal or better
  (idle back/beside 59/28 -> 64/23 tp). Against trunk: better on every count except tgt>2.5 1 vs 0, thumbGap>1.5 2 vs 0, flex>=59 tp 118 vs 82
  (all three as at 0cc15e3).
- fp sizes + bass x4 (r5/sizes/head_sizes.jpg, head_bass.jpg looked at): both hands in view at all six sizes and for all four bass
  players; right hand bones x max 0.82-0.88; no clipping of the hand by the near plane.
- logic5 (gate-5b copy, r5/logic/logic.log): 83/83, 0 console/page errors.
- leak4 (r5/leak.log): rounds 2 and 3 identical, venues 3 = 6, glError 0, dispose clean, errors none. "guitar clicks not applied
  after 4 frames" 8 (fret-7 on 0cc15e3: 3); the tool waits for them, so counts are unaffected (see trunk leak run below).
- perf5 (frame = update+render+pixel read, swiftshader, cand/trunk chunks alternated in one browser), both page orders:
  ratio of means head/trunk: order A full TPS stand 0.994, walk 1.013, POV stand 1.012, walk 1.010; minimal 0.993/1.022/0.986/1.012.
  Order B: full 0.986/1.020/1.007/0.997; minimal 1.001/1.005/0.982/0.994. Draws, triangles and programs identical. No difference beyond +-2 %.
- leak repeat: head again (r5/leak2.log) 3 clicks late, trunk (r5/leak_trunk.log) 3: the 8 of the first run was noise. Counts identical to trunk.
- prodcheck (S/rc5/prodcheck.cjs on `npm run build` output served by vite preview on 5388): boot 10.6 s, errors [], pictures
  r5/prod/*.jpg (3_pov_F looked at: both hands on the guitar).
- First-person sheets from the eyes, one per guitar, alex, A/B7/E/Em/Am (r5/eyes/*_eye.jpg, combined r5/eyes_a.jpg, eyes_b.jpg),
  all looked at: fingertips on their strings, nothing through the neck, new fretboard/string materials render.
- maya/strat/Dm overlap (probe9/probe10 on head): the solver's own option grid for the idle little finger has NO pose clear of
  everything: bent back beside the edge at the waiting spread (-22,-15,40) is clear of neck and way out but 1.2 mm through the
  high E (cl -1.2, blocked 7.2 mm x 30); every curled pose cuts the neck or its way out by 3.6-13 mm; it takes (-2,-15,40):
  bent back above the board, 7.8 mm into the ring finger by its rods (x10/mm). Clear poses exist only with the middle joint
  straighter than IDLE_MIDDLE_JOINT_MIN (40 deg), e.g. (-22,-15,30): cl 8.3, ov -4.1, way out clear. Not changed: it is a
  new idle look for every finger that would need the whole R1/R2/R5 round again.
- 20:5x final: tsc clean, build OK (559c6cc), wf/fret = 559c6cc; servers 5188/5288/5388 stopped, trunk worktree removed.
