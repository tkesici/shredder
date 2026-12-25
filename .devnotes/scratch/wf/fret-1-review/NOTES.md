# fret-1-review — independent review of f29fe67..582c325 (fretting hand)

Reviewer worktree: /home/user/shredder/.claude/worktrees/wf_75027f1e-cec-1 (reset to wf/fret = 6c483bd), dev server port 5182
(pid in dev.pid). No product edits, no commits.

## Progress log
- [start] set up worktree + server. Next: read brief, author NOTES (last 3 sections), diff.

## Confirmed findings (with evidence)
(none yet)

## Verified OK
(none yet)

## Suspected, unverified
(none yet)

## Tooling (mine, independent of the author's)
- rv_page.js: injected page lib. Stops the game's rAF, steps `stageScene.update(dt)` by hand, reads SKINNED vertices of the drawn
  meshes (mesh.getVertexPosition), dense samples on the hand triangles, a column height field of the real guitar meshes (0.5 mm),
  mesh-based finger/finger interpenetration (ray parity + point-triangle distance), joint angles from bone positions.
  Contexts: lead (third person), pov (first person view model), bassist.
- run_measure.cjs PORT char guitars kinds out.json : one boot, all guitars, lead then pov. ~130 s wall per character.
- summary.cjs files... [--ctx lead|pov] : acceptance table; show.cjs file [filter] : per-pose detail.
- Results so far: m_alex.json (+ .meta.json)

