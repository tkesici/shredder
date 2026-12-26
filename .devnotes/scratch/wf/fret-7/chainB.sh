#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7
P() { echo "$(date -u +%H:%M:%S) $1" >> chainB.progress; }
$G node slice_alt.cjs 5187 cand > alt2_cand.log 2>&1; P alt2; sleep 4
VIEW=tp $G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/measure.cjs 5187 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7/m/tp_cand.json > m/tp_cand.log 2>&1; P tp_cand; sleep 4
VIEW=fp $G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/measure.cjs 5187 "" "" "" /tmp/claude-0/s/767637191183/scratchpad/wf/fret-7/m/fp_cand.json > m/fp_cand.log 2>&1; P fp_cand; sleep 4
for c in maya chloe alex; do
  case $c in maya) PL="strat:open:2 12string:open:2 ibanez:open:1";; chloe) PL="acoustic:open:2 ibanez:open:2 acoustic:cross:1";; alex) PL="acoustic:open:2 classical:open:2 sunburst:open:1";; esac
  $G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/runC2.cjs 5187 $c C2_${c}_cand.json $PL > C2_${c}_cand.log 2>&1; P C2_${c}_cand; sleep 4
  $G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/runC2.cjs 5287 $c C2_${c}_trunk.json $PL > C2_${c}_trunk.log 2>&1; P C2_${c}_trunk; sleep 4
done
$G node logic5.cjs 5187 > logic/logic_cand.log 2>&1; P logic; sleep 4
$G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/perf6.cjs 5187 cand > perf_cand1.log 2>&1; P perf_c1; sleep 4
$G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/perf6.cjs 5287 trunk > perf_trunk1.log 2>&1; P perf_t1; sleep 4
$G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/perf6.cjs 5187 cand > perf_cand2.log 2>&1; P perf_c2; sleep 4
$G node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/perf6.cjs 5287 trunk > perf_trunk2.log 2>&1; P perf_t2
echo done > chainB.done
