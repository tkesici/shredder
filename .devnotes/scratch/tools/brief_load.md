# Track `look`, loading stage — a fast first screen and no freezes

## Why

The owner's request, translated from Turkish: "Check everything again and optimise the loading."
Their first complaint about this game was that the screen froze while it loaded.

## What exists

- `S/wf/loadaudit/PLAN.md` is a measured plan for exactly this work (boot timeline, what every
  shader program and texture costs, sixteen options in priority order, how to prove an improvement
  on this machine, tools in `S/wf/loadaudit/`). Read sections 0, 6 and 7 completely and the rest as
  you need it. It was measured on the baseline `f29fe67`: every line number and program count in it
  predates the render work that is now in the trunk (off-screen HDR pipeline, post passes, new
  shadow stand-ins, more programs, about 2 s more boot on software GL; see `S/wf/render-1/NOTES.md`).
- Measured on the trunk by the render track's closing stage (`S/wf/render-3/NOTES.md`): boot to
  the launch screen 18.7 s against 16.8 s for the baseline on this machine (3 boots each), 83
  against 75 shader programs at the launch screen, 94 against 85 after streaming; procedural
  texture prewarm 88-123 ms in total, longest map 20-33 ms. The trunk is live: players currently
  wait longer than before the overhaul. Getting below the baseline is the first goal of this stage.
- The plan's tools: `S/wf/loadaudit/run.cjs` with `probe.js` (marks, program, texture and byte
  counters, long tasks), `analyze_*.cjs`, `wire_bytes.py`, `e1.cjs` (programs drawn per view).

## Goal

A first-time visitor reaches the launch screen as early as possible, the page never freezes on the
way, and nothing is compiled, uploaded or downloaded in a frame of play. Total work may be spread
out and deferred, but a player who clicks through at once must not wait longer than today.

## Order of work

0. Re-take the inventory on the trunk with the plan's tools: programs linked before the reveal and
   after streaming, what each is for, which of them the first screen draws, textures and bytes
   before the reveal, long tasks, draws per launch frame. This is your "before"; the plan's own
   numbers are the production baseline. Note where the render work changed the plan's assumptions.
1. Make the boot measurable (plan 6.15): `performance.mark` at the phase boundaries and a `?boot=1`
   readout (phase times, programs, whether `KHR_parallel_shader_compile` is present, renderer
   string). Nobody has measured this game on a real GPU; the owner will use this readout.
2. Cull the crowd correctly (6.5).
3. Launch-screen thumbnails without per-frame rendering, other guitars on demand (6.2). This also
   closes GitHub issue #6 (seven thumbnails re-rendered every frame).
4. Fewer shader programs (6.4, 3.3, 3.4): crowd in one material class, shadow depth programs (the
   render work already replaced the stand-ins: re-check what is left), then the remaining classes.
5. Reveal the launch screen when the first scene can be drawn and prepare the rest behind it (6.1),
   with paced launch rendering while work is pending (6.3), warm-drawing of late arrivals and at
   most one new program per warm-draw batch (6.16), everything else on demand (6.9).
6. Network and bytes (6.6, 6.7, 6.11), boot spinner and small CPU items (6.8, 6.12).

Not in this stage: one animation-frame loop (6.13) and one skeleton per character (6.14) cut through
the other track's files and are done after the tracks are merged. Edge caching (6.10) is a setting
only the owner can change: put the exact rule you recommend in your report.

Stop after any step if the next one cannot be made safe; a smaller change that is proven beats a
larger one that is not.

## Decisions already taken on the plan's open questions

- Thumbnails may become image files, rendered by the game's own renderer through a dev-only route
  or script kept in the repo so they can be regenerated when a guitar's look changes. New binary
  files are allowed for these, for a small favicon, and for 512×256 environment maps if a
  before/after close-up of chrome and lacquer under each venue shows no loss a player would notice
  (all three venues must keep one size).
- Enter Stage may be gated with visible progress when it is clicked before the stage is ready. It
  must never dead-end: a failed deferred download is retried and then reported; changing the
  selection while something loads is handled; the hidden-tab case is handled.
- The crowd may arrive after the reveal only if it cannot be seen popping in.
- On-demand guitars, characters and venues: a short busy state on first pick is acceptable. Prefetch
  in idle time after the first screen is interactive, most likely picks first, never before the reveal.
- A material unification that changes shading is allowed only if a before/after contact sheet from
  the game's cameras shows no difference a player would notice. Otherwise skip it and say so.

## Constraints

- Looks do not change, apart from what a decision above allows: three venues × four cameras, the
  launch screen in both preview modes, the boot spinner and the thumbnails match the trunk (contact
  sheets from identical cameras, looked at).
- The incremental warm-up API of `ConcertRenderer` stays the single way programs get created.
- Characters and the crowd's look belong to a later stage on this branch; `RealisticCrowd.ts` is
  yours for culling, material classes and staging only.
- The other track is rebuilding first person right now and will remove `PovViewmodel.ts`: do not
  build on it and do not edit it. See "Where the code stands" in `COMMON.md` for the file split.
- three.js r174, no new npm packages, no service worker.

## Acceptance (plan 7.2–7.4; production builds served statically, baseline and candidate alternated three times each, spinner dropped, medians)

Report each against both the trunk before your work and the production baseline:

- programs linked before the reveal and in total; target: the plan's ≤ 42 before the reveal plus
  the post-processing programs the render work added (count them), and lower if the remaining
  unifications hold up;
- zero programs linked or shaders compiled in a frame of play: wrap `gl.createProgram`,
  `gl.linkProgram` and `gl.compileShader` from an init script and log every call after the stage is
  entered, through all four cameras, three venues, seven guitars, four characters and three quality
  tiers. On-demand items may compile only inside their busy state;
- bytes on the wire before the reveal (plan target ≤ 6.1 MB; ≤ 5.0 MB with smaller environment maps
  and favicon), GPU texture memory before the reveal, draws per launch frame (≤ 160);
- time to reveal without the spinner at least 30 % below the trunk in the same session; time from
  page load to standing on the stage for a player who clicks Enter at once: not above the trunk;
- longest main-thread task before the reveal and between reveal and stage: not above the trunk, and
  no task above 250 ms that is not a shader first use;
- reveal time on a throttled connection (10 Mbit/s through CDP) before and after;
- robustness runs, each ending on a playable stage: Enter clicked at the reveal; guitar, character
  and venue changed while their files load; a deferred download aborted once; tab hidden during boot;
- the adapted `S/logic_test.cjs` passes; `renderer.info.memory` settles over three rounds of venue,
  guitar and character switches; `npx tsc --noEmit` clean; `npm run build` succeeds.
