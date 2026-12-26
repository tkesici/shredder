cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain5.progress; }
$G node gc/s2/runC.cjs 5284 alex strat:lead:open strat:lead:power strat:lead:cross $PWD/C_trunk.json > C_trunk.log 2>&1; P runC_trunk; sleep 4
$G node gc/s2/runC.cjs 5184 alex strat:lead:open strat:lead:power strat:lead:cross $PWD/C_final.json > C_final.log 2>&1; P runC_now; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0 > ../pick_stand.log 2>&1); P pick_stand; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya ibanez fp,tp 0 960 > ../pick_stand_ib.log 2>&1); P pick_stand_ib; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0.5 > ../pick_walk.log 2>&1); P pick_walk; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya ibanez fp,tp 0.5 960 > ../pick_walk_ib.log 2>&1); P pick_walk_ib; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 1 > ../pick_run.log 2>&1); P pick_run; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya ibanez fp,tp 1 960 > ../pick_run_ib.log 2>&1); P pick_run_ib; sleep 4
(cd v && $G node thigh.cjs 5184 > ../thigh.log 2>&1); P thigh; sleep 4
(cd v && $G node perf6.cjs 5184 now > ../perf6_now.log 2>&1); P perf6a; sleep 4
(cd v && $G node perf6.cjs 5284 trunk > ../perf6_trunk.log 2>&1); P perf6b; sleep 4
(cd v && $G node perf6.cjs 5284 trunk >> ../perf6_trunk.log 2>&1); P perf6c; sleep 4
(cd v && $G node perf6.cjs 5184 now >> ../perf6_now.log 2>&1); P perf6d; sleep 4
$G node clipscan.cjs 5184 alex,devon,chloe,maya strat,acoustic,bass 960 600 > clip_960.log 2>&1; P clip960; sleep 4
(cd v && $G node leak4.cjs 5184 $PWD/../leak_now.json > ../leak_now.log 2>&1); P leak; sleep 4
(cd v && CAMS=0,1 $G node perf3.cjs $PWD/../perf3.json full 6 4 > ../perf3.log 2>&1); P perf3
echo DONE > chain5.done
