#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-review
$S/tools/gpu-run.sh node $R/tour.cjs "http://127.0.0.1:5198/" $R/out/t_full_alex.json patient alex
$S/tools/gpu-run.sh node $R/tour.cjs "http://127.0.0.1:5198/?quality=minimal" $R/out/t_min_devon.json patient devon
$S/tools/gpu-run.sh node $R/tour.cjs "http://127.0.0.1:5198/?quality=reduced" $R/out/t_red_chloe.json patient chloe