## Early results (alex, 7 guitars x 20 chords; details below once all characters are in)
- THIRD PERSON alex: pads on the right string and fret (393/395 within 2.5 mm), gaps <=0, wrist flex 60-62 deg in 101/140 poses
  (pinned at the solver's own 60 deg limit), finger/finger interpenetration >1 mm in 54/140 poses (up to 8 mm: A, B7, E, Em, Am).
- FIRST PERSON alex (never measured by the author: no pov in measure.cjs): F on the strat is broken (arm at 0.998 of its length,
  hand 23 mm from the solved place, finger vertices 11.7 mm inside the neck, thumb 11.6 mm off the neck); 16/140 poses have the arm
  beyond 0.97; idle fingers through the strings (C little -1.3 mm, E5 ring/little -3.3/-4.0 mm); 14/20 bass chords fall back.
- Guitar switch / stage entry: 20 consecutive frames each carry one solve: update 13-21 ms mean, 20-38 ms max on this VM (1.1 ms without).

## CONFIRMED F1 (blocker): first person, alex + strat, F chord is broken
- Numbers (m_alex.json, ctx pov): arm at 0.998 of its length, hand bone 23.0 mm from the solved placement, barre gap -5.4..-6.4 mm
  (string that deep in the finger = finger in the board), middle pad 13.8 mm off its string with a 17.4 mm gap, index vertex 11.7 mm
  inside the neck (sample 14.6 mm), thumb 11.6 mm off the neck, barre sticks 29.4 mm past the low E.
- Picture looked at: v1/alex_strat_F_povz.jpg (zoom from the player's eye): fingers sunk in the fretboard, index pokes out past
  the bass edge, thumb hangs under the neck.
- Cause: PovViewmodel no longer limits the hand to what the arm reaches (old MAX_FRET_HAND_REACH); FrettingHand solves at up to
  ARM_REACH_SHARE 0.9 as a soft requirement only, and solveTwoBoneArmIK stops at 0.99: beyond that the hand is simply left short
  with the fingers posed for a place it is not in.
- Same failure: alex pov bass F/F5 (26.3 mm), ibanez F (14.4 mm). Other characters: see table below.

## Interrupted Dec 25 07:10 UTC — written by the orchestrator
- The owner paused the whole job until the evening; this review was stopped about 50 minutes in. Nothing was
  committed (reviewers do not commit). A successor continues from the notes above: do not redo what is recorded
  as checked. The machine was stopped: no dev servers are running, start yours again; scripts left in this
  directory are yours to reuse.

# SUCCESSOR (started Dec 25 ~13:25 UTC) — continues the review on the live trunk
Worktree: /home/user/shredder/.claude/worktrees/wf_ee6bf1b7-46c-1 (reset to wf/fret = f559519 = trunk), dev server port 5182
(vite.mjs rewritten for this worktree, pid in dev.pid). No product edits, no commits.
Scope now: f29fe67..582c325 + release fixes 4eec138, 561ca79, e54a6cb. The "known and still open" list of my prompt is not re-reported.
Plan: (1) read fret-2 notes + code; (2) spot-check the fixes (pov F reach, solve scheduling) independently;
(3) what the predecessor had not reached: fingering theory outside the curated table, plumbing (rhythm mode, plucks, jump,
bassist, switches mid-change), chord-change timing/popping, memo + invalidation, queue bounds, unreachable targets, dead code,
per-frame allocations, code quality of FrettingHand.ts, pictures vs chord diagrams.

## Successor progress log
- [13:25] set up; reading code.
- [13:50] code read in full (fingering.ts, FretboardGeometry.ts, FrettingHand.ts, HumanIK additions, plumbing in GameController/StageScene/
  GuitaristCharacter/PovViewmodel/GuitarHoldPose). Orchestrator's trunk re-run summarised (rc1/m_alex.json, m_maya.json): POV hand at its
  placement 280/280, arm <0.97 280/280, POV fell back 2 (bass F) -> the F1 blocker fix holds in that data (own spot-check still to do).
- Tools of mine: s2/t_theory.cjs (node, esbuild bundle of the theory), s2/rv3_page.js (X.*: fake clock, solve/hit instrumentation, stepping),
  s2/runB.cjs (derived fingerings through the solver + pictures -> s2/B/).

## S-CONFIRMED T1 (minor; not reachable with today's banks/songs): general-rule barre lies on open strings
- fingering.ts deriveFingering: `openUnderBarre` only looks between the barre's two end strings (`for s = trebleMost..bassMost`), but the
  barring index comes over the treble edge and (FrettingHand: straight finger, knuckle outside the treble edge) lies on every string from
  string 1 to its tip. Asus2 [0,0,2,2,0,-1] -> `1:D/2..G` (open B and e under the finger), Em7 [0,3,0,2,2,0] -> `1:A/2..D 2:B/3` (open G, e),
  Asus4 [0,3,2,2,0,-1] -> `1:D/2..G 2:B/3`. 14,397 of the 117,649 shapes with frets -1..5 (s2/t_theory.cjs).
- In the solver (s2/runB.cjs, alex/strat, third person): Asus2 shown=own unmet 2.7, open B string -0.3 mm into the index's middle phalanx;
  Em7: open G -2.4 mm, open e -2.6 mm into the index; Asus4: open e -1.7 mm. evaluate() has no open-string requirement for a barre
  (kind 2 `continue`s before clearanceOverStrings), so unmet stays tiny and nothing falls back. Picture looked at: s2/B/sheet_lead.jpg
  (Asus2 and Em7 read as full barres at fret 2).
- Fix: test open strings from string 1 up to the barre's bass-most string (`for s = 0..bassMost`); such shapes then take fingertips.

## S-CONFIRMED T2 (minor): one-finger-per-fret applied rigidly drops notes / barres over open strings for playable stretches
- assignFingers: `finger = max(nextFinger, fret - lowestFret + 1)` returns null as soon as a note is 4 frets above the lowest or two notes
  share the 4th fret: [4,1,4,-1,-1,-1] -> `1:B/1 4:G/4..e` (little-finger barre at 4 over the B string that sounds at fret 1),
  [5,1,0,1,-1,-1] -> `1:D/1..B 4:e/5` (index barre over the OPEN G) although three fingers play it, [5,4,1,-1,-1,-1] -> e/5 left unfretted.
  Counts over frets -1..5: 26,226 shapes with a finger stopping a string above its note, 20,460 with a fretted string left out,
  12,316 with a finger on an open string (s2/t_theory.cjs output). Curated table: 20/20 equal to the brief; memo identity holds;
  bass notes: all 12 pitch classes land on E or A string frets 1..7 with the right pitch.

## S-VERIFIED (theory + solver on unusual shapes, alex, strat lead/pov, classical lead, bass lead; s2/B/B_alex.json)
- No crash, no joint outside its limits in 104 poses (26 shapes x 4 contexts); all-open and all-muted -> OPEN -> idle hand (1 ms frame).
- G7, C7, D7, Cadd9, F#m (E-shape barre), Bm (A-shape barre + 3 fingers), small F, Dm7, single notes: every pad on its string/fret,
  gaps <= 0.5 mm. Pictures: s2/B/sheet_lead.jpg, s2/B/sheet_pov.jpg.
- Degradation: wide 1-5 / wide 1-7 / barre 17 (lead) give up to the idle hand (unmet 6,900-56,000 > 2500) - sensible. Between 300 and 2500
  without `simpler` the hand keeps a pose that floats: Bb (A-shape) index barre 3.3 mm above its strings (unmet 1072), B ring barre 1.2 mm,
  E-shape barre at fret 12 little finger 1.9 mm off + fingers 8.4 mm into each other (unmet 1144).
- Frets past the end of the fretboard are not rejected and the body is not an obstacle: [24,-1,..] on the strat: unmet 0, finger skin
  25.2 mm and palm 26.6 mm inside the body mesh; first-person barre at fret 17: palm 24.6 mm, thumb 8.3 mm inside; E-shape at 12 in
  first person: palm 17.3 mm inside. (Banks stop at fret 12 on three strings: not reachable today.)
- A fallback met on demand costs two searches in one frame: bass Bb 4553.9/0 -> 50.8 ms frame, bass A@5 692.5/356.8 -> 24 ms.

## S-CONFIRMED M1 (major in first person): fingers flick straight out 30-48 mm in a chord change (brief: "lift a few millimetres"; "no popping")
- Tools: s2/rv4_page.js (X.frameState/X.change: per-frame skinned samples, fake clock, dt 1/60), s2/runC.cjs, s2/sumC.cjs; data s2/C_test.json,
  s2/C_alex2.json (alex/strat: third person 200 changes = open x open, power x power, 20 cross; first person 90 = open x open).
- Third person: 34 of 787 moving fingers rise >30 mm above the strings beyond both end poses (A>F ring: pressed -1.2 mm -> 44.1 mm -> pressed,
  22 mm of fingertip travel in the FIRST frame; largest joint step 41 deg in one frame). First person: 16 of 348 (E>Am index 45.1 mm for a
  move from G/1 to B/1; E>B7 index 38.1 mm for a fingertip that ends 8.7 mm from where it started; Am>G, G>Am, Em>Am, B7>E, D>Am).
  FINGER_DETOURS[5] ([-25,-25] deg, "straightens out") was chosen for 36 of 800 finger moves in third person and 42 of 360 in first person.
- Cause (s2/runD1.cjs replays detourFor with the hand's own methods, alex/strat pov E>Am index): detours 0-4 leave "room" -0.98, -0.18,
  -1.22, -2.37, -3.78 mm, all at the 85% checkpoint, where the test asks for skin 1 mm ABOVE the string plane (CHANGE_CLEARANCE) although the
  finger lands 2.0 mm below that plane at 100% (the end poses themselves score -1.68 and -2.01); E>B7 detour 1 misses by 0.04 mm. The first
  detour with room >= 0 is then number 5 (18..43 mm), because "first that passes, else the one that comes closest" never prefers a gentle
  detour that misses by a hair over a wild one that passes. Lead A>F ring, A>G middle: same, at the 15% checkpoint (-0.32, -1.06).
- Pictures looked at: s2/D1/strip_pov_E_Am.jpg, s2/D1/strip_pov_E_B7.jpg (index points straight out over the nut in frames 2-4 of 7),
  s2/D1/strip_lead_A_F.jpg (ring/middle/little open up high over the board in frames 3-5).
- Fix: judge the 15%/85% checkpoints against the end pose's own clearance (or drop CHANGE_CLEARANCE there), and choose the gentlest detour
  within a tolerance (e.g. room >= -1 mm) before any of the straightening ones; keep those for digits that start or end beside the neck.

## S-VERIFIED chord changes (alex/strat, 290 changes)
- Duration at 60 fps 0.100-0.150 s (changeSeconds 0.091-0.140); same in seconds at 30/144/240 Hz (E>F 0.100/0.100/0.097/0.100,
  F5>G5 High 0.167/0.150/0.146/0.142) -> frame-rate independent, 90-140 ms as the brief asks.
- No jump after the last frame (0 deg), hand bone on the solver's wrist during the change (0 mm), no moving finger's skin >1 mm below a
  string top inside the string's width mid-change (0/1135 moving fingers), skin vertices inside the real guitar mesh mid-change beyond
  the end poses: third person 5/200 changes >1 mm, none >3 mm (worst A>B7 3.0); first person 0/90. Hand drop 0 in all 290.
- Median lift of a moving finger 10.0 mm (p10 6.1, p90 21.6).
- The frame that starts a change (placement cached) costs 1.3-1.8 ms median, 2.8 max in third person and 8.6 max in first person, on this VM.

## S-VERIFIED rapid / interrupted changes, hand on the neck while moving (placements worked out standing still)
- s2/runE.cjs (alex/strat; s2/E_alex_strat.json): 40 random chords hit every 1, 2, 3, 5 frames, third and first person: no NaN, the hand bone
  stays on the solver's wrist (0.00 mm), ends exactly on the last chord (0 deg, 0 mm) within 1-6 frames; skin through a string at most
  2.1 mm, mesh penetration <= 2.0 mm. A change interrupted after 2-4 frames by another: fingertip path continuous (steps 13,20,20 | 11,28,40,..).
- s2/runF.cjs (alex + devon x 7 guitars x F,E,F5,C,G5 High; s2/F_a.json): standing reach 0.77-0.90 of the arm; walking adds up to 0.089
  (alex/strat/F 0.989, alex/ibanez/F 0.988, devon/bass/E 0.986), running up to 0.973, rock jump 0.90; hand off its place 0.00 mm in all 70.
  The budget ARM_FOLLOW_SHARE - ARM_REACH_SHARE = 0.09 is used up to 0.089 by walking: no margin.

## S-CONFIRMED B1 (blocker class, third person): a fingering worked out while the player walks or jumps is kept for the guitar
The cache is "once per (rig, guitar, fingering)", but the search uses the shoulder and the guitar as they are in the frame it runs in
(FrettingHand.solve: arm.upper.getWorldPosition -> this.shoulder; keepInReach = 0.90 of the arm from THAT shoulder). Walking takes the
shoulder 0.04-0.09 arm lengths further from the nut than standing (alex/strat F: standing 0.905, walking 0.947..0.989); the rock pose
(ROCK_POSE_TILT 0.18 rad for 0.8 s) brings the neck nearer. Searches run in such frames: on demand, and from the prepare queue, which only
waits for 300 ms after a hit and for the own hand to be settled (prepareNext) - not for the body to stand still.
Two outcomes, both kept until the guitar or character is changed again:
 (a) worked out while walking: the chord is out of the 0.90 reach -> unmet > UNMET_GIVE_UP -> placements.set(fingering, idle placement):
     the chord shows the IDLE hand from then on, also standing still.
 (b) worked out during the rock pose: the hand is placed for the nearer neck (standing reach up to 0.95); walking then needs > 0.99 of the
     arm and the hand stops short with the fingers posed for a place it is not in.
- REAL GAME LOOP, REAL KEYS (s2/runH.cjs, alex + strat, front camera): everything worked out standing: F own, reach 0.88. Hold D, PageDown,
  PageUp (guitar away and back), keep walking until the queue is empty, stop, press L (F): shown = IDLE(gave up), reach 0.762; E, Am, C, G
  fingered. Then PageDown/PageUp and Enter (rock jump) repeatedly until the queue is empty: E standing reach 0.876, walking: hand 16.8 mm off
  its place (reach 0.998); Am 15.0 mm, A 12.0 mm, F 17.0 mm. Pictures looked at: s2/H/sheet_H.jpg (F before = barre at the nut; F after
  the walk = four fingers hovering over frets 3-6; E walking after the jumps = hand hanging below the neck).
- Stepped at 60 fps with a fake clock (s2/runG2.cjs; "guitar changed with nothing held, player keeps moving while the 20 announced
  fingerings are worked out, then all 20 chords are played standing / walking / running"):
  walking (14 character/guitar pairs): alex/strat F -> idle (unmet 5454), maya/strat F5 -> idle (3712), maya/classical G5 (High) -> idle
  (2659); alex/bass and devon/bass F, F5, F#5 -> root (standing still only F falls back for alex); no hand off its place.
  rock jumps every 70 frames through the game's own triggerRockJump (8 pairs): alex/strat 8/20 chords with the hand off its place while
  walking (E 17.9, Am 17.7, F5 15.3, A 10.1, B5 8.2, F 6.0 mm; running E 6.6), alex/ibanez 6/20 (E 18.1, Am 18.2), alex/bass 3/20
  (E 21.6 walking, 13.2 running), maya/strat 1/20 (Am 5.3), maya/bass 3/20 (E 15.8); alex/acoustic, maya/ibanez, maya/acoustic 0.
  One chord worked out on demand 4 frames into a jump (s2/runG.cjs, alex/strat E): standing reach 0.962, walking 28.3 mm off, running 16.7.
  Data: s2/G_alex_strat.json, s2/G2_walk_a.json, s2/G2_walk_b.json, s2/G2_jump.json.
- First person is not affected (body and guitar are fixed to each other there).
- Fix: work fingerings out against a reference stance instead of the frame's (the shoulder and pole in guitar space measured once per
  guitar with the body at rest: no walk blend, no jump, rockTilt 0, strum kick 0; pass that to solve), or at least: run prepareNext and
  on-demand searches only against such a stance and drop placements whose standing reach is above ARM_REACH_SHARE.

## S-VERIFIED scheduling at a simulated 60 fps (s2/runS.cjs, fake clock; s2/S_alex.json)
- Guitar just changed, a new chord every 0.5 s: 41 searches, 1 on demand (the first hit: 32.6 ms frame), 40 from the queue, none on a hit
  frame, >= 133 ms apart, none within 300 ms after a hit, never two in a frame; frames without a search 0.8 ms median, with one 13-21 ms.
- Nobody plays: lead 20 first, then first person 21: 328 frames = 5.5 s until both are ready (order "l" x20, "p" x21; the hand that is
  updated first always takes the shared 120 ms slot).
- Strumming a known chord every 0.25 s for 10 s right after a guitar change: 0 searches, queue still 20 + 21 -> the next new chord is
  worked out on its hit frame (known item; the queue does not move at all while hits are < 300 ms apart).
- Bass line with nothing prepared: 12 on-demand searches by the bassist, one per new pitch class, on the frame the note sounds
  (11-13 ms); nothing keeps those off a frame in which the player hits. Normally his 13 are done long before (queue 0 at the first check).
- Guitar changed every 100 ms 14 times with F held: one on-demand search per change frame (two on the bass, F then its root: 23.5 ms),
  queue never above 39, cache never above 20 -> bounded; everything worked out for the guitar left is dropped (adopt()).
- First person: guitar change -> 1 on demand + 20 queued for the first-person hand; the lead's 21 wait as long as first person lasts
  (GuitaristCharacter.update returns before poseArms while hidden; only PovViewmodel has prepareWhileHidden). Back to third person with a
  chord held: a search on the camera-switch frame (12.5 ms), 20 more over the next 2.7 s.

## S-CONFIRMED M2 (major, visible in both views): the idle middle finger stands 30-50 mm above the strings on D5 / E5 (High) / G5 (High)
- Brief: "Unused fingers: a relaxed curve 6-12 mm above the strings". Orchestrator's trunk data (rc1/m_alex.json): alex third person 11/140
  poses (D5 on 4 guitars, E5 High on 4, G5 High on 3), middle finger 31-42 mm above the strings, knuckle -10 deg (bent back), middle
  joint 68-79 deg; first person 6/140, up to 46.3 mm (sunburst D5). fret-2's final data: chloe third person 3 (ibanez D5 47.2, E5 High
  36.0, G5 High 31.3), first person 1 (ibanez E5 High 51.4); devon 1 (20.3); maya 0.
- Pictures looked at (mine): s2/V2/sheet_idle_side.jpg - from below the treble edge (the audience's side) E5 (High) and G5 (High) show one
  finger standing straight up over the neck; over the shoulder it sticks out above the three fretting fingers. s2/V2/sheet_povz_power.jpg:
  in first person the raised finger is foreshortened but visible on D5 and E5 (High).
- Cause (reading hoverFinger): when hovering at 9 or 12 mm costs more than IDLE_HELD_COST 3 (a neighbour overlap of 0.3 mm already does,
  IDLE_OVERLAP_WEIGHT 10 per mm), the finger takes the first "held" knuckle, IDLE_KNUCKLES[0] = -10 deg, which is the one that points up.
- Fix: order/price the held flexions so that curling (35, 60, 85 deg) beats bending back, and cap an idle finger's height.

## S-VERIFIED pictures, alex + strat, all 20 chords (mine)
- s2/V1/sheet_sq_open.jpg, s2/V1/sheet_sq_power.jpg (square onto the board), s2/V2/sheet_povz_open.jpg, s2/V2/sheet_povz_power.jpg (first
  person zoom), s2/V1/sheet_pov_open.jpg (the game's own first-person frame): every chord reads as its diagram (E, Em, Am, D, Dm, G, C, F
  with its barre, B7; power chords index + ring + little); A is crammed (known overlap). The first-person hand comes round the treble edge
  with the thumb behind the neck and reads as a fretting hand.

## S-VERIFIED bassist (s2/runV3.cjs; pictures s2/V3/sheet_bassist.jpg looked at)
- All 12 pitch classes through StageScene.triggerBassNote: index pad on the right string and fret (across <= 0.3 mm, string 0.2-0.5 mm into
  the pad), idle fingers 3.2-9.8 mm above the strings (one below 4: Ab ring 3.2), thumb gap <= 0.4 mm, skin in the mesh <= 0.7 mm, wrist
  23-39 deg, reach <= 0.843, hand on its place through 2 s of his animation (0.00 mm).

## S-CONFIRMED m3 (minor): fretting fingers clawed - knuckle bent back at its -15 deg stop while the middle joint is at 88-108 deg
- From the trunk/fin data: 3-10 of 140 poses per character and view (G ring finger on maya 4 guitars, alex, chloe, devon; A middle; C index).
  chloe/classical/G ring: knuckle -15, middle 108, end 68. Inside the brief's ranges, but the combination is not a pose a finger takes.
- Pictures looked at: s2/V3/chloe_classical_G_sq.jpg (ring finger folded into a spike beside the treble edge), s2/V3/chloe_classical_G_povz.jpg.
- Other spot pictures looked at and found readable as their chords: s2/V3/sheet_sq.jpg, s2/V3/sheet_povz.jpg (devon 12-string F/A/C, devon bass
  E/G5 High, chloe classical F/B7, maya acoustic F/A/C, maya bass C/E).

## S-VERIFIED plumbing (real loop, real keys: s2/runP.cjs 17 checks; rhythm with the stage loop paused: s2/runP2.cjs)
- Free play chord, single-string pluck (also as the very first action: hand takes Em, the default active chord), Space, bank toggle, Enter
  (rock jump: lead jumps with the active chord, first person strums too): lead and first-person hand both hold
  fingeringOn(spec, shape) by identity. PageUp from the strat to the bass re-fingers the held C (2:D/2 3:A/3) and back (1:B/1 2:D/2 3:A/3).
- Free play groove: the bassist frets the last chord's root (G -> E/3, C -> A/3).
- Rhythm mode, three songs x 16 notes: 48/48 judged hits put the note's own shape (Em C G D / Am G F E / E5 G5 A5) in both hands (identity
  with fingeringFor(note.frets)); a press that hits nothing is counted as a miss and leaves the hand alone; the bassist changes to each
  bass note 10-20 ms after its time (4.66 vs 4.64 s, 6.88 vs 6.87 s, ...). Rhythm mode with no song: lane keys play bank chords 1-4.
- Guitar change and character change 3 frames into a chord change (A -> F at 44-49%), third and first person: no error, no non-finite bone
  rotation, the hand snaps to F on the new guitar / new rig (changeProgress 1, 0.000 mm), a new hand gets its 21 announced.

## S-VERIFIED release fix F1 holds (own run, s2/runQ.cjs, s2/Q.json): first person, alex/devon/chloe x strat/ibanez/classical/bass x F,F5,E,A,G5 High
- 60 poses: arm at most 0.900 of its length, hand bone on the solver's wrist 0.00 mm (also while running and looking from level to fully
  down: 0.00 mm), every pad on its string and fret (across <= 1.2 mm), F barre gaps -0.4..+1.0 mm (chloe/ibanez 1.0), skin vertices in the
  mesh <= 2.0 mm (bass G5 High, known), thumb gap -1.0..+0.5 mm; bass F shows its root for all three (known).
## S-VERIFIED steady-state cost (s2/runCost.cjs, same script on both servers, alex/strat, Am held, 900 frames each)
- StageScene.update median: baseline 0.8 ms third person / 0.6 first person; trunk 0.7 / 0.5. Arm posing mean: baseline 0.107 / 0.143 ms;
  trunk 0.077 / 0.097 ms. No regression.

## S-ADDENDA (after 14:40)
- B1 more pairs (s2/G2_walk_c.json, s2/G2_run.json, s2/G2_still.json): walking: alex/ibanez A -> idle (unmet 38925) and F -> idle (2950);
  alex/sunburst, 12string, classical 0. Running during the work: alex/strat Em 13.0 / Am 19.6 mm off while walking (running 2.4 / 8.3),
  alex/ibanez Em 9.7 / Am 18.3, alex/bass 5 chords (Am 16.0 walking, 7.8 running), chloe/strat 1 (1.4), chloe/bass 6 (<= 3.1).
  Control, worked out standing still: alex/strat and alex/ibanez 20/20 fingered, 0 off, walking reach max 0.988; alex/bass F and G5 -> root
  (the known bass fallbacks are not limited to F for alex: F5 fell back in s2/F_a.json, G5 here).
  Totals: walking 18 pairs -> 4 pairs with 1-2 chords shown idle; jumping 8 pairs -> 5 with the hand off its place; running 6 pairs -> 5.
- CORRECTION to the runF note above: in s2/runF.cjs only F and E (the first two chords per guitar) are certainly worked out standing; the
  queue worked the others out while the test walked/ran (maya/sunburst G5 High came out idle that way). Valid from runF: F and E for
  4 characters x 7 guitars. chloe (s2/F_b.json): walking max 0.982, 0 off. maya: walking adds 0.085-0.130 of the arm (more than the 0.09
  budget): maya/bass/E standing 0.879 -> walking 0.996, hand 2.37 mm off its place although worked out standing; in the trunk matrix
  (rc1/m_maya.json) that is the only one of 140 maya poses above 0.86 standing.
- s2/runZ.cjs: createHandModel 1.9-3.5 ms per rig (258-694 skin vertices), setCharacter 20-35 ms in all. A hand that was hidden starts a
  chord change on its first visible frame from the chord it last showed (changeProgress 0.12 in both directions); the first-person pick
  hand also replays the last strum (0.94; the baseline did that too).
- s2/runA.cjs heap sampling, third person, 3000 frames each: chord held 1.0 byte/frame under StageScene.update, chord + bass-note change
  every 20 frames 2.4, change every 6 frames 0.4; attributed to the fretting-hand files 0 / 360 / 0 bytes in total -> no per-frame
  allocation (the release stage had measured first person only).
- s2/runT.cjs + s2/T/sheet_thumb.jpg: thumb pad on the back of the neck near the index/middle fingers for alex strat E, C, F, G (third
  person) and F, C (first person), devon acoustic F, A (gaps 0.1-0.3 mm); maya/ibanez/Dm: thumb against the treble side (across -1.39,
  0.5 mm inside), also so in the trunk matrix for both views.
- Trunk matrix (rc1/m_maya.json): maya's F barre crosses the B and high E strings at 0.00-0.08 of the fret space from the wire (on the
  wire) on sunburst, acoustic, classical (third person) and strat, acoustic, classical (first person): 6 of 12 fingered F poses;
  alex 0.16-0.23. Picture looked at: s2/V3/maya_acoustic_F_sq.jpg (the index slants over the first wire on the treble strings).
