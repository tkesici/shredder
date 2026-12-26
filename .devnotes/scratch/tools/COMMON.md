# Shredder — rules every agent follows

Read this whole file before doing anything else. `S` below means `/tmp/claude-0/s/767637191183/scratchpad`.

## The project

`/home/user/shredder` (GitHub `tkesici/shredder`) is a browser 3D concert guitar game that is live in
production with real players. Vite 6, TypeScript 5.7 strict, three.js r174 (WebGL2), Tailwind. No test
framework; checks are done with headless Chromium scripts.

Source map (`src/`):

- `main.ts` boot screen, launch screen wiring, DEV handle
- `engine/ConcertRenderer.ts` the single shared WebGL renderer: HDR off-screen pipeline, quality
  tiers, incremental GPU warm-up, env maps; `engine/PostEffects.ts` haze, bloom, tone mapping, grade
- `engine/FrameGovernor.ts` dynamic resolution and quality tier
- `engine/HumanIK.ts` rig-independent arm and finger IK, posable hand skin
- `game/AssetLoader.ts` downloads, guitar normalisation, character rigging, material setup
- `game/GuitarDetail.ts` per-guitar measured spec (`GuitarGeometrySpec`), procedural frets and strings
- `game/GuitarHoldPose.ts` how a guitar hangs on a body and how both hands hold it
- `theory/fingering.ts` which finger frets which string of a chord shape; `game/FretboardGeometry.ts`;
  `game/FrettingHand.ts` places the fretting hand for a fingering (solved once, cached, blended)
- `game/GuitarStrap.ts`, `game/GuitaristCharacter.ts` (lead), `game/PovViewmodel.ts` (first person)
- `game/StageScene.ts` scene, cameras, band, per-frame update, launch-screen thumbnails
- `game/StageLighting.ts`, `game/StageTextures.ts` (procedural textures), `game/ArenaBuilder.ts`,
  `game/DrumKitBuilder.ts`, `game/RealisticCrowd.ts`, `game/CharacterCustomizer.ts`, `game/FaceTexture.ts`
- `game/GameController.ts` input, scoring, song flow; `game/Songs.ts`; `theory/chords.ts`, `theory/tunings.ts`
- `audio/*`, `ui/*`, `index.html`, `src/style.css`

Conventions you will meet:

- Normalised guitar space: headstock toward +X, body toward −X, bass side +Y, strings face +Z.
  `GuitarGeometrySpec` (in `AssetLoader.ts`) documents every measured field.
- The lead guitarist stands on the stage (floor at y = 1.25) and faces +Z, toward the crowd.
  Characters use Mixamo bone names (`LeftHand`, `LeftHandIndex1`, `Spine2`, `Head`, ...).
- `FretShape` is six fret numbers ordered string 1 (high E) to string 6 (low E); −1 is a muted string.
- In dev builds `window.__shredder = { stageScene, assets, THREE, controller, audioEngine }`.

Controls and selectors (default "WASD" scheme):

- chords: `KeyY KeyU KeyI KeyP KeyR KeyT KeyJ KeyK KeyL KeyN` play E Em A Am D Dm G C F B7 (open
  bank) or the ten power chords (other bank); `Space` strums; `Digit1`..`Digit6` pluck single strings;
  `KeyV` cycles the camera; mouse wheel changes guitar; `Escape` opens settings.
- HUD (after entering the stage): `[data-cam="0|1|2|3"]` = TPS, POV, Front, Arena;
  `[data-stage-guitar="strat|sunburst|ibanez|acoustic|12string|classical|bass"]`;
  `[data-stage-venue="hall|club|festival"]`.
- Launch screen: `[data-char="alex|devon|chloe|maya"]`, `[data-venue]`, `[data-guitar]`,
  `[data-headwear]`, `#btnToggleShades`, `#btnEnterStage`.

## This machine

- 4 CPU cores, no GPU. Browsers render with software GL (SwiftShader): the game takes about 20 s to
  reach the launch screen and runs at a few frames per second. Timings are only meaningful relative
  to a baseline measured the same way. Shader compilation dominates boot here.
- Several agents work at the same time. **Every command that starts a browser must go through the
  semaphore**: `S/tools/gpu-run.sh <command...>` (it waits for one of two slots). Never start two
  browsers yourself at once. A wait for a slot can take minutes: give such Bash calls a `timeout` of
  up to 600000 ms, and keep each script to roughly a minute of actual work (one boot, then as many
  screenshots/measurements as fit). Batch your checks into few runs.
- Helpers: `S/tools/lib.cjs` (`open(port)`, `enterStage(page, {char, guitar, venue, cam})`,
  `setCam`, `setGuitar`, `shot(page, file)`, `renderFrom(page, file, {pos, target, fov, bone})`: a
  free camera render without HUD), `S/tools/sheet.py out.jpg cols cellWidth img...` (labelled contact
  sheet). Example scripts from earlier work are in `S/*.cjs` (`closeup.cjs`, `logic_test.cjs`,
  `leak.cjs`, `profile_boot.cjs`, `venues.cjs`, `pov_base.cjs`); they target port 5173: copy and adapt.
