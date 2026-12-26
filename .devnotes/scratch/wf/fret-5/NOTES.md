# fret-5 NOTES (closing stage of track fret; branch wf/fret; port 5187)

Worktree: /home/user/shredder/.claude/worktrees/wf_ee6bf1b7-46c-4 (a successor gets a new one: `git reset --hard wf/fret`,
rewrite vite.mjs root, restart the dev server; dev.pid may be stale). Brief: S/tools/brief_fret2.md (+ brief_fret1.md).
Task: fix the reviewer's findings on a2d4f68 (M1 M2 M3 m1..m9 n1 n2; list in the prompt / S/wf/fret-3-review/NOTES.md), then
re-run the acceptance checks of both briefs.

## Published so far
- 4f8a6e0 merge of trunk fa1ec34 into wf/fret (m9 first half; clean, tsc ok).
- (next commit) picking arm + watched hold + resting gaze:
  * GuitarHoldPose.posePickingArm: when the wrist the hand asks for is beyond 0.935 of the arm (IK follows exactly to 0.94), the
    hand's forward direction is blended (7 halvings) toward the line shoulder->pick tip until the wrist is in reach.
    FOUND: not only first person. While WALKING in third person the pick was up to 50 mm off the strings at the treble end of a
    stroke (reachgeo.log: shoulder-to-pick distance grows by ~0.13 arm lengths in a stride since the thigh fix pushes the guitar
    forward). pick5_before.log (a2d4f68 standing): 13/28 first-person pairs with tip error >= 1 mm. After: pick5_a_stand.log 56/56
    ok (fp+tp), pick5_a_walk.log 55/56 (chloe/bass fp 10 mm), pick5_a_run.log 12/12.
  * GuitarWear.away removed (watched guitar no longer held out 4 cm): +6 deg of sight, picking reach -0.05 arm lengths.
  * WATCHED_SIGHT 25 -> 30 deg; tilt limits unchanged (-0.75..-0.95).
  * GuitaristCharacter.watched(spec) -> { wear, gaze }: resting gaze per body+guitar (pick 32 deg below the line of sight = 0.90 of
    the frame height at FOV 76; nut and picking hand balanced left/right; pitch -54..-40, turn 10..30 deg), nested inside the tilt
    search because looking further down moves the eyes (un-nested it oscillated). Worked out lazily (m6): not in third person.
  * StageScene: POV_FOV 70 -> 76, entry pitch and head turn from guitarist.watchingGaze, head turn eased on guitar change, the look
    follows the resting pitch on a guitar/character change in first person.
- MEASURING TRAP: spec.stringZ is the string height at the picking position; at fret 2.5 the strings are up to 25 mm lower on
  acoustics. The author's shown.cjs (and my first explore.cjs) measured the sight to a point at stringZ: 1-5 deg too low. The
  reviewer's 16-29.7 was right. Use FG.fretboardZ.
- exp5.json (explore.cjs, harness, 28 pairs, derived holds): sight 22.3..33.1 (30.0 for 15 pairs, all of alex; lowest chloe bass
  22.3, devon bass 23.3, chloe strat 24.3), gaze pitch -54..-40, pick at y 0.82..0.93 of the frame, nut x 0.03..0.21 (bass -0.05..0.10),
  right knuckle x <= 0.93 (bass 1.0), 0 idle hands (chloe/12string G5 High now borrowed), wrist flex max 93 (as before).
- Pictures looked at: shots1/sheet_open.jpg (ten chords alex/strat: both hands, neck, crowd strip, shoe tip), shots1/sheet_views.jpg,
  shots1/sheet_chars.jpg. logic1.log 83/83.

## Tools here
pick5.cjs + pk_page.js (pick matrix, harness: chars guitars views speed), explore.cjs + exp_brief.py / exp_show.py (wear candidates
or the derived hold: pick reach, fretting kinds, wrist, geometry; framing offline), frame.py (offline gaze rule trials on exp1.json),
reachgeo.cjs, dbg1.cjs; copies of the fret-3 tools (pov_shots, clipscan, measure_fp, thigh, steady, shadow, logic_test, shown).

