# audit2-fix (track audit, branch wf/audit, port 5201)

All 18 confirmed defects fixed on wf/audit (13 commits on trunk acbc51e, each compiles):
b12eb30 G4 focus trap + recap autofocus on title + syncAudioHold in startOrRestartSong
d961b5f G1 earliest pending note
6dd6d06 G15 launch column overflow-y-auto + highway height on max-height 480px
d113d2a G2 band silent in songs when off
6353217 G7 blur during song opens drawer (pauses)
5256519 G3 hudRoot inert in minimal; failure notices keep showing (.notice-failure)
142255f GN1 pill follows busyPicks
260216d G8 G16 G17
fceacf0 G9
67942e1 G11 WheelStepper (one step per gesture, 250 ms gap, 4 px threshold)
ab186c0 G10 + EN2 per-frame DPR compare (matchMedia change does NOT fire under CDP emulation, so per-frame)
cac250b G18 aria-pressed on launch choices
18bf1b0 E5/AU6 always issue suspend/resume + onstatechange reconcile; AU2 unavailable flag + one notice
Decisions: recap focuses its title (tabindex -1), not Replay (a late Space would replay). Band off in rhythm = silent and still (as freeplay).
Checks: fixA.cjs / fixB.cjs / fixC.cjs, logs fixA.log fixA2.log fixB.log fixB2.log fixC.log; pictures out/sheet1.jpg.
Remaining: build, logic test, prodcheck on production build (see below).
Final (head 18bf1b0): tsc clean; npm run build ok; logic test 83/83, 0 console/page errors (logic.log);
prodcheck on vite preview of dist (port 5301): boot 10.1 s, errors [], index-CIY7jYDa.js; sheet out/prodsheet.jpg looked at.
Dev server and preview stopped. Not deployed by this stage (COMMON: never push).
