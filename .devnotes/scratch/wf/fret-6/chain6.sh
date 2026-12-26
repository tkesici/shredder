cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/v; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
$G node perf6.cjs 5184 now > ../perf6b_now.log 2>&1; sleep 3
$G node perf6.cjs 5284 trunk > ../perf6b_trunk.log 2>&1; sleep 3
$G node perf6.cjs 5284 trunk >> ../perf6b_trunk.log 2>&1; sleep 3
$G node perf6.cjs 5184 now >> ../perf6b_now.log 2>&1; sleep 3
$G node perf6.cjs 5184 now >> ../perf6b_now.log 2>&1; sleep 3
$G node perf6.cjs 5284 trunk >> ../perf6b_trunk.log 2>&1
