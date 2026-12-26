#!/bin/bash
for n in 1 2 3 4 5 6 7; do /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/b$n.sh; echo "batch $n done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/progress.log; sleep 5; done
