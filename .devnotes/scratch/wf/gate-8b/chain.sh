#!/bin/bash
Q=/tmp/claude-0/s/767637191183/scratchpad/wf/gate-8b/q
while true; do
  n=$(ls $Q/*.sh 2>/dev/null | sort | head -1)
  if [ -z "$n" ]; then [ -f $Q/END ] && exit 0; sleep 3; continue; fi
  echo "start $(basename $n) $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-8b/progress.log
  /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh bash $n
  echo "done $(basename $n) $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-8b/progress.log
  mv $n $n.done; sleep 4
done
