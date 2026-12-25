# Track `fret`, stage 3 — a real first-person view of playing, and a picking hand that plays what sounds

Your prompt carries the findings of the independent reviewer of stage 1 (chord fingerings and the
fretting-hand solver). Fix every finding you can confirm before starting on the work below, and say
in your report which ones you rejected and why.

## What you build on

- Stage 1 is merged (see "Where the code stands" in `COMMON.md`). Read `S/wf/fret-1/NOTES.md` first,
  above all its last two sections: `FrettingHand` caches a hand placement per (guitar spec,
  fingering) in guitar space and assumes the shoulder stays within reach of the neck. If you re-pose
  the guitar relative to the body for first person, those placements must be solved for that stance
  (key the cache by stance or clear it) and stage 1's measurement (`S/wf/fret-1/measure.cjs`) must
  be re-run in that stance. `PovViewmodel` owns a second `FrettingHand`; it goes away with the view
  model. Stage 1's scripts in `S/wf/fret-1/` are yours to reuse (`game_shots.cjs`, `measure.cjs`,
  `transitions.cjs`, `logic_test.cjs`).
- A release-fix stage ran after stage 1 (`S/wf/fret-2/NOTES.md`, read its notes for the next
  stage): reach is a hard limit of the search (`FrettingHand.keepInReach`, 0.90 of the arm);
  searches ahead of need are spread out and kept off frames of play, and whoever triggers a hit
  must call `notePlayerHit()`; a hidden hand that should prepare needs `prepareAhead()` with the
  guitar and shoulder where they will be when shown. `PovViewmodel.placeBody`'s shoulder slide,
  `ARM_STARTS_FROM_SHOULDER` and the `SHOULDER_BELOW_PICTURE` cap exist only because the floating
  arms have no torso: they go with the view model.
- The stage is now drawn through an HDR pipeline with haze, bloom and real shadows from a follow
  spot in front of the player (`S/wf/render-1/NOTES.md`). First person must look right under it:
  the player's own arms, hands and guitar cast and receive shadows (the old view model switched
  `castShadow` off), nothing glows or fogs at arm's length, the fretboard stays readable in all
  three venues and all three quality tiers. Rendering code belongs to the other track: if first
  person needs a change there (near plane, shadow bias, exposure), keep it minimal and report it.

## Why

The owner's request, translated from Turkish: "When playing guitar the first-person view must really
be like that; the fingers must really land on the chords."

Today `src/game/PovViewmodel.ts` shows a second copy of the arms and of the guitar, parented to the
camera. The guitar is presented almost flat, like a lap steel, and the fretting forearm rises as a
pillar from the bottom edge (see `S/base/alex_strat_down_E.jpg`, `S/base/alex_strat_fwd_C.jpg`).
It does not look like playing a strapped guitar.

## Goal

The first-person camera shows what a guitarist sees when they look down at their own guitar on
stage: their real body, strap, guitar, both arms and hands in real playing positions, the stage
floor and their feet beyond, the crowd when they look up. The player can watch their own fingers
form each chord and their pick hit the strings that sound.

## Recommended direction (validate with renders; adjust the numbers; depart from it only on evidence)

True first person on the real body. In POV mode the camera sits at the lead guitarist's eyes on the
actual third-person character, which keeps its real guitar, strap, arms and legs. The duplicate
arms-and-guitar view model goes away. Everything the player sees is then the body that plays in
third person, so hands, fingering, strap and shadows are right by construction, and the game draws
fewer skeletons.

Things to solve:

- Camera anchor. Follow the head bone's position smoothly so animation bob does not shake the
  view, and never inherit the head's rotation. Put the eye a few centimetres in front of the face so
  head, hair and hats never clip into view (a cap brim at the top edge is fine, it is what a player
  sees). Choose near and far planes for POV so the chest and guitar are not cut at 5 cm and the far
  arena does not z-fight.
