#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; T=/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5
P() { echo "$(date -u +%H:%M:%S) $1" >> progress; }
bash /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/chainR2.sh h3 head; P r2
VIEW=tp $G node $T/measure.cjs 5188 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/tp_head.json > tp_head.log 2>&1; P tp_head; sleep 3
VIEW=fp $G node $T/measure.cjs 5188 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/fp_head.json > fp_head.log 2>&1; P fp_head; sleep 3
VIEW=tp $G node $T/measure.cjs 5288 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/tp_trunk.json > tp_trunk.log 2>&1; P tp_trunk; sleep 3
VIEW=fp $G node $T/measure.cjs 5288 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/fp_trunk.json > fp_trunk.log 2>&1; P fp_trunk; sleep 3
$G node fp_sizes5.cjs 5188 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/sizes both head > sizes.log 2>&1; P sizes; sleep 3
$G node logic5.cjs 5188 > logic/logic.log 2>&1; P logic; sleep 3
$G node $T/leak4.cjs 5188 /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/leak.json > leak.log 2>&1; P leak; sleep 3
$G node perf5.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/perf_a.json full,minimal > perf_a.log 2>&1; P perf_a; sleep 3
REV=1 $G node perf5.cjs /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/r5/perf_b.json full,minimal > perf_b.log 2>&1; P perf_b
echo done >> progress
