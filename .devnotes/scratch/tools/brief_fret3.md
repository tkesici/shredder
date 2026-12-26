# Track `fret`, stage 6 — what a player still notices in the hands and in first person

The fretting hand, the picking hand and the first-person view are live (trunk = production = 9e1096f).
Two rounds of independent review and three release gates left a list of things a player can still
see. This stage works that list off, most visible first. It is a polish stage: do not redesign what
works, and do not make anything a player sees worse to make something else better without saying so.

## Read first

- `COMMON.md` ("Where the code stands").
- `S/wf/fret-5/NOTES.md` (the closing stage of first person: what it left open and why),
  `S/wf/fret-3-review/NOTES.md`, and the gates: `S/wf/gate-4a/NOTES.md` (first person as a player
  meets it), `S/wf/gate-4b/NOTES.md` (regressions), `S/wf/gate-2/NOTES.md` (fretting-hand regressions).
- The owner's words, translated from Turkish: "When playing guitar the first-person view must really
  be like that; the fingers must really land on the chords."
- Tools you can reuse (copy, do not edit in place): `S/wf/fret-5/` (measure, pick, thigh, shots),
  `S/wf/gate-4a/` and `S/wf/gate-4b/` (real-page runs, gap, stride), `S/wf/gate-2/t/` (chord changes,
  on-demand against prepared). The reviewers' original tools in `S/wf/fret-1-review/` crash on the
  current hand internals; the gates' patched copies run.

## The list (do them in this order; each one is finished only with its measurement and a picture you looked at)

A. First person, framing
1. Narrow windows: at 480 x 800 neither hand is in the picture (vertical FOV fixed at 76, resting gaze
   framed for about 1.6:1). Hold the horizontal field of view when the aspect falls below about 1.3 (or
   let the resting gaze follow the aspect) so both hands stay in view down to 360 px wide portrait.
   Check 360x740, 480x800, 768x1024, 960x600, 1400x560, 1920x1080.
2. The bass: for three of the four characters the nut or the picking knuckle is at or past the frame
   edge and the fretting hand at fret 1 is partly cut. Frame the bass like the six-strings (its own
   resting gaze, field of view within reason, or held a little differently).
3. Rhythm mode: the note highway panel and the song bar lie over the middle of the guitar and the
   fretting fingertips. Find the arrangement in which a player sees both the highway and their
   hands in first person (move or shrink the panel in first person, or shift the resting gaze while
   a song runs); the highway must stay as readable as it is. `src/ui` is yours for this.
4. Sight of the fretboard on the five pairs below 27 degrees (chloe with strat, ibanez, bass; devon
   and maya with the bass): improve if it costs nothing elsewhere, otherwise leave and say why.

B. Fretting hand, what shows
5. Fingers of one chord running into each other: more than 1 mm in about 94 of 560 third-person
   poses, up to 6.9 mm between ring and middle finger in A; B7, E, Em, Am likewise. Two cheap
   attempts failed in stage fret-2 (read its notes). This needs a placement rule for fingers that
   share a fret (staggered along the fret as real hands do: for A the three fingers sit in a
   diagonal row inside the fret, the one on the higher string nearer the fret wire), solved in the
   search and not pushed apart afterwards. Target: no pair deeper than 1.5 mm in any pose of the
   two banks on the six six-string guitars for the four characters, pads still on their strings
   inside the fret, chords still reading as their diagrams from square on and from the eyes.
6. Chord changes: a few fingers pass 1-3.6 mm below a string top or drag across the strings
   (5 of 200 changes), the price of removing the flicks. Target: no skin below a string top
   mid-change, no finger rising more than 20 mm.
7. Idle fingers waiting beside the neck or bent back at the knuckle stop (alex 34 of 140 poses in
   third person): an idle finger hovers over the fretboard in a relaxed curve wherever it can.
8. Third-person regressions from the thigh fix: the wrist moved on 105 of 560 poses for alex and
   maya; alex/bass/Am now has 8.9 mm of index against thumb; alex's F barre on the strat has a
   1.02 mm gap. Find why the stance's shoulder sway changed and make the poses as good as they were
   on fa1ec34 or better.
9. The wrist: bent more than 65 degrees in 464 of 560 first-person poses (worst 91) and at the
   search's 60 degree stop in most third-person poses; chloe's sleeve cuff tears in outside views
   of the held-up stance. Reduce it where the sight angle and the pads do not pay for it.

C. Cost and feel
10. After a guitar change the lead's chords are ready after 6 s or more instead of 3 s; the first
    entry into first person has one 41-52 ms script frame; a search still costs one 13-22 ms frame
    when a chord is played before its turn. Time-slice the search (a budget per frame, resumable)
    so that no frame of play carries more than about 4 ms of it, and order the queue by what the
    player is likely to play next.
11. The guitar sits 34-43 mm further forward at the top of maya's stride than before the thigh fix:
    keep the thigh out of the guitar with less travel if a simple change does it.
12. Look pitch is reset on leaving first person; `GuitarWear.frettingElbow` always carries one
    value; other nits in the gates' notes. Fix what is trivial.

Not in this stage: struck strings vibrating (strings are one merged mesh), a split of
`FrettingHand.ts` into modules (do it only if the work above needs it), rendering changes (other
track: report what you need).

## Constraints

- Nothing a player sees may get worse: after your work re-run the full third-person and
  first-person measurements (4 characters x 7 guitars x 20 chords), the pick matrix (28 pairs,
  standing, walking, running, both views), the thigh check, the chord-change run, and compare with
  the trunk numbers in the gates' notes. Report every number that moved the wrong way.
- Per-frame cost of `GuitaristCharacter.update` and of a whole frame not higher than on the trunk.
- No new shader programs, no leaks over camera, guitar and character switches.
- `npx tsc --noEmit`, `npm run build`, the logic test (83 checks) stay clean.
- Publish a checkpoint to the track branch after each finished item, so that a finished part can
  be released while you work on the next; every published commit must be shippable.

## Acceptance

A table with one row per item above: done / partly / not done, the measurement before and after,
and the picture you looked at. Contact sheets: first person at the six window sizes; the bass for
four characters; rhythm mode in first person; A, B7, E, Em, Am square on and from the eyes for the
four characters on the strat; the chord-change strip for the three worst changes.
