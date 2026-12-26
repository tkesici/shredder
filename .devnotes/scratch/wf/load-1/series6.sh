#!/bin/bash
# Final verification on the merged tree (trunk fa1ec34 merged in). before = trunk fa1ec34 (5296 static, 5297 dev), base = f29fe67 (5190).
S=/tmp/claude-0/s/767637191183/scratchpad; L=$S/wf/load-1; G=$S/tools/gpu-run.sh; cd $L; rm -f $L/out/series6.log
$G node acc.cjs http://localhost:5196/ patient $L/out/acc7_patient.json > $L/out/acc7_patient.log 2>&1; echo "acc patient exit $?" >> $L/out/series6.log
$G node acc.cjs http://localhost:5196/ eager $L/out/acc7_eager.json > $L/out/acc7_eager.log 2>&1; echo "acc eager exit $?" >> $L/out/series6.log
for m in hidden abort switching; do $G node acc.cjs http://localhost:5196/ $m $L/out/acc7_$m.json > $L/out/acc7_$m.log 2>&1; echo "acc $m exit $?" >> $L/out/series6.log; done
$G node logic_test.cjs 5196 > $L/out/logic6.log 2>&1; echo "logic exit $?" >> $L/out/series6.log
$G node mem.cjs 5196 $L/out/mem6_cand.json > $L/out/mem6_cand.log 2>&1; echo "mem exit $?" >> $L/out/series6.log
mkdir -p $L/out/looks_6 $L/out/looks_trunk; $G node looks.cjs 5196 $L/out/looks_6 > $L/out/looks_6.log 2>&1; echo "looks cand exit $?" >> $L/out/series6.log
$G node looks.cjs 5297 $L/out/looks_trunk > $L/out/looks_trunk.log 2>&1; echo "looks trunk exit $?" >> $L/out/series6.log
for i in 1 2 3; do
  for b in cand:5298 before:5296 base:5190; do
    n=${b%%:*}; p=${b##*:}
    $G node $L/run.cjs --url http://127.0.0.1:$p/ --out $L/out/s6_${n}_$i --steps boot --opts '{"noSpinner":true}' > $L/out/s6_${n}_$i.log 2>&1
    $G node click.cjs http://127.0.0.1:$p/ $L/out/c6_${n}_$i.json > $L/out/c6_${n}_$i.log 2>&1
  done
  echo "round $i done" >> $L/out/series6.log
done
$G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/t6_cand --steps boot --opts '{"noSpinner":true}' --mbit 10 --rtt 40 > $L/out/t6_cand.log 2>&1
$G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/t6_before --steps boot --opts '{"noSpinner":true}' --mbit 10 --rtt 40 > $L/out/t6_before.log 2>&1
echo "throttled done" >> $L/out/series6.log
$G node $L/run.cjs --url http://127.0.0.1:5298/ --out $L/out/sp6_cand --steps boot > $L/out/sp6_cand.log 2>&1
$G node $L/run.cjs --url http://127.0.0.1:5296/ --out $L/out/sp6_before --steps boot > $L/out/sp6_before.log 2>&1
$G node bootshot.cjs http://127.0.0.1:5298/ $L/out/boot6_cand.jpg > $L/out/boot6_cand.log 2>&1
$G node bootshot.cjs http://127.0.0.1:5296/ $L/out/boot6_before.jpg > $L/out/boot6_before.log 2>&1
echo "spinner done" >> $L/out/series6.log
TIER=minimal $G node walkperf.cjs $L/out/walk6_minimal.json 10 4 > $L/out/walk6_minimal.log 2>&1; echo "walk minimal exit $?" >> $L/out/series6.log
TIER=full $G node walkperf.cjs $L/out/walk6_full.json 10 4 > $L/out/walk6_full.log 2>&1; echo "walk full exit $?" >> $L/out/series6.log
echo ALL DONE >> $L/out/series6.log
