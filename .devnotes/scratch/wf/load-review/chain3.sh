#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-review; G=$S/tools/gpu-run.sh
echo "== draws"; $G bash -c "node $R/draws.cjs http://127.0.0.1:5198/; node $R/draws.cjs http://127.0.0.1:5298/"
echo "== venuedup2"; $G node $R/robust.cjs 5197 venuedup2
echo "== perf minimal"; $G node $R/perf.cjs 5197 5297 minimal
echo "== logic"; $G node $R/logic_test.cjs 5197
echo "== chain done"
