cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date -u +%H:%M:%S) $1" >> chain11.progress; }
F=/home/user/shredder/.claude/worktrees/wf_c7b1c7dc-751-1/src/game/FrettingHand.ts
setcl() { sed -i -E "s/^const CHANGE_CLEARANCE = [0-9.]+;/const CHANGE_CLEARANCE = $1;/; s/^const CHANGE_CLEARANCE_ROUND_EDGE = [0-9.]+;/const CHANGE_CLEARANCE_ROUND_EDGE = $2;/" $F; }
runc() { LIB5_GUITARS=$3 LIB5_CHARS=$2 $G node gc/s2/runC5.cjs $1 $2 $3:lead:open $3:lead:power $3:lead:cross $PWD/C_$2_$4.json > C_$2_$4.log 2>&1; P "runC $2 $3 $4"; sleep 4; }
until [ -f chain10.done ]; do sleep 5; done; sleep 4
runc 5284 chloe classical trunk
runc 5184 chloe classical v3
setcl 0.001 0.001
runc 5184 maya acoustic v1
runc 5184 chloe classical v1
setcl 0.002 0.002
runc 5184 maya acoustic v2
runc 5184 chloe classical v2
setcl 0.002 0.001
echo DONE > chain11.done
