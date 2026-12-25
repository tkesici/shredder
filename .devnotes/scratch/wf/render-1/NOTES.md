# render-1 NOTES (track look, port 5191)

## State
- 2026-12-24: started. No earlier work found for this stage (wf/look == f29fe67; scratch dir held only a
  stale vite.mjs pointing at a vanished worktree). Worktree: /home/user/shredder/.claude/worktrees/wf_bbcc8647-64a-1
- Dev server: port 5191, pid in dev.pid, config vite.mjs (rewritten for this worktree).

## Done
(nothing yet)

## Next
- read pipeline code, take baseline numbers + pictures on 5173, design pipeline.

## Checkpoint 1 (commit "Render the stage through an HDR pipeline with quality tiers")
Design decisions (all measured/justified in this file as work goes on):
- Always-offscreen HDR pipeline: scene -> MSAA(4) R11F_G11F_B10F target w/ depth texture -> [AO half-res] -> [haze/beams half-res]
  -> [bloom pyramid 5 levels] -> output pass (ACES same fit as three, grade, vignette, grain+dither) -> canvas.
  Reason: three compiles a different program per (tone mapping, output colour space) = per "canvas vs render target".
  Rendering the stage to both would double the ~60 stage programs. So NOTHING lit draws to the canvas any more;
  canvas context is antialias:false (saves the canvas' own MSAA buffers + resolve bandwidth).
- Boot spinner + guitar thumbnails go through engine.renderInset(scene, camera, rectCssPx, exposure): small MSAA RGBA16F target,
  then "inset develop" pass blends it premultiplied over the canvas. main.ts BootSpinner edited minimally (compile via
  engine.createPrograms, draw via renderInset).
- LDR fallback when float MSAA is unsupported: SRGB8_ALPHA8 targets (hardware linear blending), bloom has nothing to bloom.
- Tiers: full (AO+bloom+grain, shadows 2048/2048, stage shadow every 2nd frame), reduced (no AO, 1024 maps),
  minimal (no AO/bloom/grain, stage shadow every 4th frame). MSAA count and buffer formats identical in all tiers (no PSO churn).
- FrameGovernor: tiers added (tierCount ctor arg). Resolution first, tier only at min scale; cap guarantee restores scale AND tier;
  failed tier probe reverts immediately; a probe that held resets probe waits to base; one failed probe doubles wait once.
  Simulation: S/wf/render-1/gov.mts (esbuild -> gov.cjs).
- Beams: closed-form Gaussian shaft integral (erf) in the haze pass, clipped by scene depth => soft depth fade, no ray march.
- Shadows: follow spot = hero shadow (tight, per-frame), key directional = stage map fitted to deck (interval refresh).
- Warm-up: all lit programs compiled under an RT (sceneWarmTarget 4x4 with identical formats); post passes compiled with their real
  target kind; warmDraw draws into the 4x4 twins and finally one full frame scissored to 1 px of the canvas.
- Free-camera test renders must call s.engine.render(cam, performance.now()) (rl.cjs view()); r.render(scene, cam) straight to the
  canvas still works but compiles canvas variants on the fly and misses haze/post.

Numbers so far (software GL 960x600, hall): baseline frame ms TPS 517 / POV 600 / Front 567 / Arena 500; calls 188/161/219/231;
tris 664k/619k/762k/791k; programs 85 in stage (74 at launch screen appear); boot ~21-27 s.
New (untuned): boot 21.8 s, programs 92 in stage.

## Next
- tune beams (too foggy/wide), check AO, shadows close-up, programs (+7: find the extra one), perf per tier
- shadow filter override (cheap taps for minimal), contact decals, materials (deck wear, riser, props, guitars), film look per venue

## Interrupted Dec 25 01:57 UTC (usage cap) — written by the orchestrator
- The predecessor was cut off mid-work. Its uncommitted changes were saved as the last commit on wf/look
  ("Checkpoint work in progress (interrupted, unverified)"): `git show --stat HEAD`. It type-checks, but it was not
  finished or verified: read that diff first and decide what it was in the middle of (see "Next" above).
- The machine was restarted: no dev servers are running, start yours again. The baseline server on port 5173 is back.

## Successor session (started Dec 25 ~02:00 UTC)
- Worktree is now /home/user/shredder/.claude/worktrees/wf_bbcc8647-64a-01 (reset to wf/look = b69edef). vite.mjs rewritten for it; dev server pid in dev.pid.
- Read the whole diff f29fe67..b69edef. The WIP checkpoint holds: per-venue FilmLook (setFilmLook), deck wear map (roughness, uv1),
  contact-shadow decals, drum rug + riser fascia, guitar mapRoughnessScale, multiply-blended floor pools, mood retune. tsc clean.
- First look at WIP (out/c0_a..d.jpg, out/c0_venues.jpg; before = out/b0 + base/existing_venues.jpg): boots in 20 s, 93 programs, no console errors.
  Problems seen: (1) beams too dense: a shaft between camera and bassist washes her out; festival TPS is a full-screen purple/green fog when
  a shaft crosses the eye; (2) mic-stand contact decal far too big/dark; (3) wear scuffs read as black cracks, spike crosses too black;
  (4) white glow under the PA clusters in stage_top (to identify); (5) hall TPS/POV: room beyond the crowd is black.
- Numbers on WIP (perf_ab.cjs, both browsers side by side, 960x600 software GL, hall): minimal/baseline frame-time ratio
  TPS 1.00, POV 1.00, Front 0.92, Arena 0.96 (calls 165/138/197/209 vs 188/161/219/231; tris 550k/505k/648k/677k vs 664k/619k/762k/791k).
  full/baseline 1.11 / 1.22 / 1.25 / 1.29 (calls 232/196/264/276, tris 740k/671k/838k/867k). Re-measure at the end.
- New scripts: regress.cjs (cams/venues/guitars/chars rounds: memory + lazy links), lazywho.cjs (names every program linked outside
  renderer.compile and diffs its cache key against the nearest program).
- FOUND (also in baseline): three's shadow pass copies caster.map/alphaMap/alphaTest/side onto its shared depth material and those are in
  the program key, so depth programs were compiled on first use (2-4 at boot inside warmDraw, 1 at a guitar switch during play; baseline:
  2 at boot + 1 at "ibanez"). FIX (commit e0d3ab6): stand-ins mirror that state (key side:mapChannel:alphaMapChannel:alphaTested).
  lazywho now reports only PMREM's two programs (boot, pre-existing in baseline).
- Inset pass program now compiled with the first createPrograms batch; BootSpinner draws no inset before the strat is there.
- Deck wear map now addressed via uv0 + texture.repeat (no uv1 program variant): deck shares the concrete floor's program.
- Programs after boot+all guitars/venues/chars: 93 (baseline same script: 86) => +7.
- Memory over 2 rounds of venue/guitar/character switches flat from round 1 on (201g 211t).
- Added ConcertRenderer.setQualityTier(tier|null) (runtime pin / back to governor); FrameGovernor takes an initialTier.
- Commit e993b8c (published): beams reworked (thinning = (lens r / r)^2 at the middle of the lit stretch, haze layer thin at the floor/full
  from 4 m up, column cap 1.5 m, forward scatter 0.8, mover gain 7, wash 3); floor pools are now 6 spot lights evaluated ONLY in the deck
  material (StageLightRig.illuminateFloor -> onBeforeCompile, cache key 'floor-spots', +1 program) instead of overlay quads; lead contact
  patch (instanced quad in the rig); follow spot has fixture + lens + faint shaft (visible from TPS/POV as the lamp at the back of the house);
  fog colour = venue haze colour + rig.hazeGlow, indoor fog denser (hall .024, club .03); decals + wear scuffs toned down;
  STAGE_MARKS (mic stand, bassist, riser z) live in StageLighting; club follow spot moved behind the arena camera.
- MERGE SAFETY: wf/fret edits GuitarDetail.ts (profiles, analyzeGuitar), StageScene.ts imports (after lines 5 and 18) and AssetLoader spec.
  My hunks are kept away from theirs (profile lines restored, StageScene imports only touch line 24). `git merge-tree --write-tree HEAD wf/fret`
  is clean as of e993b8c. Re-check before finishing.
- PovViewmodel (not mine) sets castShadow=false on the first-person arms. Forcing it on in a test (probe.cjs povshadow) shows no artefacts
  and almost no visible change (follow spot comes from the front): out/c3_povcrop.jpg. Recommend to the owner, do not edit here.
- Pictures so far: out/c1_a/b/c.jpg (after beam/pool rework), out/c3_a.jpg (material close-ups), out/c4_venues.jpg (3 venues x 4 cams).
- "White glow under PA" in stage_top = specular highlight of the house point light on the lowest grille seen from above; not visible from game cameras.
- Commit feaa707 (published): own shadow filter in the PCF_SOFT branch: 9 taps (2-texel box, coverage weights) when shadow.radius >= 0.5,
  4 taps otherwise; three's 16-tap code is cut out. Stage map 2048 in ALL tiers (STAGE_SHADOW_MAP_SIZE); tiers: full hero 2048/9-tap/every
  frame + stage 9-tap/every 2nd; reduced hero 1024/9-tap + stage 4-tap/2nd; minimal hero 1024/4-tap/2nd + stage 4-tap/4th.
  4-tap stage filter shows 0.9 cm steps only in close-ups nearer than ~2 m to the backline (out/t2_shadow_crops.jpg), not from game cameras.
- BOOT (boot_ab.cjs, both builds side by side): baseline 18.7-21.5 s, track +3.0..3.7 s before, +1.9..2.6 s after clipping the closing warm
  frame to 1 px (sceneTarget/hazeTarget scissor) and warm batches with 4x4 shadow maps. Milestones: createPrograms +1.0-1.4 s (83 vs 75
  programs at launch), scene warmDraw +0.6..2.7 s. warmDraw JS time is only ~70 ms; the wall time (10 s) is the GPU process JIT-compiling
  each program on first draw (SwiftShader), i.e. proportional to number and size of programs. Temporary instrumentation removed.
- Smoke (out/s2_sheet.jpg): boot spinner, launch look + guitar preview and the 7 thumbnails render like the baseline.
- Tier sheet: out/t1_tiers.jpg (before the filter change), shadow crops per tier: out/t2_shadow_crops.jpg.
- Perf (before filter change): minimal/baseline 0.97/0.97/1.03/0.96, reduced 1.11/1.11/1.09/1.00, full 1.23/1.17/1.25/1.32. RE-MEASURE at the end.
- Governor sim (gov.mts -> gov.cjs, path fixed): 30 fps cap restores scale 1/T0 after the 3-step trial; tiers only after min scale.
## Next (in order)
1. regress.cjs incl. tier switching (lazy links, memory flat), teardown/dispose check.
2. texture generation time at boot (CDP profile: StageTextures functions).
3. final evidence sheets: before/after 3 venues x 4 cams (identical cameras), close-ups; numbers table per tier (perf_ab with means).
4. full diff review (comments, constants, leftovers), tsc, build, merge-tree check vs wf/fret, final commit, stop dev server.
