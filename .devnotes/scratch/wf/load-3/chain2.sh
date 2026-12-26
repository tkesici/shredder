#!/bin/bash
# The closing run on the final tree, one browser job after the other.
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-3; G=$S/tools/gpu-run.sh; O=$R/out
job() { echo "== $1 $(date -u +%H:%M:%S)"; shift; "$@" 2>&1 | grep -v "^\[pid\|GL Driver\|^$" | tail -${TAILN:-25}; sleep 4; }
job "round 1 held"    $G $R/round.sh 1 "cand trunk base"
job "round 1 spinner" $G $R/roundS.sh 1 "cand trunk base"
job "round 2 held"    $G $R/round.sh 2 "trunk base cand"
job "round 2 spinner" $G $R/roundS.sh 2 "trunk base cand"
job "round 3 held"    $G $R/round.sh 3 "base cand trunk"
job "round 3 spinner" $G $R/roundS.sh 3 "base cand trunk"
job "10 Mbit cand"  $G node $R/boot.cjs http://127.0.0.1:5398/ $O/n10_cand.json '{"throttle":{"down":10000000,"latency":40}}'
job "10 Mbit trunk" $G node $R/boot.cjs http://127.0.0.1:5498/ $O/n10_trunk.json '{"throttle":{"down":10000000,"latency":40}}'
echo "== series done $(date -u +%H:%M:%S)"; node $R/sum.cjs
job "ltframes cand" $G node $R/ltframes.cjs http://127.0.0.1:5398/ $O/lt_cand.json
job "tour full alex"     $G node $R/tour.cjs "http://127.0.0.1:5398/" $O/t_full_alex.json patient alex
job "tour minimal devon" $G node $R/tour.cjs "http://127.0.0.1:5398/?quality=minimal" $O/t_min_devon.json patient devon
job "tour reduced chloe" $G node $R/tour.cjs "http://127.0.0.1:5398/?quality=reduced" $O/t_red_chloe.json patient chloe
TOUR_VENUES=hall,club TOUR_GUITARS=sunburst,ibanez job "tour eager maya" $G node $R/tour.cjs "http://127.0.0.1:5398/" $O/t_eager_maya.json eager maya
echo "== part A done $(date -u +%H:%M:%S)"
job "looks cand"  $G node $R/looks.cjs 5198 cand
job "looks trunk" $G node $R/looks.cjs 5298 trunk
job "mem"         $G node $R/mem.cjs 5198
job "hiddenmid"   $G node $R/robust.cjs 5198 hiddenmid
job "crowd 2"     $G node $R/robust.cjs 5198 crowd 2
job "pickfail 5"  $G node $R/robust.cjs 5198 pickfail 5
job "rapid"       $G node $R/robust.cjs 5198 rapid
job "draws cand"  $G node $R/draws.cjs http://127.0.0.1:5398/
job "draws trunk" $G node $R/draws.cjs http://127.0.0.1:5498/
job "draws base"  $G node $R/draws.cjs http://127.0.0.1:5190/
job "tier switch dev" $G node $R/tour.cjs "http://localhost:5198/" $O/t_tiers_dev.json patient alex tiers
TAILN=12 job "logic" $G node $R/logic_test.cjs 5198
echo "== chain2 done $(date -u +%H:%M:%S)"
