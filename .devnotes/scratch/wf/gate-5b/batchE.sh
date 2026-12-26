#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t
node racechar.cjs http://localhost:5379/ /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/out/racechar.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/racechar.log 2>&1; echo "racechar $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log
WALKS=0 CAMS=0,1 node perf5.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/out/perf2.json full 6 6 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/perf2.log 2>&1; echo "perf2 $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log
for t in minimal full; do node tourprod.cjs http://localhost:5379/ $t /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/out/tourprod_$t.json >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/tourprod.log 2>&1; echo "tourprod $t $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log; done
