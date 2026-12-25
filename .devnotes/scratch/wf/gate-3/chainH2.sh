#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
while pgrep -f chainC.sh > /dev/null; do sleep 2; done
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node rhythm.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/rhythm_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/rhythm_cand.log 2>&1; echo "rhythm cand done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node rhythm.cjs 5277 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/rhythm_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/rhythm_trunk.log 2>&1; echo "rhythm trunk done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node boot3.cjs 5177 5277 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/boot.log 2>&1; echo "boot1 done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node boot3.cjs 5277 5177 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/boot.log 2>&1; echo "boot2 done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node boot3.cjs 5177 5277 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/boot.log 2>&1; echo "boot3 done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
CAMS=1 /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node perf3.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/perf_pov2.json full 6 6 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/perf_pov2.log 2>&1; echo "perf pov2 done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
