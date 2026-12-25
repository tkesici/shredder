# Track `fret`, stage 1 — real chord fingerings and a fretting hand that plays them

## Why

The owner's request, translated from Turkish: "When playing guitar the first-person view must really
be like that; the fingers must really land on the chords."

Today the fretting hand has five generic poses (`CHORD_SHAPES` in `src/game/GuitarHoldPose.ts`)
picked by an index. Each finger presses in its own lane at its knuckle's X, wherever the hand
happens to be; nothing looks at the frets of the chord that sounds. `GameController.fretRatio` turns
a chord into one number, and in rhythm mode the *lane number* is passed as the chord index.
Baseline pictures: `S/tools/t_lhand.jpg` (third person), `S/base/*.jpg` (first person, ten chords).

## Goal

Whatever sounds, the lead guitarist's fretting hand shows the real fingering. Each fretting finger's
pad presses the right string just behind the right fret wire; a barre lies across the strings it
stops; fingers the chord does not use hover relaxed just above the strings; open and muted strings
are not touched; the thumb rests behind the neck. A guitarist looking at a freeze-frame must be able
to name the chord from the hand alone.

One solver drives third person (`GuitaristCharacter` → `StandingGuitarHold.poseArms`) and first
person (`PovViewmodel`), so both become correct.

## What to build

### 1. Fingering theory: `src/theory/fingering.ts`

- A fingering is a list of placements: finger (1 index .. 4 little), string (1 high E .. 6 low E,
  i.e. `FretShape` index + 1), fret, and for a barre the last string it covers.
- `fingeringFor(frets: FretShape)`: curated standard fingerings for every shape used in
  `CHORD_BANKS` and `Songs.ts`, plus a deterministic general rule for any other shape: one finger
  per fret counted from the lowest fretted fret; notes in the same fret take consecutive fingers
  from the bass side; a barre when the lowest fret is stopped on two or more strings and no open
  string lies under the barre, and whenever a shape would otherwise need more than four fingers.
  Memoise per shape; no allocation on repeat calls.
- The standard fingerings to match (string names; "A/2" = A string, 2nd fret):
  - E: 1 G/1, 2 A/2, 3 D/2. Em: 2 A/2, 3 D/2.
  - A: 1 D/2, 2 G/2, 3 B/2. Am: 1 B/1, 2 D/2, 3 G/2.
  - D: 1 G/2, 2 e/2, 3 B/3. Dm: 1 e/1, 2 G/2, 3 B/3.
  - G: 1 A/2, 2 E/3, 3 e/3. C: 1 B/1, 2 D/2, 3 A/3.
  - F: 1 barre fret 1 over all six strings, 2 G/2, 3 A/3, 4 D/3.
  - B7: 1 D/1, 2 A/2, 3 G/2, 4 e/2.
  - power chords: index on the root, ring and little finger on the two notes two frets above;
    the open-string ones (E5, A5) use index and middle (or middle and ring) on the two fretted notes.

### 2. Where the fingertips go (guitar space)

Derive everything from `GuitarGeometrySpec`. If a measurement you need is missing, add it to the
analysis in `GuitarDetail.ts`; no per-model magic numbers in the solver.

- Fret wire n is at `nutX − scaleLength·(1 − 2^(−n/12))`. Check this against the visible nut and
  fret wires of all seven guitars (four get procedural frets from the spec; the others have modelled
  frets that may sit elsewhere). Render markers at the computed positions in a scratch script and
  look. If a model disagrees by more than 1.5 mm, fix the measured spec so they agree.
- A finger presses in the space between wire n−1 and wire n, close to wire n (about 30% of the
  spacing back from it). Several fingers in the same fret space are staggered along the neck the way
  a real hand does it (A major: index furthest from the wire, ring nearest), so pads do not overlap.
- Across the board the strings fan from the nut span to the bridge span: use the string's real
  position at that X. Verify against the string meshes with markers.
- A fretted string is pushed down onto the fret: the pad ends up lower than the open string.
- 12-string: a finger stops a pair of strings; aim between them. Bass (4 strings = guitar strings
  6, 5, 4, 3 an octave down): keep the placements on those strings; if none remain, fret the chord's
  root on the E or A string. Classical and acoustic necks are wider and flatter: same rules.
