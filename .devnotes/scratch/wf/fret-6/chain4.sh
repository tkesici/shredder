cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
$G node slice_test.cjs 5184 now > slice_now.log 2>&1; sleep 4
$G node slice_test.cjs 5284 trunk > slice_trunk.log 2>&1
echo DONE > chain4.done
