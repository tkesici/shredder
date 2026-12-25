# audit-gameplay — FINDINGS / NOTES

Stage started Dec 24 ~23:50 UTC (no predecessor work found: scratch dir was empty).
Read-only audit of /home/user/shredder at f29fe67. Baseline dev server: port 5173.
Scratch dir: /tmp/claude-0/s/767637191183/scratchpad/wf/audit-gameplay
Scripts: runA1.cjs (controller logic), runA2.cjs (HUD/dialogs/highway). Raw results: out/runA1.json, out/runA2.json.
Run them with: S/tools/gpu-run.sh node <script>   (each ~45-70 s)

## Progress

- [x] read COMMON.md + brief_audit.md
- [x] read GameController.ts, Songs.ts, chords.ts, tunings.ts, RhythmHighway.ts, GameHud.ts,
      fatalError.ts, main.ts, index.html, style.css (all completely)
- [x] read collaborators needed to judge them: AudioEngine.ts, BandAndCrowdAudio.ts,
      StageScene.ts input/pointer part (600-780, 870-1020), AssetLoader getCharacter/getVenueEnv
- [x] run A1 (controller logic) — done, results below
- [x] run A2 (HUD / dialogs / highway) — done, results below
- [x] run B (launch + HUD layout at small viewports, wheel inertia, WebGL1-only fatal message, launch aria) — runB.cjs, out/runB.json
      (its screenshots are useless: page.screenshot resets a raw CDP metrics override; numbers are valid)
- [x] run C (real small-viewport screenshots via page.setViewportSize, late-dispatch judging demo,
      in-stage wheel, pointer lock) — runC.cjs, out/runC.json, looked at out/c_sheet_landscape.jpg + out/c_sheet_portrait.jpg
- [ ] optional run D (select arrow-key blur, hidden+drawer combination) — only if time allows
- [ ] final structured answer

Useful trick from S/logic_test.cjs: software GL renders ~1 fps and starves timers; pause the stage
loop with `cancelAnimationFrame(s.animFrameId); s.running = false` so the controller loop runs fast;
`stageScene.start()` resumes it. Jump to song end with `c.songStartAudioTime -= ...`.

Out of scope / already being rewritten (do NOT report): wf/fret already replaces
`triggerGuitarHit(dir, undefined, fretRatio, lane)` (lane index used as chord-shape index in rhythm
mode) with `triggerGuitarHit(dir, note.frets)`.

## Confirmed findings (runtime, baseline port 5173)

G1 (minor→major?) GameController.ts:411-424 — judge picks the CLOSEST pending note on the lane, not the
   earliest. Voltage Overload has same-lane notes 0.2206 s apart (E5 bar eighths 0+1 on lane 0, A5 bar
   eighths 0+1 on lane 2; 12 pairs per run). GOOD window is ±0.175 s, so a press 110–175 ms late on the
   first note is nearer to the second. Stubbed-clock run: 100 ms late twice -> 2 hits/0 misses/combo 2;
   130 ms late twice -> press 1 hits note[1] ("GOOD"), note[0] becomes MISSED, press 2 is "WRONG NOTE":
   1 hit, 2 misses, combo 0. 170 ms late: press 1 is even judged "PERFECT +150" (on the wrong note).
G2 (minor) GameController.ts:290-295 + 489-499 — backing band toggle (B / drawer button) is ignored
   in rhythm mode: toast "Live Drums & Bass: OFF", aria-pressed=false, but in 1.8 s of song the band
   still played 3 kicks, 2 snares, 4 bass notes, 7 hats.
G3 (minor) GameHud.ts:102-106 — H sets opacity 0 + inline pointer-events:none on #hudRoot, but the
   root already is pointer-events-none and the interactive children are `pointer-events-auto`:
   computed pointer-events of buttons/select/canvas stays `auto`; elementFromPoint hits them; a real
   mouse click on the invisible Settings button opened the drawer, on the invisible mode button it
   switched rhythm -> freeplay. No toast/hint for H (toast container is inside the hidden root).
G4 (minor) dialogs. (a) drawer: Shift+Tab from "Close" lands on #btnHudMenu behind the modal;
   (b) rhythm mode + drawer open: Shift+Tab x6 reaches #btnStartSong, Enter starts the song behind the
   drawer: playing=true, playInputEnabled=false, ctx running (not paused), 4 misses / 0 hits, lane key
   ignored; (c) closing the drawer leaves focus on BODY (opener not refocused); (d) recap: no
   [data-autofocus] inside #recapModal, activeElement stays BODY, Tab walks HUD controls behind it first.
G5 (minor) GameController.ts:672-676 — WASD scheme: a command letter typed by a physical W/A/S/D key
   is taken as movement and nothing else produces it. Colemak R (code KeyS,key r) -> moves back, no D
   chord; AZERTY Z (code KeyW,key z) -> moves forward, bank not toggled, physical KeyZ (key w) nothing;
   Turkish-F U/I (KeyA/KeyS) -> movement, no Em/A chords, rhythm lane 4 ("U") dead; Dvorak O -> no drawer.
G6 (minor) GameController.ts:407-409 — judged at handler time (audio clock read in the handler), not at
   e.timeStamp. Measured performance.now()-e.timeStamp for trusted key presses with the 3D loop running
   here (1.7 rAF/s): 167–1808 ms. Proportional to main-thread busy time per frame on real machines.
