#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; L=/tmp/claude-0/s/767637191183/scratchpad/wf/load-1; G=$S/tools/gpu-run.sh; cd $L; rm -f $L/out/series5.log
$G node acc.cjs http://localhost:5196/ patient $L/out/acc6_patient.json > $L/out/acc6_patient.log 2>&1; echo "acc patient exit $?" >> $L/out/series5.log
$G node acc.cjs http://localhost:5196/ eager $L/out/acc6_eager.json > $L/out/acc6_eager.log 2>&1; echo "acc eager exit $?" >> $L/out/series5.log
for i in 1 2 3; do
  $G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/s5_cand_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s5_cand_$i.log 2>&1
  $G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/s5_before_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s5_before_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5298/ $L/out/c5_cand_$i.json > $L/out/c5_cand_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5296/ $L/out/c5_before_$i.json > $L/out/c5_before_$i.log 2>&1
  echo "round $i done" >> $L/out/series5.log
done
TIER=minimal $G node walkperf.cjs $L/out/walk5_minimal.json 10 4 > $L/out/walk5_minimal.log 2>&1; echo "walk minimal exit $?" >> $L/out/series5.log
TIER=full $G node walkperf.cjs $L/out/walk5_full.json 10 4 > $L/out/walk5_full.log 2>&1; echo "walk full exit $?" >> $L/out/series5.log
mkdir -p $L/out/looks_5; $G node looks.cjs 5196 $L/out/looks_5 > $L/out/looks_5.log 2>&1; echo "looks exit $?" >> $L/out/series5.log
$G node logic_test.cjs 5196 > $L/out/logic5.log 2>&1; echo "logic exit $?" >> $L/out/series5.log
for m in hidden abort switching; do $G node acc.cjs http://localhost:5196/ $m $L/out/acc6_$m.json > $L/out/acc6_$m.log 2>&1; echo "acc $m exit $?" >> $L/out/series5.log; done
$G node mem.cjs 5196 $L/out/mem5_cand.json > $L/out/mem5_cand.log 2>&1; echo "mem exit $?" >> $L/out/series5.log
echo ALL DONE >> $L/out/series5.log
