# fret-6 NOTES (track fret, stage 6: brief S/tools/brief_fret3.md; branch wf/fret; port 5184)
Worktree: /home/user/shredder/.claude/worktrees/wf_c7b1c7dc-751-1 (a successor gets a new one: `git reset --hard wf/fret`, rewrite
vite.mjs root, restart the dev server; dev.pid may be stale). Started Dec 26 05:37 UTC from wf/fret = trunk = 9e1096f.

## Status per item (update on every commit)
(nothing done yet)
- A1+A2 DONE, published ac73076: GuitaristCharacter.watchingView(aspect, lens) replaces watchingGaze. WatchedHold caches joint/nut/picking
  knuckle/picking thumb (root space, at rest) so the view per window shape is pure arithmetic (one cached view per hold, reused object).
  Rule: usual lens 76 and usual gaze if nut and picking knuckle are within 0.95 of half the picture; else turn to balance them, then open
  the lens (also for the thumb below); pitch = max(usual, lowestEdge + fov/2) with lowestEdge = -65 - 38 = -103 deg; StageScene clamps the
  look to [lowestEdge + fov/2, 63 - fov/2] (withinPovPitch). Lens follows instantly on guitar/character/resize (followWatchedGuitar).
  Offline model: fr_dump.cjs -> fr1.jsonl, fr_lib.py, fr_rule3.py (28 pairs x 6 sizes: before 28/28 pairs lose a hand at 360/480/768 wide and
  3/28 (bass) at 960x600; after 0/28 at all six sizes, worst margin +0.024). Real page a1_now.log (alex/strat F: fov 134.3/124.3/112.9/76/76/76,
  hand margin >= 0.075 at all six sizes; bass 960x600: fov 84.5 alex, 84.9 devon, 76 chloe, 81.1 maya, margins 0.05..0.10).
  Pictures looked at: a1/now_sizes.jpg (the three wide cells are stretched by the sheet tool), a1/now_bass.jpg.
  Turning the head further (up to 90 deg) does NOT bring both hands into a portrait window (fr_search.py): they are 95 deg apart.
  Clip scans with reachable pitches: clip_360b.log (chloe, maya x strat, bass at 360x740: 0 cuts, nearest 4.5 cm), clip_768.log, clip_bass960.log: 0 cuts.
  TRAP: fret-5 clipscan.cjs sets s.lookPitch directly (-65..25); with a wide lens that is outside what the player can reach. Use fret-6/clipscan.cjs.
  Tools that read g.watchingGaze (fret-5 pov_shots.cjs, perf6.cjs) need g.watchingView(aspect, {fov:76, lowestEdge:-103*PI/180}).
- A3 DONE, published 8567ede: #rhythmPanel gets class rhythm-panel-aside in first person (GameHud) = absolute, top right under the HUD row
  (style.css). a3_now.log: no hand bone within 14 px of bar, canvas or lane buttons in 8 situations (960x600, 480x800, 1400x560).
  Looked at a3/now_rhythm.jpg. The lane buttons' lower left corner just meets the bass neck beyond the hand (frets 9+).
- logic1.log 83/83 on 8567ede. tsc + build clean.
- A4 NOT DONE, with evidence (a4_lift.jsonl, fret-5 explore.cjs, lift 0.09 -> 0.06 -> 0.03 at the tilt limit): every 3 cm the watched guitar
  is held lower gives +3.5 deg of sight but +6..7 deg of wrist flexion (chloe strat 91 -> 98 -> 105, devon bass 85 -> 92 -> 98) and more poses
  over 80 deg; chloe/bass picking reach 0.942 -> 0.967 -> 0.986. Tilt is already at its limit for the five pairs. Item 9 asks for LESS wrist: left as is.

