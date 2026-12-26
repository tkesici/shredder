#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; L=/tmp/claude-0/s/767637191183/scratchpad/wf/load-1; G=$S/tools/gpu-run.sh; cd $L; rm -f $L/out/series3.log
for m in patient eager hidden abort; do $G node acc.cjs http://localhost:5196/ $m $L/out/acc3_$m.json > $L/out/acc3_$m.log 2>&1; echo "acc $m exit $?" >> $L/out/series3.log; done
$G node logic_test.cjs 5196 > $L/out/logic3.log 2>&1; echo "logic exit $?" >> $L/out/series3.log
for i in 1 2 3; do
  $G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/s3_cand_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s3_cand_$i.log 2>&1
  $G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/s3_before_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s3_before_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5298/ $L/out/c3_cand_$i.json > $L/out/c3_cand_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5296/ $L/out/c3_before_$i.json > $L/out/c3_before_$i.log 2>&1
  echo "round $i done" >> $L/out/series3.log
done
$G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/sp_cand --steps boot > $L/out/sp_cand.log 2>&1
$G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/sp_before --steps boot > $L/out/sp_before.log 2>&1
mkdir -p $L/out/looks_3; $G node looks.cjs 5196 $L/out/looks_3 > $L/out/looks_3.log 2>&1; echo "looks exit $?" >> $L/out/series3.log
echo ALL DONE >> $L/out/series3.log
