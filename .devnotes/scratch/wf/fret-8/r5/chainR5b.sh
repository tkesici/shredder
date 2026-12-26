#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5
P() { echo "$(date -u +%H:%M:%S) $1" >> progress; }
while ! grep -q '^done' progress; do sleep 20; done
$G node /tmp/claude-0/s/767637191183/scratchpad/rc5/prodcheck.cjs http://localhost:5388/ /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/prod > prod.log 2>&1; P prod; sleep 3
for g in strat sunburst ibanez acoustic 12string classical bass; do $G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/chords_views5.cjs 5188 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/eyes $g alex $g > eyes_$g.log 2>&1; P eyes_$g; sleep 3; done
echo doneb >> progress
