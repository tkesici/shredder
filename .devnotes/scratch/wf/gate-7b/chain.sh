#!/bin/bash
while true; do
  n=$(ls /tmp/claude-0/s/767637191183/scratchpad/wf/gate-7b/q/*.sh 2>/dev/null | sort | head -1)
  if [ -z "$n" ]; then [ -f /tmp/claude-0/s/767637191183/scratchpad/wf/gate-7b/q/END ] && exit 0; sleep 3; continue; fi
  echo "start $(basename $n) $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-7b/progress.log
  /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh bash $n
  echo "done $(basename $n) $(date -u +%T) exit $?" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-7b/progress.log
  mv $n $n.done; sleep 4
done
