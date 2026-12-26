# gate-4b NOTES (release gate on rc/4 = 9e1096f against trunk fa1ec34; candidate dev 5179, trunk dev 5279, dist preview 5379)
Worktree /home/user/shredder/.claude/worktrees/wf_6d11ad31-4ab-2 (detached at rc/4). Trunk checkout /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/trunk (REMOVE at end: kill dev.pid dev_trunk.pid preview.pid;
git worktree remove --force /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/trunk; git worktree prune). No product edits, no commits. Started 03:00 UTC Dec 26.
Scope: everything except the look of first person.
## Done
- tsc --noEmit exit 0; npm run build exit 0.
- tools in t/: viewsA.cjs (lead + bassist identical cameras, pinned), viewsB.cjs (launch screen, chars, guitars, headwear), gap.cjs (guitar back to torso/legs), leak4.cjs, copies of fret-5 thigh/pick5/measure/perf6 and gate-3 perf3/boot3/logic/prodcheck.
- chain1.sh (logic, prod, thigh x2, pick stand/walk) and chain2.sh (views, gap, measure, leak, perf, boot) started; progress.log has finish times.
- logic test (t/logic_test.cjs on 5179, logic.log): 83/83 checks passed, 0 console/page errors.
- 03:09 slot starvation (three parties on two slots, my single jobs waited 170 s): chains 1-3 killed, replaced by chain.sh = batches b1..b7.sh,
  each batch one semaphore acquisition (b1 prod+viewsA x2, b2 thigh+gap x2, b3 measure x2 + pick, b4 viewsB x2, b5 leak x2 + audio, b6 perf, b7 boot).
- Code read (whole diff): call sites of triggerGuitarHit (GameController 371, 389, 444) all match the new signature (pluck passes stringIdx, tested
  with !== null so string 0 works); audio files untouched; PickStroke stagger 18/14 ms = AudioEngine.strum; no PovViewmodel/strumOffset leftovers in src;
  no console.log / dev hooks added. Behaviour changes outside first person seen in code: pick rest position and stroke path (PickStroke), wrist turn
  with the stroke (WRIST_TURN_PER_METRE), picking arm follows to 0.99 of its length, thigh test (cylinder + knee cap), bassist pick travel uses the
  string span without the old 12 mm overshoot (<= 6.6 mm), third-person look pitch reset to -0.05 on leaving first person (trunk kept it).
- prodcheck (dist on 5379; prod.log): boot 19.1 s, script index-DeKAv1Ac.js, errors []. LOOKED AT out/sheet_prod.jpg: launch, TPS, POV (new view, hint line hidden), Front, Arena, club, festival all drawn with HUD.
- thigh (fret-5 thigh.cjs, 4 chars x strat/acoustic/classical/bass x walk/walkFast/run): candidate 0.0 mm in 48/48; trunk up to 15.9 mm (maya strat run), 7.3 chloe strat walk, 4.9 alex strat. thigh_cand.log / thigh_trunk.log.
- gap (own gap.cjs; gap_cand.log / gap_trunk.log): standing identical to 0.1 mm on all 16 pairs (torso gap, mount position). Leg gap min >= 2.3 mm on candidate everywhere (trunk down to -14.9).
  Guitar further forward in the stride: mount forward of hips mean +3..+12 mm walk, +0..+22 mm run; peak +32 mm (maya strat walk 363.7 vs 331.1), +42 mm (maya strat run 386.6 vs 344.3), +43 mm maya bass run.
  Torso gap mean walk: alex strat 49.5 vs 41.5, maya strat 92.4 vs 80.4; run: alex 36.5 vs 23.6, maya strat 74.1 vs 51.7, maya classical 64.9 vs 40.5. devon unchanged in the run.
  Pre-existing on both builds (not a regression): torso inside the guitar in the run for devon/chloe/maya (min -17..-42 mm, identical numbers on trunk).
