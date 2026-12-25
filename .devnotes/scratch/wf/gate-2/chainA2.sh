#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t
for c in alex maya; do
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node run_measure.cjs 5176 $c strat,sunburst,ibanez,acoustic,12string,classical,bass lead,pov /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_$c.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_$c.log 2>&1; echo "$(date -u +%H:%M:%S) measure $c done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
done
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node logic_test.cjs > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/logic.log 2>&1; echo "$(date -u +%H:%M:%S) logic done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node run_measure.cjs 5176 devon strat,classical,bass lead,pov /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_devon.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_devon.log 2>&1; echo "$(date -u +%H:%M:%S) devon cand done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review && /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node run_measure.cjs 5276 devon strat,classical,bass lead,pov /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_devon_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/m_devon_trunk.log 2>&1; echo "$(date -u +%H:%M:%S) devon trunk done" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log
