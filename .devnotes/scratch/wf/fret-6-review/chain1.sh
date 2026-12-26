#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review
$G node pics.cjs 5185 cand full > pics_cand.log 2>&1; sleep 4
$G node runC.cjs 5185 chloe C_chloe_cand.json acoustic:open:2 acoustic:cross:2 acoustic:open:1 > C_chloe_cand.log 2>&1; sleep 4
$G node runC.cjs 5285 chloe C_chloe_trunk.json acoustic:open:2 acoustic:cross:2 acoustic:open:1 > C_chloe_trunk.log 2>&1; sleep 4
$G node pics.cjs 5285 trunk base > pics_trunk.log 2>&1; sleep 4
$G node runC.cjs 5185 devon C_devon_cand.json classical:open:2 12string:open:2 > C_devon_cand.log 2>&1; sleep 4
$G node runC.cjs 5285 devon C_devon_trunk.json classical:open:2 12string:open:2 > C_devon_trunk.log 2>&1; sleep 4
echo chain1 done > chain1.done
