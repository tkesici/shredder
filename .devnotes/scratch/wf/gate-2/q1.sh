#!/bin/bash
# one job after the other, with a pause so that other agents' waiting jobs get the freed slot first
step() { sleep 6; "$@"; }
log() { echo "$(date -u +%H:%M:%S) $1" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log; }
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node ondemand.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review maya,alex,devon,chloe strat,sunburst,ibanez,acoustic,12string,classical,bass lead /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/od_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/od_trunk.log 2>&1; log "ondemand trunk done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/alex_strat_tp alex strat tp both > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_alex_tp.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/alex_strat_pov alex strat pov open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_alex_pov.log 2>&1; log "shots alex done"
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/maya_ibanez_tp maya ibanez tp open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_maya_tp.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/maya_ibanez_pov maya ibanez pov open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_maya_pov.log 2>&1; log "shots maya done"
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk/maya_ibanez_tp maya ibanez tp open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk_maya_tp.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk/maya_ibanez_pov maya ibanez pov open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk_maya_pov.log 2>&1; log "shots trunk maya done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/render-review
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_reduced quality=reduced > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_reduced.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk_reduced quality=reduced > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_trunk_reduced.log 2>&1; log "views reduced done"
