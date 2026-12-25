# render-3 NOTES (track look, release fixes of the render work, port 5194)

S = /tmp/claude-0/s/767637191183/scratchpad. Brief: S/tools/brief_rc_look.md. Reviewer's findings: S/wf/render-review/NOTES.md.

## State: FINISHED (Dec 25 ~12:05 UTC)
- Final commit on wf/look: 744c919 (9 commits on top of the round's trunk 6c483bd). Working tree clean. tsc clean,
  `npm run build` OK, production bundle smoke-tested (out/prod2/sheet.jpg).
- NB: the orchestrator merged wf/look into the trunk branch at 744c919 (dd8a7d7, 11:44 UTC) while this stage was still
  measuring. I had amended that commit's message afterwards (d5e7219, identical tree) and then moved wf/look BACK to
  744c919, so the track branch is an ancestor of the trunk again. Nothing after 744c919 exists.
- Everything stopped: dev server 5194, trunk reference server 5294 (its checkout S/wf/render-3/trunk removed with
  `git worktree remove`), preview 5295. Baseline 5173 left running (not mine).
- Not done / left for later: see "Open" at the end of the Done list.

## Tools (this dir; every browser run through ../../tools/gpu-run.sh)
- Trunk server for "before" pictures: detached checkout of 6c483bd in ./trunk, port 5294 (vite_trunk.mjs, dev_trunk.pid).
  REMOVE at the end: kill pid, `git worktree remove --force S/wf/render-3/trunk`.
- rl.cjs: det(page, file, opts) = one deterministic frame (show time, palette step, beat, hype pinned in the same task as
  update+render, fresh shadow maps, optional neutral grade / free camera, lossless luma stats from the canvas).
- views2.cjs <port> <outdir> [query] [parts vhc]: reviewer's views.cjs with pinned state: 3 venues x 4 cams (+ neutral-grade
  twin numbers), 4 stress frames, 10 close-ups, launch screen. Writes log.json with stats.
- cmp.py <dir>...: side-by-side table from the log.json files (mean, median, dark% = luma<0.04, le2% = max channel <= 2/255).
- probe45.cjs <port> <outdir>: F4 (AO rows + which depth texel nearest returns) and F5 (mic stand dotted line toggles).
- walk.cjs <port> <outdir>: F3, per tier walking + sprinting: refresh pattern, lag in metres, shown-vs-fresh pixel diff.
- Captures: out/base (5173), out/trunk (5294), out/f1 (after F1).

## Done (each line = one published commit)
- 4f5c44c F1: contrast is an S-curve on encoded display values (slope = look.contrast at mid grey 0.46, slope 1 at black and
  white), applied after colorspace_fragment. Hall le2%: TPS 31.5 -> 2.5 (neutral 0.8), POV 37.1 -> 0.8 (0.6), front 20.8 -> 0.4.
  Table: `python3 cmp.py out/base out/trunk out/f1`. Player-view mean luma after F1 alone: hall 1.07/1.20 x baseline, club
  1.11/1.23, festival TPS 0.97 (still below), POV 1.15; medians 1.4-2.4 x baseline. Picture: out/sheet_f1_hall_a.jpg.

- 08a033d F2: deck albedo back to production's (hall/festival 0x9c8a78, club 0x8a705a). Player views vs baseline (cmp.py
  out/base out/trunk out/a1): mean x1.18/1.22 (hall TPS/POV), 1.13/1.24 (club), 1.10/1.17 (festival); medians x1.5-2.4.
  Sheets looked at: out/sheet12_a1.jpg, out/sheet12_base.jpg, out/sheet12_trunk.jpg, out/sheet_hype_a1.jpg, out/sheet_close_a1_A.jpg.
- 8f69f48 F3: maps redrawn on interval OR when the lead is > 3 mm from where the map last drew them. out/walk_a1/log.json:
  all 6 runs (3 tiers x walk/sprint) pattern "HS" every frame, lag 0 m, shown-vs-fresh max diff 2/255, 0 px over 8.
  Draw calls while walking: full 236, reduced 234, minimal 225 per frame (standing unchanged).
- 8070027 F4: AO depth by texelFetch (see findings). out/p45_after/f4.json: no band rows.
- 728cf1b F5: wear-map strokes anti-aliased, scuffs a third weaker, mic stand casts (StageScene.buildMicStand, shared file,
  2 lines). out/p5_a1/sheet.jpg (trunk | after), out/pmic/sheet.jpg (stand cast | not cast | diff x8: clean thin line,
  max 13-28/255).
