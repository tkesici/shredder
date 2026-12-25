# gate-2 NOTES (release gate on rc/2 = 4a04f67 against trunk f559519; candidate on 5176, trunk on 5276, prod preview 5376)

Worktree: /home/user/shredder/.claude/worktrees/wf_addd371b-f0e-1 (detached at rc/2). Trunk checkout: S/wf/gate-2/trunk (REMOVE at the end,
kill dev.pid, dev_trunk.pid, preview.pid). No product edits, no commits.

## Tools
- t/ = copies of the reviewers' tools patched for the candidate's FrettingHand internals (placements/restPlacements are gone:
  memories: Map<stance, {held, idle, prepared}>; `announced` is no longer emptied). t/compat.js is the shim (appended to t/rv_page.js).
  The ORIGINAL tools crash on the candidate (rv_page.js:39 `.placements.size`). Trunk runs use the originals in S/wf/fret-1-review.
- t/sumcmp.py trunk.json cand.json (summary.cjs check by check), t/idlecmp.py (idle fingers), t/shown.cjs (which chords each hand shows
  as its own, 4 chars x 7 guitars x 2 views), t/hang.cjs (where the guitar hangs).
- chains: chainA2 (measure alex, maya, logic, devon), chainB2 (runH, G2 walk, frames, runC, G2 jump), chainC (views, gov real, tiers),
  chainD (shots, prodcheck), chainE (shown matrix cand/trunk/cand, hang). progress.log has the time each finished.

