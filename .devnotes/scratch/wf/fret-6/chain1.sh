cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
$G node clipscan.cjs 5184 alex,chloe,maya strat,bass 360 740 > clip_360.log 2>&1; sleep 5
$G node clipscan.cjs 5184 alex,devon,maya bass 960 600 > clip_bass960.log 2>&1; sleep 5
$G node clipscan.cjs 5184 devon,maya classical,bass 768 1024 > clip_768.log 2>&1
echo DONE > chain1.done
