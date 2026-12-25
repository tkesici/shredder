#!/bin/bash
S=/tmp/claude-0/s/767637191183/scratchpad; T=/tmp/claude-0/s/767637191183/scratchpad/wf/loadaudit; L=/tmp/claude-0/s/767637191183/scratchpad/wf/load-1
$S/tools/gpu-run.sh node $T/run.cjs --url http://localhost:5297/ --out $L/out/before_dev --three --steps boot,settle,frames,enter > $L/out/before_dev.log 2>&1
$S/tools/gpu-run.sh node $T/run.cjs --url http://127.0.0.1:5296/ --out $L/out/before_prod_1 --steps boot,settle --opts '{"noSpinner":true}' > $L/out/before_prod_1.log 2>&1
$S/tools/gpu-run.sh node $T/run.cjs --url http://127.0.0.1:5190/ --out $L/out/base_prod_1 --steps boot --opts '{"noSpinner":true}' > $L/out/base_prod_1.log 2>&1
echo done > $L/out/before_runs.done
