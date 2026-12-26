#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
echo "== looks cand"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/looks.cjs 5198 cand
echo "== looks trunk"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/looks.cjs 5298 trunk
echo "== mem"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/mem.cjs 5198
echo "== hiddenmid"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/robust.cjs 5198 hiddenmid
echo "== crowd 2"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/robust.cjs 5198 crowd 2
echo "== draws"; $G bash -c "node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/draws.cjs http://127.0.0.1:5398/; node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/draws.cjs http://127.0.0.1:5498/; node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/draws.cjs http://127.0.0.1:5190/"
echo "== tier switch dev"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/tour.cjs "http://localhost:5198/" /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/t_tiers_dev.json patient alex tiers
echo "== chainB done"
