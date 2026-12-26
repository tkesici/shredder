# gate-6a — release gate on rc/6 (16755a5) vs trunk bcb6266: materials as a player sees them
Worktree /home/user/shredder/.claude/worktrees/wf_489e13a2-550-1 (detached rc/6). No product edits. Mine (stop at end): dev cand 5178 (dev.pid), dev trunk 5278 (dev_trunk.pid),
trunk checkout wf/gate-6a/trunk (remove at end), chain (chain.pid).
## Log
- 16:47 chain started (g.cjs cand, trunk)
- 16:53 g.cjs cand done (336 s, 164 pics, glErr 0, no page errors; prep 24 s). Sunburst/ibanez/bass have no procedural detail mesh (scanned boards) -> no guitar-local close-ups for those.
  Tools: g.cjs (looks), sc6.cjs (small fixes), pairs.py (trunk|cand|diff sheets). trunk g.cjs running.
- 17:00 trunk g.cjs done. pairs sheets out/p_*.jpg LOOKED AT: launch close-ups (p_launch_cu1/2, p_launch_g), POV hall 7 guitars (p_pov_hall, p_pov_zoom, p_acheel),
  hand close-ups (p_hand, p_strings), deck (p_deck, p_pedalside), rig (p_rig, p_tower, p_tower2), misc (p_misc: strum, minimal, club/festival).
  Same guitars, same positions; finger poses pixel-identical; frets/inlays/board placement identical. Changes: strat headstock cream->maple, acoustic neck/heel darker grain,
  strings drawn wound (beaded), acoustic/12string/strat plain strings fainter in 0.3 m close-ups (present). TPS mad 0.2-0.3 (guitar hidden behind the body).
  Strum motion temporal diff cand <= trunk (strat POV 7.01 vs 7.64, acoustic 6.20 vs 6.36, bass 6.99 vs 7.62; TPS equal). Bright>=250 equal.
  Cymbals copper-pink broad wash: clip in D_cym 0.99% vs 0.25% (full), 0.81 vs 0.20 (minimal) — disclosed "broad wash".
- 17:03 sc6 cand: bass thumb 404 -> hidden (no box, dock_404.jpg looked at); maya->alex: pulse ends in the same 50 ms sample as the selection switch (1152 ms main-thread latency);
  crowd fails -> "Could not load the stage. Try again" + pill "Stage not loaded"; retry +0.4 s pill "Setting the stage..." then "Stage Ready · 100%" on stage; ibanez/club entered = HUD; stage drawer classical+festival = HUD = stage truth.
- 17:06 sc6 trunk: bass thumb 404 visible with naturalWidth 0 (broken box); maya pulse until its load ends (4162 ms); pill stays "Setting the stage..." after the successful retry and on stage (the bug fixed). 
- 17:07 cleanup: chain ended, dev servers stopped, trunk checkout removed, node_modules symlink removed. Verdict: ship.
  Not checked: launch 'look' mode sheet only by numbers (mad <=1.1), Les Paul/Ibanez/bass front close-ups (no detail mesh; seen in POV only), reduced tier, real GPU, 1080p.
