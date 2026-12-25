# Shredder job state (kept by the orchestrator; read this first on every check-in)

Request (Dec 24): re-check everything, optimise loading, realistic textures/shadows, real first-person
view with fingers on the real chord positions. Auto-resume after usage-limit resets (user asked).

## PAUSED BY THE USER (Dec 25 07:10 UTC): "stop now, continue in the evening"

Everything was stopped on the user's word: both lane workflows (TaskStop), all dev servers, the recurring
check-in trigger trig_01L7sjdrk8Ri3ynwvhd4eTaG (disabled). Do NOT resume anything before the evening resume:
a one-shot scheduled message fires at Dec 25 16:05 UTC (19:05 in Turkey). Evening resume = in this order:
1. If this scratch directory was lost (tools/COMMON.md missing): restore it from the repo, see `.devnotes/README.md`
   on the dev branch (`cp -r /home/user/shredder/.devnotes/scratch/. S/`, put the trailer text back, `npm ci` if
   node_modules is gone, recreate the baseline worktree, write S/wf/TRUNK.txt).
2. Start the baseline server (command below), check port 5173.
3. Set both lane branches to the trunk if they do not exist (`git branch -f wf/fret $(cat S/wf/TRUNK.txt)`, same for wf/look).
4. Resume both lanes: Workflow({scriptPath, resumeFromRunId}) with the table below (if the script files are gone,
   they are in `.devnotes/workflows/`: pass the script inline, no resume id).
5. Re-enable the recurring check-in: update_trigger(trig_01L7sjdrk8Ri3ynwvhd4eTaG, enabled=true).
6. Update this file: delete this PAUSED section, log the resume.
After the evening resume the earlier standing instruction applies again (restart automatically whenever the credit
comes back), unless the user says otherwise.

