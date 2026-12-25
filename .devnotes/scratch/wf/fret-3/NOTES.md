# fret-3 NOTES (track fret, branch wf/fret, port 5184)

Worktree of the current agent: /home/user/shredder/.claude/worktrees/wf_ee6bf1b7-46c-2 (a successor gets a new one:
`git reset --hard wf/fret`, rewrite vite.mjs root, restart the dev server; dev.pid here may be stale).
Brief: S/tools/brief_fret2.md. Reviewer findings (B1, M1, M2, m1..m6, T1, T2, n1..n4): in the prompt; the reviewer's
tools are in S/wf/fret-1-review/s2/ (rv3_page.js, rv4_page.js, run*.cjs).

## Progress log
- [Dec 25, start] set up worktree (reset to wf/fret = f559519 = trunk) + dev server 5184. Nothing of this stage existed before.

## Plan (order)
1. Reviewer findings: B1 (reference stance for solves), M1 (detour choice), M2 (idle finger), then the cheap minors/nits.
2. True first person on the real body (camera at the lead's eyes, PovViewmodel removed), POV guitar re-pose through
   StandingGuitarHold, gaze mapping, FOV, near plane.
3. Picking hand: strum across the sounding strings in time with the audio, single-string pluck.
4. Issue #4 thigh/guitar.
5. Acceptance scripts + sheets, logic test, tsc, build.

## Done (published to wf/fret)
- e3e9da1 "Work fingerings out against the body at rest ..." = reviewer findings B1, M1, M2, m1, m4 (partly), m5, n1, n2, n3,
  n4 (deterministic now), T1, T2. NOT yet: m2 (maya F barre on the wire), m3 (clawed fingers), m6 (split of FrettingHand.ts),
  the body outline beyond the fretboard end (m4).
  How: StandingGuitarHold.frettingStance(root, spec, wear) poses the rig through 12 moments of each clip (ClipPoser, no mixer),
  hangs the guitar on each (solveHang, pure) and returns a FrettingStance {shoulder at rest, sway[], pole, arm lengths, handUnit}
  in guitar space; FrettingHand.update(guitarMatrix, stance, ...) solves against it only. Reach: 0.90 of the arm from the rest
  shoulder, 0.98 from every sway shoulder (keepInReach projects onto the intersection), arm IK follows to 0.99.
  Cache: FrettingHand.memories: Map<stance, {held: Map<Fingering, HandPlacement | Fingering(simpler) | null(idle)>, idle}>.
  GuitarWear = {attitude: Quaternion} is the key of a way of wearing (STRAPPED in GuitaristCharacter, BASSIST_WEAR in StageScene).
  PovViewmodel got a throw-away stance of its own (goes with the view model).

## Successor (Dec 25 20:10 UTC, same worktree path, port 5184; user said "continue")
- Probe (probe_head.cjs): strapped guitar seen from an eye ahead of the face: fret 3 at pitch -55, 73 deg left; picking position at
  pitch -82 (straight below the chin); sight angle to the fretboard -1..-8 deg (the eye is BEHIND the fretboard plane). So the
  brief's re-pose is needed. Prototype renders from the real eye point (proto.cjs, proto/a/sheet.jpg, looked at): real body in
  first person reads as playing a strapped guitar; candidate a4 (face -0.95, rise 0.4, lift 0.12, away 0.12) frames both hands
  and the crowd but sight angle only 14.5 deg: "away" costs sight angle (fretboard normal faces forward), tilt and lift help.
- In the working tree (tsc clean, NOT yet run): PovViewmodel.ts deleted; GuitaristCharacter: WATCHED wear + blend (wearShare,
  0.3 s), setFirstPerson/setGaze/eye (head+neck turned with the gaze, eye = smoothed head joint + gaze-rotated offset measured
  from the nose tip), PickStroke.ts (pick tip keyframes: approach, sweep over the sounding strings at the audio stagger 18/14 ms,
  follow-through, return to rest on the bass side; pluck goes to its string), posePickingArm(pickAcross, pickLift) with a wrist
  turn; StageScene: camera = guitarist.eye, FOV 68 / near 0.03 in POV, pitch -65..+25, entry -40, head turn 25 deg left between
  -10 and -40; triggerGuitarHit(direction, frets, pluckedString|null); hold.hangGuitar(..., wear, toward, share);
  hold.prepareFrettingStance(other wear); issue #4: thighFrontZ = slanted capsule instead of a horizontal circle.
- The gpu-run queue is contended by the orchestrator's gate (waits of 10-15 min per run): batch everything.

## Decisions
- True first person on the real body (the brief's recommended direction): no fallback needed so far.
- Head stays (shadow keeps its head); it is turned with the gaze and the eye sits 1.5 cm ahead of the nose tip, so the face is
  always behind the camera plane. Hiding the head by scaling its bone would leave a headless shadow.
- Eye smoothing only on the animation part of the head joint (root space, jump height taken out): a jump is followed at once.

## Measurements
- Tools here (harness = no WebGL, 2 s boot; all through gpu-run.sh): h.cjs, fh_lib.js (M.*; M.stance/M.memory/M.shown follow the
  new internals), measure_page.js, geo_page.js, measure.cjs (560 poses, lead), idle.py (idle heights, claws, overlaps from a
  measure json), b1.cjs (placements identical standing/walking/running/jumping; hand off its place; reach), changes.cjs
  (chord changes: fingertip rise beyond both end poses, detours chosen), dbg_idle.cjs (idle finger option costs), dbg_open.cjs,
  smoke.cjs (real game, real keys: reviewer's walking scenario + POV shots), theory/ (reviewer's t_theory.cjs on fresh bundles).
  Trunk server for before/after: port 5284 (worktree S/wf/fret-3/trunk, pid dev_trunk.pid) - REMOVE at the end.
- b1.cjs after the fix (8 char/guitar pairs): placement difference still/walk/run/jump 0.00 mm, hand off its place 0.00 mm
  standing/walking/running, reach while walking <= 0.980, running <= 0.964; fallbacks identical in every mode
  (alex/bass F G5; maya/bass F F5 F#5; devon/bass F F5 F#5). Real game (smoke.cjs): F stays F after PageDown/PageUp while walking.
- measure.cjs 560 poses (m_c3.log; before = S/wf/fret-2/a1/m_now.log): pads/gaps/joints/reach all pass as before; fell back 11
  bass poses (before 7, but that varied run to run; now fixed: alex F G5, devon F F5 F#5, chloe F F5, maya F F5 F#5 G5);
  idle <4 mm 7 (6), no idle finger below the string tops any more (worst +0.01 mm; before -2.3 mm); idle >15 mm: 7, all <= 15.7
  (before 20, up to 55.9 mm); open strings touched 2 (0.83, 0.32 mm; before 1); overlap >1 mm 88 poses (78; idle fingers now
  hover between their neighbours instead of standing up); two runs give identical output.
- changes.cjs alex/strat 200 changes: fingertip rise beyond both ends median 4.1 mm (trunk 7.6), p90 6.8 (11.7), >15 mm 7 (29);
  3 > 30 mm, all the little finger coming from its tucked place beside the neck in A (A<>F, B5>A): detour 6, 35 mm. Left as is.
- theory: curated 20/20; exhaustive -1..5: barre over open 14397 -> 5580, finger above its note 26226 -> 17884, note not
  fretted 20460 -> 11670.

## Next
- first person on the real body (camera at the eyes, POV wear, remove PovViewmodel), then picking hand, issue #4, then m2/m3/m6.

## Interrupted Dec 25 14:11 UTC (the user paused the job until Dec 26 00:00 UTC)
- Published and on wf/fret: e3e9da1 (reference stance B1, detours M1, idle fingers M2, small findings).
- On top of it: fab07d2 = checkpoint of uncommitted work (GuitarWear lift/away, hangGuitar takes the wear): unverified, type check result in ckpt_tsc.txt.
- Steps 2-5 of the plan (true first person, picking hand, issue #4, acceptance) not started. Dev servers stopped, worktrees removed (also the trunk reference checkout: recreate it if needed).
