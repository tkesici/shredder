#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
node leak4.cjs 5179 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/leak_cand.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/leak_cand.log 2>&1
CAMS=0 node perf3.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/perf.json full 6 4 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf.log 2>&1
node audio.cjs 5179 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/audio.log 2>&1
node viewsC.cjs 5179 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vC_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vC_cand.log 2>&1
node viewsC.cjs 5279 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vC_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vC_trunk.log 2>&1
node perf6.cjs 5179 cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf6.log 2>&1
node perf6.cjs 5279 trunk >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf6.log 2>&1
node boot3.cjs 5179 5279 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/boot.log 2>&1
node boot3.cjs 5279 5179 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/boot.log 2>&1
node offwalk.cjs 5179 alex,maya,chloe strat,bass > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/offwalk_cand.log 2>&1
node offwalk.cjs 5279 alex,maya,chloe strat,bass > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/offwalk_trunk.log 2>&1
