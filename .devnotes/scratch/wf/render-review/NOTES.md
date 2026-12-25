# render-review NOTES (reviewer of f29fe67..99e04bf, track look, port 5192)

## State
- Started Dec 25 (UTC). Worktree /home/user/shredder/.claude/worktrees/wf_389f7c72-29e-1 reset to wf/look = 6c483bd (trunk, merge of 99e04bf + fret work).
- Dev server port 5192: pid in dev.pid, config vite.mjs. Baseline on 5173.
- Reviewer does not edit product code, does not commit.

## Plan
1. Read brief + full diff (ConcertRenderer, PostEffects, FrameGovernor, StageLighting, StageTextures, ArenaBuilder, DrumKit, StageScene, main).
2. Own scripts in this directory: views (before/after identical cameras), programs/lazy-link log, governor sim, perf A/B, memory, boot, fallback.
3. Findings below, each with evidence, as soon as confirmed.

## Scripts (all in this dir; run through ../../tools/gpu-run.sh)
- rv.cjs: helpers (GL spy init script, freeze loop, stepRender, freeShot, setVenue). NOTE: GameController has its own rAF loop that
  fires beats and resets hype every frame -> pin `s.beatPulse`/`s.hype` INSIDE the same page.evaluate as update+render.
- views.cjs <port> <outdir>: 3 venues x 4 cams + 10 close-ups, identical cameras (out/before = 5173, out/after = 5192).
- tiers2.cjs / hype_base.cjs: tier pictures on identical state, effect toggles (noao/nobloom/plain/nohaze), stress (hype 1 + downbeat), out/tiers2.
- tiers.cjs: walking shadow-lag capture (out/tiers/w_minimal_*.png). (its tier pictures are beat-contaminated: ignore, use tiers2)
- stats.py: luma / dark share statistics.

## Findings (confirmed)
F1 MAJOR grade crushes blacks. PostEffects.ts OUTPUT_FRAGMENT_SHADER `color = (color - 0.18) * uContrast + 0.18` runs on linear display
   values after the tone curve: with contrast 1.05 (hall, festival) everything below linear 0.0086 = sRGB 25/255 clips to 0 (club 1.07: 30/255).
   Measured (hall, beat 0, hype 0.3, 960x600): share of pixels with max channel <= 2/255: POV baseline 9.2% -> full 40.4% (minimal 43.2%),
   Front 0.2% -> 27.4%, TPS 8.0% -> 31.5%. Same frame with the grade neutral (vignette 0, grain 0, sat 1, contrast 1, tints white): POV 0.9%, Front 0.6%.
   Pictures: out/crop_front_lead.jpg (before | grade off | full | AO off), out/crop_pov_body.jpg. Black clothes, pedalboard, wedges, seats = flat black.
F2 MAJOR the two player views (TPS, POV) are darker and the deck's wood is gone from stage-side views. Mean luma hall TPS 0.103 -> 0.079,
   POV 0.111 -> 0.094; median TPS 0.030 -> 0.013, POV 0.027 -> 0.008; near-black (<0.04 luma) share festival TPS 24% -> 47%, festival POV 33% -> 61%,
   club arena 26% -> 47% (out/before vs out/after, stats.py). Causes besides F1: deck albedo 0x9c8a78 -> 0x685a4e/0x56504c (linear 2.4x-3.6x darker),
   hemisphere 0.55 -> 0.42, key 1.55 -> 1.25, pools now only specular-ish from behind. Pictures: out/p_v_hall_tps.jpg, out/p_v_hall_pov.jpg,
   out/cs3.jpg (wedge_pedals row), out/cs4.jpg (micstand).
F3 shadows lag behind the moving lead where maps are refreshed on an interval: minimal hero every 2nd + stage every 4th frame, full/reduced stage
   every 2nd. Sprint 6 m/s at 30 fps = 0.2 m per stale frame (0.6 m for the stage map). Draw-call pattern per frame minimal: 160/185/160/128,
   full: 172/230 alternating (out/tiers/log.json). Picture: out/w_minimal_crop.jpg (left = as shown, right = same state with fresh maps).
