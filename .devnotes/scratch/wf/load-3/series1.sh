#!/bin/bash
# The timing series of the acceptance: 3 alternating rounds without the spinner (frames held), 3 with it, Enter clicked at the reveal.
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
$G /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/round.sh 1 "cand trunk base"
$G /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/roundS.sh 1 "cand trunk base"
$G /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/round.sh 2 "trunk base cand"
$G /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/roundS.sh 2 "trunk base cand"
$G /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/round.sh 3 "base cand trunk"
$G /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/roundS.sh 3 "base cand trunk"
echo "== 10 Mbit"; $G bash -c "node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/boot.cjs http://127.0.0.1:5398/ /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/n10_cand.json '{\"throttle\":{\"down\":10000000,\"latency\":40}}'; node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/boot.cjs http://127.0.0.1:5498/ /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/n10_trunk.json '{\"throttle\":{\"down\":10000000,\"latency\":40}}'"
echo "== series done"
