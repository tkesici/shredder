# load-review — independent review of the loading stage (wf/look = 5cf2e71 vs trunk fa1ec34)

Reviewer worktree: /home/user/shredder/.claude/worktrees/wf_c62a2955-57f-4 (reset to wf/look 5cf2e71). No product edits.
Servers (all mine, stop at the end): dev cand 5197, dev trunk 5297, static cand 5198, static trunk 5298, static baseline 5199 (S/wf/loadaudit/rel/dist).
Trunk checkout: S/wf/load-review/trunk (git worktree, remove at the end).

## Findings (confirmed) — appended as they are confirmed

## Verified OK

## Suspected / to test (from reading the code)
- StagePreparation.request: an item that is `current` when asked for urgently never gets urgent=true -> after stopPreparingAhead a failure of the crowd (current at Enter) is rejected after ONE attempt (no retry); before Enter a failed current item retried at the BACK of the queue.
- prefetch() for a venue whose HDR was already loaded and consumed (pendingBytes deleted) downloads it a second time and keeps the bytes forever (rawGltfCache check never matches .hdr).
- After 3 failures of a picked guitar/venue/character the launch button stays 'active' on the failed pick; Enter then readies it and enters with scene != selection (enterStage never calls setGuitar/setVenue/setCharacter).

## Measurements log
### A. Cold boots, production builds, static python servers, 1280x720, fresh profile, spinner dropped (my probe holds every
### animation frame until the reveal: same technique for all builds), Enter clicked in-page 0 ms after the reveal. 3 alternating rounds.
reveal ms        cand 9468 / 10412 / 10554 (median 10412) | trunk 11838 / 12461 / 13964 (12461) | base 11164 / 14123 / 13044 (13044)
 -> cand 16.4 % below trunk by medians; paired 20.0 / 16.4 / 24.4 %. NOT the >= 30 % of the brief with this (cleaner) spinner ablation.
stage painted ms cand 13228 / 14794 / 14466 (14466) | trunk 13539 / 14428 / 15783 (14428) | base 13253 / 15711 / 15280 (15280)
 -> level with the trunk (+0.04 s by medians; paired -0.31 / +0.37 / -1.32 s). Wait after click: cand 2.1-3.3 s, trunk ~0.03 s + frame.
programs at reveal 47 | 81 | 73 (all rounds). Programs at stage: cand 53, trunk 82, base 74. GL compile/link calls after stage entry: cand 0, trunk 8, base 12.
textures at reveal (my GL wrapper): 159 live / 200.2 MiB | 212 / 360.2 | 188 / 322.7 MiB.
requests before reveal: cand 30 (incl. 3 crowd files started at ~380 ms), no URL requested twice; raw bytes 7.96 MB | 11.5 | 11.39 (python server, no compression).
long tasks before reveal (frames held!): cand n=3-4, max 106-134 ms, 0 over 250 | trunk n=2-3 max 264-304 | base max 157-209.
long tasks between reveal and stage painted: cand max 790-1060ish | trunk 820-971 | base 705-772 : each is a drawn frame on software GL.
files: out/a_{cand,trunk,base}_{1,2,3}.json
### B. Same, WITH the spinner (what a player on this machine gets), 3 alternating rounds, Enter at the reveal
reveal ms        cand 11355 / 12454 / 11827 (median 11827) | trunk 20466 / 21836 / 21665 (21665) | base 18735 / 18483 / 18708 (18708) -> 45 % below trunk, 37 % below baseline
stage painted ms cand 15498 / 16856 / 16014 (16014) | trunk 22496 / 24131 / 23675 (23675) | base 20521 / 20044 / 20506 (20506) -> 7.7 s before trunk, 4.5 s before baseline
wait after click cand 3.3-3.6 s | trunk 0.9-1.3 | base 0.8-1.0
long tasks before reveal: cand n 26-29, sum 4.0-4.6 s, max 441-488 ms, 2-6 over 250 | trunk n 35-42, sum 12.3-13.4 s, max 1121-1445, 22 over 250 | base sum 10.8-11.3 s, max 1047-1216, 16-21 over 250
longest between reveal and stage painted: cand 784 / 1071 / 815 | trunk 1103 / 1176 / 1048 | base 879 / 911 / 890
first paint: cand 80-112 ms | trunk 40-56 | base 44-148.  files out/s_*.json
=> FINDING (minor): "reveal without the spinner >= 30 % below trunk" is NOT met with frames really held (16-24 %). The author's 35 % comes from the
   plan's probe ablation, which only skips draws of the spinner's lit program and unscissored clears: since the render work the spinner also
   resolves an MSAA inset and runs a composite pass each frame, which that ablation leaves in. The author's "no spinner" trunk time (18.3 s) is
   close to my with-spinner trunk time (20-22 s), not to my no-spinner one (11.8-14.0 s). The real gain here is mostly spinner pacing + fence waits.
