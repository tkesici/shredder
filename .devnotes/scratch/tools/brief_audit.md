# Whole-codebase re-check (read-only audit)

The owner asked: "Check everything again." Three implementation tracks are, right now, rewriting
the fretting hand and first-person view, the render pipeline and stage look, and the characters and
crowd. This audit covers the rest of the product and the parts of shared files those tracks do not
rewrite. A later pass fixes what you confirm.

You work read-only in `/home/user/shredder` (commit `f29fe67`, which is what is live in production).
Do not edit product files, do not commit. Scratch scripts and pictures go in
`S/wf/<your stage name>/`. The baseline dev server runs on port 5173; follow `COMMON.md` for
browser use (semaphore, short scripts). Chromium needs `--autoplay-policy=no-user-gesture-required`
for audio (the helper `S/tools/lib.cjs` sets it).

Your prompt names your area. Read every file in it completely. You are looking for real defects a
player or maintainer would hit:

- wrong behaviour (logic errors, off-by-one, wrong units, stale state, races, lost events);
- robustness (focus loss, hidden tab, pointer lock refusal, resize, narrow or touch screens, audio
  context suspended or unavailable, WebGL context loss, failed or slow downloads, double clicks,
  key repeat, non-QWERTY layouts, rapid mode switching);
- leaks and unbounded growth (listeners, timers, audio nodes, GPU resources, arrays);
- performance traps (work per frame that could be per event, layout thrash, allocations in hot
  paths, long tasks);
- accessibility and UX defects that are objectively wrong (unreachable controls, focus traps,
  missing labels, text that lies about state);
- code that contradicts its own comments or is dead.

For each finding give: file and line, a one-sentence statement of the defect, a concrete failure
scenario (inputs or steps → wrong outcome), severity (blocker, major, minor, nit), how to confirm it
at runtime, and a suggested fix. Confirm at runtime wherever a short script can do it, and say so.
Do not report style preferences or hypothetical problems you cannot tie to a scenario. Do not
re-report the open GitHub issues #2–#7 (hair colour, ponytail, thigh, far crowd, thumbnails,
real-hardware checks).

Quality over count: ten confirmed defects beat fifty guesses.