F4 horizontal AO bands across the flat deck (full tier): Front hall rows 439-444 (row median AO factor 0.87) and 514-524 (down to 0.65) of 600.
   out/ao_ratio_front_zoom.jpg, visible in out/front_full_zoom.jpg. Root cause still to find (probe run).
F5 thin casters alias in the stage-wide map: mic stand pole shadow is a wavy dotted line (out/front_full_zoom.jpg, x~480-560). To document with crop.
Other observations (no defect): stress frame hype 1 + downbeat (out/hype_sheet.jpg): blinders and bloom are not overdone, stage stays readable.
   No flicker between consecutive frames beyond grain (grain on black: mean 0.7/255, max 5/255); beam colour change after a downbeat is by design.
   No beam fringe around silhouettes found yet (out/haze_edge_lead.jpg, out/haze_edge_bassist.jpg) -- needs a beam directly behind the lead.
   Tiers look alike apart from AO/bloom (out/tiers_sheet.jpg is beat-contaminated; numbers from tiers2: mean abs diff full-reduced 0.011-0.019, full-minimal 0.009-0.018).
   First person: PovViewmodel.ts:183 castShadow=false on the arms (fret track file): no arm/hand shadow on the guitar at 0.4 m; AO is the only contact cue there.

## Verified OK
(none yet)

## Suspected, unverified
(none yet)

## Engineering results (measured by me)
- Governor simulation (gov/sim.mts, gov/sim2.mts; FrameGovernor.ts bundled with esbuild, synthetic frame times, 10 min each):
  * vsync-capped fast machine 30 Hz: 4 changes in the first 4.0 s (0.85, 0.72, 0.61, back to 1.00/T0), none afterwards; 50/60/144 Hz: 0 changes
    (maxScale 1) or 3 probes up to 1.48 in 12 s (retina). CPU-bound 28 ms: same 4 s trial then 1.00/T0. One hitch of 200/240 ms, five hitches
    of 120 ms: 0 changes. 1.2 s burst of 40 ms frames: one step down for 5 s. 30 Hz cap arriving later on a machine at 0.72/T0: restored to 0.72/T0.
    => cap guarantee holds, no oscillation (failed probes back off 4,8,16..s).
  * LIMITATION (finding G1, minor): tiers are only reached through min scale. Machines whose frame time is not resolution-bound never get a cheaper
    tier: "draw-call bound 19/17.5/14.5 ms per tier at any scale, 60 Hz" ends at 1.00/T0 (30 fps) although minimal would hold 60;
    "fill 10%: 23.5/20.5/17.5 ms" ends at 1.00/T0. Tiers mostly cut shadow passes and draw calls, i.e. exactly what resolution cannot.
  * BUG (finding G2, minor): the probe waits are reset "when the previous probe held" only inside the next probe, which itself still waits the
    long wait. Thermal scenario: load gone at 360 s, first probe 440 s (holds), next 568 s (128 s later), then 572 s. Intended base pace (4 s) comes one probe late.
- Frame cost, software GL 960x600 hall, 4 pages in one browser, interleaved, hand-stepped, 16 frames per cam per page (perf4.cjs, out/perf4_a.json):
  mean ms base/full/reduced/minimal: TPS 532/551/580/527, POV 529/592/520/495, Front 487/612/526/484, Arena 481/587/523/464.
  ratio of means vs base: full 1.04/1.12/1.26/1.22, reduced 1.09/0.98/1.08/1.09, minimal 0.99/0.93/1.00/0.96. min-frame ratios minimal 0.97/1.02/1.02/1.05.
  Noise about +-10% (machine shared). => minimal ~ baseline on software GL. NOT verified on a real GPU.
  Draw calls per frame at GL level, real loop (lazy.cjs): base TPS 188 / POV 161 / Front 219 / Arena 231; trunk full 204 / 172.5 / 235 / 248
  (alternating 176/232 in TPS: stage shadow pass every 2nd frame). NB renderer.info in the baseline excludes its shadow pass (three resets info after it).
  CROSS-TRACK: StageScene.update() in POV costs 15-17.6 ms per frame on trunk vs 1.4 ms baseline (other cams 1.5-2 ms): not from the render range
  (fret track first-person code); to attribute with a CPU profile.