- Baseline pictures of the current game: `S/base/*.jpg` (first person, ten chords),
  `S/tools/t_front.jpg`, `S/tools/t_lhand.jpg`, `S/v_hall_0.jpg`, `S/v_club_*.jpg`, `S/v_festival_*.jpg`.
- Look at your own renders (Read tool on the image). A change that was not looked at is not verified.
  Use contact sheets to keep the number of images you open small.
- A dev server of the pre-overhaul baseline (commit `f29fe67`, what players had until Dec 25) runs
  on port 5173, from its own checkout in `.claude/worktrees/baseline`. Use it for "before the
  overhaul" pictures and numbers. Do not stop it and do not touch that checkout. For "before your
  stage" serve the trunk yourself: `git worktree add --detach S/wf/<stage>/trunk $(cat S/wf/TRUNK.txt)`,
  symlink `node_modules`, a second vite config on PORT+100; remove it when you finish.
- Under an automated browser the game pins its quality tier and switches adaptive resolution off,
  so runs are comparable. `?quality=full|reduced|minimal` in the URL picks the tier.
- `renderFrom` and any free-camera render of your own must draw through the engine
  (`stageScene.engine.render(camera, performance.now())`, then read the canvas in the same task):
  `renderer.render(scene, camera)` straight to the canvas misses haze, bloom and tone mapping and
  compiles canvas-only shader variants. The lead guitarist is hidden in first person today: take
  third-person close-ups from another camera mode.

## Where the code stands (the trunk)

**Update Dec 26 05:40 UTC:** the trunk and production are now 9e1096f (fourth release). It contains everything above plus: the deck's coloured pools from the stage side, the follow spot as a lamp with a tower at the festival, band culling and merged work-light tripods (fa1ec34), and the first-person view through the lead guitarist's own eyes with a picking hand that plays what sounds; `PovViewmodel.ts` is deleted (9e1096f). `cat S/wf/TRUNK.txt` gives the trunk. The loading work (branch `wf/look`, stages load-1, load-review, load-3) is NOT in the trunk yet; `wf/look` and the trunk overlap in `src/game/StageScene.ts`. Release gates left notes in `S/wf/gate-2/`, `gate-3/`, `gate-4a/`, `gate-4b/` (NOTES.md each). The browser semaphore starves a second waiter: run your browser jobs as ONE serial chain with a pause of a few seconds between jobs, and stop every chain you started before you finish (a chain left running keeps starting browsers).

**Update Dec 25 21:10 UTC:** the trunk and production are now 4a04f67 (second release: governor reset, ambient occlusion near the camera, fingerings worked out against the body at rest, gentler chord changes, idle fingers). The release gate that passed it left a list of minor regressions and unchecked points in `S/wf/gate-2/NOTES.md` (summary appended to `S/wf/fret-3/NOTES.md` and `S/wf/render-4/NOTES.md`); its patched copies of the reviewers' tools are in `S/wf/gate-2/t/`. Read that list if your stage touches the fretting hand or ambient occlusion.

The trunk is the commit named in `S/wf/TRUNK.txt` (local branch `trunk`); both track branches,
`wf/fret` and `wf/look`, started this round from it. Apart from comments it is what players have:
it went live on Dec 25. It contains, on top of the pre-overhaul baseline `f29fe67`:

- the fretting-hand work (`git log f29fe67..582c325`, then the release fixes `4eec138`, `561ca79`,
  `e54a6cb`): chord fingering theory, measured guitar necks, a hand solver that puts real fingers
  on the strings and frets of the chord that sounds, for the lead, the first-person view and the
  bassist; reach is a hard limit; searches are kept out of frames of play. Notes:
  `S/wf/fret-1/NOTES.md`, `S/wf/fret-2/NOTES.md`; a partial independent review with its own
  measuring tools: `S/wf/fret-1-review/NOTES.md`.
- the render work (`git log f29fe67..99e04bf`, then the release fixes `4f5c44c`..`744c919`): HDR
  pipeline with three quality tiers, own shadow filter, light shafts and floor pools, contact
  patches, stage materials, a grade with a toe. Notes: `S/wf/render-1/NOTES.md`,
  `S/wf/render-3/NOTES.md`; partial independent review with tools: `S/wf/render-review/NOTES.md`.

Whatever a stage finishes and proves goes live soon after: leave the track branch shippable at
every published commit.

Two tracks keep working side by side on the trunk and are merged again afterwards:

- `fret` owns the player's body and hands: `GuitaristCharacter.ts`, `PovViewmodel.ts`,
  `GuitarHoldPose.ts`, `FrettingHand.ts`, `FretboardGeometry.ts`, `HumanIK.ts`, `theory/*`, the
  camera and first-person code in `StageScene.ts`, the hit plumbing in `GameController.ts`.
- `look` owns rendering and loading: `ConcertRenderer.ts`, `PostEffects.ts`, `FrameGovernor.ts`,
  `StageLighting.ts`, `StageTextures.ts`, `ArenaBuilder.ts`, `DrumKitBuilder.ts`, `RealisticCrowd.ts`,
  `AssetLoader.ts`, `main.ts`, `index.html`, the warm-up, thumbnail and lifecycle code in `StageScene.ts`.

