# Working notes of the overhaul in progress

Briefs, measured plans, review notes and measuring scripts of the work on this branch (chord
fingering and fretting hand, first-person view, rendering, loading). They are kept here only so
that a paused cloud session cannot lose them, and they are removed before the work is finished.
Nothing in this directory is part of the game or of its build.

- `scratch/` mirrors the scratch directory of the session doing the work:
  - `tools/COMMON.md` and `tools/brief_*.md`: the rules and briefs the engineering and review agents work from;
  - `wf/STATE.md`: where the job stands and how to resume it;
  - `wf/<stage>/`: notes and scripts of each stage (`wf/loadaudit/PLAN.md` is the measured loading plan);
  - the scripts at the top level are older checks (`logic_test.cjs`, `profile_boot.cjs`, ...).
- `workflows/`: the orchestration scripts of the running stages.

Pictures, logs, builds and raw measurement data are not copied.

To restore: copy `scratch/` to `/tmp/claude-0/s/767637191183/scratchpad` (the absolute paths in
these files point there). `<MODEL>` in `tools/COMMON.md` and `wf/STATE.md` stands for the co-author
name of this branch's commit trailers (`git log -1` shows the two trailer lines in full).
