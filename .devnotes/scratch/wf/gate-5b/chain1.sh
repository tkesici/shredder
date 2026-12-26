#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b; R=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
cd $G/t
$R node prodcheck.cjs http://localhost:5379/ $G/out/prod > $G/prod.log 2>&1; echo "prod $(date -u +%T)" >> $G/progress.log; sleep 4
for i in 1 2 3; do
  for m in hold spin; do
    if [ $((i % 2)) = 1 ]; then order="cand trunk"; else order="trunk cand"; fi
    for bld in $order; do
      if [ $bld = cand ]; then port=5379; else port=5479; fi
      $R node boot5.cjs http://localhost:$port/ $G/dist_$bld $G/out/boot_${bld}_${m}_$i.json $m >> $G/boot.log 2>&1; echo "boot $bld $m $i $(date -u +%T)" >> $G/progress.log; sleep 3
    done
  done
done
$R node logic_test.cjs 5179 > $G/logic.log 2>&1; echo "logic $(date -u +%T)" >> $G/progress.log
