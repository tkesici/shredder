#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-8a
T=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
while kill -0 $(cat chain.pid) 2>/dev/null; do sleep 5; done
sleep 3
$T node cmp.cjs 5178 cand2 > cmp_cand2.log 2>&1; echo "cmp cand2 $(date +%T)" >> progress.log; sleep 3
$T node cmp.cjs 5278 trunk2 > cmp_trunk2.log 2>&1; echo "cmp trunk2 $(date +%T)" >> progress.log
echo done2 >> progress.log
