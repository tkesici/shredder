# Brief fret-8: repair the fret track's regressions, merge the materials release, measure every pair

The fret track (branch wf/fret, head 0cc15e3, based on trunk bcb6266) is better than live in framing (both hands in
every window size, rhythm panel off the hands, bass picking hand more in view), in search cost (no 17-52 ms frames)
and in most finger counts. It cannot ship yet, because a player would meet these regressions (fret-7/NOTES.md,
fret-6-review/NOTES.md):

1. maya/strat (the default guitar): in every change into or out of Dm, maya's little finger passes 3.5-4.5 mm into
   the side of the neck for a frame or two (15 of 90 changes; trunk 0). Cause found by fret-7: its waiting place beside
   the board (knuckle -10, spread -16 deg; trunk -15 / -22), not the detour (dbg_maya_strat.log, dbgC.cjs).
2. maya/acoustic (mesh changes 12 -> 15, max 4.0 -> 4.5 mm, step 29.4 -> 39.1 deg) and alex/classical (below a string
   top 5 -> 11, dragging 6 -> 17, mesh 4 -> 6, step 30.1 -> 41.6) chord changes are worse than the trunk; chloe/classical
   below 33 -> 38.
3. A chord played before its grip is prepared now starts about 7 frames late at 60 fps (trunk: same frame, one 17-21 ms
   frame).
4. GuitaristCharacter.update worst frame 2.4-2.8 ms against 1.2-1.8 ms on the trunk (medians equal).
5. The trunk moved to e03659b (sixth release, materials: re-baked guitar GLBs, GuitarDetail.ts detail-atlas mesh for
   boards/frets/strings, StageScene tier hook, CREDITS). GuitarGeometrySpec is identical per the gate, but nothing on
   this track has been measured on the new trunk.

## Items, in order

R0. Merge the trunk into wf/fret first: `git merge trunk` (trunk = e03659b). Resolve conflicts keeping both tracks'
    intent (StageScene: keep the first-person lens update in the resize handler AND the materials tier-hook calls).
    tsc and build clean. Publish.

R1. The waiting place of an unused finger beside the board must keep clear of the neck's side and back through the
    whole change, for every character and guitar, not only maya/strat. Fix the cause (where the waiting place is chosen
    or how it is reached), not one chord. Acceptance: maya/strat finger skin in the mesh mid-change 0 changes, as on the
    trunk.

R2. Chord changes on ALL 28 pairs (4 characters x 7 guitars), third person, head against trunk, with fret-7's runC2
    (it waits until the named guitar is applied; check applied=true in every result, discard any run that measured the
    wrong guitar). Acceptance for every pair: "finger skin in the mesh mid-change" (count and max depth) and "fingers
    more than 1 mm below a string top" not worse than the trunk; dragging, rise and joint step not clearly worse (say
    where they are and why). Fix until it holds, or show with evidence why a pair cannot, and then prefer the trunk's
    behaviour for that case over shipping a regression. Put the 28-row table (head vs trunk) in NOTES.md.

R3. A chord played before its grip is prepared: start the change within 2 frames at 60 fps, without bringing back a
    frame over about 8 ms of search on the software rasteriser (e.g. an immediate, smaller first slice for a grip the
    player asked for while nothing is shown yet). If that cannot hold both, say so with numbers.

R4. GuitaristCharacter.update worst frame: find what costs the extra 1 ms (the fit test, the slice budget, the waiting
    place check) and bring the max back near the trunk's, if cheap; otherwise report.

R5. Re-run on the final merged head and report against both the trunk e03659b and 0cc15e3:
    - third- and first-person finger metrics over 560 poses (fret-7 m/ tools): no count worse than at 0cc15e3;
    - first person at the six window sizes and the bass for four characters (pictures, looked at);
    - logic test 83/83 (gate-5b copy), leak run, `npm run build`, prodcheck (S/rc5/prodcheck.cjs) on a production build;
    - frame cost against the trunk, alternated, both page orders, third and first person, standing, full and minimal;
    - one first-person sheet per guitar from the eyes with the new materials (the detail mesh and the fingers agree:
      tips on the strings, no finger through the board or strings).

## Constraints

- Every real-page tool must wait until the pick is applied (fret-6/lib5.cjs, fret-7/runC2.cjs); fixed waits measure the
  wrong guitar since the loading work.
- Do not change materials files (GuitarDetail.ts, StageTextures.ts, the GLBs, textures) except to resolve the merge.
- Do not rewrite published history. Publish after each finished item; keep NOTES.md current.
- One serial browser chain at a time through the semaphore; stop every chain and server you started before finishing.
- Usage is tight: the job counter is in S/wf/usage.log (cap 20 per window). Do not polish beyond the items.
