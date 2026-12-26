#!/bin/bash
for b in A B C D E; do [ -f /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/batch$b.sh ] || continue; /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh bash /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/batch$b.sh; echo "batch $b done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log; sleep 4; done