=> wire bytes before reveal (gzip model as plan): cand 6.21 MB literal (29 req + favicon; 1.32 MB of it the 3 crowd files that start at ~380 ms), trunk 9.21+0.17, base 9.18+0.17.
=> 512 env maps = 2x2 box downscale of the 1k originals (git fa1ec34): energy ratio 0.996-0.997, median rel. error 0.3 %; peak luminance drops (hall 1392 -> 446) as a box filter must.

## Findings confirmed so far (evidence in out/)
F1 (major) A pick that fails on the LAUNCH screen is never reported, and Enter then enters with HUD/audio != scene.
   - #toastContainer is a child of #hudRoot, which is display:none until the stage is entered (index.html:49,71) -> the toast
     "X could not be loaded. Pick it again to retry." (main.ts:423) is invisible on the launch screen. The pulse just stops; the card stays highlighted.
   - robust.cjs pickfail (abort guitar_ibanez.glb and club_512.hdr 5x, pick both at the reveal): after the 3 attempts launch shows Ibanez + Club active,
     scene still strat + hall (out/rb_pickfail_failed.jpg). Enter (network back) -> stage: HUD "Ibanez RG - Clean - Underground Club", controller
     guitar ibanez / venue club, but stageScene.setGuitar/setVenue were never called: red Strat in the hall (out/rb_pickfail_stage.jpg, rb_pickfail5.json calls=[]).
   - two failures at once: only the last toast survives (showToast replaces the container).
F2 (minor) Crowd failure after the Enter click is reported after ONE attempt (no retry): StagePreparation.request does not set urgent on the entry that is
   `current` (StagePreparation.ts:71), so `aheadStopped && !entry.urgent` rejects at once (line ~131). robust.cjs crowdlate (2nd request of crowd_woman.glb
   aborted 5 s after it started): button "Could not load the stage. Try again" at 19.0 s, 1 extra click needed (rb_crowdlate.json). Same flaw before Enter:
   a current item picked by the player and failing is re-queued at the BACK.
F3 (minor) Superseded picks stay urgent: Enter and the current pick wait for them. robust.cjs rapid: last selection applied at 23.1 s, stage entered 29.7 s
   (6.6 s spent on ibanez/devon/club/sunburst nobody wants; their buttons keep pulsing). eagerstage (on stage: venues club,festival,hall,festival + 4x PageDown):
   order club(60 s) 12string(20 s) acoustic(21 s) ibanez(21 s) sunburst(33 s) THEN festival (not ready 200 s after the click).
F4 (minor, software GL scale) On the stage every preparation slice waits one drawn frame (fence behind the frame): a guitar 20-33 s, a venue 60 s here
   (dev build, full tier, ~1 fps); "Loading X..." toast is gone after 1.5 s and nothing else shows the wait unless the settings drawer is open.
OK: rapid picks end consistent (festival / 12string / maya; rb_rapid.json); double click on Enter enters once; hidden mid-boot (emulated) boots, enters hidden, plays after return;
    crowd file aborted twice before the click: retried, stage reached alone (rb_crowd2.json); no GL compile in a frame or outside a busy state in any of these runs (glBad 0).