## Next
clipscan (FOV 76), measure_fp, m7 (up-stroke lag), m3/m4 (cap brim), m1 (own-searched grips in the neck), m5 (alex/bass Em),
hint bar over the picture, third person vs trunk, leak check, acceptance sheets, tsc/build.

## Interrupted Dec 26 ~00:35 UTC by the usage limit (resumed 02:10 UTC)
- Nothing uncommitted was lost; wf/fret = c5b2104 is the last published commit of this stage.
- Dev servers are gone (machine restarted); worktrees removed, also the trunk checkout: recreate what you need.

## Second sitting (from 02:10 UTC Dec 26; new worktree, same path; dev server restarted on 5187)
- c5b2104 (first sitting, was not described above): m7 approach 3 m/s (first string 13 ms down / 25-29 ms up), m3/m4 headwear tipped back
  in first person (measureHeadwear; rv/b3_sheet.jpg looked at: no brim in the picture at pitch 0 and +25 on all four), hint line hidden in POV.
  Logs of that state: clipscan1.log (12 pairs x 334 poses, 0 cuts, min 0.0212 maya/bass walking strap), m_fp1.log, m_tp1.log, thigh1.log (0 mm, 28 pairs),
  logic2.log 83/83, shots2.log (20 mode switches unchanged 159/211/94), rv/a2.log (0 cuts), rv/b4_misc_now.log (guitar change frame 16-37 ms; leak flat), rv/g1.log.
- pick5 at 240 Hz reports ibanez "Cdn touches course 0, pluck 4 touches 0 and 1": SAMPLING ARTIFACT (approach takes 4.7 ms = one 240 Hz step, the
  tool interpolates the tip linearly between samples). At 960 Hz: OK (pick5_c_ibanez960.log). Run ibanez at 960.
- 9e1096f: (1) PICKING_FOLLOW_SHARE 0.99 for the picking arm's IK: chloe/bass fp walking was 9.5 mm off the G string (reach 0.976), now 0.8 mm
  (pick5_c_walk.log 48/48 non-ibanez ok, pick5_c_run.log 18/18). (2) PickStroke.strum paces by distinct courses: bass strum 54 ms instead of 90
  (late 61 -> 29 ms). (3) m5: alex/bass/Em fell back to its "simpler" = open root = idle hand because the walking sway shoulders (36-64 mm from rest
  since the thigh fix) cap the wrist at 0.98 and leave unmet 1044 > UNMET_LIMIT 300; yet pads are on target (0.39/0.28 mm, in fret space, touching).
  placementFor now uses UNMET_GIVE_UP when the simpler fingering has no placements. m_tp_bass2.log: Em held, 12 fallbacks (all to a fretted root).
  (4) m9: warm-up doc comment restored to the trunk's text -> `git merge-tree wf/look HEAD` is clean (was 1 conflict hunk there).
- Decisions: m2 (wrist 80-93 deg in fp) not fixed: every degree less wrist costs sight (M3) and the wrist is behind the neck from the eyes.
  M3: 30 deg on 15/28 pairs, >=27.3 on 23/28; chloe strat 24.3, ibanez 26.8, bass 22.3, devon bass 23.3, maya bass 25.4 are at the tilt limit (-0.95).
- TRAPS of this machine: (a) gpu-run.sh is not fair: a chain that starts its next command right after the last one re-takes the slot, any
  other waiter starves (a harness run waited 17 min). Run ONE serial chain. (b) The game runs at a few frames per second here and dt is
  clamped to 50 ms, so `waitForTimeout(700)` after a camera change is ~3 frames: the 0.3 s wear blend is NOT finished, a jump is still in
  the air after 2.5 s. pov_shots.cjs now waits on g.wearShare === 1 && jumpHeight === 0 (settled()) and uses the resting gaze, and
  takes the sight angle from hold.fretboardSight. The "sight 20.3, pick y -0.96" line in shotsF.log is such a mid-blend reading, not a bug
  (dbg7.cjs traces it; dbg6.cjs: the watched hold is the same whether derived inside setCharacter or later).
