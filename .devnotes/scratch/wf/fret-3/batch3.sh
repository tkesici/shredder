#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-3
$S/tools/gpu-run.sh node clipscan.cjs 5184 alex,devon,chloe,maya strat,acoustic > clipscan3.log 2>&1
$S/tools/gpu-run.sh node pick.cjs 5184 alex strat > pick_fp3.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots6 open,power,chars,views,modes > shots6.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots6 guitars1,guitars2 > shots6g.log 2>&1
$S/tools/gpu-run.sh node shown.cjs 5184 alex,devon,chloe,maya > shown_e.log 2>&1
$S/tools/gpu-run.sh node measure.cjs 5184 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass "" $S/wf/fret-3/m_tp.json > m_tp.log 2>&1
$S/tools/gpu-run.sh node logic_test.cjs > logic2.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots7 one full club > shots7a.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots7 one full festival > shots7b.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots7 one reduced hall > shots7c.log 2>&1
$S/tools/gpu-run.sh node pov_shots.cjs 5184 shots7 one minimal hall > shots7d.log 2>&1
echo done > batch3.done
