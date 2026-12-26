# gate-5a — release gate on rc/5 (bcb6266) vs trunk 9e1096f: loading and selection as a player meets them

Worktree /home/user/shredder/.claude/worktrees/wf_a90cf358-b7f-1 (detached rc/5). No product edits.
Mine (stop at the end): static cand 5178 (http5178.pid, dist_cand), static trunk 5278 (http5278.pid, dist_trunk),
dev cand 5578 (dev.pid), dev trunk 5678 (dev_trunk.pid; ports 5179/5279 were taken by someone else), chain.sh (chain.pid, reads queue.txt),
trunk checkout wf/gate-5a/trunk (git worktree, remove at the end).
Tools: h.cjs (harness, DOM sampler: no dev handle in production), sc.cjs (scenarios, real clicks/keys), looks.cjs (dev close-ups).
Results: out/<scenario>_<port>/result.json + pictures; out/log_*.txt.

## Log
- 06:48 chain started. first_5178: reveal 10.5 s (fresh profile), dock thumbs complete at reveal (324x156 natural for 108x52 CSS = 3x),
  selected card marked, pill "Setting the stage..." then "Stage Ready · 100%", Enter -> stage 1.0 s, HUD = stage (strat/hall). Sheets out/sheet_first_cand_v1.jpg, _v2.jpg looked at.
  Second visit (warm cache): reveal 13.4 s (slower than first, screenshots running; check against trunk), keyboard Enter twice at reveal -> stage after 2.7 s, entered once.
- first_5278 (trunk): reveal 20.6 s; warm 25.5 s; Enter click -> stage 11.7 s / key 10.8 s with my per-second screenshots running (trunk launch frames are heavy).
  So cand 10.5 / 13.4 s reveal, 1.0 / 2.7 s to stage under the same load. Launch both modes + dock side by side: out/sheet_launch_pair.jpg, out/sheet_dock_pair.jpg looked at: same framing; dock = sharp stills of the right guitars.
- rapid_5178 OK: 7 guitars, 4 chars, 4 headwear, shades, 3 venues at the reveal, then A-B-A (ibanez/bass/ibanez, devon/maya/devon, club/festival/club): idle 3.7 s after last click;
  launch shows Ibanez / club / Devon cap+shades; keyboard Enter -> stage 6.3 s; HUD "Ibanez RG · Metal · Underground Club" = picture (out/sheet_rapid.jpg looked at). 0 errors, no notice or busy left.
  NIT: picking the character on show (Alex) while another (Maya) loads leaves Maya pulsing until its load ends (1.3 s here): refreshLookPreview skips ensurePicked, so the earlier busy pick is not superseded.
- enterfast_5178 OK: dblclick on Enter at the reveal -> "Setting the stage..." pill on the button, entered once; picks during the wait (Les Paul, festival, Chloe) accepted,
  stage after 10.6 s shows Les Paul / Open-Air / Chloe = HUD "Les Paul Standard · Crunch · Open-Air Night". On the stage: drawer picks acoustic, club, bass in a row, wheel x3, V x4, chords:
  chords register while loading (hudChord G), cameras switch, notices "Loading Underground Club... / Loading Ibanez RG..." stay until each lands (club 66 s, Ibanez 147 s after its pick: software GL, disclosed),
  end state Ibanez / club / Chloe = HUD "Ibanez RG · Metal · Underground Club", no busy control, no notice left, 0 errors. out/sheet_enterfast.jpg looked at.
- Slot starvation: gate-5b holds one slot for whole batches (gpu-run.sh bash batchB.sh), a third agent the other; my jobs wait 2-4 min each. Queue reordered by importance.
- fail_3_5178 OK: ibanez glb, club hdr, devon glb each aborted 3x, all three picked at the reveal: each asked 4x, picks landed by themselves after 16.3 s busy, no notice (none needed),
  Enter -> stage Ibanez / club / Devon = HUD. (So three aborts are absorbed; the failure notice needs a persistent failure -> scenario "fail hard".)
- fail_hard_5178 OK: the three files fail for good: after 12.6 s busy three notices ("Ibanez RG could not be loaded. Pick it again to retry." etc.) stand below each other for 6 s,
  selection and picture fall back to Strat / hall / Alex (out/sheet_failhard.jpg looked at); network back + pick again -> 4.9 s -> Ibanez / club / Devon; Enter -> stage = HUD "Ibanez RG · Metal · Underground Club".
  Console: 3 AssetLoadError lines (expected), no page error.
