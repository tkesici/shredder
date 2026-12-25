#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-3
$S/tools/gpu-run.sh node pick.cjs 5184 alex strat > pick_fp.log 2>&1
$S/tools/gpu-run.sh node clipscan.cjs 5184 alex,devon,chloe,maya strat,acoustic > clipscan.log 2>&1
$S/tools/gpu-run.sh node measure_fp.cjs 5184 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass "" $S/wf/fret-3/m_fp.json > m_fp.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots4 guitars1,guitars2 > shots4.log 2>&1
$S/tools/gpu-run.sh node tp.cjs tp1 5184 now 5284 trunk > tp1.log 2>&1
$S/tools/gpu-run.sh node logic_test.cjs > logic.log 2>&1
echo done > batch1.done
