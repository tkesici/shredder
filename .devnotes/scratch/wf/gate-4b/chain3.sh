#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
R=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
P() { echo "$1 done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/progress.log; sleep 4; }
while pgrep -f chain2.sh > /dev/null; do sleep 2; done
$R node audio.cjs 5179 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/audio.log 2>&1; P audio