Where the reviews stood when stopped (about 50 minutes in, nothing committed, notes in S/wf/fret-1-review/NOTES.md
and S/wf/render-review/NOTES.md): the fret reviewer had confirmed a blocker (first person: F chord on the strat is
out of the arm's reach and the fingers sink into the neck; same on bass and ibanez) and measured finger/finger
overlap >1 mm in 54/140 poses for alex.

Production: f29fe67 (= origin/main). Dev branch: claude/sharp-archimedes-ve9qjv (pushed).
Never push to main without the user asking. Push only the dev branch.

Scripts: /root/.claude/projects/-home-user-shredder/290ca719-265f-573b-9f7f-15c4f2ecbfb8/workflows/scripts/
Briefs:  /tmp/claude-0/s/767637191183/scratchpad/tools/ (COMMON.md, brief_*.md)  (S = /tmp/claude-0/s/767637191183/scratchpad)
Baseline dev server (production code f29fe67): port 5173, served from the worktree .claude/worktrees/baseline
  start: `(cd /home/user/shredder/.claude/worktrees/baseline && nohup npx vite --config S/vite.dev.config.mjs > S/dev.log 2>&1 & echo $! > S/dev.pid)`
  (if the worktree is gone: `git worktree add --detach .claude/worktrees/baseline f29fe67; ln -s /home/user/shredder/node_modules .claude/worktrees/baseline/node_modules`)

## Trunk

TRUNK = 6c483bd (in S/wf/TRUNK.txt) = dev branch head, pushed Dec 25 06:20 UTC. It holds, on top of f29fe67:
- fret stage 1 (16 commits, f29fe67..582c325): fingering theory + fretting-hand solver. Author finished, NOT yet reviewed.
- render stage 1 (8 commits, f29fe67..99e04bf, merge commit 6c483bd): HDR pipeline, tiers, shadows, beams, materials.
  Author nearly finished (closing checks missing), NOT yet reviewed.
Checked by me on the merged tree: tsc clean, build OK, logic test 83/83, smoke run (boot 21.1 s, 94 programs, no
errors), pictures looked at (S/merged1/sheetA.jpg, sheetB.jpg).
Both lane branches (wf/fret, wf/look) were set to the trunk; each lane adds commits on top.

## Lanes (round 2; a resume keeps the run id and gets a new task id)

| lane | script | run id | latest task id | last (re)launch UTC | stages |
|------|--------|--------|----------------|---------------------|--------|
| fret | shredder-fret-lane-2-wf_75027f1e-cec.js | wf_75027f1e-cec | wwrpevko1 | Dec 25 06:17 | review:fingering (fret-1-review) -> implement:first-person (fret-3) -> review (fret-3-review) -> fix (fret-5) |
| look | shredder-look-lane-2-wf_389f7c72-29e.js | wf_389f7c72-29e | wkjvbuiv3 | Dec 25 06:17 | review:render (render-review) -> fix:render (render-3) -> implement:loading (load-1, brief_load.md) -> review (load-review) -> fix (load-3) |
| audit | shredder-audit-lane-wf_ba76ec9c-a0f.js | wf_ba76ec9c-a0f | wh7tnltgk | Dec 24 22:56 | PAUSED on purpose. Loading plan done. Finders gameplay (partial S/wf/audit-gameplay/FINDINGS.md), audio, engine + verifier still to run: start when the fret lane is done (it audits /home/user/shredder = trunk). |

Old round-1 scripts (shredder-fret-lane-wf_fa335c01-f12.js, shredder-look-lane-wf_bbcc8647-64a.js) are superseded: do not resume them.

## Resume procedure (after a "5-hour limit" death)

1. `cd /home/user/shredder; git worktree list`. For every lane worktree under .claude/worktrees/ (NOT `baseline`):
   - uncommitted changes (`git status --short`)? In a reviewer's worktree (stages *-review) discard them. Otherwise
     `git add -A && git commit -m "Checkpoint work in progress (interrupted, unverified)" -m "Co-Authored-By: <MODEL> <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01Hqc7KFgzBQTGdFSbSXr2ba"`
     (trailers in ONE paragraph: use a single -m with newlines), then `git branch -f wf/<track> HEAD`
     (wf_75027f1e-* = fret, wf_389f7c72-* = look), and append an "Interrupted" note to that stage's S/wf/<stage>/NOTES.md.
   - `git worktree remove --force <path>; git worktree prune; git branch -D worktree-<id>`.
2. Durability: after saving, merge what the lanes have into the dev branch and push it
   (`git merge --ff-only wf/fret` if possible, else `git merge --no-ff`; then the other lane; tsc + build first;
   then `git branch -f wf/fret HEAD; git branch -f wf/look HEAD; git rev-parse --short HEAD > S/wf/TRUNK.txt`
   ONLY if both lanes are stopped, and update the trunk section of S/tools/COMMON.md accordingly).
   If a merge conflicts, leave the lanes unmerged and just resume them (merge later with care).
3. The machine is usually restarted: start the baseline server (command above) and check port 5173.
4. `Workflow({scriptPath: <script dir>/<script>, resumeFromRunId: <run id>})` for each lane that died.
5. Update the table (task id, time) and the log.

Usage windows: resets seen at 15:00, 01:00, 06:00 UTC -> next 11:00, 16:00, 21:00. Two lanes exhaust a window in
about 110 minutes. The scheduled check-in (trig_01L7sjdrk8Ri3ynwvhd4eTaG) fires at :05 of hours 2,3,6,7,11,12,16,17,21,22 UTC.

## After these lanes

1. Merge wf/fret and wf/look into the dev branch (they started from the same trunk; conflicts likely only in StageScene.ts),
   tsc + build + logic test + my own screenshots, push.
2. Audit lane (gameplay, audio, engine + verifier) on the merged tree; fix confirmed findings.
3. Integration stage: one animation-frame loop (plan 6.13), one skeleton per character (6.14), anything the two lanes
   left for "after the merge".
4. Characters stage (brief_chars.md: skin, eyes, hair, cloth, issues #2 #3 #5) + review + fix, if the budget allows;
   otherwise tell the user it is open.
5. Final whole-tree review, tsc + build + logic tests + screenshots + boot profile, push dev branch.
6. Tell the user (Turkish); ask before deploying to main; update/close issues #2-#7 only for what is verified;
   pass on owner actions (Cloudflare cache rule, real-hardware boot readout). Delete the scheduled task.

## Log
- Dec 24 14:05 UTC: first launch (4 workflows) died after ~10 min on the 5-hour limit; nothing lost.
- Dec 24 22:56 UTC: relaunched as three sequential lanes.
- Dec 25 00:21 UTC: all three lanes died on the limit (reset 01:00). Loading plan had finished.
- Dec 25 01:58 UTC: saved uncommitted work of both dead worktrees as checkpoint commits, resumed fret and look lanes.
- Dec 25 ~03:50 UTC: both lanes died on the limit (reset 06:00). fret-1 had declared itself final; render-1 was in its
  closing checks. Nothing uncommitted.
- Dec 25 06:05-06:20 UTC: trailers normalised, both lanes merged into the dev branch (6c483bd), verified, pushed.
  Round 2 launched: reviews first, then first person (fret lane) and loading (look lane).
- Dec 25 07:10 UTC: the user said "stop now, continue in the evening". Lanes stopped (reviews ~50 min in), dev
  servers stopped, lane worktrees removed, recurring trigger disabled, working files backed up in the repo
  (.devnotes/, pushed), one-shot resume scheduled for 16:05 UTC.
