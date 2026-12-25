#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
sleep 2
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node cull.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/cullA.json A > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/cullA.log 2>&1; echo "cullA done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node cull.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/cullB.json B > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/cullB.log 2>&1; echo "cullB done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
