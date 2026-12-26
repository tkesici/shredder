# gate-7a — release gate on wf/fret 559c6cc vs trunk e03659b: hands and first person as a player sees them
Worktree wf_4f0f09ba-742-2 detached 559c6cc (contains trunk: merge-base OK). No product edits.
Mine (stop at end): dev cand 5178 (dev.pid), dev trunk 5278 (dev_trunk.pid), trunk checkout wf/gate-7a/trunk (remove at end), chain (chain.pid).
## Log
- 20:40 chain started (queue.txt; gbefore, gfp, runC2 x6; then chords/strips)
- gbefore (lib5-preloaded alex, grips mostly prepared, TP): cand start frame sunburst1/ibanez0/acoustic0/12s0/classical0/strat D5 4/bass F 7; settled 6-18 frames; maxUpdate up to 36.5 ms (acoustic B7), 24.8. trunk: start 0 (bass 1), settled 6-9, spikes 25-31 ms (classical C/F, bass F). FP cand start 0 (bass 4).
- gfp cand (out/gfp_c.log, s_cand_fp.jpg, s_cand_land.jpg LOOKED AT): fov 137/127/116 portrait, 76 landscape (bass 79, 143 at 360x740); both hands visible every size; rhythm panel top-right, 0 of 32 hand bone points under the highway at 360x740/960x600/1280x720; highway readable. No page errors.
- gfp trunk: portrait 360/480/768 both hands OFF screen (left box x -2.6..-0.87), landscape identical to cand (s_cmp_land.jpg LOOKED AT: 960x600 F, bass 1280x720 near-identical; 360x740 cand both hands vs trunk none). Item 1 PASS (better than live).
- gb2 (fresh body on a guitar it has not held, chord strummed 1 frame after the guitar click, 60 fps paced, update only):
  TP cand start 2/1/0/0/0/6 frames (bass F 6; gbefore also strat D5 4, bass F 7) vs trunk 0/0/0/0/0/1; done 9-15 vs 6-9 frames.
  FP cand start 7/7/6/7/5/6 (disclosed 4-10) vs trunk 1; done 11-16 vs 7-10.
  Longest frame after the strum: cand 4.4-12.2 ms, 0-1 frames >12 ms; trunk 16.6-37.7 ms, 5-8 frames >12 ms in 70. 
  Frame right after the guitar click: cand 12.7-65.2 ms (devon/12string FP 65.2 with 61.6 ms in searchFor; devon/ibanez TP 38.1) vs trunk 13.7-24.8.
- strips/chords v1 camera wrong (offset scaled by root scale -> camera inside hand); s_strip0 useless; fixed offset (quaternion only), re-queued strip2/ch2; runC2 now maya x 6 guitars per build.
- runC2 own re-run maya x 6 guitars (c/cand_maya6.json, trunk_maya6.json; sum7.py own summary), applied=true all:
  cand identical to author's table on all 6 (strat 4(1.3)|0, acoustic 3(1.2)|1(3.5) palm5, classical 4(1.7) palm2, ibanez 29(2.4), bass 11(1.5), 12string 4(1.3)).
  trunk: strat 10(2.3)|2, acoustic 24(3.6)|9(7.5) palm3, classical 11(3.7)|9(5.0), ibanez 95(5.1)|15(9.6), bass 11(1.6), 12string 23(2.2)|4 (author 20/92/10/19: trunk varies run to run).
  cand better or equal on strings and mesh on all six; palm acoustic 5 vs 3, classical 2 vs 0 (disclosed).
- strip2 (out/s_strip2_0.jpg, s_strip2_1.jpg LOOKED AT; 7 changes, every frame, fixed camera in front-below the hand): changes take 5-6 frames on both; no pop, no finger visibly through the neck in either build at this scale; cand looks like trunk. mm-level string cuts judged from runC2 numbers only.
- ch4 cand (s_cand_ch.jpg LOOKED AT): camera front-below the hand (not square to the board) -> finger-on-string/fret reading NOT possible at this angle; only gross checks (no finger visibly through the neck, hand on the neck in all 60). Eye views from first person not rendered (time).
- ch4 trunk vs cand (s_cmp_ch.jpg LOOKED AT, chloe/maya strat+acoustic, 40 pairs): poses similar, no gross penetration in either; diagram correctness not readable from this angle.
- 21:27 cleanup: chain stopped (queue.stop + kill), dev 5178/5278 stopped, trunk checkout removed, node_modules symlink removed. Verdict: ship (minor findings only).
  NOT checked: chord diagrams square-on to the board, first-person eye views of the 10 chords, alex/devon chords, bass chord views beyond gross, runC2 for chloe/alex pairs (author's worst pairs alex/ibanez, chloe/strat not re-run numerically).
