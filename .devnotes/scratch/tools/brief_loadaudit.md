# Loading audit and plan (read-only)

The owner asked to "optimise the loading". In the previous round the longest freeze during boot was
cut from 11 s to about 1.3 s (software GL), but time to the launch screen went *up* from about 17 s
to about 20 s, because more is prepared up front. Nobody has measured on a real GPU.

A later agent will implement the optimisation after three other tracks (hand posing and first
person, render pipeline and stage look, characters and crowd) are merged. Your job now is to give
that agent a measured, prioritised plan. You work read-only in `/home/user/shredder` (commit
`f29fe67` = production). Do not edit product files. Scratch files go in `S/wf/loadaudit/`. The
baseline dev server runs on port 5173; a production build can be made in a copy
(`git archive HEAD | tar x -C S/wf/loadaudit/rel && cd there && ln -s /home/user/shredder/node_modules node_modules && npm run build`)
and served with `python3 -m http.server`. Follow `COMMON.md` for browser use.

Known so far (software GL, dev server, this machine): downloads and parsing end at ~1.6 s, the
stage is built by ~2.2 s, and "Preparing shaders & textures" runs from 2.2 s to 20.6 s, almost all
of it native time inside the GL driver (17.5 s of "(program)" in the CPU profile; `onFirstUse`
1.2 s; `texSubImage2D` 0.3 s). After entering the stage there are 85 shader programs, 170
geometries, 197 textures. `S/profile_boot.cjs` produced these numbers; read and reuse it.

Work out and report:

1. The boot timeline in detail: what is downloaded (bytes per file, order, concurrency, what blocks
   what), what is parsed and built on the main thread (per function), what is sent to the GPU
   (programs, textures with sizes and formats, geometries), and which of it is needed for the first
   thing the player sees (the launch screen with one character, one guitar, the stage) versus only
   later (the other six guitars and their spinning thumbnails, other characters, other venues' HDRIs,
   first-person view model, crowd, band).
2. The shader programs: dump every program after entering the stage with its material type and the
   defines that make it unique (`renderer.info.programs`, each has `cacheKey` and `name`; the
   material's `customProgramCacheKey`, `defines` and the parameters three.js hashes are in
   `renderer.properties`). Cluster them: which permutations exist only because of an incidental
   difference (a map present on one material and not another, vertex colours, a different light
   count, `alphaTest`, double-sidedness, clearcoat on one object, skinning with a different bone
   texture setup, instancing, fog, tone mapping)? Estimate how many programs a disciplined material
   set would need, and list the concrete unifications in order of programs saved.
3. Time per program and per texture in this environment (wrap `gl.linkProgram`/`getProgramParameter`
   and texture uploads from an init script, or instrument a scratch copy), so the plan can say what
   a program costs here. State clearly that real GPUs differ and how: on Windows/ANGLE each program
   is compiled to HLSL and typically costs tens to hundreds of milliseconds.
4. What a real machine pays that this one does not: network (the files are served from GitHub Pages
   behind Cloudflare, `max-age=600`; total bytes before the launch screen at 10, 50 and 200 Mbit/s),
   image decode, texture upload, driver shader compile. Check the response headers of the live site
   (`curl -sI https://shredder.tevfikkesici.com/models/guitar_strat.glb` and friends): compression,
   caching, HTTP version.
5. Options, each with expected saving, risk and effort, in priority order. Consider at least:
   showing the launch screen as soon as the first scene can be drawn and preparing the rest in the
   background while the player chooses (with "Enter Stage" waiting only for what it needs);
   loading the other guitars, characters and venues on demand or in idle time; static or lazily
   rendered guitar thumbnails instead of seven live 3D views (GitHub issue #6: they are re-rendered
   every frame today); fewer shader programs; smaller or fewer textures and HDRIs (resolution
   actually needed, formats, mipmaps); `<link rel="preload">`/`modulepreload` and fetch priority so
   downloads start before the JavaScript runs; avoiding duplicate work (measuring guitars, baking
   crowd variants, building procedural textures) or moving it to idle time or a worker; a repeat-
   visit cache; one animation-frame loop instead of two (`GameController` and `StageScene` each run
   their own).
6. The measurements the implementer should use to prove an improvement without a real GPU: counts
   (programs compiled, texture bytes uploaded, bytes downloaded, main-thread long tasks) before the
   launch screen is interactive and before the stage is entered, plus software-GL wall time as a
   relative number.

Be concrete: name files, functions and line numbers. Where you are unsure, say so and say what
measurement would settle it.
