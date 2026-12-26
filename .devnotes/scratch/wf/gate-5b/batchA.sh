#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t
for spec in "hold 2 cand 5379" "spin 2 trunk 5479" "spin 2 cand 5379" "hold 3 cand 5379" "hold 3 trunk 5479" "spin 3 cand 5379" "spin 3 trunk 5479"; do set -- $spec
  node boot5.cjs http://localhost:$4/ /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/dist_$3 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/out/boot_$3_$1_$2.json $1 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/boot.log 2>&1; echo "boot $3 $1 $2 $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log; sleep 1
done
