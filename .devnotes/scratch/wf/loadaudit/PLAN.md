# Shredder — loading audit and optimisation plan

Baseline: commit `f29fe67` (= production; the built file hashes `index-D-_DN2VK.js`, `three-C_yWNlos.js`,
`index-BZ6c3Ozg.css` are identical to the live site). Read-only audit; nothing in the repo was changed.
All paths below are absolute or relative to `/home/user/shredder`. Line numbers are those of `f29fe67`;
three other tracks are merged before this plan is implemented, so **locate code by function name and
re-run the inventory first** (section 7 says how).

`S` = `/tmp/claude-0/s/767637191183/scratchpad`. Tools and raw data are in `S/wf/loadaudit/`
(appendix A). "Not verified" marks every statement that is not backed by a measurement made here.

Contents: 0 summary · 1 method · 2 boot timeline · 3 shader programs · 4 cost per program and texture ·
5 what a real machine pays · 6 options · 7 how to prove an improvement · 8 open questions ·
A tools and data · B all 85 programs.

---

## 0. Summary

**Where the time goes here.** On this software-GL machine the production build reveals the launch
screen after 21–24 s (median 22.7 s). Downloads and parsing are 7 % of that, CPU preparation and stage
construction 6 %, and **87 % is the GPU warm-up**. Inside the warm-up, measured with real GPU round
trips: 73 shader programs cost 15.0 s (lit programs 0.25–0.29 s each, almost all of it on their first
draw), all 187 texture uploads with their mip chains 0.9 s, and the spinning boot guitar ~6 s.

**Findings that change the picture.**

1. The spinning Stratocaster on the boot screen costs **27–30 % of the boot on software GL** and
   nothing on a real GPU (three alternating pairs: 22.7 s with it, 16.3 s without). Part of last round's
   "17 s → 20 s" is this artefact. Software-GL wall time must be compared with the spinner dropped.
2. `KHR_parallel_shader_compile` does not exist here, so the code path real GPUs take (parallel
   linking, `whenProgramsLinked`) has never been exercised by any test of this project. Players'
   browsers run it; nobody has observed it.
3. Only **41 of the 73 programs** are drawn by the first screen. The crowd (14), the seven dock
   thumbnails (10, on their own light rig), the spinner (3) and three unused shadow variants are
   compiled first for nothing the player sees yet; the same holds for 2.0 MB of five guitars' files and
   103 MiB of their textures (shown as 108×52 px thumbnails), and 1.3 MB / 45 MiB of crowd.
4. A disciplined material set needs **about 25 programs instead of 85** (20 instead of 46 before the
   first screen). The 60 others exist because of three light rigs, per-source-material crowd bakes,
   maps present on one material and not its sibling, mixed sidedness, two-pass blended materials, and
   shadow depth variants that depend on draw order.
5. The crowd is **not culled on the launch screen** (the frustum test accepts a wide box behind the
   camera): 43 draws and 327 000 triangles per frame, more than half the frame's geometry.
6. "Prewarmed" assets still hitch: `prewarmAsset` links and uploads but never draws, and where the
   driver compiles at first draw (here: 0.2 s per program) the cost lands on the switch (first frame
   with the Les Paul 1.8 s instead of 0.9 s).
7. After the reveal the remaining preparation is throttled by the launch screen's own frames: 12
   programs take 37–46 s here; 10 s when three of four frames are dropped.
8. CPU-side preparation (guitar analysis, crowd bake, procedural textures) is ~0.2 s in total. It is
   not worth a worker.
9. Network: 9.35 MB on the wire before the first screen (7.5 s at 10 Mbit/s, 1.5 s at 50, 0.4 s at
   200); 5.6 MB of it is what the first screen needs. `.glb` and `.hdr` are never cached at the
   Cloudflare edge and expire in the browser after 10 minutes; assets cannot start downloading before
   the JavaScript has run; the favicon is 166 kB.

**What to do, in order** (section 6): (1) make the boot measurable on real hardware; (2) thumbnails as
images and guitars on demand; (3) crowd culling fix, one crowd material, pinned depth materials;
(4) reveal after the first-screen set and prepare crowd and everything else behind the launch screen,
with a gated "Enter Stage" and paced launch-screen rendering; (5) unify the remaining material
classes; (6) preload hints, favicon, smaller HDRIs. Predicted counts before the first screen: programs
73 → 23, wire bytes 9.35 → 4.8 MB, texture memory 323 → 162 MiB; predicted spinner-less reveal here
16.3 → about 5.5 s. These are model predictions from measured per-item costs; nothing was built.

