# Track `render` — a believable concert image: light, shadow, materials

## Why

The owner's request, translated from Turkish: "Textures, shadows and so on must be very realistic
and 3D."

Today the image is clean but flat (see `S/v_hall_0.jpg`, `S/v_club_*.jpg`, `S/v_festival_*.jpg`,
`S/tools/t_front.jpg`, `S/tools/t_lhand.jpg`): one forward pass with MSAA, ACES tone mapping and
soft PCF shadows. There is no ambient occlusion, no bloom, no light beams or haze; the stage floor
and props lack surface detail, and objects do not look grounded.

## Goal

The stage should read like footage of a real show: surfaces with depth (wood grain, tolex, grille
cloth, chrome, lacquer), objects that sit on the floor with a contact shadow, crisp shadows of the
performers and their guitars, coloured stage lights that glow, cut through haze as beams and light
the performers believably, reflections that fit each venue. It must stay smooth: this is a rhythm
game, and most players have laptops.

## Yours

`engine/ConcertRenderer.ts` (the render pipeline; its incremental warm-up API must keep working),
`engine/FrameGovernor.ts`, `game/StageLighting.ts`, `game/StageTextures.ts`, `game/ArenaBuilder.ts`,
`game/DrumKitBuilder.ts`, `game/GuitarDetail.ts` and the guitar and prop material setup in
`game/AssetLoader.ts` (materials only: other tracks rely on the measured geometry and on
`GuitarGeometrySpec`), the light, shadow and post-processing wiring in `game/StageScene.ts`,
new maps under `public/textures`, `CREDITS.md`.

Not yours:

- characters and crowd (`CharacterCustomizer.ts`, `FaceTexture.ts`, `RealisticCrowd.ts`, human
  materials in `AssetLoader.ts`): a later stage on this branch does them;
- hands, hold and first person (`GuitarHoldPose.ts`, `HumanIK.ts`, `GuitaristCharacter.ts`,
  `PovViewmodel.ts`, `theory/*`): another agent is rewriting them right now;
- the boot and download flow in `main.ts` and `AssetLoader.ts` (a later pass optimises loading),
  `GameController.ts`, audio, ui.

In `StageScene.ts` and `AssetLoader.ts` keep your edits to small, well-separated hunks.

## What to weigh (you choose the mix; justify it with renders and numbers)

1. Shadows. The lead (body, guitar, strap, arms) should throw and receive sharp, stable,
   artefact-free shadows at close range: the first-person view will look at them from 0.4 m. The
   band and props should be grounded; the far arena needs none. Fit the frusta, tune bias and
   softness, consider a dedicated shadow light for the lead, control the update rate.
2. Ambient occlusion and contact shadows: screen-space AO at reduced resolution and/or cheap baked
   or analytic contact shadows under static props and feet.
3. Concert light: bloom for fixtures, LEDs and emissives; visible beams from the moving heads
   (cones with soft edges, depth fade, a little animated haze), tied to the existing light animation
   and beat; glow on fixtures that face the camera; haze as a depth cue per venue; coloured spill on
   floor and performers. Keep the number of lights per venue constant across venues (it decides the
   shader permutations) unless you can show a better arrangement.
4. Materials and textures: stage floor (planks, wear, roughness variation so light streaks across
   it), drum riser, amps (tolex, grille cloth, piping, control plates), monitors, pedals, mic stands,
   trusses, speaker arrays, backdrop and LED walls, cables; drum shells, hoops, cymbals; guitars:
   lacquer clearcoat, chrome and nickel hardware, wound strings, fretboard wood, fret wire,
   pickguards, binding — without changing any shape. Scanned CC0 PBR maps where they beat procedural
   ones: Poly Haven and ambientCG are reachable from this machine (`curl`); at most 1k resolution,
   WebP, ≤ 250 KB per file, ≤ 1.5 MB added in total, credited in `CREDITS.md`, correct colour space
   and anisotropy. Pillow, ffmpeg and ImageMagick are installed for conversion.
5. Film response: tone mapping and exposure per venue, a gentle grade, subtle vignette and grain if
   they help. No cheap-looking over-bloom.
6. Reflections: environment intensity per venue; the floor should pick up the lights through its
   roughness.

## Hard constraints

- three.js r174 only (`three/examples/jsm` is fine); no new npm packages.
- One WebGL context and canvas serve the boot spinner (`BootSpinner` in `main.ts`), the launch
  screen (guitar thumbnails drawn with scissor over the stage, `StageScene.renderThumbOverlay`) and
  the game. All three must still render correctly through your pipeline: consistent tone mapping
  and colour space, nothing blank.
- Quality tiers: at least three (full, reduced, minimal), switchable at runtime, chosen
  automatically by the frame governor (resolution first, then effects) and safe under browser frame
  caps: read `FrameGovernor.ts` and keep its guarantee that a machine that is merely vsync-capped is
  not degraded. The minimal tier must cost no more than today's pipeline. Automated browsers
  (`navigator.webdriver`) get a fixed tier so screenshots are deterministic; a `?quality=` URL
  parameter selects a tier for testing.
- Load time. Every shader you add must be created through the existing incremental warm-up
  (`ConcertRenderer.createPrograms`, `whenProgramsLinked`, `uploadTextures`, `warmDraw`, driven by
  `StageScene.warmupFullPipeline`) so nothing compiles on first use during play. Count shader
  programs before and after (`renderer.info.programs.length`; 85 today after entering the stage) and
  keep the growth small (aim for +10 or fewer) by sharing materials and avoiding one-off defines.
  Procedural texture generation added at boot: about 150 ms of main-thread time at most, in slices.
- Frame cost. Report draw calls, triangles and median frame time (software GL, 960×600, the same
  script before and after) for TPS, Front, Arena and POV in the hall, per tier.
- No regressions elsewhere: three venues × four cameras, launch screen in both preview modes, boot
  spinner, guitar thumbnails, changing venue, guitar and character during play. Dispose what you
  create on venue change and teardown; check `renderer.info.memory` over repeated venue switches.

## Evidence to produce

Before/after contact sheets from identical cameras: three venues × TPS, Front, Arena, POV; close-ups
of a guitar body and its hardware, a fretboard, an amp, the drum kit, the floor at a grazing angle,
the lead from the front with shadows, a moving-head beam. A numbers table. List the files in your
report.
