cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain10.progress; }
LIB5_GUITARS=acoustic,sunburst LIB5_CHARS=alex $G node slice_test5.cjs 5184 now > fin2/slice_now.log 2>&1; P slice_now; sleep 4
LIB5_GUITARS=acoustic,sunburst LIB5_CHARS=alex $G node slice_test5.cjs 5284 trunk > fin2/slice_trunk.log 2>&1; P slice_trunk; sleep 4
LIB5_GUITARS=strat $G node chords_views5.cjs 5184 fin2 now alex,devon,chloe,maya > fin2/chords_now.log 2>&1; P chords; sleep 4
LIB5_GUITARS=acoustic LIB5_CHARS=maya $G node gc/s2/runC5.cjs 5184 maya acoustic:lead:open acoustic:lead:power acoustic:lead:cross $PWD/C_maya_now.json > C_maya_now.log 2>&1; P runC_maya_now; sleep 4
LIB5_GUITARS=acoustic LIB5_CHARS=maya $G node gc/s2/runC5.cjs 5284 maya acoustic:lead:open acoustic:lead:power acoustic:lead:cross $PWD/C_maya_trunk.json > C_maya_trunk.log 2>&1; P runC_maya_trunk; sleep 4
LIB5_GUITARS=bass $G node fp_sizes5.cjs 5184 fin2 both now > fin2/sizes_now.log 2>&1; P sizes; sleep 4
LIB5_GUITARS=strat,acoustic,bass $G node clipscan5.cjs 5184 alex,devon,chloe,maya strat,acoustic,bass 960 600 > fin2/clip_960.log 2>&1; P clip960; sleep 4
LIB5_GUITARS=strat,bass LIB5_CHARS=alex,chloe,maya $G node clipscan5.cjs 5184 chloe,maya strat,bass 360 740 > fin2/clip_360.log 2>&1; P clip360
echo DONE > chain10.done
