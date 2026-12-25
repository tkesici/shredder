# fret-2 — release fixes for the fretting-hand work (track fret, branch wf/fret, port 5183)

Worktree: /home/user/shredder/.claude/worktrees/wf_fb0f3c37-a3f-1 (reset to wf/fret = 6c483bd at start).
Dev server: port 5183, pid in dev.pid, config vite.mjs. Baseline (f29fe67) on 5173.

## Progress log
- [Dec 25 10:02 UTC] set up worktree + dev server.
- [Dec 25 ~12:30 UTC] ALL DONE: wf/fret = e54a6cb, dev server stopped. A successor has nothing left to do but (optionally) what
  'Next' lists; the structured report is the final answer of the session.
- [~11:10] items 1+5 fixed and published (see Done). "Before" tables of the reviewer's data: before/sum_<char>_<ctx>.txt, before/matrix.txt
  (TOTAL lead: anyBad 51/560; pov: anyBad 213/560, armShort 39, fellBack 58).
- Scripts here: prof_pov.cjs (update cost + CPU profile, any port), frames.cjs (where solves fall), hidden_eq.cjs.

## Done (published to wf/fret)
- [items 1 + 5, same cause] commit "Keep fingering searches out of the frames in which the player plays".
  CAUSE (CPU profile, prof_pov.cjs, out/prof_trunk.log): first-person steady state was never slow (trunk 0.50-0.77 ms/frame
  vs baseline 0.56-0.67, same script, port 5173). The "15-17.6 ms" was the prepare queue: the POV hand only starts its 20
  announced solves when it becomes visible, one per frame (10.4-38.6 ms each, 21 consecutive frames after pressing V); the
  render reviewer's perf4.cjs measured exactly those frames. Same after every guitar switch.
  FIX: background solves >=120 ms apart across all hands (was 30), not within 300 ms of a player hit (notePlayerHit, called by
  StageScene.triggerGuitarHit/triggerRockJump), never on the frame of a hit or while the own hand's change animates; on-demand
  solve only for the fingering the frame needs. prepare() also queues the idle pose and each fingering's `simpler` fallback.
  POV hand prepares while hidden (PovViewmodel.prepareWhileHidden from StageScene.update): inputs identical hidden/shown
  (hidden_eq.cjs: shoulder equal to 1e-6, pole to 5e-4).
  AFTER (prof_pov.cjs out/prof_fix1.json): 60 frames after switching to POV: 0.7-2.2 ms, no solve. frames.cjs (out/frames_1.log):
  0 background solves on hit frames / while changing in 7 scenarios, never 2 consecutive solve frames, idle spacing 8-9 frames
  (60 fps). Worst frame after a guitar switch = the switch frame itself (on-demand solve of the held chord, 27-51 ms here).

