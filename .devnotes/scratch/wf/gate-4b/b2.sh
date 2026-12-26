#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
node thigh.cjs 5179 alex,devon,chloe,maya strat,acoustic,classical,bass > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/thigh_cand.log 2>&1
node thigh.cjs 5279 alex,devon,chloe,maya strat,acoustic,classical,bass > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/thigh_trunk.log 2>&1
node gap.cjs 5179 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/gap_cand.log 2>&1
node gap.cjs 5279 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/gap_trunk.log 2>&1
