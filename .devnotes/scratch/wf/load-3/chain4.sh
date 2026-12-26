#!/bin/bash
# Deterministic frames (the author's tool): candidate against the trunk, and the trunk against itself as the noise floor. Starts after chain3.
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-3; G=$S/tools/gpu-run.sh
while pgrep -f "$R/chain2.sh|$R/chain3.sh|chain2.sh|chain3.sh" > /dev/null; do sleep 5; done
sleep 10
for spec in "5198 det_cand" "5298 det_trunk" "5298 det_trunk2"; do set -- $spec; mkdir -p $R/out/$2; echo "== det looks $2 $(date -u +%H:%M:%S)"; (cd $S/wf/load-1 && $G node looks.cjs $1 $R/out/$2 2>&1 | grep -v "^\[pid\|GL Driver" | tail -3 | cut -c1-600); sleep 6; done
echo "== cand vs trunk"; python3 $S/wf/load-1/cmp.py $R/out/det_cand $R/out/det_trunk
echo "== trunk vs trunk"; python3 $S/wf/load-1/cmp.py $R/out/det_trunk $R/out/det_trunk2
echo "== chain4 done $(date -u +%H:%M:%S)"