- viewsA (out/vA_cand, out/vA_trunk; pinned palette/grain/animation): standing: hips, head, guitar mount position and attitude identical to 0.1 mm / 0.01 deg; programs 94/94.
  LOOKED AT out/sh_cams.jpg (TPS, Front same composition), out/sh_rh.jpg (picking hand rest: pick now waits beyond the bass string, 22.5 mm further to the bass side + 3 mm up; strokes plausible, nothing broken),
  out/sh_stand.jpg (front/sides/back/top: strap and body same; fretting hand for C sits nearer the nut on the candidate).
  FOUND: third-person fretting wrist differs from the trunk for the same chord (alex strat C 48 mm, Am 38, Dm 31, F 24, E 23; D, G same).
- measure (fret-5 measure.cjs, 560 poses third person, out/m_cand.json, out/m_trunk.json): pads on target 1564/1564 (trunk 1566/1566), skin touches string all pass on both.
  105/560 poses have a solver wrist > 1 mm from the trunk's (alex and maya only: strat 32, bass 31, ibanez 23, classical 12): the stances' shoulder sway includes the stride, and the thigh fix moves the guitar in it.
  fell back 12 vs 11 (alex/bass/F5 new); overlap > 1 mm 94 vs 88 poses, > 5 mm 11 vs 8, max 8.87 (alex/bass/Am Index2>Thumb; trunk 2.84 there) vs 6.98; barre gap alex/strat/F 1.02 vs 0.59 mm; muted strings touched 36 vs 31; trunk's open-string touch alex/bass/Em 0.83 mm gone.
- pick (fret-5 pick5.cjs third person): stand 8/8, walk 8/8, run 4/4 OK; tip error 0.0 mm, all strums and plucks cross exactly their strings.
- viewsA walk/run phases 1,2 invalid (controller loop reset the move input between calls); redone in viewsC (b8) with fretting close-ups (camera of viewsA lh_* missed the hand). b9 = offwalk (fretting hand off its place in the stride, third person).
- LOOKED AT out/sh_bass.jpg (bassist, shared hold code): bass, strap, fretting hand same to 0.0 mm; picking hand 12 mm / pick 6.6 mm from the trunk's at beat 0 (3 / 2.4 at beat 1); nothing broken.
- viewsB (launch screen; out/vB_cand, out/vB_trunk; trunk run without lh/rh/side renders): camera fov 48 at opening, 45 after a preview tab, 60 on stage, near 0.06, camera positions identical on both builds;
  guitar mount identical for 7 char/guitar pairs; fretting wrist identical for devon/chloe/maya/12string C chord, alex strat C 47.7 mm off; picking hand rest 15-22 mm off (pick rest position, intended).
  Headwear groups rotation.x 0 in third person on the candidate. programs 94/94, errors [] on both.
  LOOKED AT out/sh_launch_look.jpg, out/sh_launch_front.jpg (7 pairs front, cap/beanie/spiky + shades, stage front/arena as chloe with bass), out/sh_vB_cand_lh.jpg (candidate hands, all pairs): same pictures, nothing broken.
- 03:20 batches reordered: b5 viewsC x2 + offwalk x2, b6 leak x2 + audio, b7 perf3 + perf6 x2 + boot pair, b8 boot pair 2 + perf6 x2.
- LOOKED AT out/sh_launch_closeup.jpg: guitar close-up mode same view on both builds (turntable phase not pinned), lead hidden.
- 03:33-03:38 b5 waited > 6 min for a slot (other gate agent holds one slot for a 12-minute chain, load-review re-acquires the other back to back). b5 repacked by priority:
  leak cand, perf3 (TPS full, cand+trunk), audio, viewsC cand+trunk (trimmed), perf6 cand+trunk. b6 offwalk x2 + boot pairs. b7 leak trunk + perf6 repeat.
- leak cand (t/leak4.cjs, leak_cand.log, out/leak_cand.json): after warm-up, 20 camera switches (TPS/POV/Front/Arena): tex 215, buf 781, vao 220, fb 30, prog 94, geometries 159, textures 211 all unchanged;
  3 rounds of 7 guitars + 4 characters (cap/beanie on two; rounds in TPS, POV, TPS): identical after round 1, 2, 3 (buf 831, vao 292, geometries 168, textures 209, programs 94);
  venues: after first 3 switches buf 958, vao 321, geometries 188 (venue caches), after 3 more identical. glError 0 throughout. No program is linked by first person (94 before and after).
  stageScene.dispose(): no error; left afterwards geometries 9, textures 40, programs 20 (assets no longer in the scene after switches; trunk comparison = b7).
