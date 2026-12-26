#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-3-review; export NODE_PATH=/opt/node22/lib/node_modules
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node d1.cjs 5185 now_full full all > d1_now_full.log 2>&1
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node d1.cjs 5285 merged_full full > d1_merged_full.log 2>&1
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node d1.cjs 5185 now_reduced reduced > d1_now_reduced.log 2>&1
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node d1.cjs 5185 now_minimal minimal > d1_now_minimal.log 2>&1
echo done > batch_d1.done