- crowd_hard_5178 OK: crowd_woman.glb fails for good, Enter clicked at the reveal: pill "Setting the stage..." on the button, after 8.8 s the button reads
  "Could not load the stage. Try again" (4 requests; out/crowd_hard_5178/enter_failed_1.jpg looked at). The launch screen still answers (bass picked and shown), a second click with the
  network back reaches the stage 11.6 s later, HUD "Jazz Bass · Clean · Arena Hall". No page error.
  Observation (not a regression, trunk's launch is as slow under load): after the failed Enter each automated action (screenshot, click) took 7-10 s; the launch screen draws unpaced there.
  NIT: the status pill top left keeps "Setting the stage..." (amber) next to the failed button and never turns to "Stage Ready".
- offline_5178 OK (context offline right after the reveal; out/sheet_offline.jpg looked at): picks Jazz Bass (resident), Maya (her file is a crowd file, already in), Open-Air Night (not in):
  after 11.6 s notice "Open-Air Night could not be loaded. Pick it again to retry.", venue tab back on Arena Hall; Enter offline -> stage in 12.4 s (crowd files were in), HUD = picture (Jazz Bass / hall / Maya).
  On the stage offline: Classical picked -> "Loading Classical Nylon..." 7.9 s -> failure notice, selection back to Jazz Bass; online + pick again -> 13.7 s -> Classical on the lead, HUD "Classical Nylon · Acoustic · Arena Hall".
  MINOR: a thumbnail that is 404 shows the browser's broken-image box with a white frame in its card (out/offline_5178/dock_404.jpg); the card still works. No fallback (trunk drew thumbnails itself, no request to fail).
- hidden_5178 (EMULATED hidden: document.hidden/visibilityState overridden + visibilitychange dispatched, rAF held, timers >= 1 s; a minimised window did not change visibilityState in headless):
  hidden from 2.5 s of boot for 12 s: boot goes on, launch revealed while hidden, picture fine after return (out/hidden_5178/revealed_after_hidden.jpg).
  !!! Second hide (10 s on the launch screen, bass + festival picked just before, preparation queue still working): after return the WebGL canvas is BLANK (uniform page background, luminance 8)
  on the launch screen (launch_after_return.jpg) and stays blank on the stage after Enter (stage_front.jpg, stage_tps.jpg); DOM/HUD fine, 0 console errors. out/sheet_hidden.jpg looked at.
  Suspect: yieldToMain() uses an unthrottled MessageChannel when document.hidden and whenGpuCaughtUp() skips the fence -> preparation runs flat out against the GPU while hidden; no webglcontextlost handling in src.
  -> hidden2 scenario on both builds queued (context events + all console output).
- boot1_5178 OK: panel at 12,76 686x275 (driver, "shaders linked off the main thread: no", milestones reveal 12145 ms / 46 programs, enter-ready 18924 / 52, stage-entered), also to the console;
  every launch control and Enter still take real clicks with the panel up; stage reached, HUD = selection. Panel stays on the stage (readout mode only).
- resize_5178 OK: 1280x720 -> 900x500 at 2 s -> 480x800 at 4 s of boot: spinner and bar follow, launch at 480 has no horizontal overflow (scrollWidth 480), dock scrolls, Enter 440 px wide,
  busy pulse + "Setting the stage..." pill visible, stage at 480 and back at 1280 fine, HUD = picture (Les Paul / club). out/sheet_480.jpg looked at.
- hidden2_5178 (pure emulation, NO hide during boot; hide 6 s right after the reveal, show; festival; hide 6 s, show; hall; Enter): pictures a..f all normal (centre luminance 42-56, stage 25), 0 context-lost events,
  0 requestAnimationFrame calls while hidden, 0 errors. The trunk control run was cut short by me (2 pictures, normal).
- hidden_pure_5178 (same sequence as hidden_5178 but without the CDP minimise attempt): blank canvas REPRODUCED: revealed_after_hidden.jpg normal (52), launch_after_return.jpg uniform 8.
  So: hidden from 2.5 s of boot (launch revealed while hidden) -> show -> pick bass + festival -> hide 10 s -> show => WebGL canvas blank from then on.
  CAVEAT: my emulation hands out id 0 for a frame requested while hidden, which cancelAnimationFrame cannot cancel: StageScene.start() runs while hidden in this sequence, so after the
  first show TWO frame loops run (an artefact a real hidden tab cannot produce). Rerun "hidden faithful" (held frames get ids and can be cancelled) decides whether the blank canvas is real.
- Housekeeping slip: after killing my own trunk control run (pid 31972) I ran one pattern kill for orphaned Playwright browsers (parent pid 1). It should only have matched my orphan.
- hidden_faithful_5178 (emulation where a frame requested while hidden gets an id that cancelAnimationFrame honours; otherwise the same sequence): NO blank canvas: after the boot-time hide 52.7,
  festival + bass picked 52.3, after the second hide/show 51.5, stage after a third hide during the Enter wait 64.3 / 28.1 (centre luminance), HUD = selection, 0 context-lost, 0 errors.
  => the blank canvas of hidden_5178 / hidden_pure_5178 was my emulation's artefact (two frame loops after start() ran "hidden"); NOT a product defect. A REAL hidden tab could not be produced in headless.
- slow_10_5178 OK (CDP 10 Mbit/s + 40 ms, cache off): first paint 192 ms, CSS in 172 ms, app script 747 ms, three.js 1009 ms (scripts first, not starved), first-screen files 1.07-5.43 s,
  crowd files 5.5-6.7 s, reveal 16.7 s, Enter at the reveal -> stage 4.5 s, 0 errors. out/sheet_slow10.jpg looked at (boot text at once, spinner by 4 s, launch at 18 s, stage at 22 s). Trunk not run by me.
## FINISHED 07:30 UTC. Chain, static servers 5178/5278, dev servers 5578/5678 stopped; trunk checkout removed; worktree clean at bcb6266 (node_modules link and .vite-cache removed).
NOT CHECKED (slot starvation, three agents on two slots): 1.5 Mbit/s; trunk at 10 Mbit/s; DPR 2 screenshot of the dock (only sizes: 324x156 for 108x52 CSS); a real hidden tab (emulated only);
boot-time failure of a first-screen file (bootfail); a single abort (n=1) separately (n=3 and persistent were run); mouth close-ups and chrome/lacquer close-ups under the 512 maps (looks.cjs written, never run);
failed pick of a venue/guitar DURING the Enter wait; rhythm mode.
