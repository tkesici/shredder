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

## From the orchestrator, Dec 25 21:10 UTC: second release is live (trunk = main = 4a04f67)

An independent release gate passed the candidate (trunk f559519 + dda71cb + b12c31f + e3e9da1) and it was deployed. The
branches of both tracks contain those commits already; `cat S/wf/TRUNK.txt` now gives 4a04f67. The gate found minor
regressions against the old trunk (details, data and patched tools in S/wf/gate-2/NOTES.md and S/wf/gate-2/t/; the
reviewers' original tools crash on the new hand internals, the patched copies run):
- fret (a) after a guitar change the lead's chords are ready after 6 s or more instead of 3 s, because the first-person
  hand takes every other preparation turn: on-demand searches on hit frames 4 -> 9 in a five-second burst;
- fret (b) chord changes: a few fingers pass 1-3.6 mm below a string top or drag across the strings (5 of 200 changes);
- fret (c) more idle fingers wait beside the neck or bent back (alex 13 -> 34 third person, devon 1 -> 12); alex/bass/Em
  idle index 1.5 mm below the string tops;
- fret (d) the first-person hand redoes all its searches on every guitar selection, also of the same guitar
  (PovViewmodel.setGuitar sets stance = null; worst frame 45.7 ms against 4.4 ms);
- fret (f) the frame of a guitar change costs about 10 ms more in third person (stance measurement, 36 rig poses);
- look (e) ambient occlusion is a little weaker everywhere, not only near the camera (AO_NEAR_SOFTENING 0.004 -> 0.02:
  mic stand base +5.6 %, shoes +2.9 %).
Not checked by the gate: chloe (idle fingers), the jump sweep, the reduced tier, the general fingering rule, settle-on-show.
Whoever owns the track: take these with your stage if they fit its scope, otherwise list them as known issues.

## State Dec 25 ~23:50 UTC (successor): published wf/fret = 60127ef (7d5d0ed first person + 60127ef derived tilt / borrowed grips)
What exists now (all in product code, tsc clean):
- GuitaristCharacter: first person on the real body. setFirstPerson / setGaze / eye. WATCHING_GAZE (pitch -46, turn 25 left) exported,
  used by StageScene for the entry gaze and the head turn. watchedWear(spec): per body+guitar wear, tip (face up) found by 7 halvings
  between -0.75 and -0.95 rad so the eyes see the fretboard at fret 2.5 at 25 deg (hold.atRest + hold.fretboardSight), fwd 0.2,
  rise 0.45, lift 0.09, away 0.04, no deep-body raise. Blend 0.3 s (wearShare); stance switches at half way.
- FrettingStance.gripsFrom / GuitarWear.gripsFrom: the watched stance takes the strapped stance's grip where its own search gives
  up and the arm reaches (0.95 rest / 0.99 sway). placementFor works the lender out first (a frame of its own).
- StageScene: camera = guitarist.eye, POV_FOV 70, POV_NEAR 0.03, pitch -65..+25, PovViewmodel gone, triggerGuitarHit(dir, frets, pluckedString|null).
- PickStroke.ts + posePickingArm(pickAcross, pickLift) + wrist turn. Bassist uses pickAcross from the beat.
- Issue #4: thighFrontZ (leaning round limb + knee cap) in GuitarHoldPose.measureForwardShift.

Why not 30 deg of sight (evidence: grid3_*.log, grid4_*.log, grid5_alex.log, shown_*.log):
- own search in a stance tipped to sight >= ~28 deg: F gives up for alex; maya loses C / G5 (High) / F already at 20-25.
- with the strapped grips reused instead, wrist flexion (M.wrist) grows with the tip: strapped 37..61 deg, sight 25: 55..79,
  sight 36-38: 78..103, 12-string worse (up to 134) and G5 (High) out of reach (hand 24-90 mm off while walking).
- the elbow direction does not help (grid5: 7 poles, the strapped one is about the best); "away" costs sight and reach, lift costs sight.
- one-factor sweep (grid3_e.log, maya): tipping alone at strapped height breaks 11-17 of 20 chords; lift brings them back.
Result of the published state (shown_c.log, harness, 4 chars x 7 guitars x 20 chords, first person): 558/560 chords held (2 idle:
G5 (High) on the 12-string for devon and chloe), "simpler" only on the bass where strapped falls back too, 1-3 borrowed grips per
guitar for devon/chloe/maya (wrist flex up to 92), sight 15.4..25.1 deg, hand off its place 0.0 mm standing/walking/running/jumping,
fretting reach <= 0.911, picking reach <= 0.974 (bass), eye-nut 0.31-0.43, eye-f3 0.29-0.38, eye-bridge 0.54-0.70.
Pictures looked at: shots2/sheet_open.jpg (alex strat ten open chords, fixed tip -0.85), shots2/combo.jpg (other chars, acoustics),
tune1/sheet.jpg, tune1/t2.jpg, tune2/sheet.jpg (idle hands at high tilt), tune3/sheet.jpg, shots1/*.
Trunk reference server: port 5284 (S/wf/fret-3/trunk, pid dev_trunk.pid) - REMOVE at the end. thigh_trunk.log = issue #4 before
(leg vertices up to 21.9 mm inside the guitar: maya/12string/run; ~10 mm walking for maya, 7 chloe, 4.5 alex, devon 0).

## Still to do (in this order)
1. acceptance pictures (pov_shots.cjs: open,power,guitars1,guitars2,chars,views,modes), clipscan.cjs, thigh.cjs on 5184,
   measure.cjs in first person, pick stroke timing check, third person vs trunk, logic_test.cjs, tsc, build.
2. reviewer leftovers m2, m3, m6: not started; string vibration: strings are one merged mesh per material -> not done.

## State Dec 26 ~00:55 UTC: published wf/fret = ee99672
Changes since 60127ef:
- STRAPPED GRIPS FIRST in the watched stance (FrettingHand.placementFor: lender's own grip if FrettingHand.reaches(), else own
  search). Reason: own searches in the tipped stance were worse (m_fp.log: 3 pads off up to 4.66 mm, open strings touched 15,
  overlaps 146/560) and cost 20 searches per guitar; with the strapped grips first (m_fp2.log) the first-person pads equal third
  person: pad on target 0/1563 fail (worst 2.36 mm), across 0 fail, in fret space 0, skin touches string 0 (worst 0.58 mm), open
  strings touched 0, hand where the solver put it 0/560, arm <= 0.94. Cost: wrist flexion > 65 deg in 469/560 poses (worst 96;
  third person 1/560, worst 69); barre gap alex/strat/F 1.02 mm (limit 1.0). Pictures own-first vs strapped-first: cmp_lender.jpg
  (looked at: indistinguishable from the eyes; the wrist is under the neck). FrettingHand.ownfirst.ts = the own-first variant.
- Eye: forward component of the head joint followed with 15 ms, x/y with 120 ms, leash 2 cm; eye offset now ahead of any head
  geometry near the middle between nose tip and 3.5 cm above the eyes (chloe's fringe). Before (clipscan.log): running put the
  head in view (80/90 poses, 4-8 mm from the eye). After (clipscan2.log, near 0.03): 0 offenders except maya/strat walking 6/90
  (2.33 cm, unnamed mesh = strap probably) -> POV_NEAR 0.02 + leash 2 cm (clipscan3.log pending).
- Pick sweep pace: strings were crossed in 82 of 90 ms (pick_fp2.log); margins now add to the time (pick_fp3.log pending).
Measured (final code unless noted):
- modes: 20 camera switches: geometries 176, textures 209, programs 94 before and after (shots3.log).
- thigh (#4): trunk up to 21.9 mm (maya 12string run), now 0.0 mm for 4 chars x 7 guitars x walk/fast walk/run (thigh_now.log).
- logic test 83/83 (logic.log, code of ~00:10 UTC), third person vs trunk sheet tp1/sheet.jpg (looked at: same framing and pose;
  picking hand now rests beside the low E string).
- shown_d.log (strapped first): 558/560 held, 2 idle (devon, chloe 12string G5 High), hand off place 0.0 mm in all 28 pairs.
- geometry alex/strat at the default gaze: FOV 70, pitch -46, head turn 25 left, eye-nut 0.37, eye-f3 0.33, eye-bridge 0.565 m,
  sight angle 24 deg (range over chars/guitars 15.4..25.1).
Running: batch3.sh (clipscan3, pick_fp3, shots6 = final acceptance sheets, shown_e, m_tp = third-person measure, logic2,
shots7 = venues/tiers). Then: tsc, build, stop servers, remove trunk worktree.
Not done / rejected: reviewer m2, m3, m6 (any change to the search's residuals re-rolls all 560 placements; left for the hand
quality stage), string vibration (strings are one merged mesh), search time-slicing, wrist at the stop, finger overlap.

## FINAL Dec 26 ~02:10 UTC: published wf/fret = a2d4f68 (stage fret-3 complete; dev servers stopped, trunk worktree removed)
Commits of this stage on wf/fret: e3e9da1 (predecessor: reviewer B1, M1, M2, m1, m4 part, m5, n1-n4, T1, T2), fab07d2 (checkpoint),
7d5d0ed (first person on the real body, pick stroke, issue #4), 60127ef (derived tilt, borrowed grips), ee99672 (strapped grips
first, eyes ahead of the face, near 2 cm, sweep pace), c740b11 (comment), a2d4f68 (launch screen keeps its opening 48 deg lens).
Final checks (all on the final code unless a file name says otherwise):
- tsc clean, npm run build ok, logic3.log 83/83, 0 console/page errors.
- clipscan3.log: 8 char/guitar pairs x 334 poses (pitch -65..+25, full yaw turn, walking, running, rock jump, strumming): 0 vertices
  of body/strap/guitar/pick inside the view pyramid nearer than the near plane (0.02); nearest 0.0233 m (maya/strat walking, strap).
- shown_e.log (4 chars x 7 guitars x 20 chords, first person): 558/560 chords held (2 idle: G5 (High) on the 12-string, devon and
  chloe), fallback to the simpler fingering only on the bass (as strapped); hand off its place 0.0 mm standing/walking/running/
  jumping in all 28 pairs; sight angle 15.4..25.0 deg; eye-nut 0.31..0.43, eye-f3 0.29..0.38, eye-bridge 0.54..0.70 m; fretting
  reach <= 0.929, picking reach <= 0.975 (bass).
- m_fp2.log (stage-1 fingertip measure in first person): pads on target 1563/1563 (worst 2.36 mm), in fret space, touching
  (worst 0.58 mm), open strings untouched 190/190; wrist flexion > 65 deg in 469/560 (worst 96); barre gap alex/strat/F 1.02 mm.
- m_tp.log (third person now): same profile as the predecessor's m_c3.log and live (fret-2/a1/m_now.log); differences: bass
  fallbacks 13 (pred 11, live 7): alex/bass/Em and one more; barre gap alex/strat/F 1.02 mm (0.62). Cause: the thigh fix moves the
  guitar in walk/run, which changes the sway shoulders the search keeps in reach, and the search is chaotic.
- pick_fp3.log: down-stroke crosses strings at 0/18/36/54/72/92 ms (audio 0/18/36/54/72/90), up 0/15/30/44/58/72 (0/14/28/42/56/70);
  first string 17 ms (down) / 40 ms (up) after the trigger; muted strings never touched at the string plane; tip never more than
  0.47 mm under the string plane, >= 11.7 mm over the top; pluck reaches its string 23-48 ms after the trigger.
- thigh_now.log: 0.0 mm (trunk 21.9). steady.log: eye against the body root while walking: 29-39 mm side to side (head 40-56),
  1-2 mm up and down (head 2-4), 21-24 mm forward/back (not evened out, by design); jump followed exactly.
- modes: 20 switches: geometries/textures/programs unchanged (165/211/94; shots8.log).
- Pictures looked at: shots6/sheet_open.jpg, shots6/zoom_open.jpg (C, F, G, D, Am, E fingers on their frets), shots6/guitars_all.jpg,
  shots3/combo2.jpg (power chords, other characters), shots6 views in shots7/all.jpg (venues, tiers, level, down, walking, jump),
  shadow1/sheet.jpg (own shadow with head), final_tp.jpg (launch + third person now vs trunk), tp1/sheet.jpg, cmp_lender.jpg.
Open: see the stage report (sight 15-25 deg not 30; wrist flexion; 2 idle; bass edge of frame; m2/m3/m6; string vibration; search
time-slicing; wrist at the stop; finger overlap; not verified on a real GPU; per-frame cost not measured in this stage).
