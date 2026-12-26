# Whole-codebase re-check, second pass (read-only audit)

The owner asked: "Check everything again." Seven releases later, production is trunk `acbc51e` (`git rev-parse trunk`):
loading work (StagePreparation, MaterialClasses, ViewCulling, gated Enter), first person through the lead's eyes,
time-sliced fretting hand, materials, a home-screen icon and manifest. Those areas were each reviewed and gated on their
own, against their briefs; nobody has read the product as a whole since Dec 24, when a first audit (on f29fe67) found
defects in gameplay and UI: `S/wf/audit-gameplay/FINDINGS.md` (G1-G18, E5). None of them was fixed on purpose.

You work read-only in a detached checkout of `trunk` (your worktree: `git checkout --detach trunk`). Do not edit product
files and do not commit. Scratch scripts and pictures go in `S/wf/<your stage name>/`. Serve the build yourself on your
PORT (COMMON.md). Chromium needs `--autoplay-policy=no-user-gesture-required` for audio. Since the loading work, a pick
before its turn in the preparation queue is applied late: wait until a pick is applied (S/wf/fret-6/lib5.cjs) and wait for
the gated Enter (S/wf/gate-5b/t/ has an adapted logic test, S/rc5/prodcheck.cjs an adapted end-to-end run).

Your prompt names your area. Read every file in it completely. Look for real defects a player or maintainer would hit:
- wrong behaviour (logic errors, off-by-one, wrong units, stale state, races, lost events);
- robustness (focus loss, hidden tab, pointer lock refusal, resize, narrow or touch screens, audio context suspended or
  unavailable, WebGL context loss, failed or slow downloads, double clicks, key repeat, non-QWERTY layouts, rapid mode
  switching);
- leaks and unbounded growth (listeners, timers, audio nodes, GPU resources, arrays);
- performance traps (work per frame that could be per event, allocations in hot paths, long tasks);
- accessibility and UX defects that are objectively wrong (unreachable controls, focus traps, missing labels, text that
  lies about state);
- code that contradicts its own comments, or is dead.

For each finding: file and line on trunk, a one-sentence statement, a concrete failure scenario (steps -> wrong outcome),
severity (blocker, major, minor, nit), whether you CONFIRMED it at runtime (and how) or only by reading, and a suggested
fix with its rough size. Do not report style preferences or problems you cannot tie to a scenario. Do not re-report
GitHub issues #2, #3, #5, #7 (hair colour, ponytail behind hats, far crowd silhouettes, real-hardware checks). Out of
scope (reviewed and gated this week, unless you find a plain bug a player meets): finger poses and grip search in
FrettingHand.ts, material looks.

Quality over count: ten confirmed defects beat fifty guesses. Budget about forty minutes; usage is tight.
