#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
R=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
P() { echo "$1 done $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/progress.log; sleep 4; }
while pgrep -f chain1.sh > /dev/null; do sleep 2; done
$R node viewsA.cjs 5179 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vA_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vA_cand.log 2>&1; P vA_cand
$R node viewsA.cjs 5279 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vA_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vA_trunk.log 2>&1; P vA_trunk
$R node gap.cjs 5179 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/gap_cand.log 2>&1; P gap_cand
$R node gap.cjs 5279 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/gap_trunk.log 2>&1; P gap_trunk
$R node measure.cjs 5179 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/m_cand.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/m_cand.log 2>&1; P m_cand
$R node measure.cjs 5279 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/m_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/m_trunk.log 2>&1; P m_trunk
$R node viewsB.cjs 5179 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vB_cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vB_cand.log 2>&1; P vB_cand
$R node viewsB.cjs 5279 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/vB_trunk > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/vB_trunk.log 2>&1; P vB_trunk
$R node leak4.cjs 5179 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/leak_cand.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/leak_cand.log 2>&1; P leak_cand
$R node leak4.cjs 5279 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/leak_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/leak_trunk.log 2>&1; P leak_trunk
CAMS=0 $R node perf3.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/perf.json full 6 6 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf.log 2>&1; P perf
$R node perf6.cjs 5179 cand > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf6.log 2>&1; P perf6a
$R node perf6.cjs 5279 trunk >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf6.log 2>&1; P perf6b
$R node perf6.cjs 5279 trunk >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf6.log 2>&1; P perf6c
$R node perf6.cjs 5179 cand >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/perf6.log 2>&1; P perf6d
$R node boot3.cjs 5179 5279 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/boot.log 2>&1; P boot1
$R node boot3.cjs 5279 5179 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/boot.log 2>&1; P boot2
$R node pick5.cjs 5179 alex,chloe strat,bass tp 1 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/pick_run.log 2>&1; P pick_run