- FINAL RUNS on 9e1096f (logs *F*): m_fpF.log / m_tpF.log (560 poses each), pick5_F_* (stand 56/56, walk 56/56, run 24/24; ibanez at 960 Hz),
  thighF.log 0 mm, expF.json/expF.txt (28 pairs geometry; kinds 549 borrowed, 2 own, 9 simpler, 0 idle), steadyF.log, changesF.log, b1F.log,
  clipscanF.log (0 cuts, min 0.0212), rv/b3F.log (264 rows 0 cuts, no headwear in view), logicF.log 83/83, shotsF (sheets looked at:
  open, zoom_open, power, chars, guitars1, guitars2), tpF/sheet.jpg (now vs trunk fa1ec34, looked at), shadowF/sheet.jpg (looked at),
  mergecheck/ (trial merge with wf/look 4973b12: clean, tsc exit 0).
- Trunk reference server: 5287 from S/wf/fret-5/trunk (dev_trunk.pid). REMOVE at the end: kill, `git worktree remove --force`, prune.

## FINISHED Dec 26 ~03:00 UTC. wf/fret = 9e1096f (tsc clean, build ok). Dev servers stopped, trunk checkout removed.
Further final results on 9e1096f:
- In-game geometry at rest, alex/strat (shotsF2.log): FOV 76, near 0.02, gaze -52.6/30, eye-nut 0.346, eye-fret2.5 0.300, eye-bridge 0.544 m, sight 30.0 deg,
  nut at x 0.065 / pick at y 0.90 of the frame. 28 pairs (expF.txt): sight 22.3..33.1 (>=29.5: 19, >=27: 23; <25: devon bass 23.3, chloe strat 24.3,
  chloe bass 22.3), gaze pitch -54..-40, turn 16.9..30, pick y 0.82..0.93, nut x -0.05..0.21 (bass of alex/devon/maya at or off the left edge).
- Third person vs trunk fa1ec34, same script (m_tp_trunk.log vs m_tpF.log): same profile; fallbacks 12 vs 11 (alex/bass/F5 new, all to a fretted root),
  overlap 94 vs 88, muted strings touched 36 vs 31, barre gap alex/strat/F 1.02 mm vs pass, open strings touched 0 vs 2. No pose with more skin in the guitar.
- rv/g1F.log 12 pairs dense moving scan: no cut; rv/a2F.log alex/strat 0 cuts; rv/b4F.log: guitar-change frame 18-54 ms (trunk by the reviewer 12-47), leak flat.
- perf6_now.log / perf6_trunk.log: GuitaristCharacter.update median 0.3 ms, p95 0.4-0.6, max <= 1.6 on both builds, first person the same.
- Pictures looked at: shotsF/sheet_open.jpg, shotsF/zoom_open.jpg, sheet_power, sheet_chars, sheet_guitars1/2, shotsF2/sheet_views.jpg, tiersF/all.jpg,
  shadowF/sheet.jpg, tpF/sheet.jpg, gsF/sheet_sq_open.jpg, rv/a2_alex_strat/hud_960.jpg (real page: hint line gone, both hands in frame), rv/b3_sheet.jpg (first sitting).
- Open: M3 partly (5 pairs 22-27 deg), m2 wrist 80-93 deg in first person (464/560 over 65), bass wider than the lens, feet hidden by the guitar at -65,
  strap 2.1 cm from the eye in one maya/bass walking pose (near plane 2 cm, 0 cuts), stale "POV rig" wording in ConcertRenderer.ts:587 and the warm-up comment
  (other track's lines), strings do not vibrate, n2 shadow stair-steps (look track).
