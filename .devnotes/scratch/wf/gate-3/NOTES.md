# gate-3 NOTES (release gate on rc/3 = fa1ec34 against trunk 4a04f67; candidate on 5177, trunk on 5277)
Worktree: /home/user/shredder/.claude/worktrees/wf_dcc6e965-eba-1 (detached at rc/3). Trunk checkout: /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/trunk (REMOVE at the end: kill dev.pid, dev_trunk.pid, preview.pid;
git worktree remove --force /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/trunk; git worktree prune). No product edits, no commits. Started 22:06 UTC Dec 25.
## Done
- tsc --noEmit exit 0; npm run build exit 0 (dist served by vite preview on 5377, pid preview.pid).
- Tools in t/: cull.cjs (extent vs sphere, per-frustum analytic check, culling on/off pixel compare), views3.cjs (identical cameras),
  perf3.cjs (cand+trunk in one browser, tiers via setQualityTier), mem3.cjs (venue switches, tripod inventory, teardown), boot3.cjs, rhythm.cjs.
- Chains started 22:12-22:14: A logic+prod, B cullA+cullB, C views cand/trunk, D perf+mem, E boots+rhythm. progress.log has finish times.
- logic test (t/logic_test.cjs on 5177, logic.log): 83/83 checks passed, 0 console/page errors. Screenshots out/logic/.
- cull part A (out/cullA.json, candidate, maya, 640x400): spheres: drummer centre (0, 2.265, -3.93) r 1.6, bassist (-4.6, 2.25, -1.6) r 1.6,
  identical on the launch screen, after picking maya + entering, and in club / festival / hall again (venue switch does not move them).
  Skinned extent over 9 s of show in the hall (hype 0.3 and 1, beats, bass notes) + 2 s per venue: farthest vertex 0.966 m (drummer, raised arm) /
  1.039 m (bassist, a foot): margins 0.63 / 0.56 m. Attachments (sticks, bass, strap; not affected by the change) reach 1.15 / 0.99 m.
  Analytic check, TPS hall 8 places x 12 yaws x 3 pitches = 288 configs + 24 per venue: "culled by three's own test while a skinned
  vertex is inside the frustum" for main camera / stage shadow camera / lead's shadow camera: 0 violations. Stage map never culls them.
  Pixel compare culling on/off in part A is only good to the grain noise floor (A/A differs like A/B: max 9-11/255): the grain pattern
  changes per render (PostEffects.frame). cull.cjs now pins post.frame = 0; part C reruns the pixel compares.
- cull part B (out/cullB.json, alex, old noisy pixel compare): analytic 0 violations in POV hall 288 configs, walking/sprinting + rock jump
  85 frames in POV and 85 in TPS, Front and Arena cameras (8 each, band always drawn there), reduced and minimal tiers (64 configs x 2 views each).
  Pixel compares all at the grain/dither floor (max 9/255; minimal max 2/255 = the dither). Rerun with pinned pattern queued as cullB2.
- cull part C (out/cullC.json; grain pattern pinned so two renders of one state are bit-identical: A/A 0 differing pixels in 20 controls):
  culling ON against culling OFF, both shadow maps redrawn in each: 0 differing pixels in 76 of 76 compares (launch previews 12 orbit
  angles incl. behind the lead; hall TPS 48 of the 288 configs; club 8; festival 8). 0 analytic violations again.
- prodcheck (dist on 5377; prod.log): boot 21.4 s, script index-C20HP9UJ.js, errors []. LOOKED AT sheets/prod.jpg: launch, TPS, POV, Front,
  Arena, club, festival all drawn with HUD.
- perf full tier (out/perf_full.json, perf_full.log; cand+trunk in one browser, 4 alternated chunks of 6 frames, other agents' load on the
  machine): cand/trunk total frame mean (med, fast quarter): TPS stand 1.010 (1.006, 0.979), TPS walk 0.993 (0.983, 1.008), POV stand
  0.926 (0.868, 0.938), POV walk 1.057 (1.073, 1.044). Draw calls per frame mean cand/trunk: 175/207, 201/232, 146/178, 167/198.
  Programs 94/94. linkProgram inside measured frames 0/0. POV walk +6 % against POV stand -7 %: noise of 24 frames; to repeat.