## B (fretting hand) — published 638a0a6 (07:13 UTC)
TOOLS: mfull.sh TAG (full 4x7x20 third + first person via harness, ~1.5 min) -> m_tp_TAG.json / m_fp_TAG.json; msum.py files... (dashboard);
mdiff.py base new (poses with something worse); mchord.py (overlap per chord); idle2.py; dbg_ov.cjs (finger joint geometry), dbg_idle.cjs
(idle candidates), dbg_det*.cjs (determinism); chords_views.cjs (A B7 E Em Am square on + from the eyes, real page) -> b5/*_square.jpg, *_eye.jpg;
gc/s2/runC.cjs + sumC.cjs (gate-2 chord-change tool, runs on current code). Baseline = fret-5 m_tpF.json / m_fpF.json (trunk 9e1096f).
Snapshots of FrettingHand.ts per experiment: FrettingHand.e*.ts.
FINDINGS
- !! The grip search is CHAOTIC: 1e-8 relative noise in stance.upperArmLength / handUnit (world-matrix measurement, depends on the pose of
  the frame and where the body stands) moved a wrist by 5-20 mm (devon/acoustic/A5 overlap 4.7 vs 0). solve() itself is deterministic
  (dbg_det.cjs). FIX: GuitarHoldPose.frettingStance measures with the root at the origin and the rig in clip moments -> bit-identical stances
  (dbg_det5.cjs: 129 fields, 0 differ). Consequence: every code change reshuffles individual poses; judge by totals (msum.py), not pose by pose.
- A (x02220, three adjacent strings in one fret) cannot reach 1.5 mm with rigid fingers: alex tips 16.6 mm wide, strings 7.3 mm apart,
  fret space 34 mm of which 0.2-0.8 is usable -> tips at most 12.6 mm apart on the diagonal. Wider yaw seeds change nothing (e2), a wider
  one-sided range 0.2-0.88 helps alex and hurts maya (e3). A mini-barre would mute the open high E. Left as is: A 21/24 poses > 1.5 mm.
- e1/e4: stagger of two fingers in one fret by the MIDDLE phalanges' widths (not for a pair with the little finger: F and power chords got
  worse with it). e7 (squeezed 0.9) worse. e5: idle rework (hover only if the tip gets there over the board; bent-back cost; spreads to +-30;
  e6: root-on-string that cannot be avoided is not held against a pose; e8: no squeeze allowance for idle fingers; e10/e11: root of an idle
  finger off sounding strings as a requirement (rod, and real skin in the whole-skin phase); e13: held poses must have a way out (else chord
  changes went through the neck: 13 fingers below a string top, 13 mm in the mesh). REJECTED: e12 (prefer hand places from which idle fingers
  reach their waiting place: more fingers beside the neck), e14 (wider detours for dragging fingers: new 3.8 mm case), e15 (5 finalists: +50 % time).
RESULTS e13 = 638a0a6 (third person | first person; trunk -> now):
  overlap >1.5 mm six-strings 64 -> 55 | 68 -> 55; >3 mm 30 -> 22 | 30 -> 22; max 6.9 -> 7.1 | 6.6 -> 7.1; bass >1 mm 11 -> 4 (max 8.9 -> 2.0)
  fell back 12 -> 10 | 11 -> 10; skin >1 mm in guitar 7 -> 7 (max 6.5 -> 2.0) | 9 -> 8; open strings touched 0 -> 0; muted touched 36 -> 34 | 41 -> 36
  idle hover/bent back/beside 489/97/66 -> 550/39/59; poses with a bad idle finger 151 -> 97 | 146 -> 96
  WORSE: pad >2.5 mm off target 0 -> 1 (devon/sunburst/C ring 3.0 mm), thumb gap >1.5 mm 1 -> 2 (chloe/classical/A5 6.0, alex/strat/G5 High 1.7).
  alex/strat/F barre gap 1.02 mm: unchanged (same grip as trunk).
  Chord changes alex/strat 200 (C_e13.json): skin >1 mm below a string top 2 fingers (Em>A little 3.1, A>C little 2.0); rise max 21.2 mm, >30 mm: 0;
  skin in mesh mid-change 3 changes. (TRUNK by the same tool: not measured yet -> serve the trunk and run gc/s2/runC.cjs.)
  Pictures looked at: b5/before_square.jpg, b5/before_eye.jpg (alex, maya on trunk), b5/e13_square.jpg, b5/e13_eye.jpg (4 chars).
  logic2.log 83/83.
- B9 PARTLY, published (suitElbow): borrowed grips get their elbow swung for the borrowing stance. fp deviation >30 deg 21 -> 0 (p90 25 -> 13, max 45 -> 30);
  flexion unchanged (median 73 -> 72, >65: 443 -> 442, max 91 -> 93). dbg_wrist.cjs: over the elbow's WHOLE circle the least flexion of the fp grips is
  56..92 deg (alex/strat A 76, chloe/strat C 87): not reducible by the elbow. Would need own-searched fp grips (fret-5 chose borrowed: own grips sank
  into the neck) or a less tipped guitar (sight). Third person: flex median 54, >=59 in 22/560, >65 in 0 (trunk 1): left.
- Trunk reference server: port 5284 from S/wf/fret-6/trunk (dev_trunk.pid). REMOVE at the end: kill, git worktree remove --force, prune.

## From the orchestrator, Dec 26 07:40 UTC: fifth release is live (trunk = main = bcb6266)

The loading work of the other track is in the trunk now (30 files; it touches StageScene.ts, main.ts, GameHud.ts, AssetLoader.ts,
CharacterCustomizer and adds StagePreparation, MaterialClasses, ViewCulling). `cat S/wf/TRUNK.txt` gives bcb6266. Merge the
trunk into the track branch at a quiet moment (`git merge trunk` in your worktree, type check, logic test: the loading work
changed when things exist, use the adapted logic test S/wf/gate-5b/t/ and prodcheck S/rc5/prodcheck.cjs) and publish, so
that the track can be released on top of it.
- C10 DONE, published (see git log: "Spread the search for a grip over frames"): solveSteps/findGrip/refine/hoverFinger are generators; searchFor(stance, fingering,
  restFret, patient) resumes or starts; token bucket (25 % of wall time, 4 ms cap, background keeps 2 ms for a later hand's demanded search);
  PREPARE_SPACING gone; prepare(groups) + prepareNext prefers the group (bank) of the last asked fingering; hoverFinger prunes candidates whose cheap
  cost cannot win (exact). A pending search is given up when a chord change starts, when suitElbow runs or when another grip is demanded.
  VERIFIED: m_tp_e19/m_fp_e19 identical to e16 (0 of 560 + 560 poses differ). slice_test.cjs (paced 60 Hz updates, no render; slice_now3.log vs slice_trunk.log):
  guitar change: search/frame max 5.4 ms, median 2.0 (trunk: 20 frames of 17-52 ms), lead ready 3.04 s (trunk 3.19 s); chord before its turn: 4 frames of
  3-4 ms, hand starts 4 frames later (trunk: one 20.9 ms frame, starts at once); first-person entry: max update 3.5 ms (trunk one 29.3 ms). logic3.log 83/83.
  TOOLS: harness tools must force searches to finish in their frame: fret-6/fh_lib.js patches hand.searchFor in M.make (and gives back fh.solve).
  Real-page tools that step frames faster than real time see chords appear late: wait on real time or patch searchFor likewise.
- C12 DONE, published 6198826: look pitch restored on leaving first person (pitchBeforeFirstPerson); GuitarWear.frettingElbow removed (one constant).
- C11 NOT DONE: gate-4b gap_cand.log: leg gap min 2.3 mm on 9e1096f, so every mm less travel puts the thigh into the guitar; the alternative (tilting the
  body about the strap line instead of pushing the whole guitar forward) changes attitude through the stride (stances, pick reach, strap) = not simple.
- B6 by gate-2's tool, SAME tool on trunk (C_trunk.json) and now (C_final.json), alex/strat 200 changes: skin >1 mm below a string top 14 fingers (max 2.3)
  -> 2 (Em>A little 3.1, A>C little 2.0); finger skin in the mesh 7 changes (max 4.9) -> 3 (max 4.0); rise max 19.6 -> 21.2 mm (4 fingers 20.1..21.2: WRONG WAY);
  travel >8 mm without rising 2 mm: 38 -> 52 (WRONG WAY); largest joint step 40.3 -> 29.8 deg. e14 (wide detours for draggers) made a new 3.8 mm case: rejected.
- UNCOMMITTED at 07:55: prepareNext closure removed (isPrepared) + prepareOn doc. chain5.sh running (final validation: runC, pick x6, thigh, perf6 x4, clip960,
  leak, perf3); progress in chain5.progress. Next: try CHANGE_CLEARANCE 1 -> 2 mm with runC; change_strip.cjs; acceptance sheets; final mfull; commit; stop servers.

## Interrupted Dec 26 08:08 UTC (the user paused the job to keep credits for other work)
- Published before the stop: ac73076, 8567ede, 638a0a6, bdec66d, 6198826 (items A1-A3, B5/B7 first version, elbow, look pitch). On top: c7bd063 = checkpoint of uncommitted work, unverified. NOTE: the trunk moved to bcb6266 (loading work) while you worked: merge it in first.
- Servers stopped, worktrees removed (also the trunk checkout).

## Successor, Dec 26 12:40 UTC onward (same worktree path; dev 5184, trunk bcb6266 served on 5284 from fret-6/trunk: REMOVE both at the end)
- Merged trunk bcb6266 into the track (cda407e): one conflict in StageScene's resize handler (trunk dropped invalidateThumbLayout; kept followWatchedGuitar). tsc, build clean; logic test (gate-5b's adapted copy = fret-6/logic5.cjs PORT) 83/83 (logic4.log).
- Harness tools (h.cjs, v/h.cjs) patched for the merged AssetLoader (loadFirstScreenBundle + getGuitar x7). mfull is bit-identical before/after the merge.
- B6, published 083efcd: CHANGE_CLEARANCE 2 mm for fingers crossing the board, 1 mm (CHANGE_CLEARANCE_ROUND_EDGE) for the round-the-edge detours.
  runC alex/strat 200 changes: trunk | 1 mm everywhere (C_final) | 2 mm everywhere (C_cl2) | two clearances (C_hy):
  skin >1 mm below a string top 14 (max 2.3) | 2 (3.1) | 3 (3.7) | 2 (3.1); dragging (>8 mm travel, <2 mm lift) 38 | 52 | 29 | 29; mesh 7 | 3 | 4 (6.0) | 3.
- B6/B7, published 9e17320: the remaining cases were all alex's little finger in A, which waited curled BESIDE the neck (dbg_idle.cjs: over the board
  it reaches 7.2 mm with the knuckle at its open stop, 1.8 mm short of the 9 mm hover, and knuckleForHeight never returned the stop itself).
  Fix: knuckleForHeight counts KNUCKLE_MIN among the nearest; a fingertip up to HOVER_HEIGHT - HOVER_HEIGHT_MIN (3 mm) short of the usual height hovers.
  C_h2.json (alex/strat): below a string top 0 fingers (trunk 14), finger skin in mesh 0 changes (trunk 7), dragging 27 (38), largest joint step 19.5 deg (40.3),
  first-frame tip step 13.4 mm (17.8), rise max 20.6 mm (trunk 19.6; one finger over 20: E5>F5 ring), no round-the-edge detours used at all.
  m_tp_h2/m_fp_h2 vs e19: 26 idle fingers changed; 5 came from beside the neck to over the board (alex strat/classical A, devon sunburst A, chloe strat Dm,
  maya ibanez C), ~14 went from knuckle -10 to -15 with more clearance, 3 went hover -> bent back (devon sunburst G5 High, maya sunburst Em, maya ibanez E5 High).
  msum: hover/back/beside 550/39/59 -> 547/44/57 (msum counts a curled finger beside the neck with knuckle <= -8 as "back"); bad idle poses 97 -> 100 (trunk 151); ov>3 22 -> 21; rest equal.
- chain9.sh = final validation on 9e17320 (pictures + numbers in fret-6/fin/): progress in chain9.progress.
- !! FOUND 13:40: runC had only ever been run on alex/strat (gates and predecessor). With lib5.cjs (below) on maya/acoustic and chloe/classical the track
  (9e17320) was WORSE than the trunk: maya/acoustic finger skin in the mesh mid-change 12 -> 56 changes (max 4.0 -> 10.4 mm), below a string top 65 -> 85,
  round-the-edge detours 22 -> 52; chloe/classical below 33 -> 53, max mesh 7.0 -> 10.5. Cause: since 638a0a6 an idle finger with no place over the board
  (hand low, little finger's tip 1..16 mm beyond the treble edge) is "held" hooked in under the neck (knuckle 35/60 deg), not floating beside the board as on the trunk.
  The clearance variants (1/1, 2/2, 2/1 mm) make no difference to this (C_*_v1/v2/v3.json).
  FIX published (see git log "Keep unused fingers where the next chord can take them from"): IDLE_KNUCKLES starts with 10 deg; HOVER_BEYOND_EDGE 0.5 tip radius still over
  the board; hover candidates beside the board allowed at 1 unit per tip radius out; held poses pay 1 unit per 10 mm the tip is below the strings.
  sumC2.cjs table (below>1 mm / mesh changes (max) / dragging / rise>20 / largest step / round-the-edge detours):
    alex/strat      trunk 14 / 7 (4.9) / 38 / 0 / 40.3 / 2      now 0 / 0 / 27 / 1 (20.6) / 19.5 / 0
    maya/acoustic   trunk 65 / 12 (4.0) / 114 / 8 / 29.4 / 22   now 57 / 15 (4.5) / 107 / 5 / 39.1 / 12     (mesh 12 -> 15 and step 29.4 -> 39.1: WRONG WAY)
    chloe/classical trunk 33 / 14 (7.0) / 82 / 3 / 27.9 / 8     now 38 / 0 / 37 / 0 / 36.5 / 4             (below 33 -> 38 and step 27.9 -> 36.5: WRONG WAY)
  Only 3 of 28 pairs measured for chord changes. m_tp_fin/m_fp_fin = final poses: idle hover/back/beside 561/59/28 (trunk 489/97/66), bad idle poses 86 (151); rest as e19.
- C10 addendum: SEARCH_TIME_MOST_SLOW_MS 12: a stretch may take 25 % of a long frame (dt from the hand's update, clamped 4..12 ms). Reason: fin/now_alex_A_square.jpg
  showed the first chord after entering not yet taken >1 s after the key at SwiftShader frame rates.
- TOOLS after the merge: tools/lib.cjs clicks guitars/characters with fixed waits; since the loading work a pick before its turn is applied LATE, so real-page tools
  measured the wrong guitar/character (fin/ results of clipscan, runC maya are INVALID; fin2/ and fin3/ are valid). Use fret-6/lib5.cjs (visits every guitar/character
  once and waits; LIB5_GUITARS/LIB5_CHARS restrict) = *5.cjs copies of the tools. The performance mark shredder:background-idle comes too early to wait on.
- chain13.sh = final checks on the published head (fin3/): mfull, slice 20 fps + 60 fps, logic, chords sheets, strip, perf6 x4, pick walk, leak.

## FINAL STATE Dec 26 14:30 UTC: wf/fret = 7a0a53c (trunk bcb6266 merged in). Servers stopped, trunk checkout removed.
Checks on 7a0a53c (fin3/, lib5 tools): logic 83/83; tsc, build clean; mfull = m_tp_fin/m_fp_fin; slice 60 fps: search <= 4.3 ms/frame, chord before its turn starts
after 6 frames, D 0; slice 20 fps: <= 12.1 ms per 50 ms frame, starts after 4 frames; pick walk 0/48 failing (stand/run/ibanez 0 failing on 9e17320 + budget change, fin/);
thigh worst 0 mm (fin/); clip 960x600 and 360x740: 0 cuts (fin2/, on 9e17320); leak: rounds 1-3 identical, glError 0; perf3 (fin/, cand vs trunk in one browser): frame
ratio fastest quarter 0.95..1.02, programs 52 = 52; perf6 GuitaristCharacter.update median 0.5-0.6 ms now, 0.3-0.6 trunk (bimodal with machine load).
Pictures looked at: fin3/now_square.jpg, fin3/now_eye.jpg (A B7 E Em Am x 4 characters), fin3/now_strip.jpg + fin/trunk_strip.jpg (A>F#5, A>Am, E>Am),
fin2/now_sizes.jpg (six window sizes), fin2/now_bass.jpg (bass x 4 characters), a3/now_rhythm.jpg (rhythm panel, from 8567ede, not re-shot after the merge).
OPEN (most visible first): chord changes only measured on 3 of 28 pairs, maya/acoustic still 57 fingers below a string top (trunk 65) and 15 mesh changes (trunk 12);
A and B7 fingers overlap (A 21/24 poses > 1.5 mm, max 7.1); first-person wrist flexion > 65 deg in 442 poses; skin tears at a bent knuckle visible from the eyes
(chloe A and B7, maya B7 in fin3/now_eye.jpg; not compared with the trunk); A4, C11 not done (evidence above); alex/strat/F barre gap 1.02 mm unchanged;
pad 3.0 mm off target devon/sunburst/C; thumb gap chloe/classical/A5 6.0 mm, alex/strat/G5 High 1.7 mm; rhythm sheet not re-shot after the merge (logic test covers the panel class).