- Programs (lazy.cjs, GL spy): baseline 74 at launch screen / 85 after streaming and play; trunk 82 / 94 (+8 / +9). createProgram/linkProgram/compileShader
  calls after the streaming phase (launch clicks: chars, headwear, shades, both preview tabs, 7 guitars, 3 venues; enter stage; 4 cams; 3 venues;
  8 guitars; POV + 4 guitars; keys + walking; 6 tier switches + 4 cams in minimal): 0 on trunk, 0 on baseline.
- Boot (boot_ab.cjs, fresh browser per boot, alternating, 3 each): baseline 23.6/23.1/24.3 s, trunk 26.2/28.3/25.1 s => +2.8 s (+12%).
  Long tasks during boot: baseline total 13.7-15.4 s (max 1.05-1.33 s), trunk 15.4-20.6 s (max 1.27-1.85 s).
- Spinner (out/spin_sheet.jpg) and launch screen with 7 thumbnails (out/launch_sheet.jpg): render like the baseline, nothing blank.

## Interrupted Dec 25 07:10 UTC — written by the orchestrator
- The owner paused the whole job until the evening; this review was stopped about 50 minutes in. Nothing was
  committed (reviewers do not commit). A successor continues from the notes above: do not redo what is recorded
  as checked. The machine was stopped: no dev servers are running, start yours again; scripts left in this
  directory are yours to reuse.

## Successor (started Dec 25 evening UTC) — continues the review on the LIVE trunk
- Worktree /home/user/shredder/.claude/worktrees/wf_c62a2955-57f-1 reset to wf/look = f559519 (= trunk; render range f29fe67..99e04bf + release
  fixes 4f5c44c..744c919). Dev server 5192 restarted (dev.pid, vite.mjs rewritten for this worktree). Baseline 5173 running (not mine).
- Task: spot-check that F1-F5, G1, G2 fixes hold; then the uncovered ground (launch/spinner/thumbs, tiers, 480 px, motion artefacts,
  rhythm HUD, float-RT fallback, memory, dispose, per-frame allocs, resize/DPR, governor on real loop + hidden tab, code quality, scope).
- New scripts get the prefix s2_ ; pictures go to out2/.

### S2 run 1 (done): deterministic views, baseline 5173 vs trunk 5192 (s2_views.cjs, s2_lib.cjs det(): elapsed 40, beat 0, hype 0.3, palette 0, fresh maps)
- Numbers in out2/before/log_vc.json, out2/after/log_vt.json, log_c.json (encoded luma mean/median, le2 = max channel <= 2/255, dark = luma < 0.04).
  Spot-check F1/F2 HOLDS: hall TPS le2 10.4 % (base) -> 3.8 % (trunk), POV 9.2 -> 1.3, Front 0.2 -> 0.7; mean luma trunk/base: hall TPS 0.118/0.103,
  POV 0.132/0.108, front 0.192/0.147, arena 0.136/0.112, club TPS 0.108/0.098, POV 0.133/0.108, festival TPS 0.133/0.122, POV 0.134/0.114.
  Tiers (hall+festival TPS/POV): mean within 0.014 of full, le2 <= 3.5 %; calls full/reduced/minimal TPS 231/229/220, POV 199/197/188. glError 0.
- Sheets LOOKED AT: out2/sh_play.jpg (3 venues x TPS,POV before|after), out2/sh_wide.jpg, out2/sh_close1.jpg, out2/sh_close2.jpg,
  crops out2/crop_hall_tps_floor.jpg, out2/crop_fest_tps_sky.jpg.
- Eyes: Front/Arena clearly better (volumetric beams, coloured pools toward lamps, grounded lead, riser fascia, rug). TPS/POV: deck has plank
  relief + wear, pools nearly colourless (known), follow-spot lens = flat white disc ~60 px wide at 960 px (6 % of width) in the upper middle of
  BOTH play views. Festival: the follow spot hangs at (0, 9.0, 14.0) with nothing under it (FOH tower is at z=21, roof 4.4 m) -> reads as a full
  moon in the night sky (crop_fest_tps_sky.jpg). CANDIDATE FINDING V1.
