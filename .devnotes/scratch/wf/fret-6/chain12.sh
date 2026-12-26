cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain12.progress; }
T=$1
runc() { LIB5_GUITARS=$3 LIB5_CHARS=$2 $G node gc/s2/runC5.cjs $1 $2 $3:lead:open $3:lead:power $3:lead:cross $PWD/C_$2_$4.json > C_$2_$4.log 2>&1; P "runC $2 $3 $4"; sleep 4; }
./mfull.sh $T > mfull_$T.out 2>&1; P mfull; sleep 4
runc 5184 maya acoustic $T
runc 5184 chloe classical $T
runc 5184 alex strat $T
echo DONE > chain12.done