### C. Late compiles (my tour.cjs, production build, GL calls wrapped; "patient" = wait for background-idle before Enter)
full tier / alex, minimal / devon, reduced / chloe: 66 programs in total each; after stage entry over 3 venues x 4 cameras, 7 guitars, POV twice, chords + walking:
0 createProgram / linkProgram / compileShader, 0 requests. (out/t_full_alex.json, t_min_devon.json, t_red_chloe.json). Textures live with everything prepared 239-251 / 349-361 MiB.
Merged tree with wf/fret 9e1096f (git merge-tree 0978bc35, extracted to S/wf/load-review/merged, dev server 5397): tsc clean. Tour pending.
Code scan of the diff: no any / ts-ignore / console.log / TODO; dev-only code (src/dev/guitarThumbs.ts, __shredder, __guitarThumbs) absent from dist/assets/*.js (grep).
Eager tour (prod, maya picked at the reveal, Enter at once; out/t_eager_maya.json): 36 GL create/compile/link calls after stage entry, ALL in timer tasks while a
busy state was on show (0 in animation frames, 0 without busy). First picks on the stage took: venue club 50.6 s, Les Paul 31.5 s, Ibanez 21.8 s (prod build, full tier,
software GL) -> F4: "seconds" in the author's report is 22-51 s here; on the launch screen the same items take 1-3 s (frames are paced there, not on the stage).
F5 (major on slow connections; measured on the local HTTP/1.0 server, production H2 not verified) The 15 preload hints in index.html stand BEFORE the script and
   the stylesheet and have the scripts' priority: the game's scripts arrive last, so the boot screen is a static "Loading 0% · Initializing studio..." without
   spinner or progress until nearly every asset is in. CDP throttling, cache off, with spinner:
   10 Mbit/s + 40 ms: three chunk responseEnd cand 5303 ms | trunk 928 ms; script-start mark 5321 ms; reveal cand 15.07 s | trunk 29.60 s.
   1.5 Mbit/s + 80 ms: three chunk responseEnd cand 34959 ms | trunk 5752 ms; first paint 1000 ms | 560 ms; reveal 46.6 s | 84.0 s.
   Pictures at 1.5 / 6 / 20 s: out/sheet_n15.jpg (cand: 0 % at all three; trunk: 1 % at 6 s, guitar spinning + 6 % at 20 s). Fix: fetchpriority="low" on the
   asset preloads and/or put them after the script + modulepreload + stylesheet tags.
OK looks: 3 venues x 4 cameras cand/trunk/base from the game's cameras (out/sheet_looks_{hall,festival}.jpg looked at): same picture apart from the moving light show;
   renderer.info per view identical to trunk except Front: -43 draw calls, -327k triangles in every venue (crowd culled). Close-ups cand vs trunk (out/sheet_cu_hall1.jpg,
   sheet_cu_hall2.jpg looked at): bassist, crowd (hall, club), drum shells + chrome (3 venues), mic stand chrome pole (3 venues), light rig, house seats, amps: no difference seen.
   POV guitar frets/strings + crowd (out/crop_guitars.jpg): same. Launch screen both modes equal after idle (out/sheet_launch_pair.jpg); dock = still pictures.
OK memory (mem.cjs, dev): 3 launch rounds (4 chars, headwear, shades, 3 venues, 7 guitars) geo 194 / tex 235 / programs 66 / GL tex 360.9 MiB flat, heap 42.6 -> 43.0 MB;
   3 stage rounds geo 196 / tex 237 / programs 66 flat, heap 55.3 -> 55.5 MB; glError 0; 0 GL compile calls after stage entry.
OK tier switch at run time (dev, engine.setQualityTier minimal -> reduced -> full, then 4 cameras): 0 GL compile calls (out/t_tiers_dev.json).
OK merged tree with wf/fret 9e1096f (dev 5397): same tour incl. POV and tier switches: 66 programs, 0 GL compile calls after stage entry, no page errors (out/t_merged.json).
OK ?boot=1 readout (prod): panel + console; driver string, "shaders linked off the main thread: no", 10 milestones (reveal 12018 ms / 47 programs, enter-ready 15324 / 53,
   background-idle 21607 / 66), "7.96 MB in 30 requests", longest stall 427 ms before reveal (out/br_bootreport.png looked at).
OK thumbnails regenerated through /?thumbs (dev) vs public/thumbs: same size 324x156, mean diff 0.33-0.66 / 255, <= 0.10 % of pixels differ by > 16.
OK venue picked at the reveal at 10 Mbit/s: festival_512.hdr requested once (rb_venuedup.json).
Throttled: 10 Mbit/s reveal cand 15.07 s | trunk 29.60 s; 1.5 Mbit/s 46.6 s | 84.0 s (one run each).
F6 (minor) A venue's HDR is downloaded twice when the player picks it before the background prefetch reaches it: prefetch() tests rawGltfCache (models only) and
   loadVenueHdr deletes its bytes from pendingBytes after parsing (AssetLoader.ts: prefetch `missing` filter, loadVenueHdr). robust.cjs venuedup2 (sunburst response held 12 s,
   festival picked at the reveal): /env/festival_512.hdr requested 2x (out/rb_venuedup2.json). The second copy (0.43 MB) is also kept in pendingBytes for the session.
OK draws per drawn launch frame (prod, per-frame log of my probe, 20 frames): cand look 138/181 alternating = 159.5, close-up 113/147 = 130 | trunk 209/252 = 230, 141/175 = 158.
   (every second frame 181 > 160; the average meets the target.)
OK frame cost, minimal tier, ONE browser two tabs, loops stopped, both shadow maps redrawn each frame, read-back sync, 32 frames each interleaved (perf.cjs):
   third person cand 623.3 / 622.3 / 620.4 ms (mean / median / q1) vs trunk 622.0 / 622.8 / 619.6 -> x1.002 / 0.999 / 1.001; first person 605.1 / 605.4 / 601.3 vs 602.5 / 602.6 / 599.9 -> x1.004 / 1.005 / 1.002.
   Draw calls and triangles identical (181 / 723200, 149 / 654426). The author's "0-5 % cannot be excluded" is <= 0.5 % here.
OK adapted logic test (author's 3 added waits only, diffed against S/logic_test.cjs; run by me on 5197): 83/83, 0 console/page errors.

## State at the end (Dec 26 ~04:25 UTC): review complete. All my servers stopped (5197, 5297, 5397, 5198, 5298, 5199), trunk checkout removed, worktree clean at 5cf2e71.
Findings: F1 (major) silent failed pick + mismatched stage; F5 (major, slow connections) preloads starve the scripts; F7 (minor) spinner-less reveal only 16-24 % below trunk
(author's 35 % is a with-spinner figure in effect), immediate-click stage time level with trunk without spinner; F2, F3, F4, F6 (minor); literal bytes 6.21 MB, 200 MiB textures, 181-draw frames (known to the author).
