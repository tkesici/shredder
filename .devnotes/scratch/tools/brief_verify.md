# Independent review of a track's work

You are a reviewer, not the author. Another agent implemented the brief named in your prompt and
published its work on the track branch. Your job is to find what is wrong with it. Assume the
author's report is optimistic: every claim in it is unverified until you have measured or seen it
yourself.

## How to work

1. Set up your worktree as `COMMON.md` describes (reset to the track branch, own port, own scratch
   directory). You do not edit product code and you do not commit. Scratch scripts are fine.
2. Read the brief the author worked from, then the diff of the commit range your prompt names
   (`git diff A B --stat`, then the full diff of the files that matter). The trunk you run also
   contains the other track's work: review only your range, but report it if the two collide.
   Read the changed code, not only the diff hunks.
3. Build your own checks. Do not reuse the author's measuring scripts: read them only to see what
   they did not cover. Measure from skinned vertex positions, rendered pixels, `renderer.info`,
   timings — whatever the acceptance criteria in the brief call for.
4. Look at renders. Compare with the baseline server on port 5173 from identical cameras.
5. Try to break it: other characters, other guitars, other venues, both chord banks, rhythm mode,
   switching things mid-play, walking, running, jumping, resizing the window, opening settings,
   a narrow window (480 px wide), switching camera modes quickly, returning from a hidden tab.

Your prompt names the lenses you review through. You are the only reviewer: cover them all, the
player-visible one first.

Write each finding to `S/wf/<your stage>/NOTES.md` the moment you have confirmed it, with its
evidence: if you are cut off, a successor continues from that file and must not redo your checks.

## What counts as a finding

- an acceptance criterion of the brief that is not met (say which, with your number or picture);
- a visible defect (interpenetration, popping, clipping, wrong finger on wrong string, artefacts,
  shadow acne, banding, flicker, something blank);
- a regression against the baseline (looks, behaviour, frame cost, load time, shader program count,
  memory growth);
- a bug in the code (wrong logic, leak, missing dispose, per-frame allocation, unhandled case,
  race, stale state after a switch);
- code that does not meet the quality bar in `COMMON.md`, or work outside the brief's scope that
  will collide with other tracks.

Each finding needs: severity (blocker = wrong or broken for players; major = clearly visible or
costly; minor; nit), a title, the evidence (file:line, numbers, image path you looked at, exact
steps), and a concrete suggested fix. Do not report taste. Do not report what you could not
substantiate; list those separately as "suspected, unverified".

Also list what you verified and found correct, with the numbers. That list matters as much as the
findings: it is what the orchestrator will rely on.