- Hands differ between the four lead characters: keep working in measured finger lengths and radii.

### 3. The fretting-hand solver

Rewrite `poseFrettingArm` and whatever it needs in `engine/HumanIK.ts`.

- Input: guitar world matrix, spec, a fingering (or none: relaxed hand at a neck position), elbow pole.
- Choose the hand placement for the fingering: its position along and across the neck and its
  rotation. A real hand turns and tilts between shapes (compare G, A and F): find the placement
  from which all fretting fingers reach their targets with natural joint angles, the palm stays
  clear of the back of the neck and of its treble edge, and the wrist is comfortable for an arm
  coming from the given shoulder. Do the search once per (rig, guitar, fingering) or make the
  per-frame solve cheap; either way no allocation per frame.
- Finger IK with anatomical limits: knuckle flexion −15°..90° and sideways spread up to about ±20°,
  middle joint 0..110°, end joint 0..75° and coupled to the middle joint; no hyperextension. Fingers
  must not cross each other or pass through one another, the neck, the fretboard or the strings.
  The pad (skin), not the bone end, touches the string: use the measured finger radius.
- Barre: the index lies flat and straight across the barred strings inside the fret space, its tip
  just past the last barred string, its knuckle outside the treble edge.
- Unused fingers: a relaxed curve 6–12 mm above the strings, near where they would naturally be.
- Thumb: pad on the back of the neck roughly opposite the index and middle fingers. It never floats.
- Chord changes: fingers lift a few millimetres, travel and land; a change takes about 90–140 ms,
  frame-rate independent, with no popping joints. The hand slides along the neck when the position
  changes (F5 → G5 → high E5).
- If a target cannot be reached by a rig, degrade to the closest natural pose. Never output a
  broken joint.

### 4. Plumbing

Replace the `fretRatio` / `chordIdx` parameters with the real shape end to end:
`GameController` (`selectAndStrumChord`, `pluckSingleString`, `hitRhythmLane`, the rock jump) →
`StageScene.triggerGuitarHit` / `triggerStrum` / `triggerStringPluck` → `GuitaristCharacter` and
`PovViewmodel` → `GuitarHoldState` → `poseFrettingArm`. Remove what becomes dead.

The bassist (`StageScene`, `bassHoldState`) should fret the note the backing track plays
(`BackingStep.bassMidi`) with one finger on a sensible string and fret if that is straightforward;
otherwise keep him working as he does now on the new API.

`PovViewmodel` must keep compiling and show the new fingerings; stage 3 of this track rebuilds the
first-person view, so do not redesign its layout here.

## Acceptance: measure, then look

Write a measuring script in your scratch directory (not in `src`) that poses every lead character
(alex, devon, chloe, maya) × every guitar (7) × every chord of both banks in third person, reads
the *skinned* vertex positions of the fingers, and reports for each fretting finger:

- sideways error on the fretboard plane between the pad's contact point and the target point on
  the string: ≤ 2.5 mm, and the pad lies inside the right fret space, never on or past a wire;
- height: the skin touches the string (gap ≤ 1 mm) and no finger, palm or thumb vertex is more than
  1 mm inside the neck, fretboard or body;
- joint angles inside the limits above; wrist flexion/extension ≤ 65°, sideways deviation ≤ 30°;
- unused fingers clear the strings by ≥ 4 mm;
- fingers do not interpenetrate.

Report pass/fail counts and the worst cases. Where a combination cannot pass for anatomical reasons
(for instance a six-string barre on the long-scale bass), name it, say why, and say what is shown.

Then look: for strat + alex, all 20 chords from (a) a camera facing the fretboard squarely,
(b) over the player's left shoulder, (c) first person. Compare each with the standard chord diagram.
Spot-check acoustic, classical, 12string and bass, and the other three characters. Also check chord
changes while walking, running and during the rock jump. Contact sheets go in your scratch
directory; list them in the report.

No regressions: read `S/logic_test.cjs`, adapt its port and run it; `npx tsc --noEmit` clean;
`npm run build` succeeds.

Cost: measure the time spent posing the arms per frame before and after (wrap the call in the
browser over a few hundred frames) and report both numbers.
