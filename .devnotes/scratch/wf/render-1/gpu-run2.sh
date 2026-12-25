#!/bin/bash
# Takes BOTH browser slots (for two browsers measured side by side under identical load), never holding one while waiting for the other.
D=/tmp/claude-0/s/767637191183/scratchpad/tools
while true; do
  exec {fd1}>"$D/slot1.lock"
  if flock -n "$fd1"; then
    exec {fd2}>"$D/slot2.lock"
    if flock -n "$fd2"; then "$@"; exit $?; fi
    exec {fd2}>&-
  fi
  exec {fd1}>&-
  sleep $((1 + RANDOM % 3))
done
