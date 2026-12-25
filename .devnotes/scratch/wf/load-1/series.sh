#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; L=/tmp/claude-0/s/767637191183/scratchpad/wf/load-1; T=/tmp/claude-0/s/767637191183/scratchpad/wf/loadaudit; G=$S/tools/gpu-run.sh; cd $L
for m in eager switching abort hidden; do $G node acc.cjs http://localhost:5196/ $m $L/out/acc_$m.json > $L/out/acc_$m.log 2>&1; echo "acc $m exit $?" >> $L/out/series.log; done
$G node logic_test.cjs 5196 > $L/out/logic.log 2>&1; echo "logic exit $?" >> $L/out/series.log
for i in 1 2 3; do
  $G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/s_cand_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s_cand_$i.log 2>&1
  $G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/s_before_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s_before_$i.log 2>&1
  $G node $L/run.cjs --url http://127.0.0.1:5190/ --out $L/out/s_base_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s_base_$i.log 2>&1
  echo "boot round $i done" >> $L/out/series.log
done
for i in 1 2 3; do
  $G node click.cjs http://127.0.0.1:5298/ $L/out/c_cand_$i.json > $L/out/c_cand_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5296/ $L/out/c_before_$i.json > $L/out/c_before_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5190/ $L/out/c_base_$i.json > $L/out/c_base_$i.log 2>&1
  echo "click round $i done" >> $L/out/series.log
done
$G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/t_cand --steps boot --opts '{"noSpinner":true}' --mbit 10 --rtt 40 > $L/out/t_cand.log 2>&1
$G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/t_before --steps boot --opts '{"noSpinner":true}' --mbit 10 --rtt 40 > $L/out/t_before.log 2>&1
echo "throttled done" >> $L/out/series.log
$G node acc.cjs http://localhost:5196/ patient $L/out/acc_patient.json > $L/out/acc_patient.log 2>&1; echo "acc patient exit $?" >> $L/out/series.log
echo ALL DONE >> $L/out/series.log
