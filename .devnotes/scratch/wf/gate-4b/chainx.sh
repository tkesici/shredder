#!/bin/bash
while pgrep -f /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/chain.sh > /dev/null; do sleep 2; done
for n in 8 9; do /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/b$n.sh; echo "batch $n done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/progress.log; sleep 5; done