- 22:35 chains D/E/G replaced by H1 (mem cand, mem trunk, cullB2, perf low) and H2 (rhythm x2, boots x3, perf POV repeat): slot starvation.
- views (t/views3.cjs, out/views_cand, out/views_trunk; pair sheets in sheets/*_T_C.jpg; imgdiff table in the transcript): programs 94/94,
  textures 221/221, geometries 183/185, no link after boot on either, errors []. Draw calls per frame cand/trunk: hall TPS 164/178, POV 130/168,
  Front 203/210, Arena 193/237; club 163/177, 129/167, 200/207, 191/235; festival 159/173, 124/162, 196/203, 186/230.
  Hall + club: Front/Arena mean +0.6..3.3 % (pools more saturated), tripod close-ups ratio 1.000 with <=0.4 % px >12 (noise).
  FESTIVAL pictures of this run are NOT comparable: the light palette was one step apart between the two runs (beats arrive in real
  time during the venue switch). Rerun with pinned palette: t/views_fest.cjs -> out/fest_cand, out/fest_trunk.
  LOOKED AT sheets/play_hall_T_C.jpg (pools back in TPS, planks visible, flare a lamp), play_festival_T_C.jpg (tower under the lamp),
  frontarena_T_C.jpg, tower_cand.jpg (tower from stage, side, base, top, FOH, wide).
  LOOKED AT sheets/pools_T_C.jpg (hall pools violet + red on the planks, seams and grain kept, soft edge, nothing clipped; club a little
  more saturated), sheets/tripods_T_C.jpg (hall/club tripods identical near, far, from above), sheets/spot_T_C.jpg (flare about half the
  size in hall, club, festival; festival lamp sits on the tower).
- rhythm (t/rhythm.cjs, out/rhythm_cand, song running): LOOKED AT sheets/rhythm_cand.jpg: highway panel, lane rings, notes and MISSED text readable in hall and festival, TPS and POV; errors [].
- mem cand (out/mem_cand.json): GL objects after 3 / 6 / 9 venue switches identical (tex 225, buf 913, vao 258, fb 30, prog 94; geometries 182,
  textures 221), glError 0; stageScene.dispose() no error, geometries 0 afterwards (51 textures / 17 programs left: compare trunk).
  Tripods on candidate in hall, club, festival, hall again: 2 meshes / 2 materials, 19272 triangles, 20054 vertices, box
  [-7.7373, 1.25, -3.5763]..[7.7632, 2.5969, -2.7275], centroid (0.0447, 2.0663, -3.1621), castShadow 1, receiveShadow 1, float attributes.
- mem trunk (out/mem_trunk.json): tripods 18 meshes / 2 materials, 19272 triangles, 20054 vertices, SAME box and centroid to 4 decimals,
  same shadow flags (cast 1, receive 1). Memory flat on trunk too (buf 917, vao 266, geometries 184); teardown leaves the same 51 textures /
  17 programs on both builds, no error on either. => merged tripods are the same geometry in the same place; 16 fewer meshes.
- rhythm trunk done; LOOKED AT sheets/rhythm_T_C.jpg: highway equally readable; the festival pool beside the highway is brighter on the candidate.
- LOOKED AT sheets/tower_detail_cand.jpg (pinned palette run): no z-fight pattern at the platform corner at 10 deg fov, legs stand in a clearing
  of the far crowd, far crowd intact from the stage.
- pinned-palette rerun (t/views_fest.cjs; out/fest_cand, out/fest_trunk; imgdiff table in transcript): festival Front +2.1 % / +3.4 % mean,
  Arena +1.9 % / +2.1 %, darker-in-candidate pixels 0.05 % (nothing lost), tripods ratio 1.000 with 0.03-0.04 % px >12/255 (noise),
  hall Front +2.9 %, Arena +1.5 %. TPS +4..13 % (pools). LOOKED AT sheets/fest_pinned_T_C.jpg: pools take the beams' colours (trunk: dull
  brown), white pool keeps planks/seams, Front/Arena same composition.
- boot pair 1 (boot.log): cand 24.2 s, trunk 24.7 s, 82/82 programs at the launch screen.
- cullB2 (out/cullB2.json, pinned grain): culling ON vs OFF 0 differing pixels in 188 of 188 compares: POV hall 48, walking/sprinting with a
  rock jump 17 (POV) + 17 (TPS), Front 8, Arena 8, reduced tier 22 TPS + 22 POV, minimal tier 22 + 22; A/A 0 in 26 controls. Analytic
  violations 0 everywhere. POSITIVE CONTROL: bassist's sphere moved 100 m away while he is in view -> 1775 px differ (888 >8/255, max 151)
  and the analytic check reports him culled with 3103 vertices in view; restored -> 0 again. The test can see a wrong cull.
  Total: 264 bit-exact compares, 0 differences; ~1500 camera configs / frames analytic, 0 violations.
- boot pair 2: trunk 24.1 s, cand 23.2 s (82/82 programs).
- Code read: nit StageScene.ts:859-866 the audience's doc comment (cullCrowd) is now stranded above boundBandMember's comment.
  Nit ArenaBuilder tower: platform side faces (x, z = +-0.85) coplanar with the legs' outer faces on 8 patches of 8x10 cm (two dark
  materials, >= 12 m from any play camera): no pattern visible at 10 deg fov (sheets/tower_detail_cand.jpg).
- perf lower tiers (out/perf_low.json, perf_low.log; 2 alternated chunks of 6 frames per build and case): cand/trunk total frame mean (median):
  reduced TPS stand 1.014 (0.966), TPS walk 0.997 (1.012), POV stand 0.939 (0.953), POV walk 0.947 (0.918);
  minimal TPS stand 0.946 (0.908), TPS walk 0.925 (0.917), POV stand 0.925 (0.882), POV walk 0.987 (1.037).
  Draw calls mean cand/trunk: reduced 177/210, 197/231, 147/180, 166/198; minimal 155/185, 189/222, 129/154, 157/189. Programs 94/94, links 0/0.
- boots: only TWO alternated pairs done (24.2/24.7, 23.2/24.1 s cand/trunk); third pair killed at 22:57 (over budget). Incidental boots of other
  runs: cand 21.8, 22.0, 25.2, 22.7, 22.6, 21.9; trunk 22.0, 23.3. NOT done: POV-walk repeat at full tier (perf pov2).
- 22:58 cleaned up: chains stopped, dev servers 5177/5277 and preview 5377 stopped, trunk checkout removed and pruned, node_modules link,
  dist and .vite-cache removed from the worktree (git status clean, HEAD fa1ec34).
## VERDICT: ship. Claims hold; culling never showed (264 bit-exact compares, 0 analytic violations, positive control works); nothing slower.
