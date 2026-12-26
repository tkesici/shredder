#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/gate-4a
job() { name=$1; shift; echo "start $name $(date +%T)" >> chain.log; timeout 420 node "$@" > $name.log 2>&1; echo "done $name exit $? $(date +%T)" >> chain.log; }
export -f job
echo "queue group1 $(date +%T)" >> chain.log
$S/tools/gpu-run.sh bash -c 'job B2 jobB2.cjs; job C1 jobC.cjs alex devon; job D jobD.cjs'
sleep 4
echo "queue group2 $(date +%T)" >> chain.log
$S/tools/gpu-run.sh bash -c 'job E jobE.cjs; job C2 jobC.cjs chloe maya; job F jobF.cjs'
echo ALLDONE >> chain.log
