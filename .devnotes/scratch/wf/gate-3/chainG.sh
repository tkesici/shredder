#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
while pgrep -f chainC.sh > /dev/null; do sleep 2; done
sleep 8
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node cull.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/cullB2.json B > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/cullB2.log 2>&1; echo "cullB2 done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
