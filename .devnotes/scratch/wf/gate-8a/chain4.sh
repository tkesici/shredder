#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-8a
T=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
while kill -0 $(cat chain3.pid) 2>/dev/null; do sleep 5; done
sleep 3
$T node g1.cjs 5278 trunk > g1_trunk.log 2>&1; echo "g1 trunk $(date +%T)" >> progress.log; sleep 3
$T node g1.cjs 5178 cand > g1_cand.log 2>&1; echo "g1 cand $(date +%T)" >> progress.log
echo done4 >> progress.log
