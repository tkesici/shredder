#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-review
$S/tools/gpu-run.sh $R/roundS.sh 1 "cand trunk base"
$S/tools/gpu-run.sh $R/roundS.sh 2 "trunk base cand"
$S/tools/gpu-run.sh $R/roundS.sh 3 "base cand trunk"