- [item 2, and with it 6] commit 561ca79 "Keep the fretting hand within the arm's reach, in first person above all".
  (A) FrettingHand: reach is hard: evaluate() projects the candidate wrist into the ball of ARM_REACH_SHARE (0.90) around the
  solve-time shoulder (keepInReach), Jacobian nudges go toward the shoulder, barre shift respects it; soft residual removed.
  (B) fallback: unmet > UNMET_LIMIT(300) -> `simpler` if the fingering has one; without one only beyond UNMET_GIVE_UP (2500,
  ~1 cm short of a string) -> idle (rest) placement. (300 for idle was wrong: A on wide necks has unmet 320-460 from finger
  overlap alone and would hover instead of fretting.)
  (C) PovViewmodel.placeBody: fretting shoulder slides (half toward the first fret, half along the neck) until the first fret
  (30% behind its wire, treble edge) is at FIRST_FRET_REACH 0.86 of the arm; torso turns about that shoulder so the picking
  shoulder stays near its layout place. As built the first fret was at 1.02-1.24 arm lengths (probe_reach.cjs).
  Rejected after trying (numbers in out/exp_*.log, pictures v_long/, v_cut/): slide inside the plane of constant view angle
  (shoulder near the eye: F falls back to idle for all, wrist at the stop); longer hidden upper arm (pinched elbow on bare arms);
  as-built layout + hard reach only (A, G, F, B7, E5, F5 idle on the strat).
  (D) because the shoulder is now nearer the picture: arm mesh drawn from 3 cm below the shoulder joint (ARM_STARTS_FROM_SHOULDER;
  maya's top trailed an armpit flap), and the view model's rise with look pitch is capped so the fretting shoulder stays 5 deg
  below the bottom edge (SHOULDER_BELOW_PICTURE; reads camera.fov). Shoulder: 46-49.5 deg below the view axis on six-strings,
  42.7-44.2 on the bass (production 56). Pictures looked at: v_cap/sheet_p55.jpg (full look-down, 4 chars, strat+bass),
  v_cut/sheet_maya.jpg, v_cut/sheet_others.jpg, v_slide1/sheet.jpg. Residual: maya+bass at full look-down shows a ~25 px bit of
  sleeve hem at the bottom edge.
  MEASURED alex after (reviewer's tools; m3/alex_pov.json, m3/alex_lead.json): pov anyBad 6/140 (before 46), armShort 0 (9),
  inGuitar 2 (24), idleLow 2 (20), fellBack 1 (14: bass F only); lead anyBad 5/140 (4), armShort 0, fellBack 1 (2), pads all
  within 2.5 mm. (m3/alex_pov.json still has acoustic/A + classical/A as idle fallbacks: measured before the 2500 threshold.)

- [item 3] NO CODE CHANGE NEEDED beyond item 2 (measured, m3/*_pov.json + m3/devon_pov_idle.json, m3/maya_pov_idle.json):
  the reviewer's cases (alex pov C little -1.3, E5 ring/little -3.3/-4.0) were fingers posed for a place the hand was not in;
  after the reach fix alex pov has no idle finger below the string-top plane (worst +0.0, +0.2, +0.5, +1.6 mm).
  The remaining "idle finger clears strings" negatives of the reviewer's plane measure (devon/maya Em index -2.4..-3.6, maya bass
  C -1.6, F little -2.0) are skin BESIDE the outermost string, where the finger's root comes over the edge of the board: measured
  against the strings themselves (rv2_page.js RV.idleOnStrings: skin within a string's own width) the same poses clear by
  +2.6, +0.7, -0.0 (maya/strat/Em index touches the open high E), +9.5, +3.2, +9.2 mm. Same in third person before this stage
  (reviewer data: chloe/devon/maya Em index -3.2..-5.4 by the plane measure).

- [item 4] NOT FIXED (needs a redesign), measured: wider stagger of same-fret fingers (PRESS 0.14-0.86, no squeeze) cut
  alex lead overlap >1 mm from 56 to 40 poses but put 20 pads on their wire; one-sided (0.20-0.86) 56 -> 48 with 4 pads on
  the wire: neither adopted, constants are as stage 1 left them. The big cases (A, B7: 6-7 mm between the MIDDLE phalanges of
  middle and ring finger) do not come from the tips: with the hand placed each finger has exactly one pose that reaches its
  string (end joint = 0.67 x middle joint), and 17-18 mm wide fingers converging from knuckles 20 mm apart onto tips 11 mm
  apart cross between their middle joints (a1/dbg_fingers.cjs alex strat A: PIPs 9.5/12.1 mm apart). Would need a freedom
  per finger (the arch: ratio of the two outer joints) and a pass that uses it. Final count (reviewer tools, 4 chars):
  lead 187/560 poses >1 mm (before 187), pov 148/560 (before 249).
  Also measured (a1/dbg_arch.cjs): letting each finger choose its arch (end/middle joint ratio 0.2..1.6, tip kept in place)
  lowers the worst modelled overlap of A only from 10.3 to 10.1 mm (alex strat), B7 6.7 -> 6.3, E 4.9 -> 3.5, devon sunburst A
  7.7 -> 7.7, maya ibanez A 8.4 -> 8.0: no cheap pass fixes it; the hand's placement strategy for three fingers in one fret
  would have to change.
- [item 7] LEFT (as the brief allows): third-person wrist at the solver's 60 deg stop in 343/560 lead poses (before 351); pov
  295/560 (before 102: the first-person hand now comes from below the neck like the lead's). Looked at after/wrist_alex.jpg
  (from below the treble edge + back of the neck, A C F G): reads as a guitarist's hand. Sliding the first-person shoulder
  in other directions did not relax it (out/exp_layout_2.log).
- [final] commit e54a6cb (comments only). tsc clean, npm run build OK, logic_test 83/83 (logic.log), author's measure.cjs
  (a1/m_now.log: same level as stage 1's final), transitions.cjs (a1/t_alex_strat.log, a1/t_maya_bass.log: hand stays on the
  neck walking/running/jumping, max wrist error 0.69 mm), perf_pose.cjs (a1/perf_5183.log 0.068 ms vs baseline 0.081 ms).
  FINAL MATRIX (reviewer's tools, 4 x 7 x 20 x 2; fin/*.json, fin/matrix.txt, fin/sum_all_lead.txt, fin/sum_all_pov.txt;
  before: before/*): lead anyBad 51/560 (before 51), pov anyBad 36/560 (before 213); pov: hand at placement 560/560 (before 517),
  arm <0.97 560/560 (468), pads across string 1580/1580 within 2.5 mm (1411/1476), fell back 4 (58), finger vertex >1 mm in
  guitar 7 (53), palm vertex 0 (44).
  frames.cjs final: out/frames_final.log; guitar-switch frame: out/switch_after.log (8-38 ms, the on-demand solve) vs
  out/switch_base.log (0.7-3.7 ms).
  Allocation per first-person frame (heap sampling, alloc_pov.cjs): 2.4-3.1 bytes/frame under StageScene.update, none in
  FrettingHand.ts / PovViewmodel.ts (baseline 0.7-3.5): out/alloc_after.log, out/alloc_base.log.
  First person against production for devon (plain screenshots): v_cmp/sheet_devon.jpg (the black notches on the picking
  sleeve's cuff are in production too).
  Sheets looked at: after/sheet_pov_open_zoom_before.jpg + _after.jpg, after/sheet_F_seven_guitars.jpg,
  after/sheet_tp_closeups_before.jpg + _after.jpg, after/sheet_other_characters.jpg, after/wrist_alex.jpg.

## Decisions
- No time-slicing of the solve (would need the search state separated from update's handDropFor/detourFor: a redesign).
  Policy-only scheduling meets the brief; a solve still costs one frame 17-22 ms on this VM (mean; first after switch up to 50).
- FINDING (not a defect by itself): the solver is chaotic. Pole direction differing by 3e-5 rad moves the solved wrist by up
  to 10.8 mm (strat) / 35.8 mm (bass) for 2-4 of 20 fingerings (hidden_eq.cjs): local minima flip. Compare full runs only.

## Measurements
(none yet)

## Next
- everything in the brief is done or reported; optional if budget is left: thumb base in the headstock (chloe/classical/A lead
  7.9 mm; the neck model stops at the nut), solve cost (13-22 ms on this VM, one frame each).
- tools added: run_measure.cjs here = reviewer's + r.unmet / r.idleFallback per pose; unmet.cjs lists poses by unmet;
  views2.cjs (reviewer views with look pitches), exp_long.cjs / exp_layout.cjs (layout experiments, page-side), probe_view.cjs,
  probe_cut.cjs, pov_shots.cjs (plain screenshots, works on the baseline).
