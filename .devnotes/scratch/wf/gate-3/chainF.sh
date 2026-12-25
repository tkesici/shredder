#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
while pgrep -f chainB.sh > /dev/null; do sleep 2; done
sleep 3
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node cull.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/cullC.json C > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/cullC.log 2>&1; echo "cullC done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
