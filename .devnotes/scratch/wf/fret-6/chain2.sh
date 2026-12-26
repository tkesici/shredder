cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
$G node clipscan.cjs 5184 chloe,maya strat,bass 360 740 > clip_360b.log 2>&1; sleep 4
$G node logic_test.cjs > logic1.log 2>&1
echo DONE > chain2.done