- 2cabc02 G1+G2: floor test after three no-gain steps; probe waits reset once a probe has held 4 s. gov/run.sh <governor.ts> <tag>
  -> gov/<tag>_sim.txt, _sim2.txt (reviewer's scenarios), _sim3.txt (19 checks, ALL PASS after; trunk fails 7).
  Capped machines: 5 changes in 5 s (was 4 in 4 s), then 1.00/T0 for good. Draw-bound 19/17.5/14.5 -> 1.00/T2 @ 60 fps.
  KNOWN: a setting whose next step up is within ~1 % of the refresh interval is retried every 20-50 s (probe holds > 4 s,
  fails later, no back-off) -- same in the trunk design, more machines reach it now.

- 12aaf33 clean-up: shadow bias constants named with units, bloom knee documented (no value change).
- UNCOMMITTED at the time of writing (verify with out/pmic2 + out/after, then commit "merge the mic stand"): the stand's 9
  parts are merged per material (DrumKitBuilder.mergeStaticMeshesByMaterial exported; StageScene.buildMicStand + ONE
  SEPARATE import line after the StageLighting import, because wf/fret changed the line next to the DrumKitBuilder import:
  `git merge-tree --write-tree <commit> wf/fret` conflicts otherwise, clean this way).
- Acceptance results so far (tree 12aaf33, stand not merged yet):
  * lazy.cjs (out/lazy_after.json): programs boot 82 / stream 94 / launch 94 / play 94 / tiers 94; link events after the
    launch screen: 0. GL draws per frame real loop TPS 205 / POV 180 / Front 243 / Arena 255.5 (trunk 204/172.5/235/248:
    the +8 are the stand's 9 parts in the shadow passes -> reason for the merge).
  * memory.cjs (out/mem_after/memory_5194.json): flat (tex 225, buf 941, vao 281, geometries 190, textures 221 from
    venues_3 to resizes_10; tiers +1 tex); governor trace identical to trunk; after dispose 18 programs (trunk 17, base 21).
  * logic test (logic_test.cjs 5194): 83/83, 0 console/page errors (out/logic_after.log).
  * tex.cjs: prewarm total 88-123 ms (trunk 77-116), longest map 20-33 ms, maps added by the render work 33.6 ms
    (wear 18.9 ms, trunk 16.3: +2.6 ms for the smooth strokes). Budget of the brief: 150 ms, in slices -> met.
  * governor: gov/after_sim3.txt ALL PASS (19 checks).

- 34148e6 mic stand merged per material (3 meshes; cast shadow kept). Verified out/pmic2 (looks identical: max diff 2/255
  in the view without the lead) and out/after (final views2 run, includes it). wf/look == 34148e6.
- DECIDED NOT TO DO (tried, reverted before commit): skipping the movement redraw while the lead is hidden (first person).
  Saves 50 draws/frame while walking in POV in minimal (188 -> 138; baseline POV 161), but the only signal available
  without touching the fret track's files is a copy of its visibility logic, and the first-person body is being replaced:
  a wrong signal brings the lag back. Left for the integration stage (put it in the report).
- Final tree draws per frame, GL level, standing lead (out/final_after/log.json): TPS 201.5 / 199.5 / 158.8 (full /
  reduced / minimal), POV 174 / 172 / 138, Front 233.5 / 231.5 / 190.8, Arena 245.5 / 243.5 / 202.8.
  POV minimal pattern 163/138/113/138 -> main 113, hero pass 25, stage pass 50.
- AO ratio after (out/final_after/ao_ratio_deck_x2.jpg): no row dips; reviewer's band rows 439-444 ratio 1.00, 514-524 0.98-0.99.
- Light-shaft pass has the same corner lookup of the depth buffer; moving it off the corner (run-time patch in final.cjs)
  changes only isolated silhouette pixels (longest horizontal run 7 px, out/final_after/haze_diff_x10.jpg): NOT a defect, untouched.
- Tier pictures out/final_after/t_{tps,pov,front}_{full,reduced,minimal}.png: mean luma within 0.015 across tiers, le2 <= 2.5 %.
- Evidence sheets looked at: out/evidence/views_{tps,pov,front,arena}.jpg, crop_front_lead.jpg, crop_pov_body.jpg, launch.jpg.

- FINAL TREE = 34148e6 (nothing uncommitted). Runs on it:
  * views2 -> out/after, table `python3 cmp.py out/base out/trunk out/after`; reviewer's stats.py -> out/stats_base_after.txt.
  * walk.cjs -> out/walk_after/log.json: 6/6 runs lag 0 m, max pixel diff 2, draws while walking 230-233 / 228-231 / 219-222.
  * final.cjs -> out/final_{after,trunk,base}/log.json (draws per tier and camera; baseline 188/161/219/231; trunk
    204/172.5/236/248 full, 163/138.3/195/207 minimal), AO pair, tier pictures.
  * probe_mic -> out/pmic3, evidence out/evidence/mic_stand_shadow.jpg + mic_stand_shadow_top_x3.jpg (clean thin line).
  * evidence sheets: out/evidence/{views_tps,views_pov,views_front,views_arena,crop_front_lead,crop_pov_body,close_a,
    close_b,close_c,hype,launch,ao_ratio_deck,mic_stand_shadow}.jpg (all looked at except close_c and hype of the final
    run; hype and close_a were looked at for run a1 = same tree minus the stand merge).
  * npm run build: OK (tsc clean, vite build 2.7 s).
  * STILL RUNNING / QUEUED when this was written: lazy.cjs -> out/lazy_final.json; perf4.cjs -> out/perf4_final.json;
    boot_abc.cjs -> out/boot_final/boot.json (base 5173 / trunk 5294 / after 5194, 3 each); memory.cjs -> out/mem_final;
    leftover.cjs 5194 + 5294; logic_test.cjs -> out/logic_final.log; prod.cjs (vite preview of dist) not started yet.

- RESULTS on the final tree 34148e6 (Dec 25 ~11:25 UTC):
  * lazy.cjs out/lazy_final.json: programs 82 (launch) / 94 (after streaming, launch clicks, play, tier switches); link
    events after the streaming phase: 0; errors 0.
  * perf4.cjs out/perf4_final.json (4 pages, 16 frames per camera; another agent's browser ran alongside): mean frame ms
    production / full / reduced / minimal: TPS 440 / 509 / 476 / 446, POV 437 / 523 / 506 / 450, Front 476 / 572 / 512 / 492,
    Arena 468 / 530 / 503 / 481 -> minimal x1.01 / 1.03 / 1.03 / 1.03 of production (reviewer's run of the trunk:
    0.99 / 0.93 / 1.00 / 0.96; noise ~ +-10 %). POV carries 15-19 ms of StageScene.update (fret track's first-person
    code; production 1 ms): render-only POV minimal x1.00. => "no dearer than baseline" NOT shown strictly, equal within
    noise. perf3.cjs (production | trunk minimal | this tree minimal, one browser) queued to see whether this stage
    changed the minimal tier at all: out/perf3_final.json.
  * boot_abc.cjs out/boot_final/boot.json (fresh browser per boot, rotating order, 3 each): production 17.9 / 15.9 / 16.5 s
    (mean 16.8), trunk 20.9 / 18.2 / 19.7 (mean 19.6), after 18.6 / 17.6 / 19.8 (mean 18.7). Programs at launch 75 / 83 / 83.
  * memory.cjs out/mem_final/memory_5194.json: flat from venues_3 on (tex 225, buf 917, vao 271, geometries 184,
    textures 221; tiers +1 texture); glError 0 everywhere; after dispose geometries 0, textures 51, programs 18
    (reviewer's trunk run 17). leftover.cjs (plain teardown, hall): 17 programs on trunk and on this tree, identical sets.
  * logic test: first run 83/83 on 12aaf33; final run -> out/logic_final.log.
  * production bundle: `npm run build` OK; vite preview on port 5295 (preview.pid) for prod.cjs -> out/prod (queued).
- TO STOP AT THE END: kill $(cat dev.pid) $(cat dev_trunk.pid) $(cat preview.pid); git worktree remove --force
  S/wf/render-3/trunk (and `git worktree prune`).

- 744c919 contrast curve weight = squared parabola instead of two smoothsteps (same slopes at black / mid grey / white,
  differs < 0.5 code value at contrast 1.05-1.07; views2 'v' re-run out/after2: stats identical to out/after, max change
  0.0001 mean, 0.06 points dark%). wf/look == 744c919 == FINAL TREE. Reason: perf A/B below.
- Frame cost of the minimal tier, all on software GL with another agent's browser sharing the machine (noise large):
  * perf4 (out/perf4_final.json, 16 frames/cam): minimal / production mean 1.01 / 1.03 / 1.03 / 1.03 (TPS/POV/Front/Arena).
  * perf3 (out/perf3_final.json, 20 frames/cam, production | trunk minimal | tree 34148e6 minimal): vs production mean
    0.96 / 1.25 / 0.95 / 1.07; vs trunk minimal median 1.00 / 1.13 / 1.01 / 1.01 (POV section disturbed).
  * perf_ab (out/perf_ab.json, 60 frames/cam, chunks of 4 rotating; tree 34148e6): fastest-quarter mean vs production:
    trunk minimal TPS 0.999, POV 1.023; this tree TPS 1.011, POV 1.037 -> this stage had made minimal ~1.2 % dearer than
    the trunk (the contrast curve's smoothsteps, per pixel), and the trunk's own POV is ~2 % dearer than production.
  * perf_ab2 (out/perf_ab2.json): same on 744c919 -> see log when done.
  => acceptance "minimal no dearer than baseline": NOT met strictly on this machine (0-4 % dearer depending on camera
     and run); report as such.
- production bundle smoke test (prod.cjs, vite preview of dist built from 34148e6): boots 18.7 s, launch screen + 4
  cameras render (out/prod/sheet.jpg), no page errors. Preview server stopped. Rebuild after 744c919 still to do.
- logic test final run on 34148e6: 83/83, 0 console/page errors (out/logic_final.log).

- perf_ab2 (out/perf_ab2.json, final tree, 60 frames per build and camera): minimal vs production TPS x0.98 mean /
  0.99 median / 0.97 min / 0.97 fastest quarter (trunk minimal 0.97 / 0.99 / 0.96 / 0.97); POV x1.07 / 1.05 / 1.02 / 1.03
  (trunk minimal 1.06 / 1.04 / 1.01 / 1.02). => first person in the minimal tier is 2-7 % dearer than production on
  software GL (1-6 % already on the trunk); third person 1-3 % cheaper.
- Open (for the report): pools weaker from the stage side than production's blobs; POV minimal dearer than production;
  movement redraws of both shadow maps also run in first person where the lead is hidden (188 instead of 138 draws
  per frame while walking, minimal); governor retries a borderline setting every 20-50 s; 18 instead of 17 programs
  referenced after the memory test's teardown (plain teardown: identical 17); nothing verified on a real GPU.

## Findings / decisions (Dec 25, before commit: all in the working tree, see `git diff`)
- F4 CAUSE PROVEN (out/p45_trunk/f4.json, probe45.cjs): the AO pass sampled the full-res depth at the centre of each half-res
  pixel = exactly the corner of 4 depth texels; the NEAREST filter returned the lower depth row for some AO rows and the
  upper one for others (flips every 10-40 rows, pure float rounding). Every lower->upper flip on the deck (AO rows 183, 221,
  260) is exactly a band row (raw occlusion share 0.32 / 0.85 / 0.95): the two rows either side lie half a row apart in depth,
  the one-sided normal picks that wrong difference. FIX (PostEffects AO shader): texelFetch by integer texel, position
  rebuilt from that texel's centre, taps rounded to whole texels. After: no row with occlusion share > 0.45, no dips
  (out/p45_after/f4.json; blurred row means 219-222: 230/216/208/226 -> 251/251/250/249).
- F5 IS NOT A SHADOW (out/p5_trunk/sheet.jpg): with both shadow maps' intensity 0 the dotted line is still there, with the
  wear map flat it is gone. It is a scuff stroke of getStageWearTexture(): 1 texel wide (3.4 x 4.1 cm texels), stepped with
  Math.round -> staircase -> beads under magnification; the "soft shadow" beside it is the spike-mark cross at (-1.35, 3.3).
  The mic stand cast NO shadow at all (castShadow never set; probe45 log micCast all false). FIX: strokes are drawn by
  distance to the segment with a one-texel fading edge (smooth at any angle), scuffs a third weaker; the mic stand's parts
  now cast shadows (StageScene.buildMicStand, 2 lines, shared file). Pictures: out/p5_after/sheet.jpg (before the stand cast).
- F3 measured on trunk (out/walk_trunk/log.json): lag stage map full/reduced 0.127 m walk, 0.2 m sprint; minimal hero
  0.127/0.2 m, stage 0.37/0.58 m. FIX (StageLighting.update): each map is redrawn on its interval OR as soon as the lead is
  more than 3 mm from where that map last drew them. Standing cost unchanged; while walking both maps are drawn every frame.
- F2: after F1 the player views are already above baseline in mean/median except festival TPS mean (0.97). The deck: restoring
  the baseline's albedo (hall/festival 0x9c8a78, club 0x8a705a) brings the deck patches in TPS to baseline level
  (hall (82,62,65) -> (102,70,71), baseline (100,73,96); tune1 run, out/tune1/sheet_tps.jpg). Key/hemisphere left as the
  author set them (raising them changed TPS mean by 0.003 only). Pools stay weaker from behind than the baseline's additive
  blobs (they are real spot lights now: sheen toward the lamp, diffuse elsewhere).

## Next
7. texture generation slices (reviewer measured prewarm 80 ms total, longest map 24 ms: check brief_render wording),
   clean-up pass over the full diff f29fe67..HEAD of the look files, numbers table per tier.
8. Acceptance runs on the final tree: views2 (base/trunk/after sheets incl. crops + launch), walk, AO ratio picture,
   lazy.cjs (0 links after launch, programs <= 94), perf4.cjs (minimal <= baseline), memory.cjs, boot_ab.cjs (not slower
   than trunk), logic test, tsc, build. Then stop BOTH servers (dev.pid, dev_trunk.pid) and remove the trunk worktree.