- In TPS the lead's own shadow is never in frame (lights in front, camera behind, feet at the frame's bottom edge).

### S2 run 2 (done): launch screen, spinner, thumbnails, rhythm HUD, 480 px (s2_launch.cjs <port> <out> <w> <h>; page screenshots with HUD)
- out2/launch_{before,after}_{960,480}/: spin_00..04 (pct 8/44-53/58-64/75/92-94), launch_look, launch_guitar, launch_*_festival, stage_tps_freeplay,
  rhythm_{tps,pov}_{hall,festival}, rhythm_tps_club. No page errors, no GL warnings except SwiftShader ReadPixels stalls (screenshots).
- LOOKED AT: out2/sh_launch_after_960.jpg, sh_launch_before_960.jpg, sh_spin_960.jpg, sh_narrow.jpg, crop_thumbs.jpg, crop_thumb_zoom.jpg, crop_hud_corners.jpg.
- OK: spinner identical in look at 5 progress values, both sizes; launch screen both preview modes; 7 thumbnails (4 at 480 px, 4th clipped by the
  canvas edge as on baseline), clean antialiased edges, no fringe; rhythm highway readable in TPS/POV in 3 venues at both sizes; nothing blank.
  At 480 px the preview tabs are hidden by CSS on both builds (only 'look' reachable): not render work.
- Minor: festival pylons (vertical LED bars) are white-cored now (were saturated purple/cyan); the chord label "Em" and "Settings" sit on them
  in both builds, the 'm' of Em nearly merges with the white core on trunk (crop_hud_corners.jpg rows 1-4). Camera-dependent, pre-existing overlap.

