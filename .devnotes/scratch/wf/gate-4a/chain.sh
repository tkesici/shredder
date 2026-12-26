#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/gate-4a
run() { name=$1; shift; echo "start $name $(date +%T)" >> chain.log; timeout 560 $S/tools/gpu-run.sh node "$@" > $name.log 2>&1; echo "done $name exit $? $(date +%T)" >> chain.log; sleep 3; }
run B jobB.cjs
run C1 jobC.cjs alex devon
run C2 jobC.cjs chloe maya
run D jobD.cjs
run E jobE.cjs
run F jobF.cjs
echo ALLDONE >> chain.log
