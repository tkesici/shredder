#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review
P() { echo "$(date -u +%H:%M:%S) $1" >> chain2.progress; }
$G node pics2.cjs 5185 cand > pics2_cand.log 2>&1; P pics2_cand; sleep 4
VIEW=tp $G node t/measure.cjs 5185 "" "" "" m/tp_cand.json > m/tp_cand.log 2>&1; P tp_cand; sleep 4
VIEW=tp $G node t/measure.cjs 5285 "" "" "" m/tp_trunk.json > m/tp_trunk.log 2>&1; P tp_trunk; sleep 4
VIEW=fp $G node t/measure.cjs 5185 "" "" "" m/fp_cand.json > m/fp_cand.log 2>&1; P fp_cand; sleep 4
VIEW=fp $G node t/measure.cjs 5285 "" "" "" m/fp_trunk.json > m/fp_trunk.log 2>&1; P fp_trunk; sleep 4
$G node pics2.cjs 5285 trunk > pics2_trunk.log 2>&1; P pics2_trunk; sleep 4
$G node t/logic_test.cjs > logic.log 2>&1; P logic; sleep 4
for c in devon maya chloe alex; do
  case $c in devon) PL="classical:open:2 12string:open:2 sunburst:open:1";; maya) PL="strat:open:2 12string:open:2 ibanez:open:1";; chloe) PL="acoustic:open:2 ibanez:open:2 acoustic:cross:1";; alex) PL="acoustic:open:2 classical:open:2 sunburst:open:1";; esac
  $G node runC2.cjs 5185 $c C2_${c}_cand.json $PL > C2_${c}_cand.log 2>&1; P C2_${c}_cand; sleep 4
  $G node runC2.cjs 5285 $c C2_${c}_trunk.json $PL > C2_${c}_trunk.log 2>&1; P C2_${c}_trunk; sleep 4
done
echo done > chain2.done
