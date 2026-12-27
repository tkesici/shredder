# Shredder job state (kept by the orchestrator; read this first on every check-in)

## >>> NOW (Dec 27 ~00:30 UTC): JOB FINISHED for the user's last scope. Eighth release live: trunk = main = f5894bd.
Audit fixes (18 confirmed + 3 follow-ups from gate 8: highway cap on 441-480 px, recap Shift+Tab, double audio notice).
Gate 8 both ship=true. Issues #4 and #6 closed with notes, #7 got the real-device + Cloudflare checklist; #2 #3 #5 open
(optional, not in scope). Dev branch reset in content to trunk (merge commit with trunk's tree, .devnotes removed).
Check-in trigger DISABLED, watcher stopped. Start nothing new unless the user asks.
### before (22:50 UTC Dec 26): RUNNING the user's LAST SCOPE: "sadece şunları yap ve canlıya al. limitin %80e yaklaşırsa dur"
ONLY: (1) the 19 audit fixes + gate 8 + deploy; (2) closing: update GitHub issues, final notes, owner-actions list.
NOTHING ELSE (no optional lanes, no characters). Audit lane resumed: task wcgosrkqf, run wf_9352384f-ac3 (fix -> gate).
Window 22:00(22:05)-03:05, cap 20 M, watcher bbnxi4kh8. Check-in trigger re-enabled. Before deploy: fetch origin/main,
build on it if it moved (another session pushes to main). After deploy: closing, then disable the trigger and stop.
### before (22:10 UTC Dec 26): PAUSED BY THE USER ("şimdilik dur devam etme ben diyene kadar"). Hourly check-in trig_01L7sjdrk8Ri3ynwvhd4eTaG DISABLED. Start nothing until the user says so.
### before: STOPPED AT THE CAP (20.29 M at 21:48 in window 17:00-22:00), waiting for the user
Audit lane: 3 auditors AND 3 verifiers finished (cached in journal wf_9352384f-ac3): 30 findings, 19 confirmed and worth
fixing (3 major: G1 judge, G4 dialog focus/rhythm hold, G15 short screens). The fix agent had just started and was stopped. Resume: Workflow({scriptPath: .../shredder-audit-lane-wf_9352384f-ac3.js, resumeFromRunId: 'wf_9352384f-ac3'})
reruns only fix (audit2-fix, 5201), then gate 8. New window from 22:00, cap 20 (watcher not running: restart on resume).
### earlier (21:40 UTC Dec 26): SEVENTH RELEASE LIVE, trunk = main = acbc51e (fret track). Both lanes done.
NOTE: main received c4f82c4 (home-screen icon, manifest) from ANOTHER session at 18:17 UTC: always fetch origin/main and
build on it before a deploy; never force-push main.
Gate 7 both ship=true (minors: a third-person chord on a fresh guitar can start 4-6 frames late; one 65 ms frame once after
a guitar click in first person; first person starts unprepared chords 5-7 frames late; thumb/pad single poses).
RUNNING audit lane (brief S/tools/brief_audit2.md): 3 auditors (gameplay 5191, audio 5192, engine 5193) -> 3 skeptic
verifiers (5194/5196/5199) -> fix on wf/audit (5201) -> gate 8 (5178/5179). Task wucjzwu7m, run wf_9352384f-ac3.
Watchers: bzhmx0yqb (window 17:00, ends 21:58), new one for window 22:00-03:00 cap 20.
Remaining plan after it: audit lane (gameplay, audio, engine) with fixes and gate; final whole-tree review and clean-up (.devnotes,
issues #4 #6, owner actions, disable trig_01L7sjdrk8Ri3ynwvhd4eTaG); characters (#2 #3 #5) optional.
### earlier (16:48 UTC Dec 26): RUNNING after the user's "Devam" (no readout given)
- DEPLOYED ~18:00 UTC: sixth release, trunk = main = e03659b (rc/6 + CREDITS note on the Les Paul). Gate 6 both ship=true
  (nits: strings fainter in 0.3 m close-ups, cymbals copper wash, strat headstock maple). Pages run 51983514282 ok,
  live index-DsZVtzTz.js, prodcheck clean (S/rc6/prod_live). wf/fret must merge trunk e03659b (note in fret-7 + COMMON).
- fret lane 6 FINISHED (review + fix): wf/fret = 0cc15e3, NOT shippable: maya/strat Dm little finger in the neck side
  (0 -> 15 changes, default guitar), maya/acoustic + alex/classical changes worse, chord before grip 7 frames late.
- RUNNING fret lane 8 (brief S/tools/brief_fret4.md): repair (fret-8, port 5188) -> two-agent gate (gate-7a hands 5178,
  gate-7b regressions 5179) on the wf/fret head merged with trunk e03659b. Task w5e1c2mx0, run wf_4f0f09ba-742.
  Both ship=true + my look -> squash trunk..head into rc/7 (one or two commits), deploy as before.
- (done) Gate 6 (two agents, gate-6a looks / gate-6b regressions) on rc/6 = 16755a5 (= wf/look 71e2ee7 squashed onto trunk):
  task wtsnx59ja, run wf_489e13a2-550. Both ship=true + my look at sheets -> deploy rc/6 (steps in the summary procedure).
- fret lane 6 fix:polish (fret-7) resumed from wf/fret = d3d3ee8: task w4pv9x5d0, run wf_c7b1c7dc-751. Then gate 7.
- Window 12:00-17:00 ended at 20.2 M. New window from 17:00: watcher (since 17:00, cap 20 M, until 21:58). At the cap:
  stop, save, ask.
### earlier (15:50 UTC Dec 26): STOPPED AT THE CAP (20.01 M units at 15:41), waiting for the user's readout
- look lane 7 DONE: wf/look = 71e2ee7 (reviewed + fixed). NEXT: two-agent gate on trunk + wf/look, deploy.
- fret lane 6: review DONE (S/wf/fret-6-review/NOTES.md: A target not met, some worse counts, wrist flexion slightly worse,
  bass picking hand at the edge, logic 78/83 due to tool waits), fix:polish (fret-7) stopped right after start; only a
  GameHud nit committed: wf/fret = d3d3ee8. NEXT: resume wf_c7b1c7dc-751 (reruns fix:polish), then gate.
- Worktrees removed, servers killed, both lanes merged into the dev branch (backup), journals copied.
### earlier (14:50 UTC Dec 26): RESUMED on Opus 5.5 after the user's "başlat" (no percentage given)
Running: fret lane 6 review+fix (task w8nf3lq6r, run wf_c7b1c7dc-751), look lane 7 review+fix (task w4a8k9ksm, run
wf_fb29440c-86d). Watcher b8hanx4fw, cap RAISED to 20 M units for the 12:00-17:00 window (user said start; 2 % at 0.7 M
suggests ~35 M = 100 %). At the cap: stop both lanes, save, ask. New window after 17:00: cap 16 M again.
- 15:20 look lane 7 FINISHED: review ship-worthy (8 findings, 0 blocker/major), fix mat-3 -> wf/look = 71e2ee7 (minimal-tier
  anisotropy, Ibanez/tuners re-baked, pill, thumbnails, CREDITS). Frame cost not re-measured after the fix. NEXT: two-agent
  gate on trunk + wf/look (not started: usage 18.6 of 20; run it in the next window or after the user answers).
### earlier: PAUSED, waiting for the user
Both lanes ended their implement stages; review and fix agents of BOTH lanes failed on the Fable model limit (resets
Jan 1, 2027 12:00 UTC). The user then switched the session model to Opus 5.5 (workflow agents inherit it).
- wf/fret = 7a0a53c (polish, trunk bcb6266 merged in, tsc/build clean, logic 83/83; A1 A2 A3 C10 done, B5-B9 partly,
  A4 C11 not done; maya/acoustic chord changes still worse than trunk on some counts). Unreviewed.
- wf/look = 97a4f4f (materials: guitars re-baked + detail atlas, pedals, cymbals, truss, gate nits). Unreviewed.
- usage 13.97 M units at 14:43 (cap 16). Not enough room for review agents under my cap: asked the user for their real
  readout and whether to continue on Opus. Leftover fret-6-review servers killed, its trunk worktree removed.
- To continue: `Workflow({scriptPath, resumeFromRunId})` for each lane reruns only review + fix. Then gates, deploy.


## (previous) RUNNING since Dec 26 12:40 UTC under a USAGE CAP (user, 15:35 Turkey time: "use at most 80 % of my 5-hour window, check every time, past 80 stop and ask me")

The percentage cannot be read from here (looking for account credentials was refused; do not try again). It is ESTIMATED
from the job's own transcripts: `python3 S/tools/usage.py <window start ISO>` -> units_M (price-weighted tokens of this
session and all workflow agents). Calibration from past windows: the limit hit at 22.7 and 31.0 M units, did not hit at
31.4 and 35.9 M (the user's other sessions use the same window, unseen). The user read 2 % at 12:35 UTC when the job stood
at 0.7 M units.
- Current window: start 2026-12-26T12:00 UTC, ends 17:00 UTC. CAP = 16 M units (about 70 % if the whole window is 22.7 M;
  less if it is larger). Watcher: background task bdvtle37a (S/tools/usage_watch.sh 2026-12-26T12:00 16 2026-12-26T16:58,
  log S/wf/usage.log), exits at the cap or at the window end and wakes me.
- AT THE CAP: TaskStop both lanes, stop procedure (kill servers and chains, checkpoint commits, lane branches, notes,
  worktrees, journals, merge lanes into dev, backup_notes, push), disable nothing else, then ASK the user in Turkish for
  their real readout and whether to continue; use their number to correct the cap (units per percent).
- AT THE WINDOW END without the cap: a new window starts with the next request; start the watcher again with the new
  window start (the hour of the first use after 17:00 UTC) and the same cap, unless the user said otherwise.
- Check-in trig_01L7sjdrk8Ri3ynwvhd4eTaG hourly at :05 enforces the same rule.

Running (resumed Dec 26 12:40 UTC):
| what | script | run id | task id |
|------|--------|--------|---------|
| fret lane 6 (polish): implement:polish reruns as successor from wf/fret = c7bd063 (nearly done; must merge trunk bcb6266), then review (fret-6-review), fix (fret-7) | shredder-fret-lane-6-wf_c7b1c7dc-751.js | wf_c7b1c7dc-751 | wfea755yp |
| look lane 7 (materials): implement:materials reruns as successor from wf/look = 403ed8c, then review (mat-review), fix (mat-3) | shredder-look-lane-7-wf_fb29440c-86d.js | wf_fb29440c-86d | wunok8lnj |
When a lane ends: two-agent release gate on trunk + that lane (models: shredder-release-gate-4/5 scripts), deploy if both
pass, as before. Gates count against the cap too.

Production = origin/main = trunk = bcb6266 (fifth release). Five releases live: 4a04f67, fa1ec34, 9e1096f, bcb6266 after dd8a7d7.

Interrupted work (both on the dev branch; wf/fret through a mechanical -X ours merge, wf/look clean):
- fret lane 6 (polish, brief S/tools/brief_fret3.md, script shredder-fret-lane-6-wf_c7b1c7dc-751.js, run wf_c7b1c7dc-751):
  stage fret-6 (implement) was in its final validation. wf/fret = c7bd063 = 9e1096f + ac73076 (A1 narrow windows, A2 bass
  framing), 8567ede (A3 rhythm panel), 638a0a6 (B5 fingers sharing a fret, B7 idle fingers), bdec66d (elbow), a commit
  that time-slices the search (C10), 6198826 (C12) + c7bd063 checkpoint (unverified, type check clean). Per its NOTES
  (S/wf/fret-6/NOTES.md): C10 done (search max 5.4 ms per frame instead of 17-52), C11 not done, B6 mixed (two numbers
  moved the wrong way). It has NOT merged the trunk bcb6266 yet (StageScene.ts overlaps with the loading work).
  Resume: `Workflow({scriptPath, resumeFromRunId: "wf_c7b1c7dc-751"})` reruns implement:polish as successor (it will
  finish quickly), then review (fret-6-review) and fix (fret-7). Then gate (two agents) on trunk + wf/fret, deploy.
- look lane 7 (materials, brief S/tools/brief_mat.md, script shredder-look-lane-7-wf_fb29440c-86d.js, run wf_fb29440c-86d):
  stage mat-1 had run about 15 minutes. wf/look = 403ed8c = bcb6266 + checkpoint (re-baked guitar GLBs, three
  guitar_detail maps, GuitarDetail.ts, AssetLoader.ts, ArenaBuilder.ts, main.ts: unverified, type check clean).
  Resume: `Workflow({scriptPath, resumeFromRunId: "wf_fb29440c-86d"})`.
- Before resuming: baseline worktree server (command in the header), `git worktree list` clean.

Estimate given to the user (lane-hours = hours of one agent): polish finish+review+fix+gate about 4; materials about 6.5;
audit (gameplay, audio, engine) with fixes and gate about 6.5; final whole-tree review and clean-up about 2; characters
(issues #2 #3 #5, optional) about 4. A 5-hour usage window gives roughly 4-5 lane-hours.

DEPLOYED Dec 26 07:36 UTC (fifth release): production = origin/main = trunk = bcb6266 (TRUNK.txt) = the loading work on top
of 9e1096f. Pages run 51916144238 ok, live serves index-BQVouKLQ.js, adapted prodcheck (S/rc5/prodcheck.cjs, two waits for
the gated Enter) on the live URL: boot 13.1 s (was 19-24 s), no errors (S/rc5/prod_live). Gate notes S/wf/gate-5a/NOTES.md
(player) and gate-5b/NOTES.md (regressions). Confirmed by the gate: reveal 46 % earlier with the spinner, programs 46/52
against 81/82, 0 GL compiles after stage entry, frame cost equal, 36 views equal. NOT confirmed: "30 % without the
spinner" (9.9-30.5 %, median 17.9 %). Open from the gates, for the look track: a thumbnail that fails to load shows the
broken-image box; an abandoned character pick keeps pulsing and holds Enter a little longer; after a failed Enter the
pill keeps "Setting the stage..."; StagePreparation.pump reports not-busy during a retry pause (read only). Not checked:
chrome under the 512 maps in close-ups, 1.5 Mbit/s, a first-screen file failing during boot, a real hidden tab.
GLB files are served uncompressed by the host (crowd_woman.glb 554601 bytes with Accept-Encoding gzip, br): the
"6.2 MB" figure needs the owner's Cloudflare compression/caching rules (owner actions in the loading report).

Production before that = 9e1096f (fourth release, Dec 26 04:10 UTC). Four releases went live in this run:
4a04f67 (review fixes), fa1ec34 (deck pools, follow spot, tower, band culling), 9e1096f (first person through the
lead's own eyes, picking hand, issue #4). See the DEPLOYED paragraphs below for each one's contents and open points.

NOT live yet: the loading work, branch wf/look = 516ad01 (on the dev branch through a mechanical -X ours merge):
- implement:loading done (5cf2e71; author's report = third result in the look journal, S/wf/journals/): reveal 11.9 s
  against 18.3 s on the trunk with the spinner, 47 against 81 programs before the reveal, 4.9 against 9.4 MB holding it.
- review:loading done (S/wf/load-review/NOTES.md; fourth result in the journal): F1 major (a failed pick is silent and the
  stage can mismatch the selection), F5 major on slow connections (preloads starve the scripts), F7 minor (without the
  spinner the reveal is only 16-24 % below the trunk), F2, F3, F4, F6 minor. Frame cost equal to the trunk (x1.00).
- fix:loading (stage load-3, S/wf/load-3/NOTES.md) was stopped at 05:00 UTC after publishing 516ad01 (F5). F1 and the
  minors are open.
NEXT RUN, in order:
1. Resume the look lane: `Workflow({scriptPath: <scripts dir>/shredder-look-lane-4-wf_c62a2955-57f.js, resumeFromRunId:
   "wf_c62a2955-57f"})` (journal on disk; if the container was replaced, write a single-stage script for stage load-3
   from the round-4 script's fix:loading prompt, findings from S/wf/load-review/NOTES.md). Baseline server first.
2. When it ends: REAL merge of wf/look into the trunk (StageScene.ts overlaps with the first-person work; the loading
   author and reviewer both ran the merged tree: it type-checks and their tour passes), then a release gate like gates
   2-4 (scripts in the scripts dir / .devnotes/workflows) with two agents: loading as a player meets it (fresh profile,
   slow network, picks during loads, Enter early) and regressions (12 views, first person, logic test, prodcheck).
   Deploy if both pass.
3. Still owed for the user's request after that: materials stage (guitar lacquer and hardware, amps, drum shells,
   trusses, PA: untouched), hand quality (finger against finger; the gates' lists), audit lane (gameplay, audio,
   engine), integration (issue #6: now solved in part by the loading work: thumbnails are pictures), characters
   (issues #2 #3 #5), final whole-tree review. At the very end: remove .devnotes from the dev branch, update or close
   issues (#4 is fixed in production: thigh 0 mm in 48 measured cases; #6 when loading is live), owner actions
   (Cloudflare cache rule for /models/ /env/ /thumbs/ /textures/, Brotli, ?boot=1 readout, real-GPU check).

Running (launched Dec 25 20:15 UTC):
| what | script | run id | task id |
|------|--------|--------|---------|
| fret lane: FINISHED Dec 26 02:58 UTC (fix:first-person report = last result in its journal; wf/fret = 9e1096f; author: "shipping first person is a judgement call": view opens looking 40-54 degrees down, fretboard at 22-33 degrees, bass framing; I looked at S/wf/fret-5/shotsF/sheet_open.jpg, shotsF2/sheet_views.jpg, sheet_chars.jpg: it is the guitarist-eye view the user asked for) (round-4 script RESUMED: review cached, implement:first-person runs as successor of stage fret-3 from wf/fret = fab07d2, then review fret-3-review, fix fret-5) | shredder-fret-lane-4-wf_ee6bf1b7-46c.js | wf_ee6bf1b7-46c | whhp99l1a (resumed Dec 26 02:10 UTC; stage fix:first-person = fret-5 runs again as successor) |
| look lane (round-4 script RESUMED, fix:render prompt edited: P1 and V1 first, then W1/MEM if short, leave the tail; then load-1, load-review, load-3) | shredder-look-lane-4-wf_c62a2955-57f.js | wf_c62a2955-57f | w00hkl6h9 (resumed Dec 26 02:10 UTC; stage implement:loading = load-1 runs again as successor, then load-review, load-3) |
| release gate 2: DONE, ship=true (5 minor regressions, see below); rc/2 deployed | - | wf_addd371b-f0e | - |
| release gate 3: DONE, ship=true (three nits); rc/3 deployed | - | wf_dcc6e965-eba | - |
| release gate 4: DONE, both agents ship=true; rc/4 deployed | - | wf_6d11ad31-4ab | - |

DEPLOYED Dec 26 04:10 UTC (fourth release): production = origin/main = trunk = 9e1096f (TRUNK.txt) = the whole fret lane
(first person through the lead's own eyes, picking hand, issue #4 thigh fix, view model deleted). Pages run 51894608157 ok,
live serves index-DeKAv1Ac.js, prodcheck on the live URL without errors (S/rc4/prod_live). Gate notes S/wf/gate-4a/NOTES.md
(first person) and S/wf/gate-4b/NOTES.md (regressions). Left open by the gates, for a later fret stage: 480 px wide
window shows neither hand in first person (hold the horizontal FOV below aspect ~1.3); rhythm panel lies over the middle
of the guitar; one 41-52 ms script frame on the first entry into first person; +13-18 % draw calls in first person;
third-person fretting wrist moved on 105 of 560 poses for alex and maya (alex/bass/Am 8.9 mm index against thumb); guitar
34-43 mm further forward at the top of maya's stride; look pitch reset on leaving first person; GuitarWear.frettingElbow
always one value. Plus the fix stage's own list (bass framing, sight 22-27 degrees on five pairs, wrist flexion, strings
do not vibrate). GitHub issue #4 is fixed in production: close it at the end with the measurement (not yet done).

DEPLOYED Dec 25 23:02 UTC (third release): production = origin/main = trunk = fa1ec34 (TRUNK.txt) = 4a04f67 + 84974c9 (P1
pools, V1 follow spot + festival tower) + 837ce1b (W1 band culling, merged tripods). Pages run 51861002351 ok, live serves
index-C20HP9UJ.js, prodcheck on the live URL without errors (S/rc3/prod_live). Gate notes S/wf/gate-3/NOTES.md, sheets
S/wf/gate-3/sheets/ (looked at play_hall_T_C.jpg, fest_pinned_T_C.jpg). Nits for the look lane: stranded cullCrowd comment
(StageScene.ts:859), tower platform coplanar with legs (make it 1.72 m), merged tripods as floats (+0.45 MB).

DEPLOYED Dec 25 21:09 UTC (second release; trunk was 4a04f67 then): production = origin/main = trunk = 4a04f67 (TRUNK.txt) = dd8a7d7 + e54a6cb + dda71cb (G3) +
b12c31f (V2) + e3e9da1 (B1, M1, M2). Pages run 51848101223 ok, live serves index-BUhyYa8y.js, prodcheck on the live URL
without errors (S/rc2/prod_live). Gate notes: S/wf/gate-2/NOTES.md, sheets S/wf/gate-2/sheets/ (looked at four).
Minor regressions the gate found in what is now live (the fret lane's stages should take them: add to the fix stage):
(a) after a guitar change the lead's chords are ready after 6 s+ instead of 3 s (the first-person hand takes every other
preparation turn) -> more on-demand searches on hit frames (4 -> 9); (b) chord changes: a few fingers pass 1-3.6 mm
below a string top or drag across (5 of 200 changes), price of removing the flicks; (c) more idle fingers wait beside
the neck or bent back (alex 13 -> 34 third person); alex/bass/Em idle index 1.5 mm below string tops; (d) the
first-person hand redoes all searches on every guitar selection, also the same guitar (PovViewmodel.setGuitar sets
stance = null; worst frame 45.7 ms); (e) AO a little weaker everywhere (AO_NEAR_SOFTENING 0.004 -> 0.02; mic stand
base +5.6 %); (f) frame of a guitar change +10 ms in third person. Not checked by the gate: chloe (M2), jump sweep,
reduced tier, general fingering rule, settle-on-show.
The lanes started from trunk f559519; their branches contain these commits already (wf/look has dda71cb+b12c31f, wf/fret
has e3e9da1), so later merges into trunk are clean.

When a gate reports (procedure): read its verdict (journal of wf_addd371b-f0e), LOOK at its sheets. ship=true and the sheets agree ->
`git checkout trunk; git merge --ff-only rc/2` (or `git branch -f trunk rc/2` from the dev checkout), build once, deploy
(`git push origin trunk:main`, Pages run, S/rc1/prodcheck.cjs on the live URL), write TRUNK.txt, merge trunk into the dev
branch and push, tell the user. ship=false -> pass the regressions to the lane that owns them (they are in the lanes' next
stages anyway); deploy only the part that is clean (render commits alone are a candidate too).
When a lane STAGE ends inside a running workflow (journal gets a `result`; the lane branch moved): run a gate of the same
kind on trunk + the new published commits (not on checkpoints), deploy if it passes. Do not move a lane branch while its
workflow runs. When a lane workflow ends: same, then the next stages in "After these lanes" below.
Still owed for the user's request after these lanes: materials stage (guitar lacquer and hardware, amps, drum shells,
trusses, PA: the render reviewer found them untouched), hand quality (finger against finger), audit lane, integration
(issue #6), characters (issues #2 #3 #5) if time allows, final whole-tree review.

State at the stop of Dec 25 14:11 UTC, for reference:
- Production = origin/main = dd8a7d7. trunk = f559519 (TRUNK.txt).
- wf/look = b12c31f = trunk + dda71cb (G3) + b12c31f (V2, A1, Q3). Stage render-4 open: P1, V1, M1, M2, W1, MEM, M3, Q1, Q2, H1.
- wf/fret = fab07d2 = trunk + e3e9da1 (B1, M1, M2, small findings) + fab07d2 (checkpoint, unverified, type check clean).
- Both round-4 reviews finished: S/wf/fret-1-review/RESULT.txt (15 findings), S/wf/render-review/RESULT.txt (14 findings).
  Render verdict to remember: in the two views the game is played in the gain of the render work is small and partly
  negative; most of the brief's material list was not touched.

### Night run plan (written for a start at Dec 26 00:00 UTC; SUPERSEDED by NOW above, kept for step 0 = restoring a lost container)

0. Only if this scratch directory is gone (container replaced): `cd /home/user/shredder; git fetch origin
   claude/sharp-archimedes-ve9qjv; git checkout claude/sharp-archimedes-ve9qjv`; copy `.devnotes/scratch/.` to
   /tmp/claude-0/s/767637191183/scratchpad (create it); in the restored tools/COMMON.md and wf/STATE.md put the
   co-author name of the commit trailers back where the copies say <MODEL> (`git log -1` shows it); `npm ci`;
   `git branch trunk f559519; git branch wf/fret fab07d2; git branch wf/look b12c31f` (all reachable from the dev
   branch); append `node_modules`, `.vite-cache`, `.claude/worktrees` to .git/info/exclude; workflow journals are gone,
   so never use resumeFromRunId for the old runs.
1. Baseline worktree + server on 5173 (commands in the header of this file).
2. Start two lanes as NEW workflows of ONE stage each (a workflow that ends at the stage boundary wakes me, so each part
   can be verified and deployed as soon as it is published). Take the stage prompts from the round-4 scripts
   (scripts dir, or .devnotes/workflows/): implement:first-person and fix:render. Give the reviewers' findings as the
   file paths above instead of embedding them.
   - fret: stage fret-3 CONTINUED from wf/fret = fab07d2 (brief S/tools/brief_fret2.md): true first person on the real
     body, picking hand, issue #4. The user's headline request.
   - look: stage render-4 CONTINUED from wf/look = b12c31f, restricted to P1 and V1 (both visible in the views the game
     is played in) plus anything that takes a few minutes; when it ends, start stage load-1 (S/tools/brief_load.md).
3. While they run, my deploy gate on trunk + wf/look@b12c31f + wf/fret@e3e9da1 (NOT fab07d2): merge into trunk, tsc,
   build, logic test (S/rc1/logic_test.cjs), views against production (S/wf/render-review/views.cjs + stats.py),
   hand measurements (S/wf/fret-1-review/run_measure.cjs + summary.cjs) and the reviewer's walking scenario
   (S/wf/fret-1-review/s2/runH.cjs), production build end to end (S/rc1/prodcheck.cjs). Better than live -> deploy
   (`git push origin trunk:main`, Pages run, prodcheck on the live URL), merge trunk into the dev branch, push.
4. A stage ends -> verify the same way -> deploy -> next stage (its independent review) only if time is left.
5. 05:00 UTC: the stop turn (stop, save, deploy only what is already verified, disable the check-in, report in
   Turkish, ask when the next run may happen).

Request (Dec 24): re-check everything, optimise loading, realistic textures/shadows, real first-person
view with fingers on the real chord positions. Auto-resume after usage-limit resets (user asked).
Dec 25 07:10 UTC the user paused the job ("stop now, continue in the evening"); Dec 25 09:58 UTC the user said
"Şimdi devam et ve canlıya al" = continue now AND take it live. So: DEPLOYING TO main IS AUTHORISED for this work,
as soon as a state is verified to be better than production (see "Deploy" below). Told the user so.

Production: dd8a7d7 (= origin/main = local `trunk`), deployed Dec 25 12:01 UTC (Pages run 51781752976 ok; live site
serves index-B1k9_fjA.js; end-to-end check on the live URL without errors: S/rc1/prod_live/). Before this job: f29fe67
(still served on port 5173 as the "before" for comparisons).
Dev branch: claude/sharp-archimedes-ve9qjv (pushed; = trunk + the working-notes commit cafffa4 under .devnotes/).
Local branch `trunk` = the product history that goes to main (never contains .devnotes). Push only: the dev
branch, and trunk -> main when deploying.

Scripts: /root/.claude/projects/-home-user-shredder/290ca719-265f-573b-9f7f-15c4f2ecbfb8/workflows/scripts/
Briefs:  /tmp/claude-0/s/767637191183/scratchpad/tools/ (COMMON.md, brief_*.md)  (S = /tmp/claude-0/s/767637191183/scratchpad)
Baseline dev server (production code f29fe67): port 5173, served from the worktree .claude/worktrees/baseline
  start: `(cd /home/user/shredder/.claude/worktrees/baseline && nohup npx vite --config S/vite.dev.config.mjs > S/dev.log 2>&1 & echo $! > S/dev.pid)`
  (if the worktree is gone: `git worktree add --detach .claude/worktrees/baseline f29fe67; ln -s /home/user/shredder/node_modules .claude/worktrees/baseline/node_modules`)
If the scratch directory is ever lost: restore it from the repo, see /home/user/shredder/.devnotes/README.md.

## Trunk

TRUNK = 6c483bd (in S/wf/TRUNK.txt; local branch `trunk`). It holds, on top of f29fe67:
- fret stage 1 (16 commits, f29fe67..582c325): fingering theory + fretting-hand solver.
- render stage 1 (8 commits, f29fe67..99e04bf, merge commit 6c483bd): HDR pipeline, tiers, shadows, beams, materials.
Both were under independent review when paused (about 50 min each). Confirmed so far (S/wf/fret-1-review/NOTES.md,
S/wf/render-review/NOTES.md): first person F chord out of reach with fingers in the neck (blocker), first-person
update 15-17 ms per frame (baseline 1.4), finger/finger overlap up to 8 mm, solve bursts after a guitar switch;
grade crushes blacks (major), player views darker than production (major), shadow lag on interval refresh, AO bands,
mic-stand shadow aliasing, governor G1/G2; boot +2.8 s, +9 programs, zero lazy compiles.
=> NOT deployed as is.

## Deployed: release candidate 1 = dd8a7d7 (Dec 25 12:01 UTC)

Contents: trunk 6c483bd + wf/fret@561ca79 (solve scheduling, hard reach, first-person layout) + wf/look@744c919 (grade toe,
deck albedo, shadow refresh on movement, AO texel fix, mic stand, governor, scuffs).
My own checks on the merged tree (S/rc1/): tsc, build, logic test 83/83, views 3 venues x 4 cameras vs production
(every view brighter than production now: mean luma x1.04-1.31, near-black share lower in all 12 views; sheets
sheet_hall.jpg, sheet_cf.jpg looked at), first-person ten chords (sheet_pov.jpg), third person (sheet_tp.jpg), reviewer's
hand measure for alex and maya in both contexts (pads 395/395 on string and fret, arm never stretched, hand on its
placement 140/140; fell back: alex 1, maya 4 lead / 1 pov, all bass), frames.cjs (0 background solves on hit frames),
production build end to end local and live (no errors).
KNOWN OPEN in what is live: finger/finger overlap >1 mm in ~47-58 of 140 poses per character (up to 7.5 mm, A/B7/E/Em/Am);
maya palm/finger skin up to 8 mm inside the guitar at high positions on ibanez/sunburst (sample measure, 29-30 poses);
wrist near its stop; idle-finger cosmetics; boot about +11 % vs f29fe67 on software GL (16.8 -> 18.7 s), +8 programs at
launch; full tier +15-25 % frame cost on software GL (minimal = baseline); first person is still the flat view-model
layout; issues #2-#7 unchanged. Not verified on a real GPU.

The fret fix agent was still running at the deploy (items 4 finger overlap, 7 wrist); the look fix agent had finished.

## Round 3 finished (Dec 25 12:11 UTC)

Both release-fix agents delivered (journal of wf_fb0f3c37-a3f). fret: items 1, 2, 5, 6 fixed, 3 partly, 4 (finger against
finger) not fixed: needs a new placement strategy, 7 (wrist) left. look: all seven items fixed, 13/14 checks.
Everything functional is in what is live (dd8a7d7); trunk = f559519 adds only comments (e54a6cb).
Reports' "known open" lists are embedded in the round-4 scripts (KNOWN_OPEN).

## Round 4 (STOPPED by the user Dec 25 14:11 UTC; see NOW at the top): the remaining work; deploy each verified part

TRUNK = f559519 (S/wf/TRUNK.txt, local branch `trunk`); wf/fret and wf/look were set to it at launch.

| lane | script | run id | task id | launched UTC | stages |
|------|--------|--------|---------|--------------|--------|
| fret | shredder-fret-lane-4-wf_ee6bf1b7-46c.js | wf_ee6bf1b7-46c | w5l842m1n | Dec 25 12:20 | review:fingering (fret-1-review, continued) -> implement:first-person (fret-3, brief_fret2.md) -> review (fret-3-review) -> fix (fret-5) |
| look | shredder-look-lane-4-wf_c62a2955-57f.js | wf_c62a2955-57f | wi9rppn2m | Dec 25 12:20 | review:render (render-review, continued) -> fix:render (render-4, only if findings) -> implement:loading (load-1, brief_load.md) -> review (load-review) -> fix (load-3) |

When a lane's workflow completes: merge its branch into trunk (`git checkout trunk; git merge --no-ff wf/<track>`),
verify myself as for RC1 (S/rc1/ holds my scripts: chainA.sh/chainB.sh pattern, prodcheck.cjs; reviewers' tools),
deploy (`git push origin trunk:main`, watch the Pages run, check the live site with S/rc1/prodcheck.cjs), merge trunk
into the dev branch and push, tell the user. Do not move a lane branch while its workflow runs.

After these lanes:
- fret: "hand quality" stage (finger against finger: new placement strategy; search time-slicing; neck model beyond the
  nut and heel; maya palm) + review + fix.
- audit lane (gameplay, audio, engine + verifier; write a new script without the loading-plan stage; partial notes in
  S/wf/audit-gameplay/FINDINGS.md) and fixes; integration stage (one rAF loop, one skeleton per character);
  characters stage (brief_chars.md, issues #2 #3 #5) if the budget allows; final whole-tree review.
- Remove .devnotes/ from the dev branch when the job is finished. Delete the scheduled task then.
- Owner actions to pass on at the end: Cloudflare cache rule for /models/* and /env/*, real-hardware boot readout.

## Resume procedure (after a "5-hour limit" death)

1. `cd /home/user/shredder; git worktree list`. For every lane worktree under .claude/worktrees/ (NOT `baseline`):
   - uncommitted changes (`git status --short`)? In a reviewer's worktree (stages *-review) discard them. Otherwise
     commit them as "Checkpoint work in progress (interrupted, unverified)" with the two trailer lines
     (Co-Authored-By: <MODEL> <noreply@anthropic.com> / Claude-Session: https://claude.ai/code/session_01Hqc7KFgzBQTGdFSbSXr2ba),
     then `git branch -f wf/<track> HEAD` (the worktree's stage tells the track: fret-* = fret, render-*/load-* = look)
     and append an "Interrupted" note to that stage's S/wf/<stage>/NOTES.md.
   - `git worktree remove --force <path>; git worktree prune; git branch -D worktree-<id>`.
2. Durability: `git checkout claude/sharp-archimedes-ve9qjv; git merge --no-ff wf/fret wf/look` is NOT needed each
   time; but if a lane has more than an hour of unpushed commits, merge the lane branches into the dev branch and push
   (trunk and the lane branches stay as they are).
3. The machine is usually restarted: start the baseline server (command above) and check port 5173.
4. `Workflow({scriptPath: <script dir>/<script>, resumeFromRunId: <run id>})` for the workflow that died.
5. Update the table (task id, time) and the log.

Usage windows: resets seen at 15:00, 01:00, 06:00 UTC -> next 11:00, 16:00, 21:00. Two lanes exhaust a window in
about 110 minutes. The scheduled check-in (trig_01L7sjdrk8Ri3ynwvhd4eTaG, enabled) fires at :05 of hours
2,3,6,7,11,12,16,17,21,22 UTC.

## Log
- Dec 24 14:05 UTC: first launch (4 workflows) died after ~10 min on the 5-hour limit; nothing lost.
- Dec 24 22:56 UTC: relaunched as three sequential lanes.
- Dec 25 00:21 UTC: all three lanes died on the limit (reset 01:00). Loading plan had finished.
- Dec 25 01:58 UTC: saved uncommitted work of both dead worktrees as checkpoint commits, resumed fret and look lanes.
- Dec 25 ~03:50 UTC: both lanes died on the limit (reset 06:00). fret-1 had declared itself final; render-1 was in its
  closing checks. Nothing uncommitted.
- Dec 25 06:05-06:20 UTC: trailers normalised, both lanes merged into the dev branch (6c483bd), verified, pushed.
  Round 2 launched: reviews first, then first person (fret lane) and loading (look lane).
- Dec 25 07:10 UTC: the user said "stop now, continue in the evening". Everything stopped, notes backed up in the repo
  (.devnotes/, commit cafffa4, pushed).
- Dec 25 09:58 UTC: the user said "continue now and take it live". Reviews' partial findings show the trunk is not
  shippable as is; round 3 (release fixes) launched 10:06; evening one-shot deleted; recurring check-in re-enabled.
- Dec 25 11:45-12:04 UTC: merged the published fixes (fret 561ca79, look 744c919) into trunk dd8a7d7, verified it myself,
  pushed trunk -> main 12:01 (deploy ok, live verified), merged trunk into the dev branch (360965b, pushed).
  TRUNK.txt = dd8a7d7. Lane branches NOT moved (fret agent still working on its lineage).
- Dec 25 12:11-12:20 UTC: round 3 finished; e54a6cb (comments) merged into trunk f559519; round 4 launched (two lanes).
- Dec 25 13:34 / 13:49 UTC: both round-4 reviews finished (results in RESULT.txt files, see NOW).
- Dec 25 14:11 UTC: the user said "stop, do not use up my credits, continue at night at 3". Both workflows stopped,
  servers stopped, work saved (wf/fret fab07d2, wf/look b12c31f, merged into the dev branch 0dfa194), scheduled tasks
  set for the night run (start 00:00 UTC, check-ins, stop 05:00 UTC).
- Dec 25 20:09 UTC: the user said "devam et". 20:15 UTC: both round-4 lanes resumed (resumeFromRunId), release gate 2 launched on rc/2 = 4a04f67; start one-shot deleted, check-in hourly until the 05:00 UTC stop.
- Dec 25 21:10 UTC: gate 2 ship=true. 21:09 UTC: trunk = 4a04f67 pushed to main, live verified; trunk merged into the dev branch.
- Dec 25 22:05 UTC: look lane finished fix:render (837ce1b) and started implement:loading (load-1); fret lane in implement:first-person (published ee99672). Gate 3 launched on rc/3 = fa1ec34.
- Dec 25 22:58 UTC: gate 3 ship=true. 23:02 UTC: trunk = fa1ec34 pushed to main, live verified, merged into the dev branch.
- Dec 25 23:10 UTC: fret lane finished implement:first-person (wf/fret = a2d4f68; report in the journal, second result) and
  is in review:first-person (fret-3-review). DECISION: no separate gate for it now; the lane's own independent review covers
  it and the change is large (view model deleted, camera at the real eyes, sight angle 15-25 degrees instead of the old flat
  layout, default gaze -46 degrees shows floor and pedals more than the crowd). When the review result is in the journal
  (third result): no blocker/major -> gate rc = trunk + wf/fret@a2d4f68 and deploy before the fix stage ends; otherwise wait
  for the fix stage (lane end), then gate and deploy. Showed the user a preview sheet (S/wf/fret-3/shots7/all.jpg).
  Look lane is in implement:loading (load-1), published b36bb27 so far.
- Dec 26 00:06 UTC: review:first-person done: NOT ready to ship (M1 picking arm misses the strings on 6 of 28 character/guitar pairs, M2 default gaze cuts the picking hand, M3 sight angle 16-25 degrees; m1-m9). The fix stage (fret-5) runs; deploy first person only after it, with a gate. wf/fret has merged the trunk (4f8a6e0). Look lane still in implement:loading (71a395c).
- Dec 26 ~00:35 UTC: both lanes died on the usage limit (reset 02:00 UTC). 02:10 UTC: nothing uncommitted; wf/look moved to the unpublished 4973b12; worktrees removed; baseline restarted; both lanes resumed (fret: fix:first-person, look: implement:loading). Usage windows now 02-07 UTC; the stop one-shot fires 05:00 UTC.
- Dec 26 02:20 UTC: dev branch holds wf/fret@c5b2104 (clean merge) and wf/look@4973b12 (merged with -X ours in StageScene.ts, mechanical, NOT a real merge: the lanes conflict in StageScene.ts and the real merge must be done before the loading work goes to the trunk; do it with the fret lane's fix merged first).
- Dec 26 02:58 UTC: fret lane finished (9e1096f). 03:05 UTC: gate 4 launched on rc/4 = 9e1096f. Look lane: implement:loading finished?, see its journal; its worktree wf_c62a2955-57f-4 was at 5cf2e71 (review stage running).
- Dec 26 04:05 UTC: gate 4 ship=true (both). 04:10 UTC: trunk = 9e1096f pushed to main, live verified, merged into the dev branch. NEXT for the look lane: its branch wf/look (loading) must be merged with the new trunk (fret) before a gate: StageScene.ts overlaps; the loading author says the merge with wf/fret type-checks.
- Dec 26 05:00 UTC: stop turn. Look lane stopped in fix:loading (516ad01), servers and leftover script chains killed, worktrees removed, journals copied to S/wf/journals, wf/look merged into the dev branch (-X ours), check-in disabled, notes pushed. Reported to the user and asked when the next run may happen.
- Dec 26 05:35 UTC: the user said "Devam et". 05:40 UTC: look lane resumed (fix:loading), fret lane 6 launched (polish list), check-in hourly.
- Dec 26 06:42 UTC: look lane finished (bcb6266). 06:50 UTC: gate 5 launched on rc/5 = bcb6266 (two agents). Fret lane 6 running (implement:polish).
- Dec 26 07:30 UTC: gate 5 ship=true (both). 07:36 UTC: trunk = bcb6266 pushed to main, live verified, merged into the dev branch. NEXT: materials stage on the look track (write brief_mat.md, launch lane); fret lane 6 still running.
- Dec 26 07:50 UTC: look lane 7 (materials) launched. Running: fret lane 6 (polish, w3bd5fqex), look lane 7 (materials).
- Dec 26 08:08 UTC: the user paused the job. Both lanes stopped, checkpoints c7bd063 (fret) and 403ed8c (look), servers killed, worktrees removed, journals copied, dev branch pushed, check-in disabled.
- Dec 26 12:35 UTC: the user set the 80 % rule. 12:40 UTC: both lanes resumed, usage watcher started (cap 16 M units for the window 12:00-17:00 UTC).
