#!/bin/bash
# roundS.sh <n> <order> : cold boots WITH the spinner (what a player gets), Enter clicked at the reveal
R=/tmp/claude-0/s/767637191183/scratchpad/wf/load-review
n=$1; order=${2:-"cand trunk base"}
for b in $order; do
  case $b in cand) p=5198;; trunk) p=5298;; base) p=5199;; esac
  node $R/boot.cjs http://127.0.0.1:$p/ $R/out/s_${b}_$n.json '{"autoEnter":true,"waitAfterMs":300}'
done
