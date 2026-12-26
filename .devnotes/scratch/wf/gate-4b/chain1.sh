#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
R=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
P() { echo "$1 done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/progress.log; sleep 4; }
$R node logic_test.cjs > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/logic.log 2>&1; P logic
$R node prodcheck.cjs http://localhost:5379/ /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/prod > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/prod.log 2>&1; P prod
$R node thigh.cjs 5179 alex,devon,chloe,maya strat,acoustic,classical,bass > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/thigh_cand.log 2>&1; P thigh_cand
$R node thigh.cjs 5279 alex,devon,chloe,maya strat,acoustic,classical,bass > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/thigh_trunk.log 2>&1; P thigh_trunk
$R node pick5.cjs 5179 alex,maya strat,acoustic,classical,bass tp 0 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/pick_stand.log 2>&1; P pick_stand
$R node pick5.cjs 5179 alex,maya strat,acoustic,classical,bass tp 0.5 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/pick_walk.log 2>&1; P pick_walk
