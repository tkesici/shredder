#!/bin/bash
# Semaphore for software-GL browser sessions: at most 2 run at once on this 4-core machine.
# usage: gpu-run.sh <command> [args...]     e.g.  gpu-run.sh node myshot.cjs out/
D=/tmp/claude-0/s/767637191183/scratchpad/tools
while true; do
  for i in 1 2; do
    exec {fd}>"$D/slot$i.lock"
    if flock -n "$fd"; then "$@"; exit $?; fi
    exec {fd}>&-
  done
  sleep 1
done
