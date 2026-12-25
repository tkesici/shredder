#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node logic_test.cjs > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/logic.log 2>&1; echo "logic done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node prodcheck.cjs http://localhost:5377/ /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/prod > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/prod.log 2>&1; echo "prod done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
