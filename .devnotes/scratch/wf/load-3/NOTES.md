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

## Successor, Dec 26 05:37 UTC onward (same stage load-3, same worktree path)
- Machine was rebooted; started dev 5198 (dev.pid), trunk checkout wf/load-3/trunk (9e1096f) on 5298 (dev_trunk.pid), static builds
  cand 5398 (dist_cand), trunk 5498 (dist_trunk), baseline 5190 (http*.pid). Reviewed 828e725 and 516ad01 by reading: nothing to change.
- F7 looked into with two new tools (firstuse.cjs: which program meets the GPU first in which warm batch and what the fence wait was;
  sig.cjs: what distinguishes each program). Dev, frames held, reveal 9.66 s: 31 batches with a first use, their waits sum 7.1 s;
  a lit program costs 205-290 ms on SwiftShader, a depth program 25-60 ms, the six post programs together 230 ms; batches without a
  first use 4 ms. So the reveal is first-use JIT of 24 lit programs (5.8 s). 30 % below the trunk (<= 8.66 s) needs 4 fewer of them.
  Pure waste found: 1 (teeth + tongue of the band, hidden for ever but drawn by the warm-up) -> removed in bcb6266 (published), 46 programs.
  The others each have a reason (custom shader key, transparent double-sided pair, own slot set); merging them was measured by the author
  to cost frame time (floors/walls slot fills, +1-2 %) or would change sidedness/blending. Not pursued.
- 05:44 chain2.sh started (pid chain2.pid, log out/chain2.log): timing series (3 rounds held + spinner, 10 Mbit pair) -> node sum.cjs;
  ltframes; tours full/minimal/reduced + eager on prod; looks cand vs trunk (then: python3 cmp.py); mem; robust hiddenmid, crowd 2,
  pickfail 5, rapid; draws x3; tier switch; logic test. Series 1 of the predecessor (tree 516ad01) moved to out/series1/.

## Acceptance series 2 (FINAL tree bcb6266; cand 5398, trunk 9e1096f 5498, baseline 5190; out/a_*, s_*, n10_*; load 0.6-3.3)
Frames held (no spinner), Enter 0 ms after the reveal:
- reveal cand 9185 / 9312 / 10290 (median 9312) | trunk 13441 / 14747 / 12945 (13441) | base 12442 / 13814 / 13645 (13645) -> paired 31.7 / 36.9 / 20.5 %, by medians 30.7 % below the trunk.
  (series 1 on 516ad01 gave 22.8 / 23.2 / 28.1 %. Noisy: four more pairs queued in chain3.sh -> out/chain3.log.)
- stage painted 13106 / 13243 / 14029 | trunk 15189 / 16775 / 14681 | base 13860 / 15340 / 15113. Wait after click 2.9-3.1 s vs 0.9-1.1.
- long before reveal max 119 / 103 / 100 | trunk 237 / 273 / 316 | base 145-191. Between reveal and stage painted max 785 / 879 / 807 | trunk 846 / 1004 / 1011 | base 707-826.
With the spinner: reveal 9782 / 10953 / 10865 (10865) | trunk 17940 / 21253 / 19170 (19170) | base 18001 / 17490 / 17893 -> 45.5 / 48.5 / 43.3 %.
- stage painted 13497 / 15396 / 14869 | trunk 19738 / 23471 / 21092 | base 19489 / 19376 / 19330.
- long before: sum 3.4-3.9 s, max 255 / 322 / 338, over 250: 1 / 4 / 4 | trunk sum 11.0-13.1 s, max 1136-1286, 18-24 over 250 | base max 747-1200, 16-18 over.
  ltframes (out/lt_cand.json): 7 tasks > 200 ms; 5 are spinner frames with 1-2 ms of script whose task lasted 209-298 ms (the frame waits for the GPU,
  which is inside a first use: 1-4 programs first used in the 400 ms before), 2 are not frames (240 ms at 763 ms = build, 235 ms at the reveal).
