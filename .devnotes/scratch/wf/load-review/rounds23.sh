#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-review
$S/tools/gpu-run.sh $R/round.sh 2 "trunk base cand"
$S/tools/gpu-run.sh $R/round.sh 3 "base cand trunk"
