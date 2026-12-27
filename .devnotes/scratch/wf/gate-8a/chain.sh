#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-8a
T=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
echo "start $(date +%T)" > progress.log
$T node cmp.cjs 5278 trunk > cmp_trunk.log 2>&1; echo "cmp trunk $(date +%T)" >> progress.log; sleep 3
$T node cmp.cjs 5178 cand > cmp_cand.log 2>&1; echo "cmp cand $(date +%T)" >> progress.log; sleep 3
$T node play.cjs 5178 cand full > play_cand.log 2>&1; echo "play cand $(date +%T)" >> progress.log; sleep 3
$T node play.cjs 5278 trunk layout > play_trunk.log 2>&1; echo "play trunk $(date +%T)" >> progress.log
echo done >> progress.log
