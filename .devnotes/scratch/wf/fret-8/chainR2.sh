#!/bin/bash
# R2: chord changes, 28 pairs, head ($1 tag) on 5188 and trunk on 5288
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; R=/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/runC2.cjs
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-8/c; TAG=${1:-head}; WHICH=${2:-both}
P() { echo "$(date -u +%H:%M:%S) $1" >> progress_$TAG; }
for c in alex devon chloe maya; do
  for part in a b; do
    case $part in a) PL="strat:open:2 sunburst:open:2 ibanez:open:2 acoustic:open:2";; b) PL="12string:open:2 classical:open:2 bass:open:2";; esac
    if [ "$WHICH" != trunk ]; then $G node $R 5188 $c ${TAG}_${c}_$part.json $PL > ${TAG}_${c}_$part.log 2>&1; P ${TAG}_${c}_$part; sleep 3; fi
    if [ "$WHICH" != head ]; then $G node $R 5288 $c trunk_${c}_$part.json $PL > trunk_${c}_$part.log 2>&1; P trunk_${c}_$part; sleep 3; fi
  done
done
echo done >> progress_$TAG
