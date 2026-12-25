#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; L=/tmp/claude-0/s/767637191183/scratchpad/wf/load-1; G=$S/tools/gpu-run.sh; cd $L; rm -f $L/out/series2.log
$G node acc.cjs http://localhost:5196/ eager $L/out/acc2_eager.json > $L/out/acc2_eager.log 2>&1; echo "acc eager exit $?" >> $L/out/series2.log
$G node acc.cjs http://localhost:5196/ switching $L/out/acc2_switching.json $L/out/acc2_switching.jpg > $L/out/acc2_switching.log 2>&1; echo "acc switching exit $?" >> $L/out/series2.log
for i in 1 2 3; do
  $G node click.cjs http://127.0.0.1:5298/ $L/out/c2_cand_$i.json > $L/out/c2_cand_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5296/ $L/out/c2_before_$i.json > $L/out/c2_before_$i.log 2>&1
  $G node click.cjs http://127.0.0.1:5190/ $L/out/c2_base_$i.json > $L/out/c2_base_$i.log 2>&1
  echo "click round $i done" >> $L/out/series2.log
done
for i in 1 2 3; do
  $G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/s2_cand_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s2_cand_$i.log 2>&1
  $G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/s2_before_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s2_before_$i.log 2>&1
  echo "boot round $i done" >> $L/out/series2.log
done
$G node mem.cjs 5196 $L/out/mem_cand.json > $L/out/mem_cand.log 2>&1; echo "mem exit $?" >> $L/out/series2.log
$G node mem.cjs 5297 $L/out/mem_before.json > $L/out/mem_before.log 2>&1; echo "mem before exit $?" >> $L/out/series2.log
echo ALL DONE >> $L/out/series2.log
