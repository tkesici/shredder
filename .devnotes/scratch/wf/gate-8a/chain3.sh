#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-8a
T=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
while kill -0 $(cat chain2.pid) 2>/dev/null; do sleep 5; done
sleep 3
$T node play.cjs 5278 trunkfull full > play_trunkfull.log 2>&1; echo "play trunkfull $(date +%T)" >> progress.log
echo done3 >> progress.log
