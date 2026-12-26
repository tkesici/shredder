#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-review; G=$S/tools/gpu-run.sh
echo "== eager tour"; TOUR_VENUES=hall,club TOUR_GUITARS=sunburst,ibanez $G node $R/tour.cjs "http://127.0.0.1:5198/" $R/out/t_eager_maya.json eager maya
echo "== mem"; $G node $R/mem.cjs 5197
echo "== looks cand"; $G node $R/looks.cjs 5197 cand
echo "== looks trunk"; $G node $R/looks.cjs 5297 trunk
echo "== looks base"; $G node $R/looks.cjs 5173 base
echo "== 10 Mbit"; $G bash -c "node $R/boot.cjs http://127.0.0.1:5198/ $R/out/n10_cand.json '{\"throttle\":{\"down\":10000000,\"latency\":40}}'; node $R/boot.cjs http://127.0.0.1:5298/ $R/out/n10_trunk.json '{\"throttle\":{\"down\":10000000,\"latency\":40}}'"
echo "== 1.5 Mbit"; $G node $R/boot.cjs http://127.0.0.1:5198/ $R/out/n15_cand.json "{\"throttle\":{\"down\":1500000,\"latency\":80},\"shots\":[1500,6000,20000],\"shotPrefix\":\"$R/out/n15_cand\"}"
$G node $R/boot.cjs http://127.0.0.1:5298/ $R/out/n15_trunk.json "{\"throttle\":{\"down\":1500000,\"latency\":80},\"shots\":[1500,6000,20000],\"shotPrefix\":\"$R/out/n15_trunk\"}"
echo "== boot report"; $G node $R/visual.cjs "http://127.0.0.1:5198/?boot=1" $R/out/br boot
echo "== thumbs"; $G node $R/thumbs.cjs 5197
echo "== venuedup"; $G node $R/robust.cjs 5197 venuedup
echo "== tier switch dev"; $G node $R/tour.cjs "http://localhost:5197/" $R/out/t_tiers_dev.json patient alex tiers
echo "== merged"; $G node $R/tour.cjs "http://localhost:5397/" $R/out/t_merged.json patient alex tiers
echo "== chain done"
