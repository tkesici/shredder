#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t
node tour.cjs 5279 trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/tour_trunk.log 2>&1; echo "tour trunk $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log
node perf5.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/out/perf.json full,minimal 6 4 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/perf.log 2>&1; echo "perf $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log
