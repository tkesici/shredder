#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/gate-4a
while pgrep -f "node jobB2.cjs" > /dev/null; do sleep 2; done
echo "done B2 (second chain stopped) $(date +%T)" >> chain.log; sleep 3
run() { name=$1; shift; echo "start $name $(date +%T)" >> chain.log; timeout 580 $S/tools/gpu-run.sh node "$@" > $name.log 2>&1; echo "done $name exit $? $(date +%T)" >> chain.log; sleep 3; }
run C1 jobC.cjs alex devon
run D jobD.cjs
run E jobE.cjs
run C2 jobC.cjs chloe maya
run F jobF.cjs
echo ALLDONE >> chain.log
