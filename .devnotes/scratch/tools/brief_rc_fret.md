# Track `fret`, release fixes — make the fretting-hand work shippable

## Why

The owner wants what exists to go live now. The fretting-hand work (stage 1, merged in the trunk:
`git diff f29fe67 582c325`) was under independent review when the job was paused. The reviewer had
confirmed defects that must not reach players. You fix them. This is a release fix, not a new
feature: the rebuild of first person on the real body is the next stage and is not yours.

## Read first

- `S/wf/fret-1-review/NOTES.md`: the reviewer's confirmed findings, and its own measuring tools
  in that directory (`rv_page.js`, `run_measure.cjs`, `summary.cjs`, `show.cjs`, `matrix.cjs`,
  `run_views.cjs`). It measured all four characters: `m_alex.json`, `m_chloe.json`, `m_devon.json`,
  `m_maya.json` are there but only alex is written up; run `summary.cjs` on each (both contexts,
  `--ctx lead` and `--ctx pov`) to see the rest. These tools are the yardstick for your fixes.
- `S/wf/fret-1/NOTES.md`: how the author built the solver, and its own scripts (`measure.cjs`,
  `transitions.cjs`, `perf_pose.cjs`, `game_shots.cjs`, `logic_test.cjs`).
- `S/wf/render-review/NOTES.md`, the line "CROSS-TRACK": the first-person update cost.

## Fix, in this order

1. First-person frame cost. `StageScene.update()` costs 15–17.6 ms per frame in first person on
   the trunk against 1.4 ms on the baseline (port 5173); the other cameras cost 1.5–2 ms. Take a CPU
   profile, find the cause and remove it (a solve per frame, a cache that never hits, skin
   evaluation in the per-frame path, whatever it is). Steady-state update in first person must be
   back within 1 ms of the baseline, with nothing allocated per frame.
2. First-person reach. For alex + strat the F chord leaves the hand 23 mm short of its solved
   placement with the fingers posed for a place the hand is not in: fingers 11.7 mm inside the
   neck, thumb off the neck (`v1/alex_strat_F_povz.jpg`). Same on the bass (F, F5) and the ibanez
   (F); 16 of 140 poses have the arm beyond 0.97 of its length. The old view model limited the hand
   to what the arm reaches (`MAX_FRET_HAND_REACH`); the new code only asks softly. No pose may ever
   show a hand short of its placement: make reach a hard part of the solve for the stance the hand
   is actually in, or lay the first-person guitar out so the first fret is within reach of all four
   characters on all seven guitars, and keep a fallback that is never fingers in the wood.
3. Fingers through strings in first person (C little finger −1.3 mm, E5 ring and little −3.3 and
   −4.0 mm), and whatever the other three characters show.
4. Finger against finger. Third person, alex: more than 1 mm of interpenetration in 54 of 140
   poses, up to 8 mm (A, B7, E, Em, Am). Fat fingertips side by side on one fret must touch, not
   merge.
5. Solves in frames of play. After a guitar switch or on entering the stage, 20 consecutive frames
   each carry one solve (13–21 ms here against 1.1 ms without). Solves must not stack on frames in
   which the player plays: spread them thinner, yield while a chord change or a hit is animating,
   and never solve on the frame of a hit unless that very fingering is missing.
6. In first person 14 of 20 bass chords fall back to the root (8 in third person): the reach
   problem again; re-check after fix 2.
7. The wrist sits at the solver's own 60° limit in 101 of 140 third-person poses. Look at it: if
   the hand reads as a guitarist's hand, leave it for the next stage (which re-poses the guitar);
   if a cheap change in the hold makes it clearly better without moving the guitar, make it.

Publish after each fix. If one of the later items needs a redesign, leave it, say so, and finish
the others: a proven smaller fix beats an unproven larger one.

## Scope

Your track's files (see "Where the code stands" in `COMMON.md`). `PovViewmodel.ts` will be replaced
in the next stage: fix it minimally and robustly, do not rebuild it. The other track is changing
the picture's brightness and contrast right now: judge your pictures by shape, not by tone.

## Acceptance

Measured with the reviewer's tools on four characters × seven guitars × twenty chords, in both
contexts (third person and first person), before and after:

- no pose with the hand more than 2 mm from its solved placement or the arm beyond its reach;
- no finger, thumb or palm vertex more than 1 mm inside neck, fretboard or body, and no idle
  finger through a string;
- pads on the right string and fret as before (the reviewer measured 393/395 within 2.5 mm for
  alex in third person: do not lose that);
- finger against finger at most 1 mm, or the remaining cases listed with pictures and the reason;
- first-person `StageScene.update()` cost against the baseline; the worst frame after a guitar
  switch; `perf_pose.cjs` steady state;
- the author's `measure.cjs` and `transitions.cjs` still pass; the adapted `logic_test.cjs` passes;
- contact sheets you have looked at: first person, ten open chords, alex + strat, before and after;
  F in first person on all seven guitars; third-person close-ups of A, B7, E, Em, Am before and
  after; one sheet with the other three characters;
- `npx tsc --noEmit` clean, `npm run build` succeeds.
