#!/bin/bash
step() { sleep 6; "$@"; }
log() { echo "$(date -u +%H:%M:%S) $1" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log; }
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node prodcheck.cjs http://localhost:5376/ /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/prod > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/prod.log 2>&1; log "prodcheck done"
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t/r/s2_gov.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/govreal > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/govreal.log 2>&1; log "gov real done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/devon_strat_tp devon strat tp open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_devon_tp.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk/devon_strat_tp devon strat tp open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk_devon_tp.log 2>&1; log "shots devon done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node s2/runG2.cjs 5176 jump alex,devon strat,bass /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/G2_jump.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/G2_jump.log 2>&1; log "G2 jump done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/render-review
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_minimal quality=minimal > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_minimal.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk_minimal quality=minimal > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk_minimal.log 2>&1; log "views minimal done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node ondemand.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t maya,alex strat,sunburst,classical pov /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/od_cand_pov.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/od_cand_pov.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node ondemand.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review maya,alex strat,sunburst,classical pov /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/od_trunk_pov.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/od_trunk_pov.log 2>&1; log "ondemand pov done"