## Done
- tsc --noEmit: exit 0. npm run build: exit 0 (dist served on 5376).
- G3 sweep (gov/reset_cand.txt, reset_trunk.txt; reviewer's s2_reset.mts bundled against each FrameGovernor.ts): candidate 70/70 offsets
  end 1.00/T0, cap-arrives-later 70/70, slow machine 120/120 = no-reset result; trunk reproduces 40/70 degraded. HOLDS (simulation).
- Measurement alex (m_alex.json) vs trunk rc1/m_alex.json: pads/reach/placement equal. M2 holds for alex: idle max 42.3 -> 15.6 mm (lead),
  46.3 -> 15.3 (pov). Fallbacks lead: trunk bass F; cand bass F + bass G5. More idle fingers no longer over the fretboard
  (lead 13 -> 34 of ~160, pov 16 -> 43). alex/bass/Em lead: idle index 1.5 mm below string tops, open string 2.5 mm inside it (new).
- Measurement maya (m_maya.json) vs rc1/m_maya.json: REGRESSION maya/sunburst/G5 (High) third person: fingers 5-11 mm off their strings,
  skin gap 99 = the hand is not on the chord (idle hand shown); trunk had it fingered. To confirm with t/shown.cjs (chain E).
- logic test (t/logic_test.cjs on 5176): 83/83 passed, 0 console/page errors (logic.log).
- shown matrix, everything prepared ahead, standing (shown_cand.log / shown_trunk.log, 4 chars x 7 guitars x lead+pov x 20 chords):
  identical to trunk except chloe/bass/pov F (trunk SIMPLER, cand own). Only bass chords fall back (F everywhere; F5/F#5/G5 by character).
- BUT the measure run (real-time drain capped at 6 s) differs from the prepared-ahead result: maya/sunburst/G5 (High) lead = idle hand
  (wrist x 0.195, fingers over frets 3/5/6; trunk 0.067, frets 10/12/12), alex/bass/G5 lead = simpler. Cause to confirm (chain F,
  t/ondemand.cjs): those were among the fingerings still unprepared at 6 s and were worked out on demand.
- Preparation after a guitar change takes longer in third person: lead queue not empty after 6 s on every guitar (2-3 left, bass 13-15
  left) against 3.1 s (bass 4.1 s) on trunk (m_*.meta.json): the first-person hand now takes every other turn. First person unchanged (3.3-3.6 s).
  Worst update during the drain: lead 30-38 ms (trunk 16-31), pov 39-83 ms (trunk 20-33) - load not controlled, see frames.cjs.
- shown matrix on the candidate twice (shown_cand.log, shown_cand2.log): same set both times (prepared ahead is repeatable).
- devon spot check (m_devon.json vs my own trunk run m_devon_trunk.json; strat, classical, bass; lead+pov): pads, reach, placement equal;
  fallbacks lead trunk bass F,F5 / cand bass F,F5,F#5. Idle fingers: off the fretboard 1 -> 12 (lead), 3 -> 19 (pov); idle knuckle bent
  back 12 -> 22 (lead); idle above 12 mm 0 -> 3 (max 13.3). devon had no raised idle finger on trunk: for him M2 only changes the look.
- hang.cjs (hang_cand.json / hang_trunk.json): guitar pivot + mount matrix relative to the body, 4 chars x 7 guitars x idle/walk, lead,
  first person and bass pivot: identical to 1e-5. The rewritten hangGuitar/solveHang did not move any guitar.
- B1 real game (t/s2/runH.cjs, H.log): F own after PageDown/PageUp while walking (reach 0.871, 0 mm off), after rock jumps during the
  change E/Am/A/F own, 0 mm off while walking, walking reach <= 0.979. NOTE: on the candidate the strat's memory is kept, so nothing was
  worked out during the walk in this scenario; G2 walk (fresh characters/guitars) is the real test.
- G2 walk on the candidate (G2_walk.log; alex,maya x strat,ibanez,classical,bass; 17-27 searches done while walking, except alex/strat 0):
  no guitar chord shown as the idle hand (trunk: alex/strat F, alex/ibanez A+F, maya/strat F5, maya/classical G5 High), bass falls back
  as when standing (alex F; maya F F5 F#5 G5), hand off its place 0/20 walking and running, walking reach <= 0.98. B1 HOLDS.
- frames.cjs cand vs trunk (frames_cand.json / frames_trunk.json, run back to back): background search on a hit frame 0 / 0, while a
  change is in progress 0 / 0. Per search 18-21 ms both; quiet frames 1.1-1.6 ms both (cand not higher). On-demand searches on hit frames
  after a guitar switch in third person: B 4 -> 9, G 12 -> 14 (the lead's queue advances half as fast: turns with the first-person hand).
  Scenario A (just entered, same guitar clicked again): trunk 0 searches, cand 18 by the first-person hand: PovViewmodel.setGuitar drops
  its stance (this.stance = null) so every guitar selection, also of the same guitar or one used before, makes it redo all 21.
- !! The semaphore starves waiters when a chain starts its next job the instant the previous ends: runH waited 18 min, another agent's
  grid.cjs too. Chains killed 20:40; q1.sh / q2.sh sleep 6 s before each job.
- M1 (t/s2/runC.cjs + sumC.cjs, C_cand.json, alex/strat; trunk = reviewer's s2/C_alex2.json): rising >30 mm: third person 3 of 787 moving
  fingers (trunk 34 of 787), all the little finger in A<>F / B5>A (38-41.5 mm); first person 0 of 338 (trunk 16-17 of 348). Median lift
  5.3 / 5.1 mm (trunk 9.5 / 10.0). HOLDS. New on the way: fingers that travel >8 mm without rising 2 mm: 28 (3rd) / 10 (1st), trunk 0;
  skin >1 mm below a string top mid-change: 3 fingers (E<>A little 3.6 mm, G>F index 1.1) / 2 (Am<>B7 index 2.6 mm), trunk 0;
  finger skin in the guitar mesh mid-change >3 mm: 5 changes (E>A 4.9 mm), trunk 0 above 3 mm. Changes last 0.10-0.15 s.
- Pictures full tier (views.cjs, views_cand / views_trunk; noise floor from rc1/views_rc vs my trunk run: mean ratio 1.000, 0.05-0.3 % of
  pixels differ by >12/255): TPS/front/arena in 3 venues: mean +0.5..0.9 %, 0.34-0.73 % of pixels >12/255, nearly all brighter (weaker
  occlusion through AO_NEAR_SOFTENING 0.004 -> 0.02). First person: +5..7 % mean, 5 % of pixels brighter (the near fade). Programs 94 / 94,
  textures 221 / 221, no errors. LOOKED AT sheets/views_T_C.jpg, sheets/close_T_C.jpg, sheets/ao_crops_T_C.jpg: V2 halo round the picking
  hand gone in hall and club; shoes still grounded (lighter contact patch), mic stand soot reduced, drum riser unchanged.
- maya/sunburst/G5 (High) resolved: NOT a regression against trunk. t/ondemand.cjs (od_cand.json, od_trunk.json; 4 chars x 7 guitars, lead;
  three passes: prepared ahead, played at once in bank order, in reverse order; 560 searches logged per at-once pass on both builds):
  candidate: every pass gives the same hand place (0 mm) and the same shown set (0 of 480 guitar poses not own); trunk: 207 of 560 chords
  sit >4 mm elsewhere between passes (max 126 mm), shown flips for maya/sunburst/G5 (High) (IDLE when prepared ahead), alex/bass/G5,
  chloe/bass/F5. The pose is borderline on both builds (unmet 2155-2223 on cand against the give-up limit 2500; trunk 853 / 2304 / gave up).
  Across my sessions the candidate still gave 2155.2, 2222.6 and one give-up for the same stance (dbg_measure.cjs, m_maya.json), so a
  little history dependence is left; cause not found.
- prodcheck (dist served by vite preview on 5376; prod.log): boot 20.2 s, script index-BUhyYa8y.js, errors []. LOOKED AT sheets/prod.jpg:
  launch screen, TPS C, POV F, Front G, Arena E, club, festival all drawn, HUD present.
- LOOKED AT sheets/alex_strat_tp_sq_T_C.jpg (10 open chords, trunk | candidate, square on the fretboard): every chord reads as on trunk;
  D sits with the hand more slanted; no finger standing up. sheets/alex_strat_tp_power_C.jpg (10 power chords, candidate): D5, E5 High,
  G5 High without a raised middle finger from this view.
- LOOKED AT sheets/alex_strat_pov_T_C.jpg (first person, 10 open chords, trunk | candidate): the hand sits at the same place on the
  neck in every chord, nothing floats or sticks out at screen size.
- G3 real loop (t/r/s2_gov.cjs on 5176, govreal.log; rAF and clock replaced, frames really drawn): A capped 30 Hz ends 1.00/full;
  B hidden 60 s and shown: no change; C resize 4.3 s into the trial (state 0.55/minimal at that moment) ends 1.00/full (trunk: pinned
  at 0.55/minimal). HOLDS. (D hide/show at 2.5 s: see the log if it finished.)
- q1/q2 stopped 20:57 (over budget); q3.sh = maya ibanez shots, views at reduced and minimal on the candidate, trunk maya tp.
  NOT done: G2 jump sweep on the candidate, on-demand comparison in first person, devon shots, trunk pictures of the lower tiers.
- G3 real loop D (hide/show 2.5 s into the trial) ends 1.00/full; errors [] and no glError in govreal.log; the minimal tier was really
  drawn there (0.55/minimal states). Reduced tier NOT rendered by me (queue starved for a slot; stopped at 21:04, 53 min in).
  Code: QUALITY tiers reduced/minimal have ambientOcclusion false (ConcertRenderer.ts:37-39), so b12c31f cannot change them.
- LOOKED AT sheets/maya_ibanez_tp_sq_C.jpg (candidate, 10 open chords): each reads as its chord. No trunk picture of maya + ibanez taken;
  first-person maya + ibanez NOT taken.
- Cleaned up 21:05: q3 and its waiting job killed, dev servers 5176 / 5276 and preview 5376 stopped, trunk checkout removed and pruned,
  node_modules link, dist and .vite-cache removed from the worktree (git status clean, HEAD 4a04f67).

## VERDICT (final answer given): fixes hold; no blocker or major regression found; minor regressions listed in the structured result.
