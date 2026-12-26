cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain13.progress; }
mkdir -p fin3
./mfull.sh fin > mfull_fin.out 2>&1; P mfull; sleep 4
LIB5_GUITARS=acoustic,sunburst LIB5_CHARS=alex $G node slice_slow5.cjs 5184 now_20fps > fin3/slice_slow_now.log 2>&1; P slice_slow; sleep 4
LIB5_GUITARS=acoustic,sunburst LIB5_CHARS=alex $G node slice_test5.cjs 5184 now > fin3/slice_now.log 2>&1; P slice_now; sleep 4
$G node logic5.cjs 5184 > fin3/logic.log 2>&1; P logic; sleep 4
LIB5_GUITARS=strat $G node chords_views5.cjs 5184 fin3 now alex,devon,chloe,maya > fin3/chords_now.log 2>&1; P chords; sleep 4
LIB5_GUITARS=strat LIB5_CHARS=alex $G node change_strip5.cjs 5184 fin3 now "A>F#5,A>Am,E>Am" > fin3/strip_now.log 2>&1; P strip_now; sleep 4
(cd v && $G node perf6.cjs 5184 now > ../fin3/perf6_now.log 2>&1); P perf6a; sleep 4
(cd v && $G node perf6.cjs 5284 trunk > ../fin3/perf6_trunk.log 2>&1); P perf6b; sleep 4
(cd v && $G node perf6.cjs 5284 trunk >> ../fin3/perf6_trunk.log 2>&1); P perf6c; sleep 4
(cd v && $G node perf6.cjs 5184 now >> ../fin3/perf6_now.log 2>&1); P perf6d; sleep 4
(cd v && $G node pick5.cjs 5184 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0.5 > ../fin3/pick_walk.log 2>&1); P pick_walk; sleep 4
(cd v && $G node leak4.cjs 5184 $PWD/../fin3/leak_now.json > ../fin3/leak_now.log 2>&1); P leak
echo DONE > chain13.done
