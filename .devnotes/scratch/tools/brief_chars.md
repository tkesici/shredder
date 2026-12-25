# Track `chars` — believable people: lead, band and crowd

## Why

The owner's request, translated from Turkish: "Textures, shadows and so on must be very realistic
and 3D." A rebuilt first-person view (another track) will show the player's own hands, forearms and
body from 0.3–0.7 m, and three open GitHub issues are about characters.

Baseline pictures: `S/tools/t_front.jpg`, `S/tools/t_lhand.jpg`, `S/v_hall_0.jpg`, `S/base/*.jpg`.

## Tasks

1. Skin, eyes, hair and cloth of the four lead characters and the band (bassist, drummer).
   Materials should answer stage light like the real thing: skin neither plastic nor chalk, with a
   soft highlight and a cheap approximation of subsurface warmth; fingernails; eyes with a wet
   highlight; hair with direction to its highlights where the asset allows; cloth with weave and
   normal detail; leather shoes. No uniformly flat roughness. Inspect what maps the GLBs carry and
   use them fully; add small procedural or CC0 detail maps where they help. Hands and forearms get
   special care: check sleeve hems, wrist seams and finger skinning in close-up.
2. Devon's head has no face texture in the asset; `src/game/FaceTexture.ts` paints one. Make it hold
   up next to the other three in the launch-screen close-up.
3. GitHub issue #2: Alex's hair colour cannot be changed because the hair is painted into the head
   texture. Make the Hair swatches work on Alex's natural hair without tinting the skin (for
   instance a hair mask computed once from the texture and UVs).
4. GitHub issue #3: Maya's ponytail pokes out behind Beanie and Cap; the ponytail mesh also contains
   the scalp. No hair may pass through either hat from the back and side, and the scalp below the
   rim must stay intact.
5. GitHub issue #5: far-crowd figures are plain silhouettes when a camera gets near them. Make the
   far crowd hold up at the nearest distance any camera reaches, within budget (the crowd is about a
   third of the scene's triangles and is instanced): for example impostor cards baked at boot from
   the real crowd models, or cheaper real meshes with baked variation. Near crowd: no obvious clones
   side by side, varied animation phase, materials that look right under coloured light.
6. Headwear and shades fit all four leads (beanie, cap, spiky hair, shades).

## Yours

`game/CharacterCustomizer.ts`, `game/FaceTexture.ts`, `game/RealisticCrowd.ts`, the human-material
and character-rigging parts of `game/AssetLoader.ts` (`configureHumanMaterials`, the sleeve-cut
code, crowd templates), new maps under `public/textures`, `CREDITS.md`.

Not yours: `GuitarHoldPose.ts`, `HumanIK.ts`, `PovViewmodel.ts`, `GuitaristCharacter.ts`, `theory/*`
(another agent is rewriting hand posing and the first-person view right now; if you must touch
`GuitaristCharacter.ts`, a few lines only), the boot and download flow in `main.ts` and
`AssetLoader.ts` (a later pass optimises loading), `GameController.ts`, audio, ui.

The render stage has already run on this branch: it rebuilt the render pipeline, lighting, stage,
props and guitar materials (`ConcertRenderer.ts`, `StageLighting.ts`, `StageTextures.ts`,
`ArenaBuilder.ts`, `DrumKitBuilder.ts`, `GuitarDetail.ts`) and introduced quality tiers. Read its
notes (`S/wf/render-1/NOTES.md`, `S/wf/render-3/NOTES.md` if present) and `git log f29fe67..HEAD`
first. Build on it: your materials must work with its post-processing and tiers, and reuse its
shared resources instead of duplicating them. Do not redo its work; change its files only where a
character or crowd task requires it, in small hunks.

## Constraints

- three.js r174 only; no new npm packages. CC0 assets only (Poly Haven and ambientCG are reachable
  with `curl`), ≤ 1k resolution, WebP, ≤ 250 KB per file, ≤ 1 MB added in total, credited in
  `CREDITS.md`. Pillow, ffmpeg and ImageMagick are installed.
- Load time and shader count: every distinct material configuration is a shader program that must
  compile before the game starts (`renderer.info.programs.length` is 85 today after entering the
  stage). Share materials between characters; do not create per-character permutations; skinned and
  instanced variants are the expensive ones. Aim for no growth. Anything baked at boot (impostors,
  masks, detail maps) must run in slices and stay under about 200 ms of main-thread time in total;
  measure it.
- Frame cost: report draw calls and triangles for TPS, Front and Arena in the hall before and after.
- Dispose on character switch (bone textures, cloned materials, canvases, baked textures). Check
  `renderer.info.memory` over three rounds of switching through all four characters with hats and
  shades toggled; it must settle. Character switch time must not get noticeably worse: measure it.

## Evidence to produce

Before/after contact sheets from identical cameras: each lead from the front, a three-quarter head
close-up, a close-up of the hands while a chord is held, Maya from behind and from the side with
each hat; all seven hair swatches on Alex; Devon's face close-up; bassist and drummer; the crowd
near and far from TPS, Arena and stage-edge eye level in the three venues. A numbers table. List the
files in your report.
