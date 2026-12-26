# load-3 (track look, closing stage of the loading work) — working notes

Worktree: /home/user/shredder/.claude/worktrees/wf_c62a2955-57f-5, dev server 5198 (dev.pid). Started from wf/look = 5cf2e71.
Trunk (live) is now 9e1096f (fourth release, first-person rework). Author's report: wf/load-1/NOTES.md, reviewer: wf/load-review/NOTES.md.

## Plan
1. Merge trunk 9e1096f into the track (STATE.md asks for it; acceptance is measured against the live trunk). DONE 1a64690 (clean, tsc ok), not yet published.
2. Fix F1 (failed pick silent + stage != HUD), F5 (preloads starve scripts), F2 (crowd retry), F3 (superseded picks urgent),
   F4 (notice until pick lands; slices sized by own GPU time), F6 (venue map fetched twice), F10 (nits).
   F7/F8/F9: report honestly (both spinner series), decide after measuring.
3. Verify each fix with the reviewer's scenarios (wf/load-review/robust.cjs copies), then re-run the acceptance of the brief:
   cand vs trunk 9e1096f vs baseline f29fe67 (wf/loadaudit/rel/dist), production builds, reviewer's probe (frames held = no spinner) and with spinner.

## Log
- 04:30-05:10 UTC. Merged trunk 9e1096f (1a64690). Fixes in 828e725 (published):
  * F1: #toastContainer moved out of #hudRoot (z-55, top-16 on launch with a pill ground, top-6 on stage; GameHud minimal mode hides it too);
    a failed pick reverts selection + active card to what the scene shows (revert runs inside ensurePicked's catch, before Enter's waiter hears);
    enterStage applies selection != scene (showGuitar/showVenue/showAppearance). Failures stay 6 s, several stack.
    Verified: robust.cjs pickfail 5 -> after fail launch strat/hall active, two pills (out/notice_pair.jpg looked at), Enter -> stage strat/hall, HUD strat/hall.
  * F2: request() sets urgent also on the entry in progress. crowdlate: reached the stage alone (0 extra clicks), crowd_woman asked 3x.
  * F3: StagePreparation.release(key) (superseded pick: behind urgent ones; dropped once ahead-preparation stopped). ensurePicked keeps one busy pick per kind.
    rapid: stage entered 17.5 s (reviewer 29.7 s), final festival/12string/maya consistent. eagerstage: club (in progress, cannot abort), then 12string 90 s, festival 150 s (was: >200 s not ready).
  * F4: "Loading X..." stays until the pick lands (addNotice). Slice sizing NOT changed (see decisions).
  * F6: parsedPaths set; venuedup2: festival_512.hdr requested once.
  * F10: blank line removed, CREDITS says how the 512 maps were made.
  * logic_test 83/83 on that tree.
- F5: first tried the reviewer's fix (hints behind the scripts, fetchpriority=low): at 1.5 Mbit/s on the H1 static server script-start 21.3 s
  (reviewer's original 35 s, trunk 5.8 s) - Chrome does not hold low-priority preloads back, six sockets share the line. Reveal 44.3 s.
  Then removed the hints altogether (4d... see git log): script-start 6.2 s (trunk 5.8 s), reveal 43.9 s (same), no dup requests; unthrottled: scripts in at 26 ms,
  script-start 52 ms, downloads start 71 ms -> the hints were worth ~45-65 ms locally. Sheet out/sheet_n15.jpg looked at (same progression as trunk).
  DECISION: no static preload hints. Their gain is the script evaluation time; their cost on a slow line is seconds of a dead boot screen unless the server
  honours stream priorities, which cannot be verified here.
- Fence overhead check (fence.cjs, dev, frames held): 71 fences before the reveal, sum of waits 7.1 s = the GPU's own first-use work; polling overhead <= 0.3 s.
  No cheap gain left there for F7.
- DECISION F4 slice sizing: confirmed by reading (uploadTextures batch stays 1 while frames compete; each slice waits ~1 frame on software GL), not changed:
  the reviewer asks for a real-GPU measurement before tuning and on a real GPU the fence returns within a frame. An item in progress cannot be aborted.

## Acceptance series 1 (tree 516ad01; production builds served statically: cand 5398, trunk 9e1096f 5498, baseline f29fe67 5190; reviewer's probe; load 0.7-2.4, nobody else on the machine)
Frames held until the reveal (= no spinner), Enter clicked 0 ms after the reveal, 3 alternating rounds (out/a_*.json, node sum.cjs):
- reveal cand 9545 / 9136 / 9605 (median 9545) | trunk 12371 / 11890 / 13355 (12371) | base 12899 / 11463 / 12288 (12288) -> 22.8 / 23.2 / 28.1 % below the trunk. NOT 30 %.
- stage painted cand 13220 / 12763 / 13257 | trunk 14087 / 13605 / 15070 | base 14381 / 12879 / 14472 -> -0.87 / -0.84 / -1.81 s against the trunk. Wait after click 2.8-2.9 s vs 0.85-0.86.
- long tasks before reveal: cand max 94-131 ms | trunk 234-264 | base 148-169. Between reveal and stage painted: cand 754-768 | trunk 837-850 | base 709-744.
With the spinner (out/s_*.json):
- reveal cand 10057 / 9480 / 9850 (9850) | trunk 17731 / 17350 / 17221 (17350) | base 15571 / 14862 / 15310 (15310) -> 43 % below trunk, 36 % below baseline.
- stage painted 13761 / 13056 / 13439 | 19527 / 19166 / 18988 | 17007 / 16250 / 16766.
- long tasks before reveal: cand n 21-24, sum 3.0-3.2 s, max 233-276, over 250: 3 / 0 / 0 | trunk sum 10.3-10.8 s, max 1028-1099, over 250: 15-19 | base max 652-988, 13-15 over 250.
  between: cand 747-763 | trunk 843-869 | base 696-712.
- programs at reveal 47 | 81 | 73, at stage 53 | 82 | 74; GL create/compile/link calls after stage entry 0 | 8-12 | 8-12.
- textures at reveal 149 live / 200.1 MiB | 202 / 360.1 | 188 / 322.7. Requests before reveal 30 | 28 | 28.
- 10 Mbit/s + 40 ms: reveal 14.33 s | trunk 26.34 s; three.js chunk in at 1005 | 934 ms. 1.5 Mbit/s + 80 ms: reveal 43.9 | 78.4 s, script-start 6.2 s | three in 5.8 s.
Running: chainA.sh (tours on prod), chainB.sh (looks, mem, hiddenmid, crowd 2, draws, tier switch).

## Interrupted Dec 26 05:00 UTC (the run was stopped for the day)
- Published and on wf/look: 516ad01 (F5: preload hints dropped). Nothing uncommitted. The other findings of the loading review (F1 major: silent failed pick + mismatched stage; F7, F2, F3, F4, F6 minor; S/wf/load-review/NOTES.md and the fourth result in the look journal) are still open.
- Servers stopped, worktrees removed (also the trunk checkout).