- perf3 (cand+trunk in one browser, full tier, third person, 4 alternated chunks of 6 frames; perf.log, out/perf.json): whole frame cand/trunk mean 0.977 standing (513 vs 525 ms), 0.948 walking (551 vs 581 ms); medians 0.991 / 0.986;
  stageScene.update per frame mean 1.6 vs 10.7 ms standing (median 1.5 vs 13.7), 1.4 vs 1.5 ms walking; draw calls 175/175 and 201/201; links in measured frames 0/0; programs 94/94.
- audio (t/audio.cjs, audio.log; real key events, hand-stepped at 480 Hz, TPS and Front): 24/24 OK. C chord and Space: C3 E3 G3 C4 E4 at +0/18/36/54/72 ms, pick crosses strings 5,4,3,2,1 at 10/29/48/65/83 ms;
  Digit1..6 on C: E4, C4, G3, E3, C3, E2, each time the pick crosses exactly that string (17..31 ms after the key); D and E chords likewise; hit args carry string index 0..5.
- viewsC (out/vC_cand, out/vC_trunk): ten open chords alex/strat: both builds show the chord's own grip (not a fallback), same wanted fingering; wrist 0.4..47.7 mm apart (C 47.7, Am 38.5, Dm 31.4, F 24.5, E 22.7, A 17, B7 13.4, Em 11.5, G 3, D 0.4).
  LOOKED AT out/sh_lh2.jpg (camera from below-front, back of the hand): both plausible, candidate's C/Dm/Am wrist less steep; nothing broken. bass Am (overlap 8.9 mm index/thumb by measure): not glaring from this angle.
  LOOKED AT out/sh_stride.jpg: alex run, maya walk/run side + front, same animation phase: guitar up to 34 mm (maya walk) / 38 mm (maya run) / 27 mm (alex run) further forward in the phase where the thigh rises; on the trunk the knee is in the lower bout there,
  on the candidate it clears; the guitar does not look detached from the body, hands stay on it.
- perf6 (harness, GuitaristCharacter.update, third person, one run per build): cand median 0.6 ms standing / 0.3 walking (p95 0.7 / 0.6, max 1.6); trunk 0.5 / 0.3 (p95 0.7 / 0.5, max 1.3).
- boot (boot3.cjs, two alternated pairs, boot.log): cand 18.5 s, trunk 19.0 s; trunk 18.9 s, cand 19.8 s; 82/82 programs at the launch screen, errors []. (Incidental boots under heavier load: cand 23.7, 24.9, 21.3; trunk 20.3, 20.6; dist 19.1.)
- offwalk (third person, alex/maya/chloe x strat/bass x 6 chords, stand/walk/run/jump): fretting wrist 0.0 mm off its grip on both builds (no positive control); fretting arm reach max 0.98 on both;
  picking arm reach max 0.935 on the candidate against 0.94..0.98 on the trunk.
- 03:52 cleaned up: queue stopped, dev servers 5179/5279 and preview 5379 stopped, trunk checkout removed and pruned, node_modules link, dist and .vite-cache removed (git status clean, HEAD 9e1096f).
- NOT done: leak run on the trunk (baseline for what is left after dispose), second run of perf6, lower quality tiers, JS heap, fretting close-ups from the fretboard side (two camera attempts showed the back of the hand; numbers from measure.cjs stand in), thigh/gap on sunburst/ibanez/12string.
## VERDICT: ship. Nothing broken outside first person. Minor: third-person fretting wrist moved for alex/maya on 105/560 poses as a side effect of the thigh fix (one pose 8.9 mm index/thumb overlap); guitar up to 34-43 mm further forward at the top of maya's stride.
