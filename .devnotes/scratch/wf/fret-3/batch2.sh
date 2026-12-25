#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-3
$S/tools/gpu-run.sh node shown.cjs 5184 alex,devon,chloe,maya > shown_d.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots5 open,chars > shots5.log 2>&1
$S/tools/gpu-run.sh node measure_fp.cjs 5184 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass "" $S/wf/fret-3/m_fp2.json > m_fp2.log 2>&1
$S/tools/gpu-run.sh node clipscan.cjs 5184 alex,devon,chloe,maya strat,acoustic > clipscan2.log 2>&1
$S/tools/gpu-run.sh node pick.cjs 5184 alex strat > pick_fp2.log 2>&1
echo done > batch2.done
