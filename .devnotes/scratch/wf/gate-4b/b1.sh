#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
node prodcheck.cjs http://localhost:5379/ /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/prod > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/prod.log 2>&1
node viewsA.cjs 5179 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vA_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vA_cand.log 2>&1
node viewsA.cjs 5279 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vA_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vA_trunk.log 2>&1
