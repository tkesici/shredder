#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t
node tour.cjs 5179 cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/tour_cand.log 2>&1; echo "tour cand $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log
