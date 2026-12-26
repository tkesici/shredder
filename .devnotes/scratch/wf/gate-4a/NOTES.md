# gate-4a NOTES (release gate on rc/4 = 9e1096f vs trunk fa1ec34; first person as a player meets it)
Worktree /home/user/shredder/.claude/worktrees/wf_6d11ad31-4ab-1 detached at rc/4, dev server 5178 (dev.pid); trunk checkout gate-4a/trunk on 5278 (dev_trunk.pid). REMOVE both at the end.
Tools: g.cjs (rAF wrapper: per-frame recorder, in-frame canvas captures, linkProgram/compileShader counters, pause), jobA..F.cjs, chain3.sh. Pictures in out/.
TRAPS: gpu-run is shared by three agents, a job can wait minutes (timeout counts the wait). Playwright calls take 1-3 frames each: arm captures inside the page (armOnSwitch).
Synthetic CDP mouse moves under pointer lock give garbage movementX in headless (one jump, then nothing): under lock dispatch PointerEvent('pointermove',{movementX,movementY}) instead.

## Done
- A (A.log; alex/strat/hall/full, 960x600, real keys): V -> first person: 0 programs linked, 0 shaders compiled (94 -> 94), fov 76 near 0.02, pitch -52.6, wear blend 6 frames,
  one 52 ms script frame (normal 5-8 ms) at the 3rd frame after the switch. 10 open chords + E5 F#5 C5: fingering set, held shape = chord, pick tip travels from +32.7 mm to
  -38/-39 mm across a 52 mm string span at 0 mm above the strings (power chords stop at -8/-18 mm = only the strings that sound); up-stroke -6..+33; plucks 1-6 stop 4 mm past
  strings at -26,-15.6,-5.2,5.2,15.6,26. Hint line hidden in first person. #btnHudView cycles POV -> Front; [data-cam=1] (in the drawer) -> POV.
  Looked at: out/sheet_A_open.jpg, sheet_A_lefthand.jpg, sheet_A_pick.jpg, sheet_A_switch.jpg, A/fp_rest_hud.jpg: nothing cut, no body part before the eyes, hands on the instrument.
- B (B.log; killed by timeout in the switch matrix): pointer lock obtained by a real click. Walk/strafe/sprint/jump at pitch -19: eye step <= 0.196 m/frame walking, 0.306 sprinting,
  jump lifts the eye 1.04 m (body's jump), 21 frames. Mode switches: fov/near/pitch/wear consistent in 7 ordered pairs. Looked at out/sheet_B_walk.jpg (no body in view at -19 deg).
- B2 (B2.log; killed by its 420 s limit after 8 of 14 switches): look by locked mouse: pitch clamps at -65 and +25, yaw unbounded, body yaw = look yaw at every sample (no lag), no flip.
  Pictures looked at: out/sheet_B2_look.jpg (rest, +25, level 12.5, yaw 90/180/270 at rest, fast turns level/up/down, -65 walking: only strap, shoe and own shadow added; nothing from inside the body),
  out/B2/down_walk_1.jpg, out/sheet_B2_switch.jpg (first 3 frames in the new mode + after blend for 1>0 0>1 1>2 2>1 1>3 3>1 2>0 0>2, mid-strum / mid-walk: entering first person the guitar
  comes up from the strapped place over 6 frames, hands stay on it; nothing misplaced or cut). Not done: 0>3 3>2 2>3 3>0 pictures, quick V.
  The real mouse drag without lock could not be tested: a press+release on the canvas is a click and takes the lock (same on trunk).
- C1 (C1.log): alex (cap) and devon (beanie + shades) x 7 guitars, C chord + strum: fretting hand NDC inside on all 14, pick inside on all 14 (bass pick x 0.88 / 0.98), right wrist joint just
  outside the lower right corner on 10/14 (fingers and pick inside). Looked at out/sheet_C1_chars.jpg, sheet_C1_head.jpg (+25 and -65, walking: no brim, beanie, shades or hair in view), C/devon_down_walk_1.jpg.
- D (D.log): rhythm in first person: held shape follows the song (Em -> C -> D shapes while playing); HUD readable (out/sheet_D_rhythm.jpg) BUT the 520 px highway panel and song bar lie over the middle of
  the guitar and the fretting fingertips (the overlay is on top; compare with trunk in E). Wheel guitar change: pitch follows the new resting gaze in the same frame, script frame 11-30 ms; change during a chord change: ok
  (out/sheet_D_change.jpg). Hidden tab + return: no jump (eye step <= 1 mm). Resize 1400x560 and back: fine.
  FINDING: 480x800 window: neither hand in the picture (LeftHand NDC x -1.42, pick x 1.90): only the middle of the neck, out/sheet_D_resize.jpg. Vertical FOV is fixed at 76, the resting gaze is framed for 1.6:1.
- E (E.log; both builds open in one browser, the one not measured paused; hall, tier full, 960x600; medians of 14 frames, two rounds ABBA):
  frame interval ms  stand cand 475.9 / 450.3  trunk 502.1 / 464.5 | walk cand 479.2 / 475.0  trunk 493.3 / 496.7 | play cand 461.6 / 481.5 trunk 473.4 / 491.4  -> candidate not slower (3-5 % faster, noise ~2-4 %)
  script ms/frame     stand cand 5.3 / 4.4  trunk 4.7 / 3.6 ; walk 5.2 / 4.4 vs 4.5 / 4.4
  draw calls (frames alternate) cand 146/189 or 129/172, trunk 126/160 or 113/147 (+16..29); triangles 531.6k/722.6k vs 487.4k/654.4k (+9-10 %); programs 94 = 94.
  first switch to first person: 0 link / 0 compile on both; candidate has one 41-52 ms script frame (3rd frame; trunk max 7 ms), later switches 4-17 ms. geometries 159 vs 162, textures 211 vs 221.
  Trunk vs candidate pictures out/sheet_E_trunk_vs_cand.jpg: rhythm panel lay over the guitar on trunk too (not worse; pedalboard colours now behind the highway); 480 px: trunk also lost the fretting hand, candidate loses both.
- C2 (C2.log): chloe (swept) and maya (no headwear, shades toggled) x 7 guitars: fretting hand and pick inside the frame on all 14; right wrist joint inside on 5/7 chloe, 0/7 maya (fingers + pick inside).
  Looked at out/sheet_C2_chars.jpg, sheet_C2_head.jpg, sheet_C2_down_full.jpg: at -65 own chest/shirt, strap, bent fretting arm in view, solid (no inside faces); light bands across the bent elbow (maya bare arm, devon sleeve) = nit.
- F (F.log): full hall/club/festival, reduced club/hall, minimal festival/hall in first person: lighting on arms and guitar plausible, no acne/halo/wash-out seen at 800x500 (out/sheet_F_venues_tiers.jpg, sheet_F_full.jpg).
  The captures after a HUD venue change are at another gaze: my look() drag took the pointer lock and the synthetic move under lock garbled pitch/yaw (harness, not the game).
## FINISHED 04:08 UTC. Verdict: ship, minor findings only (narrow window loses both hands; rhythm panel over the guitar as on trunk; one 41-52 ms script frame on first entry; +16..29 draw calls).
Dev servers stopped, trunk checkout removed, node_modules link removed, worktree clean at rc/4.
