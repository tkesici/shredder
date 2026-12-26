#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b; R=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
while kill -0 $(cat $G/chain1.pid) 2>/dev/null; do sleep 2; done
cd $G/t
$R node audio5.cjs http://localhost:5379/ $G/out/audio > $G/audio.log 2>&1; echo "audio $(date -u +%T)" >> $G/progress.log; sleep 3
$R node tour.cjs 5179 cand > $G/tour_cand.log 2>&1; echo "tour cand $(date -u +%T)" >> $G/progress.log; sleep 3
$R node tour.cjs 5279 trunk > $G/tour_trunk.log 2>&1; echo "tour trunk $(date -u +%T)" >> $G/progress.log; sleep 3
$R node perf5.cjs $G/out/perf.json full,minimal 6 4 > $G/perf.log 2>&1; echo "perf $(date -u +%T)" >> $G/progress.log
