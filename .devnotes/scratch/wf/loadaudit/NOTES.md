# loadaudit — working notes (the only memory that survives an interruption)

Stage: read-only loading audit of /home/user/shredder @ f29fe67. Deliverable: PLAN.md in this directory
(written section by section) + structured summary.

## State (update as you go)

- [x] Live response headers captured: `hdrs.sh` -> `live/headers.txt` (run 1 by predecessor, 14:06).
- [x] Offline GLB inventory: `glbinfo.cjs` -> `out/glb.txt`, `out/glb.json`.
- [x] Production build in `rel/dist` (hashes identical to live: index-D-_DN2VK.js, three-C_yWNlos.js, index-BZ6c3Ozg.css).
- [x] `probe.js` written (init script wrapping GL calls; `window.__probeOpts = {sync:true}` adds a blocking
      round trip after each link/upload/draw). NOT yet run by predecessor — no output existed.
- [ ] Source read (main.ts, ConcertRenderer, AssetLoader, StageScene, ...)
- [ ] Probe runs (dev 5173 and/or rel/dist via http.server)
- [ ] Program dump + clustering
- [ ] PLAN.md sections

## Facts so far

- Live site: HTTP/2, Cloudflare in front of GitHub Pages. HTML `max-age=600`, zstd. JS/CSS gzip (not brotli
  on the first probe), `max-age=14400` (Cloudflare browser TTL for cacheable extensions). `.glb` and `.hdr`:
  `cf-cache-status: DYNAMIC` (not cached at the Cloudflare edge, proxied to GitHub/Fastly each time),
  `max-age=600`, gzip. webp/png: cacheable at CF, `max-age=14400`, no compression.
- Wire sizes (gzip) are in live/headers.txt; raw sizes in `public/`.

## Run 1 (dev 5173, async probe, 1280x720, profiler on) — out/dev_async.json, .boot/.settle.cpuprofile, out/dev_async.log
- Tools: `run.cjs` (runner; flags in its header), `probe.js` (init script), `analyze_profile.cjs`, `analyze_programs.cjs`.
- **KHR_parallel_shader_compile is NOT exposed here** (ANGLE Vulkan on SwiftShader): glInfo.parallelCompile=false. The game
  therefore takes the "finish each program in its own task" branch of ConcertRenderer.createPrograms (line 198-201); the
  parallel-link path real GPUs take is never exercised on this machine.
- launch at 21.97 s (74 programs, 186 GL textures, 338 MB texture alloc by probe accounting, 35 long tasks sum 12.8 s max 1.2 s).
- buttons enabled at 58.8 s (streaming of 6 guitars + 3 chars + 2 venues takes 37 s more here; 85 programs then).
- Nothing compiles after that: char switches, enter stage, 4 cams, 7 guitars, 3 venues all stay at 85 programs.
- Frame cost (software GL): launch 'look' 900 ms/frame with 222 draws; without the 7 thumbs 796 ms, 201 draws (thumbs = 104 ms, 21 draws,
  7 extra render passes); launch 'guitar' 712 ms; stage TPS 871 ms/188 draws; POV 788 ms/161 draws.
- Boot profile (22.96 s): idle 0.09 s, native "(program)" 19.7 s, GC 0.08 s, JS 3.07 s. JS: compileEach 1.35 s (1.1 s of it blocking
  program queries), uploadTextures 0.31 s, spinner tick 0.25 s, StageScene ctor 0.16 s, loadCompleteStageBundle 0.21 s
  (normalizeGuitar 79 ms for 7 guitars, prewarmStageTextures 65 ms), warmDraw 0.11 s. CPU prep is NOT the problem; GPU process is.
- Run was far too long (4 min) because clicks wait on rAF at ~1 fps. Use fewer steps per run.
- static server for rel/dist on 127.0.0.1:5190, pid in http5190.pid (KILL AT END)

## Runs 2-6 (all 1280x720, software GL; timings vary ±20 % with other agents' load — loadavg is stored in each JSON)
- out/prod_async.json (prod build via python http.server :5190; boot,settle,enter): launch-dom 23.74 s, painted 24.65 s,
  buttons enabled 69.97 s. Phases: downloads+parse end 1.74 s, CPU prep to 2.62 s, stage built 3.08 s, GPU warm-up 3.08→23.74 s.
  73 programs before launch, 85 after streaming. 27 requests / 11.37 MB decoded before launch. 70 long tasks, sum 14.5 s, max 1.36 s.
- out/prod_sync_flushonly.* : first sync attempt used gl.finish(), which Chrome implements as a flush → useless. Ignore.
- out/prod_sync.json (+ .costs.json via analyze_sync.cjs): TRUE round trips (1-px readPixels after every draw; texture forced
  complete after upload/mips). Per program here: link+first query ~18 ms (lit) / 7 ms (depth); FIRST-USE DRAW ~190-400 ms per
  stage-rig lit program (avg ~250), ~115-210 ms per thumb-rig program, 50-90 ms basic/shader, 20-85 ms depth.
  Sum for the 73 boot programs: link 1.1 s + first use 14.0 s = 15.1 s. Textures: ALL uploads+mips = 0.56 s GPU + 0.30 s call
  (1024² sRGB+mips 17 ms, 1024² linear+mips 5 ms, 512² 2-4 ms). => programs are ~95 % of GPU warm-up here, textures ~5 %.
