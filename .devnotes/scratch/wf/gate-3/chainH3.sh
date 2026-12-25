#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/t
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views_fest.cjs 5177 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/fest_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/fest_cand.log 2>&1; echo "fest cand done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
sleep 6
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node views_fest.cjs 5277 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/out/fest_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/fest_trunk.log 2>&1; echo "fest trunk done $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-3/progress.log
