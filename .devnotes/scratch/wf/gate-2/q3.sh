#!/bin/bash
step() { sleep 6; "$@"; }
log() { echo "$(date -u +%H:%M:%S) $1" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/progress.log; }
# wait for my jobs that are still in flight
while pgrep -f "gpu-run.sh node (game_shots.cjs 5176|/tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t/r/s2_gov.cjs)" > /dev/null; do sleep 3; done
log "in-flight jobs done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1
[ -f /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/maya_ibanez_tp/maya_ibanez_B7_sq.jpg ] || step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/maya_ibanez_tp maya ibanez tp open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_maya_tp.log 2>&1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots/maya_ibanez_pov maya ibanez pov open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_maya_pov.log 2>&1; log "shots maya done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/render-review
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_reduced quality=reduced > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_reduced.log 2>&1; log "views reduced cand done"
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views.cjs 5176 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_minimal quality=minimal > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/views_cand_minimal.log 2>&1; log "views minimal cand done"
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1
step /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node game_shots.cjs 5276 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk/maya_ibanez_tp maya ibanez tp open > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/shots_trunk_maya_tp.log 2>&1; log "shots trunk maya done"
