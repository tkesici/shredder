#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7
P() { echo "$(date -u +%H:%M:%S) $1" >> chainE.progress; }
$G node logic5.cjs 5187 > logic/logic_final.log 2>&1; P logic; sleep 4
$G node fp_rhythm5.cjs 5187 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7/a3 cand > a3/rhythm_cand.log 2>&1; P rhythm; sleep 4
$G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/leak4.cjs 5187 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7/leak_cand.json > leak_cand.log 2>&1; P leak
echo done > chainE.done
