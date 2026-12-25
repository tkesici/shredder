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
