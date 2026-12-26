#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
node measure.cjs 5179 '' '' '' /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/m_cand.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/m_cand.log 2>&1
node measure.cjs 5279 '' '' '' /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/m_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/m_trunk.log 2>&1
node pick5.cjs 5179 alex,maya strat,acoustic,classical,bass tp 0 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/pick_stand.log 2>&1
node pick5.cjs 5179 alex,maya strat,acoustic,classical,bass tp 0.5 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/pick_walk.log 2>&1
node pick5.cjs 5179 alex,chloe strat,bass tp 1 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/pick_run.log 2>&1