- out/e1.json (dev; per-view program use, analyze_views.cjs): first screen (launch look, crowd culled, no thumbs) needs 41 of the
  73 programs = 9.3 s of the 15.1 s; thumbnails +10 programs (1.65 s); crowd +14 (3.56 s; needed on Enter Stage);
  never drawn by any view: 3 spinner + 3 depth (#54,#55,#60) = 0.41 s. Entering the stage / POV / front / arena adds nothing else.
  CROWD IS NOT CULLED ON THE LAUNCH SCREEN (crowd.root.visible stays true in default 'look' view, and in front cam): the
  plane-only Frustum.intersectsBox gives a false positive for the wide box behind the camera. 43 draws + 327k tris per frame wasted.
- out/prod_boot_a.json vs out/prod_boot_nospinner.json (probe ablation --opts '{"noSpinner":true}'): launch 22.8 s vs 16.3 s;
  warm-up 20.5 s vs 14.8 s. THE SPINNING BOOT GUITAR COSTS ~5.7 s (28 %) OF BOOT ON SOFTWARE GL (236 frames rasterised by the
  same GPU process that compiles). On a real GPU that cost is ~0. Warm-up without spinner (14.8 s) = sum of program costs (15.1 s):
  the model "GPU boot time here = Σ per-program cost + spinner frames" closes.
- GPU textures at launch: 186 GL textures, 323 MB incl. mips (245 MB uploaded): 28 × 1024² (149 MB; 18 of them = the six
  unselected guitars, 96 MB, only used for 216×104 px thumbnails), 74 × 512² characters (99 MB; 44 of them crowd), 6 × 1024² stage
  PBR (32 MB), PMREM 2 × 768×1024 RGBA16F (12 MB), shadow 1024² (4 MB), 39 bone textures (one skeleton PER SKINNED MESH after
  SkeletonUtils.clone → 39 bone-texture uploads per frame).
- Repeat pairs (prod, boot only): baseline reveal 22.8 / 21.1 / 22.6 s (prod_boot_a,b,c; + 23.7 in prod_async) ;
  noSpinner 16.3 / 13.6 / 16.3 s (prod_boot_nospinner,2,3). Spinner = ~6 s (27-30 %). Machine load (other agents) moves a run by ±15 %.
- Wire bytes (live gzip): before launch 9.35 MB (code 0.25, favicon 0.17, assets 8.93) ; after launch 3.24 MB.
  First-screen assets only (strat, bass, anim, lead, band, props, 6 stage textures, hall HDR) = 5.60 MB; thumbnail-only guitars
  (sunburst, ibanez, acoustic, 12string, classical) 2.02 MB; crowd 1.32 MB.
- GPU texture split after streaming (three dump 'settled', MiB incl. mips): first screen 149 (15×1024², 50×512²) ; POV rig +2.7 ;
  hidden +2.7 ; crowd +45.3 (35×512²) ; five thumbnail-only guitars +102.7 (19×1024²) ; render targets/env/bones ~14.
- three r174 facts checked in source: WebGLShadowMap.getDepthMaterial overwrites side/map/alphaTest on the shared depth material
  (and on customDepthMaterial) from each caster → depth program variety by draw order; transparent+DoubleSide materials are
  compiled and drawn twice (FLIP_SIDED + normal) unless material.forceSinglePass.

## PLAN.md progress
- [x] 0 summary  - [x] 1 method  - [x] 2 timeline  - [x] 3 programs  - [x] 4 cost model  - [x] 5 real machine  - [x] 6 options
- [x] 7 metrics  - [x] 8 open questions
- out/e2.json (prod; probe ablation launchFrameSkip=4: after reveal only every 4th rAF frame reaches the GPU): reveal 21.3 s,
  buttons enabled 31.3 s → streaming phase 10.1 s instead of 37–46 s. Launch-screen frames are what makes background work slow here.
- Headwear (beanie, cap, swept) and shades compile NO new program after streaming (85 stays): hats are plain double-sided rigid
  Standard = same program as the Les Paul fret wire (#73); shades lens = clearcoat #5. If U4 removes #73, hats need their own warm-up.
- hdr_downscale.py (offline): 512×256 HDRIs gzip to 375 / 339 / 378 kB (from 1433 / 1358 / 1519 kB); 256×128: ~95 kB.
- Verified: all 21 long tasks >250 ms before reveal contain program first draws; the 2 longest (1.36 s, 1.28 s) are warm-draw batches with 9 and 7 first uses → option 6.16 (one new program per batch). Warm-up sub-timeline (prod_async): links until 9.0 s, uploads until 10.8 s, stage warm draws 10.8–22.6 s, thumbs 22.6–23.2 s.

## DONE (PLAN.md complete: sections 0-8, appendices A, B)
- Final review pass done; numbers in PLAN.md match the analysis scripts' current output (analyze_sync: 14.97 s for 73 programs).
- Remaining before finishing: kill static server (http5190.pid), return structured summary.
- static server on 5190 stopped (pid 2997). Nothing else was started by this stage.