G7 (minor) GameController.ts:775-777 — window blur (tab still visible) only releases keys; song keeps
   running: after blur playing=true, ctx running, 2 notes missed in 0.9 s.
G8 (minor/nit) GameController.ts:385 — single-string readout ignores pitchOffset: Jazz Bass, key 6 ->
   HUD "E2 · Em" while MIDI 28 (E1) is synthesised; key 1 -> "E4" while E3 sounds.
G10 (nit) RhythmHighway.ts:53,239-257 — backing store only follows CSS-size changes. DPR 1 -> 2 with
   same CSS size: stays 520x210 (should be 1040x420); also stays stale after a window resize; a mode
   round trip (panel hidden/shown) fixes it. Narrow window (600 px) resizes fine (520x185).
G12 (nit) index.html:54 — #toastContainer lives inside #hudRoot (z-10 stacking context); the drawer
   (z-30, backdrop blur 4px, black 65 %) covers it. Looked at out/toast_cmp.png: "Solo Lead" toast fired
   from the drawer is an illegible smudge; same toast position without drawer is readable.
G13 (nit, reading + data) Songs.ts:115 — isDownbeat is `e % 2 === 0`: 80 % of kick/snare steps are
   flagged downbeat ("K1 -0 S1 K0 K1 -0 S1 -0"), freeplay groove flags only step 0 (GameController.ts:539).
G16 (nit) GameController.ts:275-281 — after Z the HUD chord stays "Em" while Space now strums "E5".
G17 (nit) GameHud.ts:237-240 — right mouse button on a lane button strums/judges (pointerdown has no button check).
E5 (minor, cross-area AudioEngine.ts:125-137) — resume() then suspend() in the same task leaves the song
   running behind the open drawer (ctx running, heldSuspended=true). Only same-task order reproduced
   (gap 0); with a 5 ms gap not reproducible in headless Chromium (resume takes 1.3–4.6 ms there).
   Chromium changes state synchronously on suspend(), so the opposite order did not race.

G6 demo (run C): key event created 0.5 ms after the beat, delivered after a 120 ms busy main thread ->
   "GOOD +90" instead of PERFECT; after 200 ms -> "WRONG NOTE" (and the note is later MISSED).
   performance.now()-e.timeStamp at the handler was 120.5 / 200.5 ms, i.e. the event carries the correction.
G9 (minor) fatalError.ts:1-8 — CONFIRMED with getContext('webgl2') stubbed to null (WebGL1 still works):
   overlay says "Something went wrong while loading the stage. Check your connection and reload the page."
   With all WebGL blocked the WebGL message is shown (sound). three r174 needs WebGL2.
G11 (minor, simulated input) main.ts:420-433 and StageScene.ts:667-679 — one synthetic inertial flick
   (85 wheel events over 1.4 s, deltaY 48 px decaying x0.955) switched the guitar 6 times on the launch
   screen and 6 times in game (6 toasts, amp preset replaced each time: lead -> crunch -> metal ->
   acoustic x3 -> clean). Single 100 px notch = 1 switch. Not verified on a real trackpad.
G14 (minor, reading + screenshot out/c_sheet_portrait.jpg) — freeplay on a phone-size viewport shows only
   the keyboard hint; no on-screen strum/chord control exists outside #rhythmPanel.
G15 (minor) launch + rhythm HUD on short viewports. 568x320: #btnEnterStage rect top=322 > 320: not
   visible at all (looked at out/c_sheet_landscape.jpg), page cannot scroll -> game cannot be started.
   667x375: button bottom cut by 6 px (usable). Needs >= ~372 px when the top bar wraps (>= 768 px wide
   shows the preview tabs and wraps the venue row), ~336 px otherwise. Rhythm HUD at 568x320: panel
   bottom 339 > 320, lane buttons 309..339 (11 of 30 px visible), panel overlaps the rig text.
G18 (nit) launch selection state: active guitar/venue/character/headwear/shades/swatch/preview tab have
   no aria-pressed/aria-checked/aria-current/aria-selected at all (HUD drawer buttons do have aria-pressed).

## Candidates still open

- song <select>: change handler blurs it (GameHud.ts:246-249) -> arrow-key selection loses focus after one step (nit, unconfirmed)
- macOS: keyup is not delivered while Cmd is held -> possible stuck movement key (cannot test here)

## Checked and sound

- Charts: notes and backing sorted by time for all three songs; count-in starts >= 0.2 s; first note
  later than the highway look-ahead (1.85 s); durations 57.96 / 51.58 / 46.55 s.
- Chord shapes in chords.ts and Songs.ts are the standard fingerings; bass MIDI roots match labels.
- Highway backing store follows CSS resize (600 px wide -> 520x185).
- suspend->resume order does not race in Chromium (state flips synchronously on suspend()).
- Deferred asset retry in main.ts streamIn works: AssetLoader drops failed pending promises (finally).
- Pointer lock: canvas click locks + shows reticle; O opens the drawer and releases the lock.
- Launch controls (guitar, headwear, shades, swatches, preview tabs) work without page errors.
- Launch layout fine at 1100x720, 1024x600, 844x390, 740x360, 390x844, 320x568; HUD freeplay hint stays
  inside the viewport at all tested sizes (wraps to 2-3 lines); rhythm HUD fine down to 667x375.
- Fatal overlay text is right when WebGL is entirely unavailable.
- No page errors in any run (errors arrays empty).
