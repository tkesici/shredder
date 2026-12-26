cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain8.progress; }
./mfull.sh $1 > mfull_$1.out 2>&1; P mfull; sleep 4
$G node gc/s2/runC.cjs 5184 alex strat:lead:open strat:lead:power strat:lead:cross $PWD/C_$1.json > C_$1.log 2>&1; P runC; sleep 2
echo DONE > chain8.done
