#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
while pgrep -f chainA.sh > /dev/null; do sleep 2; done
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views3.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/views_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/views_cand.log 2>&1; echo "views cand done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views3.cjs 5277 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/views_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/views_trunk.log 2>&1; echo "views trunk done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
