#!/bin/bash
# round.sh <n> : one alternating round of cold boots (spinner dropped, Enter clicked at the reveal) on the three static builds
R=/tmp/claude-0/s/767637191183/scratchpad/wf/load-review
n=$1; order=${2:-"cand trunk base"}
for b in $order; do
  case $b in cand) p=5198;; trunk) p=5298;; base) p=5199;; esac
  node $R/boot.cjs http://127.0.0.1:$p/ $R/out/a_${b}_$n.json '{"noSpinner":true,"autoEnter":true,"waitAfterMs":300}'
done
