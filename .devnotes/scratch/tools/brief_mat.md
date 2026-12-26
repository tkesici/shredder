# Track `look`, stage mat-1 — materials that read as real, above all where the player looks

## Why

The owner's request, translated from Turkish: "Textures, shadows and so on must be very realistic
and 3D." Light, shadow, haze and the deck were done in earlier stages (`brief_render.md`, notes in
`S/wf/render-1/`, `render-3/`, `render-4/`). The independent reviewer of that work found
(`S/wf/render-review/RESULT.txt`, verdict): "Most of the brief's material list (amps, guitar lacquer
and hardware, drum shells, trusses, PA) was not touched; the strat is a single baked material, so a
clearcoat is not a cheap change." This stage does that list.

Since then first person became the lead guitarist's own eyes: the player now looks at their guitar
from 0.3-0.5 m (fretboard, frets, strings, pickguard, pickups, knobs, body lacquer, strap, their own
sleeves and hands) for most of the game. That is where material quality shows first. Third person
shows the guitar's back and the deck, amps, monitors, pedalboard and mic stand; Front and Arena and
the launch screen show everything, the launch screen's guitar close-up shows the guitar large.

## Read first

`COMMON.md` ("Where the code stands"), `brief_render.md` (section "What to weigh", item 4, and its
constraints), `S/wf/render-4/NOTES.md`, and the loading work that is now in the trunk
(`S/wf/load-1/NOTES.md`, `S/wf/load-3/NOTES.md`): `MaterialClasses` makes materials share shader
programs, every warm batch may hold one first use of a program, textures are counted before the
reveal. Your materials must go through those mechanisms, not round them.

## What to do (most visible first; choose the mix and justify it with pictures and numbers)

1. The seven guitars, seen from the eyes and in the launch close-up: lacquer with a clear coat or an
   equivalent sheen that catches the stage lights and the environment (find out per guitar how its
   model is built: several are one baked material; a clear coat costs a shader variant: weigh
   `MeshPhysicalMaterial` against a cheaper sheen in the existing program), fretboard wood with pore
   and grain direction, fret wire and inlays, wound and plain strings that read as metal (they are
   procedural: `GuitarDetail.ts`), nut and saddles, pickup covers and pole pieces, knobs, pickguard
   plastic with its bevel, tuners and bridge as chrome or nickel, binding; acoustic tops with
   spruce grain and a rosette, the classical's matt finish, the bass. No shape may change and
   `GuitarGeometrySpec` measurements must stay identical.
2. What stands on the deck in the play views: amps (tolex, grille cloth with weave, piping, control
   plate, logo plate, handles), floor monitors (grille mesh, carpet or paint), the pedalboard and
   pedals (enamel, knobs, footswitch, LED), mic stand (chrome pole, cast base), cables (rubber), the
   lead's strap (leather grain, stitching).
3. Drums and riser: shells (wrap or lacquer with depth), hoops and lugs as chrome, heads (coated
   white with a slight sheen, logo), cymbals (lathing grooves, bright anisotropic-looking highlight
   without an anisotropy shader if that costs a program), hardware, the rug.
4. Rig: trusses (aluminium, not grey plastic), moving-head housings, PA and speaker arrays
   (perforated grilles), backdrop cloth, LED wall cells, festival scaffold, club brick and hall
   seats only where a play camera can tell.
5. Reflections: the environment maps are 512x256 now; check that chrome and lacquer still have
   something believable to reflect in each venue (the gate did not check this) and fix it within
   the byte budget if not.

Scanned CC0 PBR maps where they beat procedural ones (Poly Haven and ambientCG are reachable with
`curl`): at most 1k, WebP, at most 250 KB per file, credited in `CREDITS.md`, correct colour space,
mipmaps and anisotropic filtering where a surface is seen at a grazing angle (fretboard, deck).

## Constraints (hard; measure each against the trunk, builds alternated)

- Loading must not get worse than the trunk beyond noise: time to the reveal, programs at the
  reveal (46) and at stage entry (52), bytes holding the reveal (4.9 MB; you may add at most 0.6 MB
  to what holds the reveal and 1.5 MB in total, deferred maps go through `StagePreparation`), GL
  texture memory at the reveal (+25 MiB at most), zero GL compile or link calls after stage entry.
  At most two new shader programs in total, each justified by a picture pair.
- Frame cost in play not higher than on the trunk beyond noise in the minimal tier, and at most
  3 % in the full tier, in third and first person; draw calls not higher.
- All three quality tiers keep working; the minimal tier may drop the expensive part of a material
  but must not look broken.
- Nothing of the other track's: hands, hold, first person, characters' bodies and faces, audio, ui.
  Guitar and prop material setup in `AssetLoader.ts`, `GuitarDetail.ts`, `StageTextures.ts`,
  `ArenaBuilder.ts`, `DrumKitBuilder.ts`, `MaterialClasses.ts`, the strap's material, and new maps
  under `public/textures` are yours.
- No memory growth over guitar, venue and character switches; dispose what you create.
- `npx tsc --noEmit`, `npm run build`, the logic test (adapted copy `S/wf/gate-5b/t/`, 83 checks)
  and the production check (`S/rc5/prodcheck.cjs`) stay clean.
- Publish a checkpoint to the track branch after each finished group (guitars, deck props, drums,
  rig), so that a finished group can be released; every published commit must be shippable.

## Acceptance

- Before/after contact sheets from identical cameras with the light palette pinned (trunk beside
  your build), looked at by you: each of the seven guitars from the eyes in first person (resting
  gaze and looking along the neck), in the launch close-up and from the Front camera; amps,
  monitor, pedalboard, mic stand, strap close-ups; drums close-up; trusses and PA; three venues x
  four cameras overall. Say plainly for each group whether a stranger would call the "after"
  picture more real, and where it still looks synthetic.
- The numbers of every constraint above, trunk against your build.
- What a real GPU would change in your judgement, and what the owner should look at on real
  hardware.
