#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7
P() { echo "$(date -u +%H:%M:%S) $1" >> chainA.progress; }
$G node slice_alt.cjs 5187 cand > alt_cand.log 2>&1; P alt_cand; sleep 4
$G node fp_sizes5.cjs 5187 $PWD/a2 both cand > a2/sizes_cand.log 2>&1; P sizes_cand; sleep 4
$G node slice_alt.cjs 5287 trunk > alt_trunk.log 2>&1; P alt_trunk
echo done > chainA.done