- Gaze. The body faces where the mouse yaw points, as now. Looking level shows the crowd. As the
  player looks down, the head also turns toward the fretting hand, the way guitarists watch their
  left hand (roughly 20–30° to the left as pitch goes from about −10° to −40°); the downward limit
  is around −65°. On entering POV the default gaze already shows the guitar and both hands (around
  −35° to −42°). The mouse still looks around freely.
- Field of view. An action-camera feel in POV only (vertical FOV roughly 62–70°), so the fretting
  hand, the neck, the picking hand and the front of the crowd fit in one frame at the default gaze.
- Seeing the fretboard. A strapped guitar's fretboard faces forward, so from the eyes it is seen at
  a grazing angle. Real players tilt the top of the guitar toward themselves and raise the neck to
  watch their hands. In POV mode re-pose the *real* guitar that way (enough tilt-back and neck rise
  that the fretboard is seen at about 30° or more and the fingertips on the frets are clearly
  visible), through `StandingGuitarHold` so body clearance, strap and both arms stay valid. Blend
  when the camera mode changes; third-person views keep today's stance.
- Close range. Everything within 0.3–0.7 m of the eye must hold up: chest, strap, guitar top,
  forearms entering from the sides, hands, sleeve hems, wrist seams, finger skinning; legs, feet and
  floor beyond. Check the shadow the player's own body and guitar cast and receive.
- Motion. Walking, running and the rock jump in POV: the camera stays steady relative to the body;
  guitar and hands stay attached.

If the renders show this approach cannot meet the acceptance below, fall back to a camera-parented
view model laid out like the real geometry, and explain in the report what failed.

## Picking hand

- Strum: the pick crosses exactly the strings that sound in the chord (muted strings at the edges
  are not crossed), bass to treble on a down-stroke and treble to bass on an up-stroke, in time with
  the sound (read how `src/audio/AudioEngine.ts` spreads a strum over the strings and match it).
- Single string (keys 1–6): the pick goes to that string and plucks it.
- Between strokes the pick rests near the strings. The wrist and forearm move believably. The pick
  brushes the string plane; it does not sink through strings or the top.
- If it is cheap and robust: struck strings visibly vibrate for a moment, where the strings are
  separate meshes.

## Left open by the release fixes: yours if first person is done and proven, otherwise report them

- A fingering search costs one frame 13-22 ms on this machine. They no longer stack or fall on
  frames of play, but a chord played right after a guitar change is still worked out on the frame
  of its first hit. Slicing the search over frames needs its state separated from
  `handDropFor`/`detourFor`.
- The wrist sits at the solver's 60 degree stop in most poses. Re-posing the guitar for first
  person changes the forearm's approach: re-measure, and use the freedom you have in the hold.
- Fingers of one chord run into each other (A, B7 up to 7 mm between middle and ring finger):
  a later stage redesigns that; do not start on it.

## Also in this stage

GitHub issue #4: while walking, the raised thigh can enter the lower bout of some guitars by about
1 cm. Fix it in `StandingGuitarHold` so no thigh/guitar overlap is visible for the four characters
and seven guitars while walking and running.

## Acceptance

- First-person contact sheets at the default gaze: all ten open chords on strat + alex with the
  fretting fingers visibly on the right strings and frets; three power chords; acoustic, classical,
  12string, bass, ibanez and sunburst with E, C and F; the other three characters with C; looking
  level (crowd); looking steeply down (feet); walking; mid-strum; a single-string pluck.
- Report the geometry you ended up with: eye-to-nut and eye-to-bridge distances, the angle between
  the line of sight to the fretting hand and the fretboard plane, FOV, the gaze mapping.
- No clipping: a script that scans pitch −65°..+25° and a full turn of yaw and checks, from skinned
  vertex positions, that nothing of the own body, strap or guitar inside the view frustum comes
  nearer than the near plane.
- The stage-1 fingertip measurements still pass in the first-person stance.
- Third person looks as before apart from intended changes. Switching camera modes twenty times
  leaves `renderer.info.memory` and `renderer.info.programs.length` unchanged. If the view model is
  removed, nothing of it remains in the code.
- `npx tsc --noEmit` clean, `npm run build` succeeds, the adapted `S/logic_test.cjs` passes.
