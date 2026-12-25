# Shredder job state (kept by the orchestrator; read this first on every check-in)

## >>> NOW: PAUSED BY THE USER since Dec 25 14:11 UTC (17:11 Turkey time) until Dec 26 00:00 UTC (03:00 Turkey time)

User, Dec 25 17:13 Turkey time: "tamam durdur kredilerimi bitirme gece devam edersin 3te" = stop, do not use up my
credits, continue at night at 3. Turkey time = UTC+3. Therefore:
- NOTHING runs before Dec 26 00:00 UTC: no lanes, no check-ins, no verification runs.
- Night run: Dec 26 00:00-05:00 UTC (03:00-08:00 Turkey time). At 05:00 UTC everything stops again so that the user
  starts the day with a full allowance (my choice, told to the user; they may change the hour). No lanes outside that
  range, and no further run unless the user says when.
- Scheduled tasks: start one-shot trig_01DZA7tfJEj9Tyuzuh8ChnNH (Dec 26 00:00 UTC); check-in trig_01L7sjdrk8Ri3ynwvhd4eTaG
  (cron `CRON_TZ=Europe/Istanbul 5 4,5,6,7 * * *`, its prompt allows action only on Dec 26 00:00-05:00 UTC; DISABLE it
  in the stop turn); stop-and-report one-shot trig_01Fu5jzCn7Jp8jpW94h11TyC (Dec 26 05:00 UTC).
- The user is cost-sensitive now: two lanes at most, no optional stages, short orchestrator turns.

State at the stop (both round-4 workflows stopped with TaskStop; dev servers stopped; lane worktrees removed):
- Production = origin/main = dd8a7d7 (unchanged since Dec 25 12:01 UTC). trunk = f559519 (TRUNK.txt), not moved.
- wf/look = b12c31f = trunk + dda71cb (G3: governor reset keeps the descent's start) + b12c31f (V2: AO near fade; A1, Q3).
  Published by the fix:render agent with its own checks; NOT verified by me, not in trunk. Stage render-4
  (S/wf/render-4/NOTES.md) still open: P1 floor pools, V1 follow-spot flare + festival tower, M1, M2, W1, MEM, M3, Q1, Q2, H1.
- wf/fret = fab07d2 = trunk + e3e9da1 (B1: fingerings worked out against the body at rest; M1 detours; M2 idle fingers;
  small findings; published by the implement:first-person agent with its own checks, NOT verified by me) + fab07d2
  (checkpoint of interrupted work: GuitarWear lift/away, hangGuitar takes the wear; type check clean; unverified).
  Stage fret-3 (S/wf/fret-3/NOTES.md): steps 2-5 not started (true first person on the real body, picking hand,
  issue #4, acceptance).
- Both round-4 reviews FINISHED. Their returned results (verdict + findings, JSON) are in
  S/wf/fret-1-review/RESULT.txt (15 findings: B1 blocker, M1, M2 major, ...) and S/wf/render-review/RESULT.txt
  (14 findings: G3, V2 major, P1, V1, ...); notes in the NOTES.md beside them; journals of both runs in S/wf/journals/.
  Render verdict to remember: in the two views the game is played in (third and first person) the gain of the render
  work is small and partly negative (coloured pools on the deck nearly gone in hall and festival, flat white
  follow-spot disc, AO halo in first person); most of the brief's material list (amps, guitar lacquer and hardware,
  drum shells, trusses, PA) was not touched. => a materials stage is still owed for "realistic textures".
- Durable copy: lane branches merged into the dev branch (0dfa194) and .devnotes refreshed; pushed.

### Night run plan (start Dec 26 00:00 UTC)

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
