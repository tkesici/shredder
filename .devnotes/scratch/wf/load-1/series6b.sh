#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; L=$S/wf/load-1; G=$S/tools/gpu-run.sh; cd $L
while ! grep -q "ALL DONE" $L/out/series6.log; do sleep 5; done
for p in 5196 5297 5173; do $G node launchdraws.cjs $p > $L/out/launchdraws_$p.log 2>&1; done
$G node bootreport.cjs http://127.0.0.1:5298/ $L/out/bootreport6.jpg > $L/out/bootreport6.log 2>&1
echo ALL DONE > $L/out/series6b.log
