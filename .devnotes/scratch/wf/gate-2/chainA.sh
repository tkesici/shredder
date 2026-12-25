#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review
for c in alex maya; do
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node run_measure.cjs 5176 $c strat,sunburst,ibanez,acoustic,12string,classical,bass lead,pov /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_$c.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_$c.log 2>&1; echo "$c done $(date -u +%H:%M:%S)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
done
