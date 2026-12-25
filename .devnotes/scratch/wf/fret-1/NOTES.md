# fret-1 NOTES (track wf/fret, port 5181)

Worktree of the current agent: /home/user/shredder/.claude/worktrees/wf_fa335c01-f12-1 (a successor gets a new one:
`git reset --hard wf/fret`, rewrite vite.mjs root, restart the dev server; dev.pid here may be stale).

## State (update on every commit)
- [x] 1 theory/fingering.ts (tested with t_fingering.cjs)
- [x] 2 guitar spec fixes + new spec fields + game/FretboardGeometry.ts (verified: verify_geo.cjs numbers, ruler1/*_both.jpg, ruler1/procedural_0.jpg looked at: ticks sit on the wires/strings of all 7)
- [x] 3 finger kinematics in HumanIK.ts (createHandModel / DigitModel / poseDigit; t_handmodel.cjs)
- [~] 4 solver src/game/FrettingHand.ts: works end to end for alex+strat, all 20 chords (smoke.cjs numbers, v1/ sheet looked at);
      still to do: tune naturalness, barre contact, thumb check, other rigs/guitars, POV reach, prewarm?
- [x] 5 plumbing GameController -> StageScene -> GuitaristCharacter/PovViewmodel/bassist (tsc clean; not yet run in the real game!)
- [ ] 6 measuring script + contact sheets, logic test, perf numbers, tsc/build

Commits on wf/fret so far: 23984b6 (theory + spec + FretboardGeometry), then the solver + plumbing commit. Commit trailers: the session's system rule
requires Co-Authored-By/Claude-Session lines, which overrides COMMON.md's 'no trailers' (report this).

## Tools left here (all run through S/tools/gpu-run.sh; harness boots in ~2 s, no WebGL needed)
- h.cjs: renderer-free harness (loads game modules via dev server; window.H = {THREE, AssetLoader, GC, GHP, IK, ...}, H.assets)
- geo_page.js: column ray caster over guitar triangles (G.buildColumnCaster)
- probe_hands.cjs / probe_hands2.cjs: rig + finger skin measurements (logs: probe_hands*.log)
- probe_frets2.cjs / probe_geo3.cjs: fret, board, string, back-profile survey (logs probe_geo3*.log)
- ruler.cjs: orthographic neck strips with tick marks at spec fret/string positions (needs WebGL; quick)

## Findings: guitars (normalised guitar space, mm)
Procedural guitars (strat, acoustic, 12string, classical): frets/strings generated from the spec, agree by construction
(probe: <= 0.1 mm).
Scanned guitars need tabulated corrections in GuitarDetail PROFILES:
- sunburst: modelled fret wires fit nut 318.8, fret scale 626.6 (max residual 1.0 mm); old spec 320/638 is off by up to 6 mm
  at fret 17. Saddle (string kink) at about -315. Board centre z 11.51 at nut, 31.37 at 12th fret (5.5), crown 0.15,
  fret crown 0.94. String bottoms 12.88 (nut) .. 52.75 (saddle); spans 34.98 / 47.7; string diameters .8 .6 .5 .3 .3 .2.
- ibanez: fret wires fit nut 293.67, scale 646.56 (residual 0.4); old 293/638 off by 3.75 mm at fret 12. Board centre z
  24.6 (old spec 22.3!), quadratic crown 1.17 at the edge, fret crown 1.17. Strings are level: bottoms 27.46 (old 25.5..26.5);
  spans 37.0 nut / 45.3 at -345 (old 36/53); diameters 1.1 .9 .8 .7 .6 .45. String centre sits 0.45 mm to +Y of neckCenterY
  (not corrected).
- bass: NO fret wires in geometry or texture (fretless look). "Strings" are textured ridges fused to the board: visible
  stripes at nut +18.5 +4.8 -5.5 -18.6, at bridge +30.9 +9.1 -6.65 -30.2 -> spans 37.1 / 61.1 (old spec 29/52 was far off).
  Ridge tops ~26.2 at nut .. 33.5 at bridge; tabulate bottoms 24.24 / 31.6 with radii 1.25 1.0 0.9 0.7. fretHeight 0.
Neck back cross-sections differ wildly (strat boxy, sunburst elliptical, ibanez flat trapezoid, 12string deep V): a measured
profile is needed in the spec for the thumb / palm (neckBackProfile).
Therefore: scaleLength := fret layout scale; bridgeX stays the real saddle; string interpolation must use nutX..bridgeX.

## Findings: hands (left hand, bind pose, mm)
- alex: fingers 94/110/103/76 long, has tip joints; fat fingertips (16-17 wide), bone axis near the dorsal side (pad 7-12 below).
- devon, chloe, maya: no tip joints (HumanIK estimates distal = 0.82 x middle, real skin tip is 6-9 mm further).
  maya: knuckles 104 mm from wrist, fingers only ~70-75 long, bind pose curled/spread.
- fingertip meshes are coarse (14-46 verts per distal phalanx) -> contact must be computed from the real skin vertices.

## Design decisions
- Spec gets: fretHeight, fretboardCrown, stringRadii (per course, bass side first), neckBackProfile; scan profiles get
  measured values above (GuitarDetail philosophy: scans are tabulated, procedural ones computed).
- Pad target height = pressed string top = min(open top, board(x,y) + fretHeight + 2r).
- Fingers are posed by anatomical angles (spread, knuckle, middle, end coupled) relative to the HAND frame, converted to bone
  quaternions through measured bind axes -> rig independent.
- Hand placement: search once per (rig, guitar, fingering) in guitar space (Levenberg-Marquardt over 6 hand DOF, residuals =
  reach, limits, comfort, wrist, palm clearance, thumb), then polish each pad on the real skin vertices. Result cached as
  hand pose in guitar space + 15 joint quaternions; per frame only arm IK + slerps. Chord change = timed blend with lift.

## Solver notes (FrettingHand.ts)
- Shoulder/elbow in guitar space for the standing lead: elbow sits ABOVE-behind the neck (forearm dir ~(0.36,-0.51,0.78)),
  so the wrist is inevitably flexed 30-60 deg in this low-slung stance.
- Local minima were the main problem: fixed by a 243-seed sweep (palm angle x yaw x roll x drop x depth) + LM on the best 3.
  Solve cost here 2-6 ms per new fingering (one-off, cached per guitar).
- Same-fret fingers must stagger side by side regardless of string distance (B7 middle/ring).
- Measuring pitfall: only use triangles whose 3 vertices all belong to the distal phalanx for the pad contact.
- Debug tools: smoke.cjs (per-chord table), dbg_res.cjs (labelled residuals), view.cjs (quick renders sq/sh/nut/wd), fh_lib.js.

## Checkpoint (after commit "Follow fingertip skin across both bones...")
- logic_test.cjs (copy here, port 5181): 83/83 passed, 0 console errors (log: logic.log). Takes ~5 min wall: run once more at the end only.
- measure.cjs (full 560 poses in ~9 s; writes measure.json; analyze.py groups failures). State: pads on target 1563/1588,
  gap<=1mm 1572/1588; still failing: barre (20/28), overlap measure (capsule-based, too strict -> make mesh-based),
  open strings touched 35/207 (A, C), idle clearance 53, wrist limits (maya), thumb gap (maya 33), pen>1 101 (maya index base,
  high frets on acoustics).
- Next: barre model with real underside profile; mesh-based interpenetration test; thumb limits in hand frame; idle fingers;
  POV reach check; transitions (walk/run/jump); perf numbers; contact sheets; cleanup; build.

## Interrupted Dec 25 01:57 UTC (usage cap) — written by the orchestrator
- The predecessor was cut off mid-work. Its uncommitted changes were saved as the last commit on wf/fret
  ("Checkpoint work in progress (interrupted, unverified)"): `git show --stat HEAD`. It type-checks, but it was not
  finished or verified: read that diff first and decide what it was in the middle of (see "Next" above).
- The machine was restarted: no dev servers are running, start yours again. The baseline server on port 5173 is back.

## Successor 2 (started Dec 25, worktree /home/user/shredder/.claude/worktrees/wf_fa335c01-f12-01)
- Dev server restarted for the new worktree (vite.mjs rewritten, dev.pid current). `batch_view.sh outDir "char guitar chords views"...`
  renders several characters in one browser slot; specs.cjs prints all seven specs.
- Baseline of the checkpoint (measure.cjs, 560 poses): target>2.5mm 40/1588 (maya 30, chloe 10), gap>1 7, idle clear<4 24,
  skin inside guitar >1mm 97/560, wrist flex>65 17, digit overlap>1mm 163 (alex 78), open strings touched 20, barre bad 6-13/28.
- FINDING: for 91 of the 96 penetrating poses the solver's own neck prism (FretboardGeometry) agrees with the real mesh to <1 mm
  (measure_page.js now records penAt / penPrism). The neck model is fine; penetrations come from the sphere proxies for palm,
  knuckles and phalanges, and from `requirements` being soft (reach unit 0.2 mm beats clearance unit 0.7 mm).
- FINDING: aimStraight clamped spread/knuckle before evaluate measured their excess, so a barre's joint-limit residuals were
  always zero; and the barre had to span exactly knuckle -> tip, which forced long fingers to slant across frets.
- DONE (uncommitted -> see git log): barre = straight finger whose pad passes over the first and the last string it covers, both
  crossings inside the fret space, end 3-16 mm past the first string (free), roll preference. F now looks like F on all rigs.
- PLAN: (1) posable skin of the whole hand in HumanIK (LBS over hand + 15 digit bones, triangles), used by the solver for:
  neck penetration (subset of palmar vertices in the search, all vertices in a final repair pass), idle-finger clearance, barre fit,
  thumb, pad contact sampled on triangles like the measurement. (2) Fingering carries the shape so open/lower-fretted strings a
  finger passes over become a requirement. (3) collision > reach priority. (4) then in-game sheets, transitions, perf, logic test.

### Successor 2, checkpoint after commit "Fall back to the root where a hand cannot manage..." (measure.cjs, 560 poses)
State: pad on target 1 fail (devon/sunburst/C f3 2.9 mm), gap 0, wrist 0, open strings touched 0, barre 0, thumb rests 560/560,
skin >1mm inside guitar 6 (maya palm at frets 8-10 on ibanez/sunburst <=2.8; chloe/classical/A thumb vs headstock 2.0),
idle clearance <4mm 5, muted strings touched 35 (allowed: only a preference), digit overlap >1mm 165 (fat fingers side by side, see below),
7 bass poses fall back to the root (F x4, F5 devon+chloe, G5 maya). Solve ~11-13 ms median on this VM (was 7).
What changed (all in git log): HandSkin in HumanIK (LBS skin + triangles, verified identical to the skinned mesh: 0 mm),
neck contact on real skin (palm-side subset in the search, whole skin in a final guarded pass on the winner), pad contact sampled
on triangles + damped settling, barre fitted on skin cuts along each string (+-4 mm hand z shift), idle fingers judged on their
whole skin, thumb: 16 places on the back + 4 over the bass edge + 4 on the treble side with handicaps, settled on whole thumb skin;
neckBackLine (heel) in the spec; Fingering.openStrings (must-clear) and Fingering.simpler (bass root fallback, UNMET_LIMIT 300);
lean limits (+50 / -10 deg); seeds ranked by cost + unmet penalty; thumb place held within an LM iteration.
Debug tools added: dbg2.cjs (labelled residuals), dbg3.cjs (replays the measure sequence, then labelled residuals),
dbg_idle.cjs (solver skin vs skinned mesh), dbg_settle.cjs, dbg_thumb2.cjs, prof_solve.cjs, back_profile.cjs, pen.py, summary.py,
game_pov.cjs (in-game POV shots; third-person shots must be taken in cam 2, the guitarist is hidden in POV).
PITFALLS: results depend on the animation phase at solve time (shoulder moves) -> compare full runs only; measure.cjs args:
PORT chars guitars chords out. The measure treats `fellBack` poses against the simpler fingering.
NEXT: overlap mitigation/report, prewarm queue (first-play hitch), in-game contact sheets (20 chords alex+strat: sq, shoulder, POV),
spot checks other guitars/chars, transitions (walk/run/jump), per-frame cost before/after, logic test, cleanup, build, report.

### Successor 2, near-final state (commit 4fb0c82 "Carry fingers, thumb and hand clear ..." and later)
Everything in the brief's "What to build" exists and is wired; tsc clean, build OK, logic test 83/83 (logic2.log; rerun as logic3.log).
Added since the previous checkpoint: prepare()/announced queue (lead, POV, bassist announce fingerings; one solve per 30 ms across
hands), ARM_REACH_SHARE 0.90 at solve + ARM_FOLLOW_SHARE 0.99 in the arm IK (walking carries the shoulder 2.5-5 cm further from
the nut: sway.cjs), finger overlap on flesh rods of all 3 phalanges as a requirement beyond 1.5 mm, chord-change detours per digit
(FINGER_DETOURS / THUMB_DETOURS / CHANGE_HAND_DROPS chosen on real skin at 5 checkpoints), heel modelled as a ridge
(FretboardGeometry.neckBackZ), DigitModel.skinTriangleVertices.
Evidence (looked at): g2/sheet_tp_sq.jpg + g2/sheet_tp_sh.jpg (in game, alex+strat, 20 chords), g3/sheet_pov_crop.jpg (first person),
v10/spot_guitars.jpg, v10/spot_chars.jpg, v7/v8 sheets (harness). Final re-captures: see report / gF*.
Scripts: measure.cjs (+measure_page.js, fh_lib.js, geo_page.js, analyze.py, pen.py, summary.py), transitions.cjs, change_sweep.cjs,
sway.cjs, perf_pose.cjs (works on 5173 too), game_shots.cjs (tp|pov), view.cjs/batch_view.sh, overlap_base.cjs, t_fingering.cjs.
Known issues (also in the report): digit overlap >1 mm in ~85 poses (alex's 16.5 mm wide fingertips on same-fret chords, up to
~6 mm on A/B7); 5-9 poses with skin 1-2.8 mm inside the guitar (palm of maya at frets 8-11, headstock flare near the nut is not
in the neck model); idle finger clearance 2-3.7 mm instead of 4 in 5-8 poses; muted strings touched in ~26 poses (preference only);
results vary slightly run to run with the animation phase at solve time; ~4% of chord changes pass some skin >3 mm through the
neck model for a frame or two; solve 11-16 ms on this VM (first ever ~64 ms incl. JIT), prewarmed.
For stage 3: placements are cached per (spec object, Fingering) in guitar space and assume the shoulder stays within reach
(solved at <=0.90 of the arm, followed to 0.99). If the guitar is re-posed relative to the body (POV tilt), clear
FrettingHand.placements/restPlacements/target (no public method yet) or key the cache by stance, and re-run measure.cjs in that
stance. PovViewmodel owns a second FrettingHand (second set of solves) that disappears with the view model.

### FINAL (successor 2) — HEAD = wf/fret = 4fb0c82 "Carry fingers, thumb and hand clear of strings and neck during a chord change"
tsc clean, npm run build OK, logic_test 83/83 (logic3.log, on this commit), dev server stopped at the end.
measure.cjs, 560 poses, two identical runs (measure_final_1/2.log + .json):
 pad on target <=2.5mm 1571/1572 (devon/sunburst/C ring 2.90) | pad inside fret space 1572/1572 | skin touches string <=1mm 1572/1572
 barre touches its strings 24/24 | finger joints in range all | wrist flex <=65 559/560 (maya/sunburst/G5 High 69.8) | wrist dev <=30 560/560
 idle fingers >=4mm 636/644 (8 at 1.4-3.7mm) | skin >1mm inside guitar 9/560 poses (max 2.5) | thumb rests 560/560
 open strings untouched 191/194 (<=0.44mm) | muted strings untouched 246/271 (preference) | digits overlap <=1mm 473/560 (max 6.6; alex A/B7)
 8 bass poses fall back to the root: F (all four), F5 (devon, chloe, maya), F#5 (devon).
transitions.cjs / change_sweep.cjs: change 100-150 ms @60fps, hand stays on the neck while walking/running/jumping (<=0.8 mm alex/strat),
 fingertips >=3 mm above the strings mid-change in the tested combos; 23-24 of 560 changes pass skin >3 mm through the neck model.
perf_pose.cjs: poseArms 0.08 ms/frame baseline vs 0.06-0.08 ms/frame now (steady state); solves 11-16 ms each, prewarmed.
Final evidence: gF/sheet_tp_sq.jpg, gF/sheet_tp_sh.jpg, gF/sheet_pov_crop.jpg, gF/bassist.jpg, v10/spot_guitars.jpg, v10/spot_chars.jpg.