### S2 run 3 (done): fallback without float render targets (s2_fallback.cjs nofloat out2/fallback)
- EXT_color_buffer_float stubbed to null from an init script (half-float left, as three's PMREM needs it on baseline too). Engine picks 8-bit sRGB
  buffers (type 1009, colorSpace srgb, scene+inset 4 samples), every framebuffer complete, glError 0, 0 console errors, checkFramebufferStatus never
  incomplete. Pictures out2/sh_fallback.jpg (HDR | fallback: hall 4 cams, festival TPS, hype frame, launch screen with 7 thumbs) LOOKED AT: same
  picture; mean luma within 0.001 (hall TPS 0.1178 vs 0.1176), highlight peak p99.9 232 vs 242 (glare a little greyer); no banding at x4 gain
  (out2/crop_fallback_band_x4.jpg). => VERIFIED OK. (multisample stub variant not run: same code path, hdr=false.)

### S2 run 4 (done): frame cost standing vs WALKING, baseline | minimal | full, 3 pages in one browser, interleaved chunks, 40 frames each (s2_walkperf.cjs, out2/walkperf_a.json)
- TPS stand: minimal x1.01 mean / x1.03 med / x0.97 fastest-quarter of baseline (draws 162 vs 188); full x1.19/1.20/1.15.
- TPS WALK:  minimal x1.18 mean / x1.20 med / x1.08 fastest-quarter (draws 220 vs 188); full x1.25/1.20/1.23.
- POV stand: minimal x1.06/1.04/1.06 (133 vs 152 draws); POV walk: minimal x1.07/1.05/1.03 (155 vs 151); full POV walk x1.29/1.32/1.24.
- => the minimal tier is dearer than the baseline while the lead walks in third person (8-20 %, noise ~10 %); known cause (both maps every frame), cost not measured before.
  NB POV update is ~1 ms on trunk now (was 15-17 ms before the fret fixes).

### S2 run 5 (done): memory / resize / DPR / teardown (s2_mem.cjs <port> out2/mem_<port>.json; GL spy + byte estimator per texture/renderbuffer)
- Venue switches 3 -> 13: identical (trunk live tex 225, fb 30, rb 13, buf 917, vao 268, programs 94, geometries 184, textures 221, JS heap 24.3-24.5 MB,
  est. GPU 403 MB tex + 49.9 MB rb). No leak. Baseline likewise flat (tex 201, fb 9, 359.7 + 4 MB).
- 10 resizes in EACH tier (30): 0 mismatches (canvas = css x ratio, scene/haze/bloom/AO targets follow, camera aspect, glError 0); counts flat;
  minimal tier releases the bloom/AO buffers after a resize (fb 19, tex 215).
- DPR 1 -> 2 (same CSS size, and with zoom): canvas stays at ratio 1 on BOTH builds (basePixelRatio is read once): pre-existing, not a regression.
- GPU memory estimate at 960x600 in stage: baseline 363.7 MB (+ the browser's own MSAA back buffer, not counted), trunk full 452.9 MB (+89 MB, +25 %),
  reduced 423.4, minimal 421.4. Shadow maps: 2 x 2048^2 x (RGBA8 + D24) = 64 MB in full, 40 MB in reduced/minimal, baseline 8 MB. Full HD canvas: trunk 522.7 MB.
- Teardown (context kept alive to count): trunk leaves programs 17, tex 55 (18.9 MB: 3 venue HDRIs + templates), fb 3, rb 0, buf 73, vao 0, geometries 0;
  baseline leaves programs 21, tex 56, fb 4, rb 1 (its shadow map), buf 71. => trunk teardown is cleaner than baseline; shadow maps are freed. VERIFIED OK.

### S2 run 6 (done): motion artefacts (s2_motion.cjs out2/motion <parts>; trunk, Front camera unless said)
- F3 spot-check HOLDS: 8 walking + 8 sprinting frames in full and minimal: frame as shown == frame with both maps forced fresh (max diff 2/255, 0 px > 8).
- NEW M1 (jump): the staleness test looks at x/z only. Rock jump = 5.6 m/s, apex 0.9 m, 0.64 s (GuitaristCharacter.ts:141-165, model.position.y).
  Shown vs fresh during the jump at 60 Hz steps: full: every 2nd frame stale stage map, max 44/255, up to 557 px > 8; minimal: 3 of 4 frames max 116-129/255
  with 3000-4000 px > 8 (hero map stale every 2nd frame -> the lead's own body is shaded by where it was), 4th frame 40-47/255, 500-800 px.
  Pictures out2/motion/sheet_jump.jpg (full shown | diff x8 | minimal shown | diff x8) LOOKED AT. Seen in Front/Arena views (TPS: lit side faces away).
- NEW M2 (swim, minimal tier): static scene, only the follow spot's aim moved in 1.5 cm steps (10 steps): per step full (2048, 9 taps) max 13-25/255, 11-22 px > 8;
  reduced (1024, 9 taps) max 22-27, 42-60 px; minimal (1024, 4 taps) max 40-60/255, 254-323 px > 8, 45-55 px > 16; control (same frame twice) max 2.
  The differing pixels are the outlines of the lead's and the mic stand's shadows (out2/motion/sheet_swim.jpg right column) = edges crawl while the lead walks.
- NEW M3 (shaft over silhouettes): bright shaft right behind the lead: outline of hair and shoulder turns into 2-px stair steps (half-res haze buffer, one
  depth test per haze texel). out2/motion/sheet_beam.jpg, crop_beam_edge_x6.jpg LOOKED AT. No leak into the body's interior.
- No peter-panning: shoes, bassist feet, amp base, drum stands, pedalboard, mic base in full and minimal (out2/motion/sheet_peter1.jpg, sheet_peter2.jpg LOOKED AT).
  Stage-map texels (1 cm) show as stair steps on the bassist's shadow on the amp grille in a 1.5 m close-up, clearly in minimal (4 taps): close-up only.
- Mic stand base, full tier: AO smudge is blotchy/sooty in close view (out2/motion/crop_mic_base_full_vs_minimal_x3.jpg) = known item; minimal has none.
- Live loop, 6 venue switches + 6 camera switches (49 frames, per-frame luma hook): no blank frame (min mean luma 28.7/255 = hall TPS), glError 0.

### S2 run 7 (done): governor — reset during the cap trial (NEW G3), simulation + REAL loop
- Code: FrameGovernor.reset() zeroes descentSteps (FrameGovernor.ts:101) but keeps the lowered scale/tier; it is called by ConcertRenderer.resize()
  (every window resize, ConcertRenderer.ts:674) and resetFrameTiming() (tab shown again, StageScene.ts:868). A capped device is never "calm"
  (33 ms > 20.8 ms), so nothing ever probes back up.
- Simulation with the real class (gov2/s2_reset.mts -> node gov2/s2_reset.cjs): 30 Hz cap, one reset T after the start, state after 60 s:
  T 0.1-1.0 s and >= 5.1 s -> 1.00/T0; 1.1-2.0 -> 0.85/T0; 2.1-3.0 -> 0.72/T0; 3.1-4.0 -> 0.61/T0; 4.1-5.0 -> 0.55/T2 (minimal). 40 of 70 offsets end
  degraded; still so after 30 min. Same when a cap arrives later (battery saver at 60 s). 60 Hz uncapped: all 70 end 1.00/T0.
  Baseline governor (gov2/s2_reset_base.mts): same bug for resolution only (0.85/0.72/0.61 for T 1.1-4.0 s, 30 of 70); the floor test added by 2cabc02
  adds the 4.1-5.0 s window that ends at 0.55 + minimal.
- REAL loop with a virtual clock (s2_gov.cjs out2/gov; rAF + performance.now replaced in the page, every frame really drawn, 480x300, 1369 frames, glError 0):
  A capped 30 Hz: 0.85 (1.03 s) 0.72 (2.03) 0.61 (3.03) 0.55/minimal (4.03) 1.00/full (5.03); canvas+scene target 408x255, 346x216, 294x184, 264x165, 480x300.
  B hidden 60 s + shown after the trial (game's own visibilitychange handler): frame cancelled while hidden, no change afterwards. OK.
  C window resize event at 4.3 s: stays 0.55/minimal (canvas 264x165 for a 480x300 window) for the 10 s watched. PINNED.
  D hidden/shown at 2.5 s: walks down again through 0.61, 0.55/full, 0.55/reduced, 0.55/minimal, then "restores" 0.72/full. PINNED at 0.72.
  E 60 Hz + hidden/shown: no change.
- TESTED FIX (gov2/FrameGovernor_fix.ts = trunk minus the line `this.descentSteps = 0;` in reset()): sweep 70/70 offsets end 1.00/T0, cap-arrives-later 70/70,
  slow GPU-bound machine 120/120 end where the run without reset ends; the fix stage's suites: sim + sim2 output identical to trunk, sim3 ALL PASS (19 checks).
- NB a tier change reaches the light rig one frame late (StageScene.update reads engine.qualityTier before engine.render lets the governor change it): harmless.

### S2 run 8 (done): per-frame allocations (s2_alloc.cjs <port>; CDP sampling heap profiler, 128-byte interval, collected objects included, 90 hand-stepped frames per case)
- bytes/frame baseline -> trunk: TPS stand 309 k -> 322 k (+4 %), TPS walk 274 k -> 302 k (+10 %), POV 190 k -> 190 k, Front 314 k -> 326 k (+4 %).
  (absolute numbers include interpreter-tier boxing in this slow headless setup; like-for-like comparison is what counts.)
- The difference is inside three.js: WebGLPrograms.getParameters + cache-key join under ConcertRenderer.renderFrame: 41 k -> 52 k standing, 40 k -> 60 k walking
  = the shadow pass' shared depth material looks its program up again each time casters alternate skinned / plain / instanced; two maps instead of one.
- Own code: StageLighting.ts update: 2.5 kB/frame in the first profiled case (TPS stand), below the top-28 cut (~1.2 kB) in the others; absent on baseline.
  Visible source: StageLighting.ts:864-867 `for (const [rim, base, first] of [[...], [...]] as const)` builds three arrays + iterators every frame
  (baseline's update had no such loop). ConcertRenderer.renderFrame / PostEffects.render / FrameGovernor.sample: no own allocation in the profile.
- Pre-existing and not render work: GuitarStrap.wrapChain 39 kB/frame, GuitarHoldPose.measureForwardShift 12 kB (both builds).

### S2 run 9 (done): cheap changes tried at RUN TIME only (s2_cand.cjs out2/cand; product untouched), pictures LOOKED AT
- Follow-spot flare (wrap of writeGlow for lens 8): size term 1.15 -> 0.5 (and gain 0.9) turns the white disc into a lamp with its beam; 0.35/0.5 smaller still.
  out2/sh_cand_flare.jpg rows 1-2 (ref | 0.5 | 0.35), hall TPS + POV. Festival with a truss tower mocked under the lamp (row 3): reads as a spot tower, not a moon.
- Deck pools from the stage side: after RE_Direct in the floor-spot loop add the moving head's DIFFUSE light against a neutral albedo
  `reflectedLight.directDiffuse += directLight.color * nl * RECIPROCAL_PI * (vec3(top) * K - d)` (top = brightest channel of material.diffuseColor, d = diffuseColor).
  K=1: pools visible again in TPS; K=2: about as vivid as production's blobs, planks' relief kept (out2/sh_cand_pool.jpg: baseline | trunk | K=1 | K=2 for hall
  TPS, POV, Front, Arena; festival + club TPS; full-size out2/cand/poolN2_hall_tps.jpg). Front/Arena stay in range: mean luma +0.005, clip share unchanged (0.11 %).
  Same program (the deck already has its own), a few operations per deck pixel.
- AO near field (known mic-stand smudge): epsilon in the estimator's denominator (PostEffects.ts:187 `vv + 0.004`) -> 0.02 halves the smudge, 0.04 removes it;
  contact under the lead's shoes stays (out2/sh_cand_ao.jpg: ref | 0.02 | 0.04 for mic base, feet, POV).
- Guitar: the strat is ONE material (map + roughness map + metalness, 18.6 k tris) + 2 small ones: a clearcoat cannot be given to the body alone without a mask.
- G3 picture: out2/sh_g3_pinned.jpg (normal | 0.55 scale + minimal tier upscaled): visibly soft.

### S2 run 10 (done): spot-checks F4, G1, G2; fallback variant 2
- F4 HOLDS (s2_f4.cjs out2/f4): Front hall, AO on / AO off row medians: rows 436-446 = 1.00, rows 510-526 = 0.979-0.99 smooth, no row dips > 0.04 below rows 4 away.
- F5 HOLDS by eye: mic stand pole casts a thin continuous shadow (out2/motion/sheet_swim.jpg, sheet_peter1.jpg).
- G1/G2 HOLD (reviewer scenarios against the trunk class, gov2/trunk_sim2.txt, trunk_sim.txt): draw-call bound 19/17.5/14.5 ms ends 1.00/T2 with probes backing off
  (28, 45, 78, 143, 272 s); thermal: load gone at 360 s, probes at 440, 444, 448 s (4 s apart). gov2/trunk_sim3.txt: 20 PASS, 0 FAIL (fix stage's checks).
- Fallback 'nomsaa' (getInternalformatParameter stub: 2 samples for R11F_G11F_B10F): 8-bit sRGB path taken, same means as 'nofloat', no errors.

### S2 run 11 (done): NEW V2 — AO halo around the FIRST-PERSON hand (full tier only)
- First-person view, hall, 960x600: on the white pickguard round the picking hand a grey halo with a blocky outline and a saw-tooth band along the hand's
  upper edge; reduced and minimal (no AO) and baseline are clean. out2/crop_pov_pick_hand_x4.jpg (baseline | full / reduced | minimal),
  out2/crop_pov_hands_x2.jpg, out2/aopov/sheet_pov_hand_x3.jpg (AO off | shipped / radius variant | near-fade variant). LOOKED AT.
  Numbers (same frame AO on vs off, grain off): in the 320x190 px box round the hand 26 % of pixels darkened > 10 %, 18 % > 25 %, min ratio 0.05;
  ratio along one row across the halo 0.70 0.78 0.93 0.30 1.00 (4 px apart) = the teeth.
- Same thing in a third-person close-up at 0.8 m: out2/crop_hand_x3.jpg (baseline | trunk).
- Cause (PostEffects.ts:173-191): near the camera the AO disk is clamped to 56 depth texels (AO_MAX_RADIUS_TEXELS x AO_DOWNSCALE) = ~5 cm at 0.45 m, but the
  falloff still uses the 0.42 m world radius, so every tap counts fully up to a hard cut 56 px from the occluder; the 4x4 rotation pattern shows as teeth and
  the half-resolution buffer as blocks (bilinear upsample, not depth-aware).
- TRIED at run time (s2_aopov.cjs): (a) falloff radius follows the clamped reach: artefact gone, but contact under the lead's shoes at ~1.8 m gets weaker;
  (b) `fade *= smoothstep(0.35, 1.2, -p.z)` after the far fade (PostEffects.ts:190): artefact gone in first person and in the 0.8 m close-up, feet/Front view
  unchanged (out2/aopov/sheet_variants_third.jpg: shipped | a | b). => suggest (b).

### S2 run 12 (done): context loss / restore, first person looking down; walking cost repeated
- WEBGL_lose_context lose + restore on the live loop (s2_ctx.cjs <port> out2/ctx): baseline and trunk both resume (first frame 10.6 s / 11.8 s after, shaders
  recompiled), both darker afterwards (mean 0.105 -> 0.078 baseline, 0.122 -> 0.105 trunk: environment map gone in both), glError 0, no exceptions; trunk has
  flare, haze and deck back. out2/ctx/sheet_ctx.jpg LOOKED AT. => no regression.
- First person, pitch -0.55 (looking down): lead's contact patch on/off gives the same picture (mean 0.1876 both): patch not in view.
- Walking cost again, 2 pages, 80 frames each (out2/walkperf_b.json): TPS stand minimal x1.00 mean / 1.01 med / 1.00 fastest quarter; TPS WALK minimal x1.07 / 1.07 / 1.06
  (212 vs 180 draws). With run A (x1.18 / 1.20 / 1.08, 40 frames, 3 pages): walking in the minimal tier is 6-20 % dearer than baseline on software GL.

## SUCCESSOR FINAL LIST (Dec 25, all runs done, dev server stopped)
New findings (evidence above): G3 governor reset during the cap trial (major, tested 1-line fix); V2 AO halo round the first-person hand in the full tier
(major, tested fix b); V1 follow-spot disc + festival lamp in mid-air (tested flare size, tower mock-up); P1 deck pools from the stage side (known; tested
neutral-albedo term K=2); M1 jump shadow lag; M2 minimal-tier shadow edge crawl; M3 shaft stair steps on silhouettes; W1 walking in minimal 6-20 % dearer than
baseline; MEM +89 MB GPU memory; A1 mic-stand AO smudge (known; epsilon 0.02-0.04 tested); Q1 per-frame array literal in StageLighting.update;
Q2 duplicate DrumKitBuilder import in StageScene.ts:20/28; Q3 unnamed tuning numbers in new shader/flare code; H1 festival pylons white under the chord label.
Verified OK: F1-F5, G1, G2 hold; fallback without float targets / without their multisampling; memory flat over 13 venue switches and 30 resizes in 3 tiers;
teardown cleaner than baseline; no blank frame on venue/camera switches; launch screen, spinner, thumbnails, rhythm HUD at 960 and 480 px; tiers alike;
context loss; scope (render commits touch only look-track files + 2 small StageScene hunks, 1 line AssetLoader, GuitarDetail roughness scale).
- P1 numbers (deck band = rows 430-600 of the third-person frame; share of pixels with chroma max-min > 60/255): hall baseline 14.3 % -> trunk 4.4 % -> K=2 17.2 %;
  festival 15.4 % -> 1.0 % -> 25.0 %; club 43.1 % -> 52.8 % -> 56.7 %. Mean chroma hall 42.2 -> 33.1 -> 41.1, festival 33.1 -> 21.7 -> 36.0.
- Follow-spot disc size at 960 px: pixels >= 200/255: hall TPS 1320 px (41 px across), POV 2020 px (51 px); with halo >= 120/255: 59 / 69 px.
  With the size term 0.5: 368 px (22 px) and 848 px (33 px).
- Dev server 5192 stopped (all three vite processes of this review); baseline 5173 untouched. Worktree clean (no product edits, no commits).
