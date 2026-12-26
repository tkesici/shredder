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