- tsc --noEmit clean (noUnusedLocals on); no console.log / TODO / any in the changed files; old shape-index names (CHORD_SHAPES,
  fretHandX, chordShapeIndex, fretRatio, activeChordIdx) gone. Never read: HandSkin.triangles, HandModel.palmHalfThickness, .palmOffset.

## FINAL (successor, Dec 25 ~15:00 UTC) - review complete, structured findings returned to the orchestrator
Dev server on 5182 stopped (only mine). No product edits, no commits; worktree clean.
Findings in order: B1 blocker (fingerings worked out while walking/running/jumping are kept: idle hand for F, hand 6-28 mm off the neck),
M1 major (fingers flick 30-48 mm in a change: detour choice), M2 major (idle middle finger stands up on D5/E5 High/G5 High),
minor: reach budget vs maya's walk (bass E 2.4 mm off), maya's F barre on the first wire, clawed fingers (G ring), general-rule barre over
open strings (T1), rigid one-finger-per-fret (T2), degrade holes outside the banks, scheduling/memo details, code quality of FrettingHand.ts;
nits: never-read interface fields, stale change when a hidden hand is shown, :1333 sign, bass fallbacks wider than listed.
Everything measured is in the sections above; scripts s2/*.cjs + s2/rv3_page.js + s2/rv4_page.js, data s2/*.json, pictures s2/{B,D1,H,T,V1,V2,V3}/.