If you must edit a file of the other track, keep the hunk small, away from the other track's recent
hunks (`git log -p -3 -- <file>` on the other branch shows them), and name it in your report.

## Interruptions and economy

Usage is metered and capped. Agents get cut off mid-task when the cap is reached, and a successor
is started later with the same prompt you got. Therefore:

- Before starting, find out whether your stage has already begun: `git log --oneline $(cat S/wf/TRUNK.txt)..wf/TRACK`
  (if you have a track; it lists what this round of the track has added to the trunk so far, by
  earlier stages or by a predecessor of yours) and the files in your scratch directory, above all
  `S/wf/<stage>/NOTES.md`.
  If earlier work for your stage exists, continue it; do not start over. Scratch scripts left there
  by a predecessor are yours to reuse.
- Keep `S/wf/<stage>/NOTES.md` current as you go: what is done, decisions and the reason for each,
  measurements, what is next. Update it whenever you commit or reach a conclusion. It is the only
  memory that survives you.
- Work economically. Batch independent tool calls in one turn. Do not re-read files you already
  know. Prefer numeric checks to pictures; look at one contact sheet instead of twenty images, at
  the smallest size that shows what you need. Stop when the acceptance criteria are met.

## Workspace rules

If your prompt gives you a TRACK and a PORT you work in your own git worktree:

1. `pwd; git status -sb; git log --oneline -1` — you are in a fresh private worktree of the repo.
2. `git reset --hard wf/TRACK` — start from the track's latest state (your fresh worktree holds no
   work of its own yet; never run this again later).
3. `ln -s /home/user/shredder/node_modules node_modules`
4. Make a scratch directory `S/wf/<your stage name>/` for scripts, logs and pictures. Nothing but
   product code goes into the repo.
5. Start a dev server for *your* worktree on *your* port:
   write `S/wf/<stage>/vite.mjs` containing
   `export default { root: '<abs path of your worktree>', base: './', cacheDir: '<abs path of your worktree>/.vite-cache', server: { hmr: false, port: PORT, strictPort: true }, clearScreen: false };`
   then `(cd <worktree> && nohup npx vite --config S/wf/<stage>/vite.mjs > S/wf/<stage>/dev.log 2>&1 & echo $! > S/wf/<stage>/dev.pid)`.
   Hot reload is off: reloading the page always serves your current files.
6. Commit on your worktree's branch whenever something works, and after **every** commit publish it
   to the track: `git branch -f wf/TRACK HEAD`. This is how the next stage (and a rescue, should you
   be interrupted) gets your work. Commit early and often; a finished but unpublished change is lost.
   Commit messages: imperative subject, plain body that says why, no mention of AI or tools in
   subject or body. End every commit message with exactly these two trailer lines:
   `Co-Authored-By: <MODEL> <noreply@anthropic.com>`
   `Claude-Session: https://claude.ai/code/session_01Hqc7KFgzBQTGdFSbSXr2ba`
7. Before you finish: `npx tsc --noEmit` clean, `npm run build` succeeds, final commit published,
   then stop your dev server (`kill $(cat S/wf/<stage>/dev.pid)`). Stop only what you started.

Everyone:

- Never push, never open pull requests, never write to GitHub, never touch `main` or
  `claude/sharp-archimedes-ve9qjv`, never edit files in `/home/user/shredder` itself unless your
  prompt says you work there, never change another track's `wf/*` branch.
- No new npm packages. `three/examples/jsm/*` is available.
- New binary assets only if the brief allows them; CC0 only; credit them in `CREDITS.md`.
- Stay inside the scope your brief gives you. Other agents are editing other files right now and the
  results are merged afterwards: keep edits to shared files small and local.

## Quality bar for product code

- TypeScript strict, no `any`, no `@ts-ignore`. Match the style of the surrounding code.
- Comments say why, in English, for a reader who has never seen the code; no narration of what you
  changed. Named constants with units instead of magic numbers.
- No per-frame allocations in update paths (reuse scratch objects as the codebase does). Dispose
  every geometry, material, texture, render target and skeleton you create when its owner goes away.
- No debugging leftovers: no `console.log`, no tuning hooks, no commented-out code, no TODOs.
  Dev-only hooks must sit behind `import.meta.env.DEV`.
- Never make a check pass by weakening it. If something cannot be done, say so in your report.

## Reporting

Your final answer is data for the orchestrator, not a chat message. Be exact and honest: what you
did, what you measured (numbers), what you looked at (image paths), what does not work yet. A claim
without a measurement or a picture you looked at must be marked "not verified".

## Orchestrator note (17:39 UTC): the trunk moved to e03659b (materials release: guitar GLBs re-baked, GuitarDetail.ts detail atlas mesh, StageScene tier hook). Merge trunk into wf/fret before you finish (git merge trunk), re-run tsc/build and at least the third-person finger measurement and one first-person sheet on the merged head: the fretboard/string mesh changed (GuitarGeometrySpec identical, per the gate).
