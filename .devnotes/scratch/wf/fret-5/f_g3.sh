cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-5; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
while ! grep -q DONE f_g2.progress 2>/dev/null; do sleep 5; done
$G node perf6.cjs 5187 now > perf6_now.log 2>&1
$G node perf6.cjs 5287 trunk > perf6_trunk.log 2>&1
$G node perf6.cjs 5187 now >> perf6_now.log 2>&1
$G node perf6.cjs 5287 trunk >> perf6_trunk.log 2>&1
echo DONE > f_g3.progress
