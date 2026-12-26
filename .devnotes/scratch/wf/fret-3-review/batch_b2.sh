#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-3-review; export NODE_PATH=/opt/node22/lib/node_modules
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node b2.cjs 5185 now_fp_rest 1 devon,chloe,maya > b2_now_fp_rest.log 2>&1
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node b2.cjs 5285 trunk_tp 0 > b2_trunk_tp.log 2>&1
/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh node b2.cjs 5185 now_tp 0 > b2_now_tp.log 2>&1
echo done > batch_b2.done