**What is not known.** How any of this behaves on a real GPU (issue #7). Counts transfer; seconds do not.

---

## 1. How the numbers were obtained, and what they are worth

- Machine: 4 cores, no GPU. Chromium (Playwright 1.63) with `--use-angle=swiftshader`; WebGL reports
  `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`. Viewport 1280×720,
  device pixel ratio 1, MSAA 4×.
- Two servers: the baseline dev server (port 5173, unbundled, `import.meta.env.DEV`) for everything that
  needs `window.__shredder`, and a production build of the same commit served by `python3 -m http.server`
  (port 5190, HTTP/1.0, no compression) for timings.
- An init script (`probe.js`) wraps the WebGL2 context: every program (with the `#define`s and light-array
  sizes parsed out of its source), every texture allocation / upload / mip chain, buffers, draws per
  program and framebuffer, long tasks, animation-frame gaps, resource timing, and the boot phases read
  from the boot screen's status line. The launch-screen reveal is marked by a `MutationObserver` in the
  same task that removes `hidden` from `#launchScreen` (a poll is up to 0.9 s late here).
- **`gl.finish()` is only a flush in Chrome**, so it cannot be used to time GPU work. The "sync" runs
  instead read one pixel back (`readPixels`) from the framebuffer just drawn to after every draw, and
  after every upload / `generateMipmap` attach the texture's smallest level to a scratch framebuffer and
  read it. That forces the GPU process to finish the work and attributes it to one program or texture.
- CPU profile: CDP `Profiler`, 0.5 ms sampling, split by boot phase (`analyze_profile.cjs`).

Three facts decide how far these numbers can be trusted:

1. **`KHR_parallel_shader_compile` is not exposed by this software GL** (`glInfo.parallelCompile = false`).
   The game therefore always takes the serial branch of `ConcertRenderer.createPrograms`
   (`src/engine/ConcertRenderer.ts:198-201`: `programs[i].getUniforms()` right after each `compile`).
   The branch every real GPU takes (create everything, upload textures while the driver links on its
   own threads, then `whenProgramsLinked`) **has never run on this machine**. Its behaviour on real
   hardware is not verified by anything here or in the previous round.
2. **Wall time here is shader work plus the boot spinner.** Three alternating pairs of production boots:

   | run | reveal (s) | GPU warm-up phase (s) | spinner frames drawn | loadavg start→end |
   |---|---|---|---|---|
   | baseline a / b / c | 22.8 / 21.1 / 22.6 | 20.5 / 18.9 / 20.5 | 236 / 218 / 218 | 0.2→1.0 / 0.6→1.0 / 1.4→1.8 |
   | spinner's clear + draws dropped in the probe | 16.3 / 13.6 / 16.3 | 14.8 / 12.2 / 15.0 | 0 | 1.0→1.4 / 0.0→0.6 / 1.0→1.4 |

   The spinning Stratocaster of the boot screen is rasterised on the CPU by the same GPU process that
   is compiling shaders: it costs about **6 s (27–30 %) of the software-GL boot**. On a real GPU it costs
   practically nothing. Consequences: (a) part of the "17 s → 20 s" regression of the previous round is
   this artefact — slicing the warm-up gave the spinner more frames to draw; (b) any change that lets
   the spinner draw fewer or more frames moves the software-GL number without changing what players
   pay. **Use the spinner-less number (`--opts '{"noSpinner":true}'`) as the relative wall-time metric.**
3. **Other agents' browsers share the four cores.** The same build measured 21.1–23.7 s to reveal
   (13.6–16.3 s without spinner) depending on load. A before/after comparison needs alternating runs
   (A B A B A B), medians, and the recorded `loadAvgStart/End`; a single pair proves nothing below ~15 %.

What transfers to real hardware are the **counts**: programs, GLSL characters, texture bytes, bytes
downloaded, requests, draw calls. Section 4 gives the price of each here and what is known about the
price elsewhere.

---

## 2. Boot timeline (production build, software GL)

### 2.1 Phases

From `out/prod_async.json` (reveal at 23.7 s in that run; `out/prod_boot_a/b/c.json` agree within load noise):

| t (ms) | phase (boot status line) | what happens | main thread |
|---|---|---|---|
| 0–21 | — | HTML parsed; `index` + `three` chunks and CSS requested in parallel (`modulepreload` for `three` is already emitted by Vite) | |
| 21–190 | "Initializing studio…" | module evaluation, `new ConcertRenderer` (`main.ts:222`, ~45 ms: context + `setSize`), `BootSpinner` starts its own `requestAnimationFrame` loop (`main.ts:86`) | busy |
| 146–153 | | **all 23 asset requests are issued in one tick** (`AssetLoader.ts:839-853`): 16 GLB + 1 HDR by `fetch`, 6 WebP by `<img>` | |
| 190–1742 | "Downloading stage assets (n/19)…" | downloads (done by 0.5 s on localhost), GLB parse, 124 `createImageBitmap` decodes, strat normalised and handed to the spinner at ~0.8 s (`AssetLoader.ts:863-866`, `main.ts:90-98`) | 95 % busy |
| 1742–2621 | "Tuning …", "Setting up the backing band…", "Rigging the drummer…", "Assembling the crowd…" | CPU preparation of 6 more guitars, hero, bassist, drummer, 3 crowd templates, procedural textures (`AssetLoader.ts:879-949`) | busy, sliced |
| 2621–3081 | "Building the stage…" | `new StageScene` (`main.ts:323`): PMREM of the hall HDRI, arena, drum kit, lead, POV rig, crowd bake, thumbnail scene | one ~0.45 s block |
| 3081–23739 | "Preparing shaders & textures…" | `StageScene.warmupFullPipeline` (`StageScene.ts:493-511`): 68 more programs, ~183 texture uploads, 131 mip chains, every object drawn once. Inside it: programs created and linked one per task until ~9.0 s, textures uploaded until ~10.8 s, warm draws of the stage 10.8–22.6 s, of the thumbnails 22.6–23.2 s | never idle (see 2.3) |
| 23739 | reveal | `bootSpinner.finish(); stageScene.start(); launchScreen.classList.remove('hidden')` (`main.ts:342-347`) | |
| 24650 | first launch frame on screen | one frame costs 0.7–0.9 s here | |
| 23742–69971 | streaming behind the launch screen | `main.ts:387-401`: 6 guitars under stage light (7 programs), Devon/Chloe/Maya rigged, club + festival HDRI downloaded, PMREM'd, venues built (5 programs). Character and venue buttons are disabled until done | 97 % blocked on frames |

Share of the 23.7 s: download + parse 7 %, CPU preparation 4 %, stage build 2 %, **GPU warm-up 87 %**.

### 2.2 What is downloaded

Sizes on the wire are from the live site (`curl -sI` with `Accept-Encoding: gzip, deflate, br, zstd`,
`live/headers.txt`); "local" sizes are the files in `public/`.

| group | files | local (MB) | wire (MB) | requested | needed for |
|---|---|---|---|---|---|
| `index.html` + `index-*.js` + `three-*.js` + CSS | 4 | 0.91 | 0.25 (5 + 74 + 169 + 5 kB) | at parse | everything |
| `favicon.png` (256×256 RGB PNG) | 1 | 0.17 | **0.17** | by the browser, low priority | nothing on screen |
| `guitar_strat.glb` | 1 | 0.40 | 0.36 | tick 1 | spinner, lead's guitar |
| `guitar_bass.glb` | 1 | 0.52 | 0.49 | tick 1 | bassist (first screen) |
| `guitar_sunburst/ibanez/acoustic/12string/classical.glb` | 5 | 2.39 | **2.02** | tick 1 | only the 108×52 px dock thumbnails until one is picked |
| `animations.glb` | 1 | 0.58 | 0.22 | tick 1 | all characters. 37 % of the file is JSON (4 clips × 201 channels); the game samples 20 bones' rotations at 8–12 fps (`retargetClipFast`, `AssetLoader.ts:719-783`) |
| `lead_guitarist.glb` (Alex) | 1 | 0.71 | 0.63 | tick 1 | first screen |
| `band_bassist.glb`, `band_drummer.glb` | 2 | 1.33 | 1.17 | tick 1 | first screen (bassist file is also Chloe) |
| `crowd_lead.glb`, `crowd_woman.glb`, `crowd_casual.glb` | 3 | 1.49 | **1.32** | tick 1 | the audience: behind the launch camera; needed when the stage is entered (`crowd_casual` is also Maya) |
| `amp_cab.glb`, `stage_floodlight.glb` | 2 | 0.63 | 0.54 | tick 1 | first screen |
| `stage_wood_*`, `arena_concrete_*` WebP | 6 | 0.77 | 0.77 | tick 1, as `<img>` (browser priority Low) | first screen |
| `music_hall_1k.hdr` | 1 | 1.65 | **1.43** | tick 1 | reflections; a `#define` of every lit program depends on its size |
| **before the launch screen** | **28** | **11.55** | **9.35** | | |
| `char_rocker.glb` (Devon) | 1 | 0.41 | 0.36 | after reveal | only if picked |
| `club_1k.hdr`, `festival_1k.hdr` | 2 | 3.37 | 2.88 | after reveal | only if picked |

Per file (live response headers; the HTML has no `content-length`, its wire size is a local gzip):

| file | local bytes | wire bytes | encoding | browser max-age (s) | cached at Cloudflare edge | requested |
|---|---|---|---|---|---|---|
| `/` | 20 462 | 5 065 | zstd | 600 | no | navigation |
| `/assets/index-D-_DN2VK.js` | 216 477 | 73 791 | gzip | 14400 | yes | HTML parse (t = 11 ms locally) |
| `/assets/three-C_yWNlos.js` | 650 202 | 169 042 | gzip | 14400 | yes | HTML parse (t = 11 ms locally) |
| `/assets/index-BZ6c3Ozg.css` | 19 610 | 4 789 | gzip | 14400 | yes | HTML parse (t = 11 ms locally) |
| `/favicon.png` | 165 769 | 165 769 | — | 14400 | yes | by the browser (low priority) |
| `/models/guitar_strat.glb` | 398 704 | 364 296 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/guitar_sunburst.glb` | 516 368 | 441 698 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/guitar_ibanez.glb` | 623 148 | 430 300 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/guitar_acoustic.glb` | 448 924 | 413 218 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/guitar_12string.glb` | 371 616 | 337 112 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/guitar_classical.glb` | 427 640 | 392 688 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/guitar_bass.glb` | 524 040 | 485 641 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/animations.glb` | 584 428 | 215 693 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/lead_guitarist.glb` | 710 060 | 625 450 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/band_bassist.glb` | 792 780 | 708 214 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/band_drummer.glb` | 538 440 | 461 558 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/crowd_lead.glb` | 441 160 | 389 891 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/crowd_woman.glb` | 615 924 | 554 601 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/crowd_casual.glb` | 432 888 | 371 897 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/amp_cab.glb` | 302 848 | 271 581 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/stage_floodlight.glb` | 326 056 | 265 025 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/models/char_rocker.glb` | 406 876 | 357 062 | gzip | 600 | no | after reveal |
| `/textures/stage_wood_diff.webp` | 72 504 | 72 504 | — | 14400 | yes | one tick after JS evaluation (t = 146–153 ms locally) |
| `/textures/stage_wood_nor.webp` | 67 652 | 67 652 | — | 14400 | yes | one tick after JS evaluation (t = 146–153 ms locally) |
| `/textures/stage_wood_rough.webp` | 14 856 | 14 856 | — | 14400 | yes | one tick after JS evaluation (t = 146–153 ms locally) |
| `/textures/arena_concrete_diff.webp` | 225 268 | 225 268 | — | 14400 | yes | one tick after JS evaluation (t = 146–153 ms locally) |
| `/textures/arena_concrete_nor.webp` | 168 080 | 168 080 | — | 14400 | yes | one tick after JS evaluation (t = 146–153 ms locally) |
| `/textures/arena_concrete_rough.webp` | 223 874 | 223 874 | — | 14400 | yes | one tick after JS evaluation (t = 146–153 ms locally) |
| `/env/music_hall_1k.hdr` | 1 650 132 | 1 433 212 | gzip | 600 | no | one tick after JS evaluation (t = 146–153 ms locally) |
| `/env/club_1k.hdr` | 1 629 669 | 1 358 677 | gzip | 600 | no | after reveal |
| `/env/festival_1k.hdr` | 1 745 132 | 1 519 623 | gzip | 600 | no | after reveal |

- Order and concurrency: one wave, everything at once, nothing prioritised. `Promise.all(everyDownload)`
  (`AssetLoader.ts:868`) holds all CPU preparation until the last byte of the least important file.
  The local probe saw HTTP/1.0 with six connections; production is HTTP/2 (HTTP/3 advertised) and
  multiplexes all 23 at one priority, so nothing makes the first-screen files arrive before the
  thumbnail guitars on a slow link (how Cloudflare orders them was not measured).
- What blocks what: asset requests cannot start before both JS chunks are downloaded, parsed and
  evaluated (146 ms after navigation locally; on a real connection: connection setup + 0.25 MB + parse).
  There is no `<link rel="preload">` for any asset (`index.html:10-13` holds the only hints: favicon,
  a `preconnect` to `fonts.gstatic.com`, the non-blocking Google Fonts stylesheet).
- First-screen subset (strat, bass, animations, Alex, bassist, drummer, amp, floodlight, six WebP,
  hall HDRI): **5.60 MB on the wire, 60 % of today's 9.35 MB.**

### 2.3 What the main thread does (per function)

Dev-server CPU profile of one boot (`out/dev_async.boot.cpuprofile`, 22.96 s): idle 0.09 s, native
"(program)" 19.7 s, GC 0.08 s, **JavaScript 3.07 s**. The native time is the renderer's main thread
waiting for the GPU process (blocking program queries inside JS, and frame presentation between
tasks); it is not work that a worker or `requestIdleCallback` could absorb.

| inclusive ms | function (file:line at `f29fe67`) | note |
|---|---|---|
| 1350 | `compileEach` in `ConcertRenderer.createPrograms` (`ConcertRenderer.ts:192-208`) | 1.1 s of it is the blocking link wait (`getUniforms`) of the serial branch — ~18 ms per program; real three.js work ~0.25 s |
| 313 | `ConcertRenderer.uploadTextures` (`:253-281`) | `texSubImage2D` calls: 187 uploads, 245 MB |
| 246 | `BootSpinner.tick` (`main.ts:156-164`) | 236 frames: `draw` 187 ms, `layout` (`getBoundingClientRect` every frame) 55 ms |
| 156 | `new StageScene` (`StageScene.ts:219-277`) | `attachSecondaryAssets` 51 (crowd `populate`→`bakeVariant` 40), `setEnvironmentTexture` 28 (PMREM), `buildDrumKitRiser` 27, `GuitaristCharacter` 18 |
| 109 | `ConcertRenderer.warmDraw` (`:289-361`) | JS side only |
| 207 | `loadCompleteStageBundle` body (`AssetLoader.ts:808-1020`) | `normalizeGuitar`→`analyzeGuitar` **79 for all seven guitars** (`sampleBodyBack` 43, `surveyGuitar` 27); `prewarmStageTextures` 65; `configureHumanMaterials` 15; bassist `buildTorsoSurfaceMap` 13 |
| 53 | `rigHeroCharacter` (`AssetLoader.ts:890-910`) | `buildTorsoSurfaceMap` 27, `retargetClipFast` ×4 16 |
| 45 | `new ConcertRenderer` (`ConcertRenderer.ts:70-97`) | |
| 31 | `BootSpinner.finish` (`main.ts:104-132`) | copies the WebGL canvas into a 2D canvas |
| ~120 | three.js loaders (self time) | GLTFLoader ~90, RGBELoader ~27 (`RGBEByteToRGBHalf`, RLE) |

So "measuring guitars, baking crowd variants, building procedural textures" together are **~0.2 s**
here (4 slow cores). They are not where the time goes; they only matter as part of what need not
happen before the first screen (five guitars' analysis, the crowd bake).

Long tasks before reveal (production, async): 69, sum 14.4 s, longest 1.36 s, 21 over 250 ms, total
blocking time 11.0 s. All 21 tasks over 250 ms contain the first draw of at least one program
(checked against the probe's first-draw times). The two longest are warm-draw batches in which
several programs met their first draw together: 1.36 s with nine crowd programs, 1.28 s with seven
of the bassist's (see 6.16).

### 2.4 What is sent to the GPU before the launch screen

| | count | size | source |
|---|---|---|---|
| shader programs | **73** (85 after streaming) | 6.08 M characters of GLSL; 58 lit (`MeshStandard`/`MeshPhysical`), 10 depth, 5 other | section 3 |
| textures (GL objects) | 186 (three.js `info.memory.textures` 184) | **338 MB (323 MiB) allocated incl. mips; 245 MB pushed through `texSubImage2D`; 131 mip chains** | below |
| vertex/index buffers | 812 `bufferData` calls (170 geometries) | 8.5 MB | |
| draws during warm-up | ~1 030 (+ 3 per spinner frame) | every renderable once, 1-pixel viewport | |
| render targets | shadow map 1024² RGBA8 + depth; PMREM 2 × 768×1024 RGBA16F; equirect 1024×512 RGBA16F | 4 + 12 + 4 MiB | |

Textures by owner (three.js dump after streaming, MiB incl. mips; `analyze_need.cjs` and the inline
classification in `NOTES.md`):

| owner | textures | MiB | formats |
|---|---|---|---|
| first screen: stage, props, Alex, band, strat, bass | 81 | 149 | 15 × 1024² (strat 3, bass 3, amp 3, wood 3, concrete 3), 50 × 512², procedural 256–512 |
| five thumbnail-only guitars | 20 | **103** | 19 × 1024², 1 × 512² |
| crowd (three GLBs, baked into 43 instanced batches) | 35 | **45** | 35 × 512² (base colour, normal, ORM, AO of people ≥ 5 m away) |
| POV rig, hidden close-up guitar, inner meshes | 4 | 5 | |
| environment, PMREM, shadow map | 5 | 20 | float |
| bone textures | 39 | 0.2 | RGBA32F 16²/20², **one per skinned mesh** (see 6.14) |

All 1024² and 512² model textures are RGBA8 or SRGB8_ALPHA8 with a full mip chain generated on the GPU,
uploaded from `ImageBitmap`; the six stage WebP are uploaded from `HTMLImageElement` (4× slower per
call: 16–18 ms vs 4 ms per 1024², section 4).

### 2.5 First screen versus later

"First screen" = the launch screen in its default "Look" tab: hall, stage dressing, drum kit, Alex with
the strat, bassist with the bass, drummer, light rig. Measured by recording which programs issue draws
in each view (`e1.cjs`, `analyze_views.cjs`) and which scene rows are visible in the three.js dump.

| part | download (wire) | programs | textures (MiB) | CPU prep | when it is really needed |
|---|---|---|---|---|---|
| **first screen** | 5.60 MB | **41** (+ 2 PMREM) | 149 + 20 | hero rig, band, arena, drum kit | reveal |
| boot spinner (as built) | (strat) | 3, never used again | — | — | before reveal only |
| dock thumbnails (7 live 3D views) | 2.02 MB (5 guitars) | 10 (own light rig) | 103 | `analyzeGuitar` × 5 (~55 ms) | cosmetic until a guitar is picked |
| crowd | 1.32 MB | 14 | 45 | `bakeVariant` × 6 (40 ms) | entering the stage (TPS faces it); orbiting the launch camera |
| POV rig | — | 0 new | 3 | arm extraction | first-person camera |
| unused depth variants | — | 3 (#54, #55, #60) | — | — | never drawn by any view |
| other 6 guitars under stage light | — | 7 (after reveal today) | — | — | when picked |
| Devon / Chloe / Maya as lead | 0.36 MB (Devon) | 0 new | 7 | `rigHeroCharacter` ~55 ms each | when picked |
| club / festival | 2.88 MB | 5 | 20 (equirect + PMREM, float) | arena build | when picked |

Entering the stage (TPS), switching to POV, Front or Arena, cycling all guitars and venues compiled
nothing further in any run (85 programs throughout): nothing is *compiled* after boot today. (Programs
that were only linked after the reveal still pay their first draw when first shown, 6.1 point 3.)
What is paid for it is everything in the table before the first screen.

Two things on the launch screen are not as the code assumes:

- **The crowd is never culled there.** `StageScene.cullCrowd` (`StageScene.ts:860-865`) tests one box
  around the whole audience with `Frustum.intersectsBox`. The box is 17 m wide and sits behind the
  launch camera; a plane-only test accepts it as soon as the camera is yawed a little (the default
  `previewYaw` is 0.08). `crowd.root.visible` was `true` in every sampled frame of the default "Look"
  view and of the Front camera. Cost per launch frame: 43 draw calls and 327 000 triangles (54 % of the
  frame's 600 000), 14 programs in use that would otherwise be idle.
- The seven thumbnails cost 21 draws and seven extra `renderer.render` passes per frame (issue #6);
  here 40–100 ms of a 700–900 ms frame. Their real price is in the table above: 2 MB, 10 programs and
  103 MiB of textures before the player has seen anything.

---

## 3. Shader programs

After streaming there are **85 programs** (`renderer.info.programs.length`), 73 of them before the
launch screen. Every one was dumped with its three.js type, the `#define`s of its generated source, the
light-array sizes it was built for, its three.js cache key (decoded with the r174 field order of
`WebGLPrograms.getProgramCacheKey`), and the materials and scene objects that use it
(`out/dev_async.json`, `analyze_programs.cjs`; the full list is appendix B). Entering the stage and
cycling cameras, guitars and venues adds none.

### 3.1 Where the 85 come from

Lit programs carry the light counts of the scene they were compiled in. There are three such
signatures, and the same guitar materials are compiled once for each:

| signature | lights | env map | fog | shadow | where | lit programs |
|---|---|---|---|---|---|---|
| stage | hemisphere 1, directional 3 (one casts), spot 3, point 1 | yes | exp2 | PCF soft | `StageLightRig` (`StageLighting.ts:150-156`) | 53 |
| thumbnail | hemisphere 1, directional 4 | yes | no | no | `StageScene.initThumbScene` (`StageScene.ts:286-295`) | 10 |
| spinner | hemisphere 1, directional 3 | no | no | no | `BootSpinner` (`main.ts:72-79`) | 3 |

| family | ids (creation order) | n | what tells the members apart |
|---|---|---|---|
| PMREM (three.js internal) | 3, 4 | 2 | — |
| guitars, spinner signature | 0–2 | 3 | strat body (map + ORM + normal), procedural fret/string detail with vertex colours ± map |
| guitars, thumbnail signature | 61–70 | 10 | the same three + Les Paul × 5 (clearcoat lacquer, clearcoat knob, baked parts with AO map, strings with only a normal map, plain fret wire; all double-sided) + Ibanez × 2 (AO map; AO + normal + **tangent attribute**) |
| guitars, stage signature | 6, 7, 8, 73–79 | 10 | as above; 73–79 are compiled after reveal |
| static lit props and arena | 5, 15–21, 25, 26, 31 | 11 | clearcoat (drum shells + 3 picks); map+normal+roughness **without** metalness map; normal only; map + emissive map; no maps (32 materials); floodlight (double-sided, emissive, full PBR); floodlight glass × 2 (blended + double-sided is compiled twice, `FLIP_SIDED` and not); map only (kick head); double-sided cymbals; strap (vertex colours + maps) |
| instanced lit | 13, 22, 23, 24 | 4 | instance colour or not; far-crowd bounce (`customProgramCacheKey`); textured grille |
| skinned characters | 9, 10, 27–30, 46–52 | 13 | Alex: `MeshPhysicalMaterial` × 2 (only because the GLB uses `KHR_materials_specular`); drummer/Maya: map only, suit (custom "loft" chunk + normal map), cut-out hair, no map; bassist/Chloe: map+ORM+normal, map+normal, blended × 2 (two-pass), cut-out single-sided head, + AO map, cut-out hair with normal map |
| crowd (instanced bakes of three GLBs) | 32–45 | 14 | one per source material feature set: Physical ± instance colour; ORM or not; AO or not; normal map or not; cut-out or not; blended; single- or double-sided; tinted or not |
| unlit | 11, 12, 14 | 3 | beam `ShaderMaterial`, additive floor pools, emissive instanced glow |
| shadow depth | 53–60, 71, 72 | 10 | side (flipped / double) × skinned × instanced × instance colour × map bound × cut-out |
| venue one-offs (after reveal) | 80–84 | 5 | club neon; festival: Lambert ground, back-sided sky dome, stars (`PointsMaterial`), LED wall shader |

### 3.2 Which differences are incidental

Checked against the list in the brief:

- **A map present on one material and not another** — the largest source. Examples: #15 vs #6 differ
  only by a metalness map on materials whose metalness is 0–0.03; #16 has only a normal map, #25 only a
  colour map; in the crowd #34/#35/#39/#41 are the same shader with ORM / normal / AO present or not.
- **Vertex colours**: #7, #8 (procedural frets and strings, `GuitarDetail.ts:743-744`), #31 (strap,
  `GuitarStrap.ts:582`). `USE_COLOR` is also switched on by instance colour, so "tinted or not" doubles
  every instanced variant (#13 vs #22; crowd #32 vs #33, #34 vs #40, #41 vs #42 …).
- **A different light count**: the three signatures above — 13 programs exist only for that.
- **`alphaTest`**: #29, #50, #52 (skinned), #36, #37, #43, #45 (crowd), depth #58, #59. Hair cards and
  the avaturn head use it; needed for the leads, irrelevant for 5 m-distant crowd figures and for a
  1024² shadow map covering 21 × 17 m (2 cm texels).
- **Double-sidedness**: GLB exports mark almost everything double-sided, the code adds more
  (`CharacterCustomizer.ts:284, 303, 331`, `DrumKitBuilder.ts:204`). Mixed with single-sided siblings it
  splits #36 from #37, #50 from #52, #26 from #15. Blended + double-sided materials (floodlight glass,
  eyelashes, "EyeAO", second hair layer) are **compiled and drawn twice** by three.js
  (`WebGLRenderer.js:924, 1620`) unless `material.forceSinglePass` is set: #20/#21, #48/#49.
- **Clearcoat on one object**: #5 exists for the drum shells (`DrumKitBuilder.ts:162-168`) and the
  2 cm guitar picks (`PovViewmodel.ts:16-21`); the Les Paul adds two more per signature (#65, #67, #74,
  #76). `MeshPhysicalMaterial` without any physical feature: Alex and `crowd_lead` (#9, #10, #32, #33).
- **Skinning with a different bone-texture setup**: no program variants come from it. What was found
  instead is one `Skeleton` (and one bone texture, uploaded every frame) per skinned *mesh*: 39 bone
  textures for four people (`SkeletonUtils.clone`), see 6.14.
- **Instancing**: #22 vs #18, #24 vs #15 (the same material drawn instanced and not).
- **Fog, tone mapping**: no incidental variants. Unlit materials consistently set `fog: false`; every
  program has `TONE_MAPPING`.
- **Shadow depth**: three.js writes `side`, `map` and `alphaTest` of whichever caster is being drawn
  onto its *shared* depth material (`WebGLShadowMap.getDepthMaterial`), and re-keys the program when the
  object type flips (skinned / instanced). The variants therefore depend on draw order and on whether
  the caster's material happens to have a colour map: #71 ("flipped + map") and #72 ("double + map +
  skinning") are created **during `warmDraw`**, not by the stand-in pass of
  `ConcertRenderer.createPrograms` (`ConcertRenderer.ts:139-171, 217-236`), which in turn creates #55
  and #60 that nothing ever draws with. #57 is a depth shader with instance colours.
- **Tangents / AO**: the Ibanez carries a `tangent` attribute (#70, #79); eleven programs carry
  `USE_AOMAP`, and e.g. #39 and #51 differ from #34 and #46 by nothing else.

### 3.3 A disciplined set

One light signature for everything that is lit, a fixed set of material classes, and neutral 1×1
default textures in slots a member does not use (white colour, flat normal, white ORM, black emissive):

| class | members today | programs |
|---|---|---|
| PMREM | 3, 4 | 2 |
| lit static: textured PBR (map, normal, roughness+metalness) | 6, 15, 16, 25, 26 (+ Lambert ground 81, Les Paul baked parts and strings, Ibanez) | 1 |
| lit static: plain | 18 (+ fret wire 73) | 1 |
| lit static: vertex colour + maps | 7, 8, 31 | 1 |
| lit static: textured + emissive map | 17, 19 | 1 |
| lit static: clearcoat (+ maps) | 5 (+ 74, 76) | 1 |
| lit static: blended glass, single pass | 20, 21 | 1 |
| lit instanced: instance colour | 13, 22 | 1 |
| lit instanced: textured | 24 | 1 |
| lit instanced: far-crowd | 23 | 1 |
| skinned: opaque PBR / cut-out / blended single pass | 9, 10, 27–30, 46–52 | 3 |
| crowd: instanced, base colour × instance colour, cut-out, double-sided | 32–45 | 1 |
| unlit: beams, pools, glow | 11, 12, 14 | 3 |
| shadow depth: static / instanced / skinned | 53–60, 71, 72 | 3 |
| venue one-offs: neon, sky dome, stars, LED wall | 80, 82, 83, 84 | 4 |
| **total** | **85 today** | **25** |
| of which needed for the first screen | 41 + 2 PMREM + 3 spinner today | **20** |

This is an estimate from the baseline's materials, not something that was built; the render and
characters tracks will have moved individual numbers.

### 3.4 Unifications in order of programs saved

"Here" = software GL, from the per-program costs of section 4. Ids are baseline creation order.

| # | unification | programs saved | here (s) | where | risk |
|---|---|---|---|---|---|
| U1 | **One light signature.** No lit scene other than the stage: thumbnails become images (6.2) or are rendered with a rig whose light *counts*, fog type, shadow count and env map equal the stage's (then the cache keys are equal by construction of `WebGLPrograms.getProgramCacheKey`; not tested); the spinner stops being a lit three.js scene or is accepted as 3 programs | 13 (61–70, 0–2) | 2.0 | `StageScene.initThumbScene` (`StageScene.ts:279-318`), `BootSpinner` (`main.ts:49-188`) | low; thumbnails must be compared by eye |
| U2 | **Crowd: one material class.** In `RealisticCrowd.bakeVariant` (`RealisticCrowd.ts:169-176`) replace `srcMat.clone()` by a shared-shape material: `MeshStandardMaterial`, `map` (1×1 white if none), `alphaTest`, `DoubleSide`, no normal/ORM/AO map; always `setColorAt` (white when untinted) in `populate` (`:274-283`) | 13 (32–45 → 1) | 3.3 | `RealisticCrowd.ts` | low at ≥ 5 m; also drops ~20 crowd textures (≈ 26 MiB). The characters track may already have changed this file |
| U3 | **Skinned leads and band: three classes.** In `configureHumanMaterials` (`AssetLoader.ts:634-695`): convert the MetaPerson `MeshPhysicalMaterial`s to `MeshStandardMaterial`; fill missing `map` / `normalMap` / `roughnessMap` / `metalnessMap` with shared 1×1 defaults; drop `aoMap`; `side = DoubleSide` on all; `forceSinglePass = true` on blended ones; make the suit loft a uniform of one shared `onBeforeCompile` + `customProgramCacheKey` (0 for everyone else) | 10 (13 → 3) | 2.9 | `AssetLoader.ts` | medium: skin and eye response changes slightly without the specular extension; compare close-ups of all four leads |
| U6 | **Static lit classes.** Arena, drum kit, props: `metalnessMap = roughnessMap` (or the default) where only roughness exists (`ArenaBuilder.ts:417-467, 575-583, 722-731`, `DrumKitBuilder.ts:197-221`), default colour/ORM on the normal-only wall (`:440-448`), cymbals front-sided or the class double-sided, banner and floodlight in one emissive class, `forceSinglePass` on the floodlight glass, strap + guitar detail in one vertex-colour class | 8 (14 → 6) | 2.2 | `ArenaBuilder.ts`, `DrumKitBuilder.ts`, `AssetLoader.ts:943-946`, `GuitarStrap.ts:575-590` | low–medium (a few extra texture fetches per pixel on large surfaces; 1×1 textures) |
| U4 | **Guitars normalised at load.** In `tuneScanMaterials` (`GuitarDetail.ts:590-606`): `side = FrontSide` where the mesh is closed (else all double), delete `aoMap`, `geometry.deleteAttribute('tangent')`, defaults in empty slots, clearcoat only through the shared lacquer class; detail materials (`:743-744`) get the same slots | 7 (73–79) + keeps U1's ten from coming back | 1.9 | `GuitarDetail.ts` | medium: Les Paul and Ibanez look must be compared; the render track owns these materials |
| U5 | **Depth pinned.** One shared `customDepthMaterial` per caster class (rigid, instanced, skinned), assigned where casters are created. three.js re-keys a depth material only when the object type flips (skinned / instanced / instance colour), so a class that never mixes those keeps exactly one program, whatever `map`, `alphaTest` and `side` it writes onto it; every instanced caster gets an instance colour or none does. Feed these three to the existing stand-in compile instead of guessing variants | 7 (10 → 3) | 0.4 | `ConcertRenderer.ts:139-236`, caster creation sites | low; hair shadows lose their cut-out (sub-texel at this shadow resolution — verify in a close-up) |
| U7 | Instance colour on every instanced lit batch (`ArenaKit.flush`, `ArenaBuilder.ts:325-343`; light rig already does) | 1 (22 → 13) | 0.3 | `ArenaBuilder.ts` | none |
| U8 | Festival ground as the textured PBR class with roughness 1 instead of `MeshLambertMaterial` (`ArenaBuilder.ts:513-520`) | 1 (81) | 0.3 | `ArenaBuilder.ts` | low: the comment there says PBR sheen looked wrong — set `envMapIntensity = 0`, compare |
| | **sum** | **60 → 25 left** | ≈ 13 of 18.3 | | |

Rules that keep it that way (worth a comment block next to the material factory):

1. Lit materials are created through one factory per class; a new `map` slot, `side`, `alphaTest`,
   `vertexColors`, `transparent` or `onBeforeCompile` on a single material is a new program.
2. Light counts, fog type and the environment map's size are global: every lit scene must match the
   stage, and all venue HDRIs must have the same resolution (the PMREM size is baked into each lit
   program as `CUBEUV_TEXEL_WIDTH/HEIGHT/MAX_MIP`).
3. An instanced batch always has `instanceColor`; a skinned mesh never shares a material with a rigid one.
4. Assert it: in dev builds, log `renderer.info.programs.length` after warm-up and warn when it
   exceeds the budget.

---

## 4. What a program and a texture cost here — and elsewhere

### 4.1 Here (software GL, production build, `out/prod_sync.json`, `analyze_sync.cjs`)

Every draw during boot was followed by a 1-pixel read-back; "first use" is the read-back time of a
program's first draw minus the typical repeat draw on the same framebuffer (default framebuffer 6.8 ms,
shadow map 1.7 ms — mostly the MSAA resolve the read-back itself forces).

| program family | n before reveal | link + first query (ms, avg) | first use (ms, avg; min–max) | per program | GLSL chars |
|---|---|---|---|---|---|
| lit, stage signature, rigid | 14 | 20 | 247 (186–305) | **0.27 s** | 99 400 |
| lit, stage signature, instanced (14 of them crowd) | 18 | 16 | 238 (194–331) | **0.25 s** | 99 500 |
| lit, stage signature, skinned | 13 | 19 | 272 (197–391) | **0.29 s** | 99 500 |
| lit, thumbnail signature | 10 | 18 | 148 (113–206) | 0.17 s | 95 600 |
| lit, spinner signature | 3 | 9 | 90 (51–149) | 0.10 s | 94 600 |
| shadow depth | 10 | 7 | 46 (0–144) | 0.05 s | 27 000 |
| unlit (basic, beam shader) | 3 | 7 | 65 (50–83) | 0.07 s | 26 100 |
| PMREM | 2 | 4 | 86 | 0.09 s | 8 400 |
| **all 73** | | **1.1 s** | **13.9 s** | **15.0 s** | 6.08 M |

- Almost every program is slow exactly once (one slow draw each; six programs had a second slow draw of
  17–62 ms). Cost is per program, not per (program × mesh): fewer programs is the lever.
- Linking is cheap here (GLSL → SPIR-V in ANGLE); the first draw is expensive because SwiftShader
  optimises the SPIR-V and JIT-compiles the pixel and vertex routines on the CPU at that moment.
- The model closes: sum over programs 15.0 s (slightly inflated by the read-backs) against a measured
  GPU warm-up of 12.2–15.0 s with the spinner's rendering removed.
- One spinner frame costs 26 ms of GPU-process time (three draws at 460×260 with 4× MSAA); 220–240
  frames are drawn during a boot.
- One PMREM generation: 21 draws, 0.19 s including its two programs.
- One launch-screen or stage frame at 1280×720: 0.65–0.9 s (158–231 draws).

Textures (`texSync` in the same run: upload call on the page's thread + forced completion in the GPU process):

| texture | n | GPU process (ms each) | upload call (ms each) |
|---|---|---|---|
| 1024² sRGB + mips, from `ImageBitmap` | 9 | 16.8 | 4.0 |
| 1024² linear + mips, from `ImageBitmap` | 19 | 4.7 | 3.6 |
| 1024² + mips, from `HTMLImageElement` (the six stage WebP) | 6 | 4–15 | **16–18** |
| 512² + mips, from `ImageBitmap` | 74 | 2.0–4.0 | 0.9 |
| 1024×512 RGBA16F (equirect) | 1 | 5.7 | 3.1 |
| procedural canvases 64–512 | 22 | 0.6–4.5 | 0.1–2.0 |
| **all 187 uploads, 245 MB** | | **0.56 s** | **0.30 s** |

Textures are ~5 % of the GPU warm-up here; programs are ~95 %.

### 4.2 Elsewhere (not verified — no real GPU was available; issue #7 is still open)

What is known about how real drivers differ from the table above:

- **Windows, Chrome/Edge/Firefox (ANGLE on Direct3D 11)** — the majority of desktop players. Linking a
  program means translating GLSL to HLSL and running the D3D compiler for the vertex and the pixel
  shader. For three.js's physically based shader with eight lights and soft PCF shadows that is
  typically tens to hundreds of milliseconds per program on a cold cache, and it is the *link* that is
  slow, not the first draw. With `KHR_parallel_shader_compile` the links run on driver threads while
  the page keeps running, so wall time is roughly (sum of compile times) / (worker threads), and the
  game's `whenProgramsLinked` poll is what waits for them. Chrome caches compiled programs on disk per
  profile, so a second visit links in a few milliseconds per program: **first visit and repeat visit
  differ by an order of magnitude**, and only the first is what a new player sees.
- **macOS (ANGLE on Metal)**: GLSL → MSL plus pipeline-state creation, typically tens of milliseconds
  per program, part of it at first draw (which `warmDraw` absorbs).
- **Android / ChromeOS (native GLES drivers)**: tens to a few hundred milliseconds per program,
  partly at first draw; parallel compile depends on the driver.
- In all of these, time grows with the number of programs and with shader size (99 000 characters per
  lit stage program here). Nothing about real drivers makes 85 programs cheaper than 25.
- Texture upload on a real GPU is dominated by the page-side copy (the "upload call" column: similar
  on any CPU of this class) — 0.2–0.4 s for today's 245 MB — plus mip generation, which is cheap on
  hardware. Image decoding (124 WebP, 54 megapixels) runs off the main thread in
  `createImageBitmap`; here it finished within ~1.2 s of the downloads on four cores.
- GPU memory: 338 MB of textures before the first screen is fine for a desktop GPU and a risk for
  integrated graphics with little shared memory and for phones (not verified).
- The serial branch (`!parallelCompile`, the only one exercised here) blocks the main thread for each
  link. Browsers without the extension would see one stall per program; which browsers those are today
  was not checked.

The only way to replace this subsection by numbers is 6.15 (boot timings readable on the player's
machine) followed by someone opening the game on real hardware.

---

## 5. What a real machine pays that this one does not

### 5.1 Network

Live site, `curl -sI` on 31 files twice (`hdrs.sh`, `live/headers.txt`, re-checked for five files):

| | HTML | JS / CSS | GLB | HDR | WebP / PNG |
|---|---|---|---|---|---|
| protocol | HTTP/2, `alt-svc: h3` | same | same | same | same |
| compression | zstd | **gzip** (not Brotli) | gzip (−9 %: content is already meshopt + WebP) | gzip (−13 %) | none |
| `cache-control` | `max-age=600` | `max-age=14400` | **`max-age=600`** | **`max-age=600`** | `max-age=14400` |
| `cf-cache-status` | DYNAMIC | HIT / REVALIDATED / MISS | **DYNAMIC** | **DYNAMIC** | HIT / REVALIDATED / MISS |
| validators | `last-modified` | `etag`, `last-modified` | same | same | same |

- GitHub Pages sets `max-age=600` on everything; Cloudflare raises the browser TTL to 4 h only for the
  file types it caches by default. `.glb` and `.hdr` are not among them, so **17 of the 23 assets
  fetched before the first screen (20 of 26 overall) are never cached at the Cloudflare edge** (every
  request is proxied to GitHub) and expire in the browser after 10 minutes. A returning player then sends 17–20 conditional requests and gets `304`s:
  no bytes, but one proxied round trip each before the boot can proceed (not measured from a real
  location; from this machine the time to first byte of a GLB was 0.10–0.18 s).
- Transfer time of the bytes alone (no connection setup, no latency), from the wire sizes in 2.2:

  | bytes before the first screen | 10 Mbit/s | 50 Mbit/s | 200 Mbit/s |
  |---|---|---|---|
  | today: 9.35 MB (code 0.25, favicon 0.17, assets 8.93) | **7.5 s** | 1.5 s | 0.37 s |
  | first-screen set only: 5.85 MB (code 0.25 + assets 5.60) | 4.7 s | 0.94 s | 0.23 s |
  | first-screen set with 512×256 HDRI and a small favicon: 4.79 MB | 3.8 s | 0.77 s | 0.19 s |
  | after reveal today (Devon, two HDRIs): 3.24 MB | 2.6 s | 0.52 s | 0.13 s |

  The downscaled HDRI sizes were measured offline (`hdr_downscale.py`: hall 1 433 → 375 kB gzip,
  club 1 358 → 339 kB, festival 1 519 → 378 kB).
- Round trips on top: connection (DNS + TCP + TLS, or QUIC), HTML, then the two JS chunks, then — only
  after the JS has been evaluated — the assets. Three sequential waves; on a 100 ms round-trip link
  that is ~0.5 s before the first asset byte is requested. Preloading the invariant first-screen files
  from the HTML removes one wave (6.6).
- Priorities: Chrome requests `fetch` at High and off-DOM `<img>` at Low. The six stage textures
  (0.77 MB) are first-screen-critical and are the only assets requested at Low.

### 5.2 Decode, upload, compile

| cost | here | real machine | scales with |
|---|---|---|---|
| JS parse/evaluate (0.87 MB of JS) | ~0.1 s | similar | bundle size |
| GLB parse + meshopt decode (17 files) | ~0.1 s main thread | similar | bytes |
| image decode (124 bitmaps, 54 Mpx) | ≤ 1.2 s wall, off-thread | 0.3–0.6 s (not verified) | megapixels |
| CPU preparation + stage build | 0.9 s + 0.45 s | less (faster cores) | guitars, characters, crowd |
| texture upload (245 MB) | 0.3 s page + 0.56 s GPU process | ~0.2–0.4 s page side (not verified) | megabytes |
| program link + first use (73) | 15 s | first visit: unknown, plausibly seconds on Windows; repeat visit: small | **programs × shader size** |
| boot spinner frames | ~6 s | ~0 | — |
| frames between background slices after reveal | 37–46 s for 12 programs | small | frame cost |

---

## 6. Options, in priority order

Effort: S = hours, M = about a day, L = several days. "Before reveal" counts are relative to the
baseline (73 programs, 9.35 MB on the wire, 323 MiB of textures). "Here" is the software-GL prediction
from the cost model of 4.1; none of the options was built, so **every saving below is a prediction
(not verified)** unless it says "measured". Real-GPU savings are stated as counts only.

### 6.0 Suggested order and what each step should show

| step | options | programs before reveal | wire MB before reveal | texture MiB before reveal | spinner-less reveal here (model × 0.94) |
|---|---|---|---|---|---|
| baseline | | 73 | 9.35 | 323 | 16.3 s measured (22.7 s with spinner) |
| 1 | 6.15 boot timings readable on real hardware | 73 | 9.35 | 323 | — |
| 2 | 6.2 thumbnails as images + guitars on demand | 63 | 7.33 | 220 | ≈ 14.5 s |
| 3 | 6.5 crowd culling; 6.4 U2 crowd class, U5 depth, U7 | 42 | 7.33 | 194 | ≈ 10.7 s |
| 4 | 6.1 crowd and the rest behind the launch screen, gated Enter; 6.3 pacing | 41 | 6.01 | 174 | ≈ 10.4 s |
| 5 | 6.4 U6, U3 (then U4, U8 for what loads later) | 23 | 6.01 | 174 | ≈ 5.6 s |
| 6 | 6.6 hints + favicon, 6.7 HDRI | 23 | 4.79 | 162 | ≈ 5.5 s |

With the spinner the software-GL figures are about 1.4× these. Steps 2 and 3 are independent of each
other and of the boot-flow rewrite in step 4; step 5 needs visual sign-off per material class.

### 6.1 Reveal the launch screen when the first scene can be drawn; prepare the rest behind it

**What.** Today `bootstrap` (`src/main.ts:190-563`) awaits one bundle of everything
(`loadCompleteStageBundle`, `AssetLoader.ts:808-1020`), builds the whole `StageScene` and warms all of
it (`warmupFullPipeline`, `StageScene.ts:493-511`) before `launchScreen.classList.remove('hidden')`
(`main.ts:344`). Split it:

1. `AssetLoader`: a first-screen bundle (selected guitar, bass, `animations.glb`, selected character,
   bassist, drummer, amp, floodlight, six stage textures, selected venue's HDRI) and deferred getters
   for the rest, following the pattern that already exists for characters and venues (`getCharacter`,
   `getVenueEnv`, `AssetLoader.ts:952-986`): make `getGuitar` really asynchronous (it is
   `Promise.resolve(getGuitarSync(id))` at `:1016`) and add `getCrowdTemplates()`. Drop
   `await Promise.all(everyDownload)` (`:868`): each preparation step awaits only its own download, so
   the hero is rigged while the band is still arriving.
2. `StageScene`: `attachSecondaryAssets` (`:394-484`) becomes `attachBand` (in the constructor) and
   `attachCrowd` (later; `RealisticCrowd.populate`, `RealisticCrowd.ts:215-298`, run one `bakeVariant`
   per slice — 6–7 ms each). `initThumbScene` goes away with 6.2.
3. `ConcertRenderer.warmDraw` (`ConcertRenderer.ts:289-361`) gets an optional list of subtrees: it
   still hides every renderable through `layers.mask`, but only batches the given subtrees. With that,
   `prewarmAsset` (`StageScene.ts:517-521`) can also pay first-use draw state for late arrivals, which
   today it does not (it only links and uploads). Measured in `out/dev_async.json`: the first frame
   after picking the "prewarmed" Les Paul took 1.8 s instead of 0.9 s (five programs drawn for the
   first time), the Ibanez 1.3 s. Linking early is not enough where the driver compiles at first draw.
4. `main.ts`: reveal after the first-screen warm-up. Then the existing serial queue (`inTurn`,
   `main.ts:351-356`) prepares, in this order: crowd (download → bake → attach → warm), then nothing by
   default. Guitars, characters and venues are prepared when picked (6.9).
5. `#btnEnterStage` (`main.ts:547-562`) is gated on one promise: crowd warmed **and** the currently
   selected guitar, character and venue warmed. Clicked early, it keeps the audio unlock in the click
   (`audioEngine.init()` must stay inside the user gesture), shows progress on the button, and enters
   when the promise resolves. Do not enter with the crowd missing: the TPS camera faces it and its
   programs would compile during play.
6. A not-yet-ready guitar, character or venue picked on the launch screen: mark the selection, show a
   busy state on that control, `await` the getter and `prewarmAsset`, then swap. Buttons no longer need
   to be disabled for 37–46 s (`streamIn`, `main.ts:358-383`); its three-attempt retry is the model for
   failures of deferred downloads, which the boot-screen retry (`waitForRetry`, `:226-242`) cannot show.

**Saving.** Before reveal, as built today: programs 73 → 46 (41 first-screen + 2 PMREM + 3 spinner),
wire 9.35 → 6.0 MB, textures 323 → ~175 MiB, CPU preparation −0.1 s. Measured basis: the first-screen
view draws with 41 programs costing 9.2 s of the 15.0 s here; crowd 3.6 s, thumbnails 1.65 s, never
used 0.4 s (`analyze_views.cjs`). Model: spinner-less reveal 16.3 → ≈ 11 s here. On real hardware:
37 % fewer programs and 36 % fewer bytes before the first screen; at 10 Mbit/s the transfer part drops
from 7.5 s to 4.8 s. Total work until the stage can be entered does not shrink; it moves behind the
seconds the player spends choosing.

**Risk: medium–high.** New states: Enter clicked early; selection changed while its asset is loading
(last click wins; ignore stale completions); a deferred download failing; the launch camera orbited
toward the crowd before it exists (it pops in — acceptable, or attach it hidden and reveal on a frame
boundary). After reveal the background queue competes with the launch screen's own frames: on this
machine 12 programs took 37–46 s that way, so 6.3 belongs to this option.

**Effort: L.** `AssetLoader.ts`, `StageScene.ts`, `main.ts`, small API change in `ConcertRenderer.ts`.

### 6.2 Thumbnails as images; other guitars on demand (closes issue #6)

**What.** The dock cards are 108×52 CSS px (`src/style.css:124-129`, `index.html:192-…`). For them
the boot downloads five extra guitars (2.02 MB), analyses them, uploads 20 textures (103 MiB), compiles
10 programs for a second light rig and renders seven extra passes on every launch frame
(`StageScene.renderThumbOverlay`, `StageScene.ts:796-843`).

- **A (recommended): image files.** Seven transparent WebP at 2× (216×104), 5–10 kB each, rendered
  once by a dev-time script from the game's own models with the thumbnail lighting, shown as `<img>` in
  the cards. To keep the spin, a sprite sheet per guitar (24 frames ≈ 60 kB, animated with CSS
  `steps()`, loaded lazily) does it without WebGL. Remove `thumbScene`, `thumbCamera`, `thumbPivots`,
  `thumbSlots`, `initThumbScene`, `bindThumbElements`, `measureThumbSlots`, `invalidateThumbLayout`,
  `renderThumbOverlay` and the thumbnail calls in `warmupFullPipeline` (`StageScene.ts:139-143, 279-344,
  500-510, 773-843`), `stageScene.bindThumbElements` (`main.ts:329`). Needs permission for new binary
  assets (derived from models already in the repo; the Les Paul is CC BY 4.0 and already credited).
- **B (no new files): snapshot at run time.** After reveal, one guitar per idle slice: fetch, render
  once with the stage light signature into the card's rectangle, copy it into the card's own 2D canvas
  (as `BootSpinner.finish` does, `main.ts:109-129`), keep only the selected card live. The cards then
  need an opaque background (the WebGL canvas has no alpha). Saves the 10 programs and the per-frame
  passes, moves the 2 MB and the uploads behind the reveal, keeps no extra files.

Either way a guitar is loaded when first picked (hover can start the download): `switchActiveGuitar`
(`main.ts:298-314`) becomes asynchronous as in 6.1 point 6.

**Saving.** Before reveal: −10 programs (1.65 s here), −2.02 MB, −103 MiB, −5 × `analyzeGuitar`
(~55 ms). Per launch frame: −7 render passes, −21 draws (measured 40–100 ms of a 700–900 ms frame
here). After reveal: the seven stage-signature programs of the Les Paul and Ibanez are compiled only
if those guitars are picked.

**Risk: low** (A), **low–medium** (B: async snapshots, card background change). Picking a guitar for the
first time takes a download and, for two of them, shader compiles: a visible busy state is required.
**Effort: S–M.**

### 6.3 Pace the launch screen while background work is pending

**What.** After reveal, `StageScene.renderFrame` (`StageScene.ts:845-853`) renders every animation
frame while preparation slices run from zero-delay timers (`yieldToMain`). When a frame is expensive
the queue starves. Rule: while the background queue is busy and the last frame took longer than about
33 ms, render only every Nth frame (or only when the preview camera or the selection changed) and run
slices in the freed time; back to normal when the queue is empty. A fast machine never triggers it.

**Saving (measured with a probe ablation that lets only every 4th launch frame reach the GPU,
`out/e2.json`):** streaming phase 10.1 s instead of 37–46 s here. On real hardware it only matters for
machines that cannot hold the launch screen at 30 fps.

**Risk: low** (launch screen animates in steps on very slow machines while loading — it is at 1 fps
there today). **Effort: S.** `StageScene.ts` + a busy flag set by the queue in `main.ts`.

### 6.4 Fewer shader programs

Section 3.4, U1–U8: 85 → about 25 in total, 46 → about 23 before reveal (with 6.1 and 6.2). Cheapest
and safest first: U2 crowd (−13), U5 depth (−7), U7 (−1); then U6 static classes (−8) and U3 skinned
classes (−10), which change how surfaces answer light and need before/after renders; U4 and U8 only
affect what is loaded on demand. **Saving here:** ≈ 0.25–0.29 s per lit program removed (measured
cost), ≈ 13 s for all. **Real hardware:** compile work proportional to programs × shader size (not
verified). **Risk:** per row in 3.4. **Effort:** S per unification, L for all.

Two cautions for whoever does this after the other tracks have merged:

- the render track may have added lights, shadow lights or post-processing passes: re-run
  `analyze_programs.cjs` first; a second shadow-casting light changes the signature of every lit
  program at once, which is fine, but a light that exists in one venue only would double them;
- three.js writes `map`/`alphaTest`/`side` onto custom depth materials too
  (`WebGLShadowMap.getDepthMaterial`), so one depth material per caster class is needed, not one for all.

### 6.5 Cull the crowd correctly

**What.** `StageScene.cullCrowd` (`StageScene.ts:860-865`): `Frustum.intersectsBox` on a box that is
wider than the view accepts it whenever it straddles the side planes, even when it lies wholly behind
the camera. Add the reverse test: transform the eight frustum corners (unproject the NDC cube with the
camera's inverse view-projection, scratch vectors, no allocation) and hide the crowd when all eight lie
beyond one face of `crowdBounds`.

**Saving (measured by forcing the crowd hidden, `out/e1.json`):** launch "Look" view 222 → 179 draws,
−327 000 triangles (54 % of the frame), 14 programs idle; frame 756 → 700 ms here. Same on the Front
camera. It also makes deferring the crowd (6.1) invisible in the default launch view.

**Risk: low. Effort: S.**

### 6.6 Network: start earlier, in the right order, with fewer wasted bytes

1. **Preload the invariant first-screen files from the HTML** (`index.html` head): the default
   selection is fixed (`'strat'`, `'hall'`, `DEFAULT_APPEARANCE.charId = 'alex'`), so
   `<link rel="preload" as="fetch" crossorigin href="./models/guitar_strat.glb">` and the same for
   `lead_guitarist.glb`, `animations.glb`, `env/music_hall_1k.hdr` let 2.6 MB start with the HTML
   instead of after both JS chunks are evaluated. `crossorigin` is required: three.js's `FileLoader`
   fetches in CORS mode with same-origin credentials, and a mismatch downloads the file twice (check for
   "preloaded but not used" in the console). Saves one request wave: JS transfer + evaluation
   (≈ 0.3–0.4 s at 10 Mbit/s) plus one round trip.
2. **Stage textures at the right priority and off the `<img>` path**: `loadTexture`
   (`AssetLoader.ts:306-321`) uses `TextureLoader` → `<img>` (Low priority, and a 16–18 ms upload per
   1024² texture). Use `ImageBitmapLoader` (fetch → High; decode off-thread; upload 4 ms). `flipY` and
   colour-space handling differ between the two loaders: set `imageOrientation: 'flipY'` and verify the
   floor looks identical.
3. **Two waves.** First-screen files first; the deferred set (`fetch(url, { priority: 'low' })` and
   `gltfLoader.parseAsync`, since `FileLoader` cannot set a priority) only when the first wave is done.
4. **Favicon**: `public/favicon.png` is a 256×256 RGB PNG of 166 kB, 1.8 % of the bytes before the
   first screen for an icon. A 64×64 PNG is a few kB.
5. Optional, owner-side (Cloudflare dashboard, no code): a cache rule for `/models/*` and `/env/*`
   (edge-cache `.glb`/`.hdr`, longer browser TTL), and Brotli for JS (169 + 74 kB gzip today).

**Saving.** −0.17 MB (favicon); one request wave; correct ordering under slow links. **Risk: low**
(preload URL/attribute mismatches; texture orientation). **Effort: S.**

### 6.7 Smaller environment maps

**What.** The three HDRIs are 1024×512 Radiance files (1.36–1.52 MB on the wire each; the hall's is
24 % of the first-screen bytes). They are only reflected (the background is a colour and fog), at
`environmentIntensity` 0.28–0.34 (`ArenaBuilder.ts:965`). At 512×256: 0.34–0.38 MB each (measured
offline), PMREM targets 384×512 instead of 768×1024 half-float and a quarter-size source texture
(16 → 4 MiB for the first venue including the generator's scratch target, 10 → 2.5 MiB for each
further one), parse 4× cheaper. All three must change together: the PMREM size is compiled into every
lit program.

**Saving.** −1.06 MB before reveal (−18 % of first-screen bytes), −2.1 MB for the other two venues,
−12 MiB of float textures before reveal. **Risk: low–medium**: mirror-like chrome (drum hardware, mic stand, roughness
0.14–0.2) reflects a blurrier room — compare a drum-kit close-up; not verified. New binary assets
(downscaled CC0 files replacing the originals). **Effort: S.**

### 6.8 Boot spinner

On a real GPU the spinner is harmless; here it is 27–30 % of the boot (section 1). Recommended: leave
its look alone, but (a) measure with `noSpinner` so it cannot hide or fake a result, (b) stop reading
layout every frame (`BootSpinner.layout`, `main.ts:139-152`, 55 ms per boot here — a `ResizeObserver`
on the placeholder is enough), (c) skip a spinner frame when the previous one took longer than ~33 ms,
so a slow GPU spends its time on the warm-up. Replacing the 3D spinner by an image would save its
three programs (0.30 s here) — not worth losing the effect. **Saving on real hardware: ~0. Risk: low.
Effort: S.**

### 6.9 Everything else on demand

After 6.1 and 6.2 nothing but the crowd is fetched automatically after reveal. Today's automatic
streaming (`main.ts:387-401`) downloads 3.24 MB and compiles 12 programs for venues, a character and
guitars the player may never pick. Prepare on pick; optionally prefetch *bytes only* (no parse, no
GPU) for the remaining files after a few idle seconds so a pick does not wait for the network.

**Saving.** Up to −5.3 MB and −12 programs (−2 PMREM passes, about −30 MiB) per session that sticks
to the defaults. **Cost.** A first pick takes a download plus preparation: Les Paul 0.44 MB, eight 1024²
textures, five programs — a visible fraction of a second on real hardware (not verified), several
seconds here. **Risk: low–medium** (busy states, 6.1 point 6). **Effort: included in 6.1.**

### 6.10 Repeat visits

- Chrome's shader disk cache already makes repeat visits cheap on the compile side; nothing to do, but
  it means **only first-visit numbers describe what a new player sees** — measure with a fresh profile.
- HTTP: `.glb`/`.hdr` expire after 10 minutes and are never edge-cached (5.1). Best fix is the
  Cloudflare cache rule (owner). A service worker with a versioned Cache Storage would also remove the
  17–20 revalidation round trips, at the price of a cache-invalidation mechanism (content-hashed asset
  URLs through Vite imports, or a build id) and service-worker lifecycle risk. **Saving:** a few
  hundred milliseconds of latency on visits more than 10 minutes apart (not measured). **Risk: medium.
  Effort: M.** Low priority; do the cache rule instead if the owner can.

### 6.11 Textures: resolution, formats, mipmaps

- What is needed: 1024² for the guitar in the player's hands (first person looks at it from 0.4 m) and
  the stage floor; 512² for people. What is not: 1024² × 19 for guitars shown at 108×52 px (6.2), and
  normal / ORM / AO maps for crowd figures 5 m away (U2: ~20 of 35 crowd textures, 26 MiB).
- Crowd-only files (`crowd_lead.glb`, `crowd_woman.glb`; 0.62 MB of their 1.06 MB are images) could
  ship 256² textures (about −0.4 MB on the wire and three quarters of their texture memory): new
  binary assets, visible only if a camera gets close to the first row. Optional; the
  characters track may have reworked the crowd.
- Mipmaps are generated on the GPU and are cheap everywhere; keep them. Anisotropy 8 on guitar colour
  maps is fine.
- GPU-compressed textures (KTX2/Basis) would cut GPU memory 4–6× but need a transcoder, re-exported
  GLBs and usually more bytes on the wire than WebP. Not for this pass.
- Six stage textures through `ImageBitmap`: −80 ms of upload calls (6.6 point 2).

### 6.12 Duplicate or early CPU work

Measured total: ~0.2 s for guitar analysis, crowd bake and procedural textures together (2.3), so no
worker is justified. What falls out of the other options for free: five `analyzeGuitar` calls (6.2),
the crowd bake after reveal in slices (6.1), `prewarmStageTextures` (`StageTextures.ts:646-657`, 65 ms)
could build club brick and festival sky only when those venues are prepared. `animations.glb` could be
replaced by pre-sampled rotations of the 20 bones the game uses (0.22 MB wire → a few kB), which needs
a generated data file: optional. **Saving:** < 0.15 s. **Risk: low. Effort: S.**

### 6.13 One animation-frame loop

`StageScene.renderFrame` (`StageScene.ts:845-853`) and `GameController.onFrame`
(`GameController.ts:458-463`) each call `requestAnimationFrame` (plus `BootSpinner.tick` during boot).
The stage registers first, so each frame is rendered *before* the controller applies input, scoring
and strums for that frame: one frame of latency in a rhythm game, two clocks, two visibility handlers
(`GameController.ts:224-231`, `StageScene.ts:868-886`). One loop — controller update, stage update,
render, HUD/highway — fixes the order. It does not change loading. **Risk: low–medium** (pause and
hidden-tab handling must be merged carefully). **Effort: S–M.**

### 6.14 Found on the way: one skeleton per character, not per mesh

`SkeletonUtils.clone` gives every `SkinnedMesh` its own `Skeleton`: 39 skeletons and bone textures for
the lead, the POV rig, bassist and drummer; about 25 bone-texture uploads and as many full bone-matrix
updates per frame on the launch screen (measured: 26 `texSubImage2D` calls per frame). Meshes cloned
from the same glTF skin can share one skeleton. Not a loading item; it lowers frame cost and character
switch time. `disposeSkeletons` (`engine/HumanIK.ts`) must then dispose each once. **Risk: low–medium.
Effort: S.**

### 6.15 Make the boot measurable on real hardware first

`performance.mark` at the phase boundaries (JS start, first-screen downloads done, CPU preparation
done, programs created, programs linked, first-screen warm-up done, reveal, crowd ready, enter-ready)
and, behind a URL parameter such as `?boot=1`, a small table on the launch screen and in the console:
the measures, `renderer.info.programs.length`, whether `KHR_parallel_shader_compile` is present, the
unmasked renderer string. No network, nothing stored. With it the owner (issue #7) or any tester can
read first-visit numbers from a real machine with a fresh browser profile; without it every decision
above rests on software GL. **Risk: none. Effort: S.**

### 6.16 One new program per warm-draw batch

`ConcertRenderer.warmDraw` grows its batch up to 32 objects while batches are fast
(`ConcertRenderer.ts:335-351`). Programs that have never been drawn are not counted, so several first
uses can land in one batch: the two longest tasks of the boot are exactly that (1.36 s with nine
programs, 1.28 s with seven; a single first use is 0.2–0.4 s here). When forming a batch, look up each
object's program (`renderer.properties.get(material).currentProgram` after `createPrograms`) and close
the batch as soon as it would contain a second not-yet-drawn program. **Saving:** longest task before
reveal 1.4 s → about 0.4 s here; no change in total time. On drivers that compile at first draw the
same applies; on link-time compilers it is neutral. **Risk: low. Effort: S.** (Relies on a three.js
internal that the code base already reads elsewhere: `isReady`, `getUniforms`.)

---

## 7. How to prove an improvement without a real GPU

### 7.1 Principle

Counts are the result; software-GL seconds are a sanity check. A change is an improvement when the
counts before a milestone go down and nothing new is compiled or uploaded after it. Two milestones:

- **reveal**: the task that removes `hidden` from `#launchScreen` (probe mark `launch`; `launch-painted`
  is the second animation frame after it);
- **enter-ready**: everything the default stage needs is warmed. Today that is the same instant as
  reveal for the stage itself, and `buttons-enabled` (all `[data-char]`, `[data-venue]` enabled) for the
  streamed extras. After 6.1 the game must expose it — use the `performance.mark` names of 6.15 and let
  the probe read them (the probe currently reads `#bootLoaderPct`, `#bootLoaderStatus`, `#launchScreen`
  and the buttons' `disabled` state: **update `probe.js` when the boot DOM or the gating changes**).

### 7.2 The measurements

All from `run.cjs` (appendix A); field names are those of its JSON.

| metric | field | baseline (`f29fe67`, production build) |
|---|---|---|
| programs linked before reveal | `atLaunch.programs` | 73 |
| GLSL characters before reveal | `atLaunch.shaderChars` | 6 080 265 |
| programs linked before enter-ready / after streaming | snapshot `settled`.`programs` | 85 |
| programs linked while entering the stage, cycling 4 cameras, 7 guitars, 3 venues | later snapshots | +0 (must stay +0 for the default selection; on-demand picks may compile, behind a busy state) |
| GL textures / bytes allocated incl. mips before reveal | `atLaunch.textures`, `.texAllocBytes` | 186 / 338 357 372 (323 MiB) |
| texture bytes uploaded before reveal | `atLaunch.texUploadBytes` (`.texUploads`) | 244 648 988 (187 uploads, 131 mip chains) |
| vertex data before reveal | `atLaunch.bufferBytes` | 8 461 148 (812 `bufferData`) |
| requests / decoded bytes before reveal (resource timing: no HTML, no favicon) | `atLaunch.requests`, `.decodedBytes` | 27 (26 same-origin + the fonts stylesheet) / 11.37 MB |
| bytes on the wire before reveal | `wire_bytes.py run.json dist launch` | 9.35 MB (28 files incl. HTML and favicon) |
| long tasks before reveal: count, sum, longest, over 250 ms, total blocking time | `atLaunch.longTasks`, `.longSum`, `.longMax`, `.longOver250`, `.tbt` | 42–70, 12.8–14.4 s, 1.2–1.4 s, ~21, 10.7–11.7 s (all inflated by software GL; compare like with like) |
| draws per launch frame ("Look") | `e1.cjs` → `frames.launch_look.drawsPerFrame` | 222 (179 with the crowd culled, 158 without thumbnails too) |
| crowd culled in the default launch view | `e1.cjs` → `crowdVisible.launch_look` | `[true, true, true]` — should become `false` |
| programs drawn by the first screen | `analyze_views.cjs` | 41 of 73 |
| reveal, software GL | mark `launch` | 21.1 / 22.6 / 22.8 / 23.7 s |
| reveal, software GL, spinner rendering dropped | `--opts '{"noSpinner":true}'` | 13.6 / 16.3 / 16.3 s |
| first frame after reveal | `launch-painted` − `launch` | 0.8–0.9 s |
| streamed extras ready | `buttons-enabled` − `launch` | 37.7 s (dev) / 46.2 s (prod); 10.1 s when 3 of 4 launch frames are dropped |
| per-program and per-texture cost | `--sync` + `analyze_sync.cjs` | section 4.1 |

### 7.3 Procedure

```
S=/tmp/claude-0/s/767637191183/scratchpad ; T=$S/wf/loadaudit
# 1. production build of baseline and of the candidate, each served statically on its own port
#    (baseline build: $T/rel/dist, served on 127.0.0.1:5190 while this audit ran — restart it if gone)
cd <worktree> && npm run build && (cd dist && nohup python3 -m http.server <PORT> --bind 127.0.0.1 >/dev/null 2>&1 &)
# 2. alternate baseline and candidate, three times each, boot only, spinner dropped
$S/tools/gpu-run.sh node $T/run.cjs --url http://127.0.0.1:5190/  --out $T/out/base_1 --steps boot --opts '{"noSpinner":true}'
$S/tools/gpu-run.sh node $T/run.cjs --url http://127.0.0.1:<PORT>/ --out $T/out/cand_1 --steps boot --opts '{"noSpinner":true}'
#    ... _2, _3; compare medians of marks.launch and the atLaunch counters; discard pairs whose loadAvgStart differ by > 1
# 3. once per candidate: full flow for late compiles (about 2 minutes)
$S/tools/gpu-run.sh node $T/run.cjs --url http://127.0.0.1:<PORT>/ --out $T/out/cand_flow --steps boot,settle,enter,cams
# 4. once per candidate: bytes, programs per view (dev server of the worktree), per-program cost
python3 -I $T/wire_bytes.py $T/out/cand_1.json <worktree>/dist launch
$S/tools/gpu-run.sh node $T/run.cjs --url http://127.0.0.1:<PORT>/ --out $T/out/cand_sync --sync --steps boot && node $T/analyze_sync.cjs $T/out/cand_sync.json
$S/tools/gpu-run.sh node $T/e1.cjs <DEV_PORT> $T/out/cand_e1 && node $T/analyze_views.cjs $T/out/cand_e1.json $T/out/cand_sync.costs.json
# 5. inventory (dev server; needs window.__shredder)
$S/tools/gpu-run.sh node $T/run.cjs --url http://localhost:<DEV_PORT>/ --out $T/out/cand_dev --three --steps boot,settle,enter
node $T/analyze_programs.cjs $T/out/cand_dev.json --users --keys
```

Rules learned while measuring:

- One boot is 25–45 s of browser time; the full click-through flow takes 4 minutes because Playwright
  clicks wait on animation frames at 1 fps — keep steps few, drive modes through `window.__shredder`
  where possible (as `e1.cjs` does).
- Never compare a run with the spinner to one without it, or runs under different load.
- A sync run (`--sync`) is for attribution only; its total time is not comparable to anything.
- `gl.finish()` does not wait in Chrome. Use read-backs.

### 7.4 Suggested acceptance targets

| | after steps 2–4 of 6.0 | after step 5 |
|---|---|---|
| programs before reveal | ≤ 42 | ≤ 25 |
| programs after enter-ready, default selection, entering + 4 cameras | +0 | +0 |
| wire bytes before reveal | ≤ 6.1 MB | ≤ 6.1 MB (≤ 5.0 MB with 6.6 + 6.7) |
| texture bytes allocated before reveal | ≤ 185 MiB | ≤ 185 MiB |
| draws per launch frame | ≤ 160 | ≤ 160 |
| spinner-less reveal here, median of 3 alternating pairs | ≥ 30 % below the baseline of the same session | ≥ 55 % below |
| longest long task before reveal | not above the baseline of the same session | same |
| looks | contact sheets of launch screen (both tabs), 3 venues × 4 cameras, guitar and character switches: no difference that is not intended | same, plus per-class material close-ups |

---

## 8. Open questions

1. **Real hardware.** Nobody has measured a first visit on a real GPU (issue #7). Whether download or
   shader compile dominates there decides whether 6.6/6.7 or 6.4 matters more. 6.15 makes it
   measurable; someone has to run it, with a fresh browser profile, on a Windows laptop at least.
2. **Thumbnails.** May the seven live 3D thumbnails become images (static, or a sprite-sheet spin)?
   May new binary files be added for them (and for 512×256 HDRIs, a small favicon)?
3. **Deferred crowd.** Is a gated "Enter Stage" (progress on the button for the rare early click)
   acceptable, and may the crowd appear late when the launch camera is orbited toward it?
4. **After the merges.** How many programs and passes did the render track add, and did the
   characters track change the crowd (impostors baked at boot would add CPU work and textures before
   reveal unless deferred)? If the scene is now drawn into an off-screen target for post-processing,
   does `warmDraw` warm that path? Check `slowDraws` per framebuffer in a `--sync` run and that
   `programs` stays flat after enter-ready.
5. **Browsers without `KHR_parallel_shader_compile`.** They take the serial branch (one main-thread
   stall per program). Which current browsers those are was not checked; the parallel branch itself is
   unverified on any machine available here.
6. **Cloudflare.** Can the owner add a cache rule for `/models/*` and `/env/*` and enable Brotli? If
   not, is a service-worker cache wanted?
7. **Material look.** U3 (no specular extension on Alex, default maps on skinned materials), U4
   (single-sided Les Paul / Ibanez, no AO map) and U8 (PBR festival ground) change shading slightly;
   whoever owns those materials after the merge should approve the before/after renders.
8. **Selection latency.** With guitars, characters and venues on demand, the first pick of each waits
   for a download and preparation. Is a short busy state on the control acceptable, or should bytes be
   prefetched in idle time (costs up to 5.3 MB per session that never uses them)?

---

## Appendix A. Tools and data (`/tmp/claude-0/s/767637191183/scratchpad/wf/loadaudit/`)

The scratch directory can be cleared; if it is gone, the notes on `probe.js` below are enough to rebuild it.

| file | what it does |
|---|---|
| `probe.js` | Init script (inject with Playwright `addInitScript` before any page script; options in `window.__probeOpts`). Wraps `WebGL2RenderingContext.prototype`: `createProgram`/`shaderSource`/`attachShader`/`linkProgram` (parses `#define`s and light-array sizes out of the sources), all program queries (time blocked per program), `useProgram` + every draw call (draws per program and framebuffer), `createTexture`/`texStorage2D`/`texImage2D`/`texSubImage2D`/`generateMipmap` (size, format, levels, bytes, source kind), `bufferData`, `renderbufferStorage*`; `createImageBitmap`; a `longtask` observer; animation-frame gaps; the boot status line; reveal by `MutationObserver` on `#launchScreen`. `window.__probe.snapshot(label)` returns the counters. Options: `sync` (read one pixel back after every draw; force every texture complete after upload / mips), `syncBootOnly`, `noSpinner` (drops the boot spinner's full-canvas clear and the draws of programs built for the spinner's light rig — recognised as 3 directional and 0 spot lights: adapt if that rig changes), `launchFrameSkip: N` (after reveal only every Nth animation frame reaches the GPU). `usedStart()/usedStop()` list the programs that issued draws in between. |
| `run.cjs` | Runner: `--url`, `--out`, `--steps boot,settle,frames,chars,enter,cams,guitars,venues`, `--sync`, `--profile` (CDP CPU profile per phase), `--three` (three.js materials / programs / textures / geometries through `window.__shredder`, dev server only), `--opts '<json>'` (probe options), `--mbit N --rtt ms` (CDP network throttling; not used in this audit). Writes one JSON; records `os.loadavg()` at start and end. |
| `e1.cjs` | Dev server: programs drawn per view, crowd visibility per frame, draws and ms per frame with the crowd and the thumbnails switched off (uses private members of `StageScene`: adapt after 6.2). |
| `e2.cjs` | Production build: streaming time with `launchFrameSkip`, and whether headwear / shades compile programs. |
| `analyze_programs.cjs` | Program table joined with three.js users and decoded cache keys (`--users`, `--keys`). |
| `analyze_sync.cjs` | Per-program and per-texture cost from a `--sync` run; writes `<run>.costs.json`. |
| `analyze_views.cjs` | First-screen / thumbnail / crowd program sets and their cost. |
| `analyze_need.cjs` | GPU resources by scene visibility at a three.js dump. |
| `analyze_profile.cjs` | CPU profile split by boot phase: idle / native / GC / JS, app-only call tree. |
| `wire_bytes.py` | Wire bytes of the requests made before a mark (gzip as GitHub Pages serves them). |
| `hdrs.sh`, `live/headers.txt` | Response headers of the live site for every file. |
| `glbinfo.cjs`, `out/glb.txt` | Offline GLB inventory: images with sizes, materials, attributes, skins. |
| `hdr_downscale.py`, `hdr/` | Size check for 512×256 and 256×128 HDRIs (scratch files, not product assets). |
| `rel/` | Copy of `f29fe67` with `dist/` built (served on 127.0.0.1:5190 during the audit). |
| `NOTES.md` | Working notes: every run, its file and its headline numbers. |

Runs behind the numbers (`out/`): `dev_async.json` (+ `.boot.cpuprofile`, `.settle.cpuprofile`,
`.programs.json`) — dev server, full click-through with three.js dumps; `prod_async.json` — production,
boot + streaming + enter; `prod_sync.json` (+ `.costs.json`) — production, real round trips;
`prod_boot_a/b/c.json`, `prod_boot_nospinner/2/3.json` — alternating baseline / spinner-less boots;
`e1.json`, `e2.json`. `prod_sync_flushonly.*` is the discarded first attempt that used `gl.finish()`.

## Appendix B. All 85 programs of the baseline

Ids are creation order (identical in dev and production builds up to the reveal). "Signature" is the
light rig the program was compiled for. "Needed by" is from the per-view draw recording; costs are from
the production sync run (programs created after the reveal were not costed).

| # | when | signature | type | distinguishing defines | used by | needed by | link + first use here (ms) |
|---|---|---|---|---|---|---|---|
| 0 | boot | spinner | Standard | OPAQUE MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | strat body | spinner only | 180 |
| 1 | boot | spinner | Standard | OPAQUE COLOR MAP | guitar detail (wood) | spinner only | 85 |
| 2 | boot | spinner | Standard | OPAQUE COLOR | guitar detail (metal) | spinner only | 65 |
| 3 | boot | — | Shader | — | PMREM equirect→cubeUV | first screen | 54 |
| 4 | boot | — | Shader | n=20 | PMREM blur | first screen | 126 |
| 5 | boot | stage | Physical | CLEARCOAT | drum shells, guitar picks, shades lens | first screen | 319 |
| 6 | boot | stage | Standard | OPAQUE MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | strat-like guitars (5), amp cabinet | first screen | 321 |
| 7 | boot | stage | Standard | OPAQUE COLOR MAP | guitar detail (wood) | first screen | 258 |
| 8 | boot | stage | Standard | OPAQUE COLOR | guitar detail (metal) | first screen | 282 |
| 9 | boot | stage | Physical | DOUBLE_SIDED MAP NORMALMAP SKINNING | AvatarBody, AvatarHead | first screen | 417 |
| 10 | boot | stage | Physical | DOUBLE_SIDED SKINNING | AvatarEyelashes | first screen | 284 |
| 11 | boot | — | Shader | DOUBLE_SIDED COLOR INSTANCING INSTANCING_COLOR | light beams | first screen | 69 |
| 12 | boot | — | Basic | COLOR INSTANCING INSTANCING_COLOR MAP | floor light pools | first screen | 92 |
| 13 | boot | stage | Standard | OPAQUE COLOR INSTANCING INSTANCING_COLOR | fixture heads/hangers, tinted pedals | first screen | 275 |
| 14 | boot | — | Basic | OPAQUE COLOR INSTANCING INSTANCING_COLOR | lenses, emissive glow props | first screen | 55 |
| 15 | boot | stage | Standard | OPAQUE MAP NORMALMAP ROUGHNESSMAP | concrete, deck, curtain, drum heads, brick | first screen | 324 |
| 16 | boot | stage | Standard | OPAQUE NORMALMAP | venue walls/ceiling | first screen | 257 |
| 17 | boot | stage | Standard | OPAQUE EMISSIVEMAP MAP | tour banner | first screen | 249 |
| 18 | boot | stage | Standard | OPAQUE | 32 plain materials (hardware, cables, boots, mic stand, pedal LEDs …) | first screen | 209 |
| 19 | boot | stage | Standard | DOUBLE_SIDED OPAQUE EMISSIVEMAP MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | flood_lights | first screen | 280 |
| 20 | boot | stage | Standard | FLIP_SIDED MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | flood_lights_glass | first screen | 268 |
| 21 | boot | stage | Standard | MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | flood_lights_glass | first screen | 263 |
| 22 | boot | stage | Standard | OPAQUE INSTANCING | instanced arena props, crowd boots, phones | first screen | 226 |
| 23 | boot | stage | Standard | OPAQUE COLOR INSTANCING INSTANCING_COLOR | far crowd | first screen | 217 |
| 24 | boot | stage | Standard | OPAQUE INSTANCING MAP NORMALMAP ROUGHNESSMAP | speaker grilles | first screen | 299 |
| 25 | boot | stage | Standard | OPAQUE MAP | kick front head | first screen | 208 |
| 26 | boot | stage | Standard | DOUBLE_SIDED OPAQUE MAP NORMALMAP ROUGHNESSMAP | cymbals | first screen | 275 |
| 27 | boot | stage | Standard | DOUBLE_SIDED OPAQUE MAP SKINNING | Human.body, Human.teeth_base, Human.tongue01 | first screen | 244 |
| 28 | boot | stage | Standard | DOUBLE_SIDED OPAQUE MAP NORMALMAP SKINNING | Human.female_casualsuit01 | first screen | 272 |
| 29 | boot | stage | Standard | DOUBLE_SIDED OPAQUE ALPHATEST MAP SKINNING | Human.high-poly, Human.ponytail01, avaturn_hair_0_material | first screen | 223 |
| 30 | boot | stage | Standard | DOUBLE_SIDED OPAQUE SKINNING | Human.mindfront_eyebrows_02, avaturn_look_0_material, avaturn_shoes_0_material | first screen | 227 |
| 31 | boot | stage | Standard | OPAQUE COLOR MAP NORMALMAP ROUGHNESSMAP | guitar straps (2) | first screen | 285 |
| 32 | boot | stage | Physical | DOUBLE_SIDED INSTANCING MAP NORMALMAP | AvatarBody, AvatarHead, AvatarLeftEyeball | crowd | 272 |
| 33 | boot | stage | Physical | DOUBLE_SIDED COLOR INSTANCING INSTANCING_COLOR MAP NORMALMAP | outfit_bottom, outfit_shoes, outfit_top | crowd | 323 |
| 34 | boot | stage | Standard | DOUBLE_SIDED OPAQUE INSTANCING MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | Body | crowd | 264 |
| 35 | boot | stage | Standard | DOUBLE_SIDED OPAQUE INSTANCING MAP NORMALMAP | Eyes | crowd | 270 |
| 36 | boot | stage | Standard | OPAQUE ALPHATEST INSTANCING MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | Head | crowd | 351 |
| 37 | boot | stage | Standard | DOUBLE_SIDED OPAQUE ALPHATEST COLOR INSTANCING INSTANCING_COLOR MAP NORMALMAP | avaturn_hair_0_material | crowd | 235 |
| 38 | boot | stage | Standard | COLOR INSTANCING INSTANCING_COLOR MAP NORMALMAP | avaturn_hair_1_material | crowd | 228 |
| 39 | boot | stage | Standard | DOUBLE_SIDED OPAQUE AOMAP INSTANCING MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | avaturn_shoes_0_material | crowd | 237 |
| 40 | boot | stage | Standard | DOUBLE_SIDED OPAQUE AOMAP COLOR INSTANCING INSTANCING_COLOR MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | avaturn_look_0_material | crowd | 253 |
| 41 | boot | stage | Standard | DOUBLE_SIDED OPAQUE INSTANCING MAP | Human.body | crowd | 200 |
| 42 | boot | stage | Standard | DOUBLE_SIDED OPAQUE COLOR INSTANCING INSTANCING_COLOR MAP NORMALMAP | Human.female_casualsuit01 | crowd | 240 |
| 43 | boot | stage | Standard | DOUBLE_SIDED OPAQUE ALPHATEST INSTANCING MAP | Human.high-poly | crowd | 209 |
| 44 | boot | stage | Standard | DOUBLE_SIDED OPAQUE COLOR INSTANCING INSTANCING_COLOR | Human.mindfront_eyebrows_02 | crowd | 218 |
| 45 | boot | stage | Standard | DOUBLE_SIDED OPAQUE ALPHATEST COLOR INSTANCING INSTANCING_COLOR MAP | Human.ponytail01 | crowd | 265 |
| 46 | boot | stage | Standard | DOUBLE_SIDED OPAQUE MAP METALNESSMAP NORMALMAP ROUGHNESSMAP SKINNING | Body | first screen | 305 |
| 47 | boot | stage | Standard | DOUBLE_SIDED OPAQUE MAP NORMALMAP SKINNING | Eyes | first screen | 263 |
| 48 | boot | stage | Standard | FLIP_SIDED MAP NORMALMAP SKINNING | EyeAO, Eyelash, avaturn_hair_1_material | first screen | 312 |
| 49 | boot | stage | Standard | MAP NORMALMAP SKINNING | EyeAO, Eyelash, avaturn_hair_1_material | first screen | 342 |
| 50 | boot | stage | Standard | OPAQUE ALPHATEST MAP METALNESSMAP NORMALMAP ROUGHNESSMAP SKINNING | Head | first screen | 304 |
| 51 | boot | stage | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP METALNESSMAP NORMALMAP ROUGHNESSMAP SKINNING | Teeth, avaturn_shoes_0_material | first screen | 322 |
| 52 | boot | stage | Standard | DOUBLE_SIDED OPAQUE ALPHATEST MAP NORMALMAP SKINNING | avaturn_hair_0_material | first screen | 274 |
| 53 | boot | — | Depth | FLIP_SIDED | rigid casters | first screen | 24 |
| 54 | boot | — | Depth | DOUBLE_SIDED SKINNING | skinned casters | never drawn | 68 |
| 55 | boot | — | Depth | DOUBLE_SIDED | (never drawn) | never drawn | 8 |
| 56 | boot | — | Depth | FLIP_SIDED INSTANCING | instanced casters | first screen | 33 |
| 57 | boot | — | Depth | FLIP_SIDED COLOR INSTANCING INSTANCING_COLOR | instanced casters with instance colour | first screen | 33 |
| 58 | boot | — | Depth | FLIP_SIDED ALPHATEST MAP SKINNING | skinned cut-out | first screen | 91 |
| 59 | boot | — | Depth | DOUBLE_SIDED ALPHATEST MAP SKINNING | skinned cut-out | first screen | 67 |
| 60 | boot | — | Depth | FLIP_SIDED SKINNING | (never drawn) | never drawn | 5 |
| 61 | boot | thumb | Standard | OPAQUE MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | strat-like guitars (5) | thumbnails | 149 |
| 62 | boot | thumb | Standard | OPAQUE COLOR MAP | guitar detail (wood) | thumbnails | 141 |
| 63 | boot | thumb | Standard | OPAQUE COLOR | guitar detail (metal) | thumbnails | 131 |
| 64 | boot | thumb | Standard | DOUBLE_SIDED OPAQUE | Nickel silver | thumbnails | 163 |
| 65 | boot | thumb | Physical | DOUBLE_SIDED AOMAP CLEARCOAT MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | Ebony lacquer | thumbnails | 223 |
| 66 | boot | thumb | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | SmallbitsBake, MainBake | thumbnails | 220 |
| 67 | boot | thumb | Physical | DOUBLE_SIDED CLEARCOAT MAP | Black top hat | thumbnails | 192 |
| 68 | boot | thumb | Standard | DOUBLE_SIDED OPAQUE NORMALMAP | Strings | thumbnails | 146 |
| 69 | boot | thumb | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP | lambert4SG | thumbnails | 145 |
| 70 | boot | thumb | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP NORMALMAP TANGENT | lambert5SG | thumbnails | 144 |
| 71 | boot | — | Depth | FLIP_SIDED MAP | rigid casters whose material has a map | first screen | 95 |
| 72 | boot | — | Depth | DOUBLE_SIDED MAP SKINNING | skinned casters whose material has a map | first screen | 150 |
| 73 | after reveal | stage | Standard | DOUBLE_SIDED OPAQUE | Nickel silver | guitar when picked | not measured |
| 74 | after reveal | stage | Physical | DOUBLE_SIDED AOMAP CLEARCOAT MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | Ebony lacquer | guitar when picked | not measured |
| 75 | after reveal | stage | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP METALNESSMAP NORMALMAP ROUGHNESSMAP | SmallbitsBake, MainBake | guitar when picked | not measured |
| 76 | after reveal | stage | Physical | DOUBLE_SIDED CLEARCOAT MAP | Black top hat | guitar when picked | not measured |
| 77 | after reveal | stage | Standard | DOUBLE_SIDED OPAQUE NORMALMAP | Strings | guitar when picked | not measured |
| 78 | after reveal | stage | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP | lambert4SG | guitar when picked | not measured |
| 79 | after reveal | stage | Standard | DOUBLE_SIDED OPAQUE AOMAP MAP NORMALMAP TANGENT | lambert5SG | guitar when picked | not measured |
| 80 | after reveal | — | Basic | MAP | club neon logo | venue when picked | not measured |
| 81 | after reveal | stage | Lambert | OPAQUE MAP NORMALMAP | festival ground | venue when picked | not measured |
| 82 | after reveal | — | Basic | FLIP_SIDED OPAQUE MAP | festival sky dome | venue when picked | not measured |
| 83 | after reveal | — | Points | OPAQUE | festival stars | venue when picked | not measured |
| 84 | after reveal | — | Shader | OPAQUE | festival LED wall | venue when picked | not measured |
