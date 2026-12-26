#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7
P() { echo "$(date -u +%H:%M:%S) $1" >> chainD.progress; }
$G node slice_alt2.cjs 5187 cand > alt4_cand.log 2>&1; P alt4; sleep 4
$G node slice_test5.cjs 5187 cand > slice_cand.log 2>&1; P slice
echo done > chainD.done
