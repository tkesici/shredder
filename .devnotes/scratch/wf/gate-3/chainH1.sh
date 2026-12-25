#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node mem3.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/mem_cand.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/mem_cand.log 2>&1; echo "mem cand done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node mem3.cjs 5277 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/mem_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/mem_trunk.log 2>&1; echo "mem trunk done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node cull.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/cullB2.json B > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/cullB2.log 2>&1; echo "cullB2 done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node perf3.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/perf_low.json reduced,minimal 6 2 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/perf_low.log 2>&1; echo "perf low done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
