# fret-1-review — independent review of f29fe67..582c325 (fretting hand)

Reviewer worktree: /home/user/shredder/.claude/worktrees/wf_75027f1e-cec-1 (reset to wf/fret = 6c483bd), dev server port 5182
(pid in dev.pid). No product edits, no commits.

## Progress log
- [start] set up worktree + server. Next: read brief, author NOTES (last 3 sections), diff.

## Confirmed findings (with evidence)
(none yet)

## Verified OK
(none yet)

## Suspected, unverified
(none yet)

## Tooling (mine, independent of the author's)
- rv_page.js: injected page lib. Stops the game's rAF, steps `stageScene.update(dt)` by hand, reads SKINNED vertices of the drawn
  meshes (mesh.getVertexPosition), dense samples on the hand triangles, a column height field of the real guitar meshes (0.5 mm),
  mesh-based finger/finger interpenetration (ray parity + point-triangle distance), joint angles from bone positions.
  Contexts: lead (third person), pov (first person view model), bassist.
- run_measure.cjs PORT char guitars kinds out.json : one boot, all guitars, lead then pov. ~130 s wall per character.
- summary.cjs files... [--ctx lead|pov] : acceptance table; show.cjs file [filter] : per-pose detail.
- Results so far: m_alex.json (+ .meta.json)

## Early results (alex, 7 guitars x 20 chords; details below once all characters are in)
- THIRD PERSON alex: pads on the right string and fret (393/395 within 2.5 mm), gaps <=0, wrist flex 60-62 deg in 101/140 poses
  (pinned at the solver's own 60 deg limit), finger/finger interpenetration >1 mm in 54/140 poses (up to 8 mm: A, B7, E, Em, Am).
- FIRST PERSON alex (never measured by the author: no pov in measure.cjs): F on the strat is broken (arm at 0.998 of its length,
  hand 23 mm from the solved place, finger vertices 11.7 mm inside the neck, thumb 11.6 mm off the neck); 16/140 poses have the arm
  beyond 0.97; idle fingers through the strings (C little -1.3 mm, E5 ring/little -3.3/-4.0 mm); 14/20 bass chords fall back.
- Guitar switch / stage entry: 20 consecutive frames each carry one solve: update 13-21 ms mean, 20-38 ms max on this VM (1.1 ms without).

## CONFIRMED F1 (blocker): first person, alex + strat, F chord is broken
- Numbers (m_alex.json, ctx pov): arm at 0.998 of its length, hand bone 23.0 mm from the solved placement, barre gap -5.4..-6.4 mm
  (string that deep in the finger = finger in the board), middle pad 13.8 mm off its string with a 17.4 mm gap, index vertex 11.7 mm
  inside the neck (sample 14.6 mm), thumb 11.6 mm off the neck, barre sticks 29.4 mm past the low E.
- Picture looked at: v1/alex_strat_F_povz.jpg (zoom from the player's eye): fingers sunk in the fretboard, index pokes out past
  the bass edge, thumb hangs under the neck.
- Cause: PovViewmodel no longer limits the hand to what the arm reaches (old MAX_FRET_HAND_REACH); FrettingHand solves at up to
  ARM_REACH_SHARE 0.9 as a soft requirement only, and solveTwoBoneArmIK stops at 0.99: beyond that the hand is simply left short
  with the fingers posed for a place it is not in.
- Same failure: alex pov bass F/F5 (26.3 mm), ibanez F (14.4 mm). Other characters: see table below.

## Interrupted Dec 25 07:10 UTC — written by the orchestrator
- The owner paused the whole job until the evening; this review was stopped about 50 minutes in. Nothing was
  committed (reviewers do not commit). A successor continues from the notes above: do not redo what is recorded
  as checked. The machine was stopped: no dev servers are running, start yours again; scripts left in this
  directory are yours to reuse.
