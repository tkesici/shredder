# Track `look`, release fixes — make the render work shippable

## Why

The owner wants what exists to go live now. The render work (merged in the trunk:
`git diff f29fe67 99e04bf`, brief `S/tools/brief_render.md`) was under independent review when the
job was paused. The reviewer had confirmed defects that must not reach players: above all, the
picture the player actually plays in got darker and lost its shadow detail. You fix them. This is
a release fix, not a redesign.

## Read first

- `S/wf/render-review/NOTES.md`: the reviewer's confirmed findings (F1–F5, G1, G2), its
  engineering results, and its own tools in that directory (`rv.cjs`, `views.cjs`, `stats.py`,
  `tiers2.cjs`, `hype_base.cjs`, `tiers.cjs`, `perf4.cjs`, `lazy.cjs`, `boot_ab.cjs`, `memory.cjs`,
  `gov/sim.mts`, `gov/sim2.mts`), with its pictures under `out/`. These tools are the yardstick.
- `S/wf/render-1/NOTES.md`: how the author built the pipeline and why, and its scripts.

## Fix, in this order

1. F1, crushed blacks. The grade applies contrast around 0.18 to display-linear values after the
   tone curve, so everything below about sRGB 25/255 (30 in the club) clips to zero: the share of
   pixels at or below 2/255 in the hall went from 9.2 % to 40.4 % in first person, 0.2 % to 27.4 %
   from the front, 8.0 % to 31.5 % in third person; with the grade neutral it is 0.9 % and 0.6 %.
   Black clothes, the pedalboard, the wedges and the seats are flat black. Shadow detail must
   survive the grade in every venue and tier: a contrast curve with a toe instead of a clip, at the
   right place in the chain.
2. F2, the player's views are darker. Third person and first person are the views the game is
   played in. Hall mean luma fell from 0.103 to 0.079 (third person) and 0.111 to 0.094 (first
   person), medians from 0.030 to 0.013 and 0.027 to 0.008; near-black share in the festival rose
   from 24 % to 47 % and 33 % to 61 %, in the club arena view from 26 % to 47 %. The deck's wood
   no longer reads from the stage side (deck albedo 2.4–3.6× darker, hemisphere 0.55 → 0.42, key
   1.55 → 1.25, pools only specular from behind). Bring both player views back to at least the
   baseline's mean and median luma in all three venues, with the deck readable as wood, without
   flattening what the render work added: grounded objects, real shadows, pools, shafts. The
   audience side should read as a dark hall with people in it, not as a void.
3. F3, shadows trail the moving lead where maps refresh on an interval (0.2 m per stale frame at a
   sprint, 0.6 m for the stage map). A shadow must stay under its caster in every tier: refresh on
   movement, or move the cost elsewhere.
4. F4, horizontal ambient-occlusion bands across the flat deck in the full tier (rows 439–444 and
   514–524 of 600 from the front). Find the cause, then fix it.
5. F5, the mic stand's shadow in the stage-wide map is a wavy dotted line.
6. G1 and G2, the frame governor: a machine whose frame time is not bound by resolution never
   reaches a cheaper tier although the minimal tier would hold its frame rate; and the probe wait
   returns to its base pace one probe late. Keep the guarantee that a machine that is merely
   frame-capped is never degraded (the reviewer's simulations in `gov/` show it holds today).
7. What the author did not reach: the main-thread cost of procedural texture generation at boot
   (brief: about 150 ms at most, in slices), a clean-up pass over the full diff (comments,
   constants, leftovers), the numbers table per tier.

Boot is 2.8 s (12 %) slower than the baseline on this machine with 9 more shader programs: that is
the next stage's work (loading); take only what is free.

Publish after each fix. If one of the later items needs a redesign, leave it, say so, and finish
the others.

## Scope

Your track's files (see "Where the code stands" in `COMMON.md`). The first-person arms cast no
shadow (`PovViewmodel.ts`, the other track's file, about to be replaced): leave it.

## Acceptance

With the reviewer's tools, before (trunk), after, and the baseline on port 5173:

- `stats.py` on `views.cjs` output, three venues × four cameras: near-black share, mean and median
  luma per view; the two player views at or above the baseline in each venue; the grade no longer
  clips (near-black share within a few points of the same frame with a neutral grade);
- contact sheets you have looked at, from identical cameras: baseline, trunk, after, for three
  venues × four cameras, plus the reviewer's crops (`crop_front_lead`, `crop_pov_body`, wedge and
  pedals, mic stand) and the launch screen; say honestly whether each view now looks more real
  than the baseline, and where it still does not;
- a walking and a sprinting lead in each tier: shadow under the feet in every frame;
- AO ratio picture of the deck without bands; mic stand shadow crop;
- governor simulations: the reviewer's scenarios still pass, and the two it found now behave;
- `lazy.cjs`: zero programs linked or shaders compiled after the launch screen, through all
  switches; programs not above 94; `perf4.cjs`: the minimal tier no dearer than the baseline;
  `memory.cjs` flat; boot not slower than the trunk;
- the adapted `S/logic_test.cjs` passes; `npx tsc --noEmit` clean; `npm run build` succeeds.
