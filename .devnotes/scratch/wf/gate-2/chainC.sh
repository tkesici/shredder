#!/bin/bash
while ! grep -q "devon trunk done" /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log; do sleep 5; done
cd /tmp/claude-0/s/767637191183/scratchpad/wf/render-review
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand quality=full > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand.log 2>&1; echo "$(date -u +%H:%M:%S) views cand done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk quality=full > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk.log 2>&1; echo "$(date -u +%H:%M:%S) views trunk done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t/r/s2_gov.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/govreal > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/govreal.log 2>&1; echo "$(date -u +%H:%M:%S) gov real done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
for q in reduced minimal; do
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_$q quality=$q > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_$q.log 2>&1
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk_$q quality=$q > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk_$q.log 2>&1; echo "$(date -u +%H:%M:%S) views $q done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
done
