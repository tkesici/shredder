#!/bin/bash
D=/tmp/claude-0/s/767637191183/scratchpad/wf/gate-7a; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
touch $D/queue.done
while true; do
  line=$(grep -v -F -x -f <(sed 's/$//' $D/queue.done) $D/queue.txt | grep -v '^#' | while IFS= read -r l; do n=${l%%|*}; grep -qx "$n" $D/queue.done || { echo "$l"; break; }; done)
  [ -z "$line" ] && { [ -f $D/queue.stop ] && break; sleep 5; continue; }
  name=${line%%|*}; cmd=${line#*|}
  echo "$(date -u +%H:%M:%S) start $name" >> $D/chain.log
  timeout 900 $G $cmd > $D/out/$name.log 2>&1
  echo "$(date -u +%H:%M:%S) end $name rc=$?" >> $D/chain.log
  echo "$name" >> $D/queue.done
  sleep 4
done
