#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-3
$S/tools/gpu-run.sh node logic_test.cjs > logic3.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots8 views,modes > shots8.log 2>&1
$S/tools/gpu-run.sh node tp.cjs tp2 5184 now 5284 trunk > tp2.log 2>&1
echo done > batch4.done
