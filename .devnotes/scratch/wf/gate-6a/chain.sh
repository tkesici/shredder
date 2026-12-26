#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/wf/gate-6a
RUN=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
i=0
while true; do
  n=$(wc -l < $G/queue.txt)
  if [ $i -lt $n ]; then
    i=$((i+1)); job=$(sed -n "${i}p" $G/queue.txt)
    [ -z "$job" ] && continue
    name=$(echo "$job" | tr ' /' '__')
    echo "$(date -u +%H:%M:%S) START $job" >> $G/chain.log
    (cd $G && timeout 1500 $RUN node $job > $G/out/log_$name.txt 2>&1)
    echo "$(date -u +%H:%M:%S) END $job rc=$?" >> $G/chain.log
    sleep 4
  else
    [ -f $G/queue.done ] && exit 0
    sleep 3
  fi
done
