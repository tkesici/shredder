# fret-3-review notes (reviewer of wf/fret a2d4f68 against trunk 4a04f67)

Setup: worktree wf_ee6bf1b7-46c-3 reset to wf/fret, dev server 5185 (dev.pid); trunk reference worktree in ./trunk on 5285 (dev_trunk.pid) - remove both at the end.
Note: wf/fret is based on e3e9da1, NOT on trunk 4a04f67 (merge-base e3e9da1): it lacks trunk's b12c31f (AO near camera) and dda71cb (governor). Review range = `git diff 4a04f67...wf/fret` (7 files).
Tools: rv.js (page helpers: step/grab/zoom/fingers/nearScan triangle-vs-near-plane), lib2.cjs, a1.cjs (ten chords), a2.cjs (HUD shots, gaze scan, near scan).

## Confirmed so far
- a1 (alex/strat default gaze pitch -46, turn 25, fov 70, near 0.02): looked at a1/sheet.jpg, a1/zsheet.jpg. Ten chords show distinct plausible shapes. Fretting hand sits at left edge (nut x=0.04 of frame width at 16:10), pick at x=0.85,y=0.973, bridge y=1.006 (off frame).
- FINDING (major): at the default gaze the picking hand is cut by the bottom-right corner and the HUD hint bar covers it at 960x600 (a2_alex_strat/hud_960.jpg). At 480x800 neither hand is in frame (hud_sizes.jpg). Only a 2.37:1 window shows both hands.
- Near-plane triangle scan alex/strat: 0 cuts in idle pitch scan, walk, run, strafe, back, jump, yaw turn, mode-switch blend (a2 log).
- Looking down -65: guitar body, strap, picking hand; no feet, no chest (a2_alex_strat/gaze.jpg).
- z_D zoom shows stair-stepped shadow edge on the palm (shadow map texel size at 30 cm) - minor.
- b1 (b1_now.log / b1_trunk.log, b1_cmp.jpg looked at): third person alex/strat. Launch, TPS, front, side, walk pictures match trunk at sheet size. Same fingerings held for 20 chords; my skin-vertex gap (finger skin to fretted string axis) for single fingers -0.4..1.3 mm on both builds. Placements re-rolled vs trunk for Am, C, F, B7 (wrist angle differs up to 22 deg); branch B7 has 1 finger vertex 5.9 mm inside the neck (trunk 0).
- update() CPU: TPS med 1.3 ms both; POV 1.3 ms (trunk 0.8). Camera modes x40 with renders: geometries/textures/programs 165/211/94 before and after (trunk 168/221/94).
- SUSPECT: first update after a guitar change (frozen loop, then 12 frames with a chord): branch acoustic 58.9 ms vs trunk 16.7; other guitars within noise. Needs a per-frame isolation.
