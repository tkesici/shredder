#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7
P() { echo "$(date -u +%H:%M:%S) $1" >> chainC.progress; }
$G node slice_alt2.cjs 5187 cand > alt3_cand.log 2>&1; P alt3; sleep 4
$G node dbgC.cjs 5187 maya strat 2 > dbg_maya_strat.log 2>&1; P dbg
echo done > chainC.done