- between: 764 / 1074 / 881 | trunk 852 / 1096 / 928 | base 720-965.
- programs at reveal 46 | 81 | 73; at stage 52 | 82 | 74; GL create/compile/link after stage entry 0 | 8-12 | 8.
- textures at reveal 140 live / 194.8 MiB | 202 / 360.1 | 188 / 322.7 (teeth and tongue textures gone: -9 textures, -5.3 MiB). Requests 30 | 28 | 28.
- 10 Mbit/s + 40 ms: reveal 14.96 s | trunk 26.28 s; three.js in at 1007 | 940 ms.
Tours on the production build (out/t_*.json): full/alex, minimal/devon, reduced/chloe: 65 programs, 0 GL create/compile/link after stage entry, 0 requests, 0 errors.
Eager (maya, Enter at reveal, picks on the stage): 36 GL calls, all busy=true and outside frames; club 53.6 s, Les Paul 39.4 s, Ibanez 26.0 s (software GL).
Tier switch at run time (dev): 0. mem (dev): geometries 185/186, textures 223, programs 65, GL textures 227 / 352.9 MiB flat over 3 launch + 3 stage rounds, glError 0.
Robust (dev): hiddenmid reached; crowd 2 (crowd_woman aborted twice) reached alone; pickfail 5 -> launch back on strat/hall, Enter -> stage strat/hall = HUD;
rapid -> festival / 12string / maya consistent, entered 14.6 s. Draws per launch frame 138/181 avg 159.5 | trunk 209/252 avg 231.6 | base 222; close-up 130 | 157.3 | 147.
Looks: out/looks (reviewer-style, light show moving, numbers useless) -> out/sheet_cu.jpg looked at (bassist, drummer, drums, crowd equal). Deterministic frames: chain4.sh -> out/chain4.log.
- chain3 (four more held pairs, out/chain3.log): reveal cand 9185 / 9312 / 10290 / 8531 / 8464 / 8954 / 8311 (median 8954) | trunk 13441 / 14747 / 12945 /
  11641 / 11359 / 10946 / 13146 (12945): paired 31.7 / 36.9 / 20.5 / 26.7 / 25.5 / 18.2 / 36.8 %, median of pairs 26.7 %, by medians 30.8 %.
  -> the 30 % line is reached in 3 of 7 pairs; NOT robustly met. Another agent (fret-6) shared the machine (load 0.6-3.3).
  Stage painted for the click-at-once player: cand median 12486 | trunk 14681 (7 pairs, cand ahead in every pair by 0.2-3.5 s).
- chain4 (author's deterministic frames, out/det_*, out/chain4.log): 12 stage frames cand vs trunk mean 1.14-1.71 (third person, front, arena) = trunk vs trunk
  1.11-1.68; first person 4.5-7.5 vs 3.7-6.9 (not deterministic in this tool: the hands move). Launch screenshots differ by the light show's phase and the
  dock pictures: out/sheet_launch.jpg looked at (same framing, lead, band, banner; stills in the dock instead of spinning models).
- wire bytes before the reveal with the plan's gzip model on a_*_1.json: cand 6.21 MB in 29 requests + favicon (1.32 MB crowd; 4.90 MB without) | trunk 9.38 | base 9.35.
- logic test 83/83, 0 console/page errors. tsc clean, build ok on bcb6266.

## FINISHED Dec 26 06:45 UTC. wf/look = bcb6266 (published). Servers stopped, trunk checkout removed. Nothing uncommitted.
Decisions on the findings: F1 F2 F3 F5 F6 F10 fixed; F4 notice fixed, slice sizing left (needs a real GPU); F7 reported with both series, one wasted
program removed; F8 accepted as is (the crowd does not hold the reveal; starting it later would lengthen the wait after Enter); F9 no change (reviewer: none needed;
texture memory now 194.8 MiB).
