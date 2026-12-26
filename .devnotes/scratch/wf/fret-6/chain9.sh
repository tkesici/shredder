cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain9.progress; }
$G node change_strip.cjs 5184 fin now "A>F#5,A>Am,E>Am" > fin/strip_now.log 2>&1; P strip_now; sleep 4
$G node change_strip.cjs 5284 fin trunk "A>F#5,A>Am,E>Am" > fin/strip_trunk.log 2>&1; P strip_trunk; sleep 4
$G node chords_views.cjs 5184 fin now alex,devon,chloe,maya > fin/chords_now.log 2>&1; P chords; sleep 4
$G node fp_sizes.cjs 5184 fin both now > fin/sizes_now.log 2>&1; P sizes; sleep 4
$G node fp_rhythm.cjs 5184 fin now > fin/rhythm_now.log 2>&1; P rhythm; sleep 4
$G node gc/s2/runC.cjs 5184 maya acoustic:lead:open acoustic:lead:power acoustic:lead:cross $PWD/C_maya_now.json > C_maya_now.log 2>&1; P runC_maya_now; sleep 4
$G node gc/s2/runC.cjs 5284 maya acoustic:lead:open acoustic:lead:power acoustic:lead:cross $PWD/C_maya_trunk.json > C_maya_trunk.log 2>&1; P runC_maya_trunk; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0 > ../fin/pick_stand.log 2>&1); P pick_stand; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya ibanez fp,tp 0 960 > ../fin/pick_stand_ib.log 2>&1); P pick_stand_ib; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0.5 > ../fin/pick_walk.log 2>&1); P pick_walk; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya ibanez fp,tp 0.5 960 > ../fin/pick_walk_ib.log 2>&1); P pick_walk_ib; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 1 > ../fin/pick_run.log 2>&1); P pick_run; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya ibanez fp,tp 1 960 > ../fin/pick_run_ib.log 2>&1); P pick_run_ib; sleep 4
(cd v && $G node thigh.cjs 5184 > ../fin/thigh.log 2>&1); P thigh; sleep 4
$G node slice_test.cjs 5184 now > fin/slice_now.log 2>&1; P slice_now; sleep 4
$G node slice_test.cjs 5284 trunk > fin/slice_trunk.log 2>&1; P slice_trunk; sleep 4
(cd v && $G node perf6.cjs 5184 now > ../fin/perf6_now.log 2>&1); P perf6a; sleep 4
(cd v && $G node perf6.cjs 5284 trunk > ../fin/perf6_trunk.log 2>&1); P perf6b; sleep 4
(cd v && $G node perf6.cjs 5284 trunk >> ../fin/perf6_trunk.log 2>&1); P perf6c; sleep 4
(cd v && $G node perf6.cjs 5184 now >> ../fin/perf6_now.log 2>&1); P perf6d; sleep 4
$G node clipscan.cjs 5184 alex,devon,chloe,maya strat,acoustic,bass 960 600 > fin/clip_960.log 2>&1; P clip960; sleep 4
$G node clipscan.cjs 5184 chloe,maya strat,bass 360 740 > fin/clip_360.log 2>&1; P clip360; sleep 4
(cd v && $G node leak4.cjs 5184 $PWD/../fin/leak_now.json > ../fin/leak_now.log 2>&1); P leak; sleep 4
(cd v && CAMS=0,1 $G node perf3.cjs $PWD/../fin/perf3.json full 6 4 > ../fin/perf3.log 2>&1); P perf3; sleep 4
$G node logic5.cjs 5184 > fin/logic.log 2>&1; P logic
echo DONE > chain9.done
