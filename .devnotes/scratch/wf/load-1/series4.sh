#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; L=/tmp/claude-0/s/767637191183/scratchpad/wf/load-1; G=$S/tools/gpu-run.sh; cd $L; rm -f $L/out/series4.log
$G node acc.cjs http://localhost:5196/ patient $L/out/acc5_patient.json > $L/out/acc5_patient.log 2>&1; echo "acc patient exit $?" >> $L/out/series4.log
$G node acc.cjs http://localhost:5196/ eager $L/out/acc5_eager.json > $L/out/acc5_eager.log 2>&1; echo "acc eager exit $?" >> $L/out/series4.log
for i in 1 2 3; do
  $G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/s4_cand_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s4_cand_$i.log 2>&1
  $G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/s4_before_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s4_before_$i.log 2>&1
  echo "round $i done" >> $L/out/series4.log
done
mkdir -p $L/out/looks_4; $G node looks.cjs 5196 $L/out/looks_4 > $L/out/looks_4.log 2>&1; echo "looks exit $?" >> $L/out/series4.log
TIER=full $G node walkperf.cjs $L/out/walk_full.json 10 4 > $L/out/walk_full.log 2>&1; echo "walk full exit $?" >> $L/out/series4.log
$G node logic_test.cjs 5196 > $L/out/logic4.log 2>&1; echo "logic exit $?" >> $L/out/series4.log
echo ALL DONE >> $L/out/series4.log
