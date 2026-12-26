#!/bin/bash
# chain.sh <jobs file>: runs each line as one browser job through the semaphore, serially
S=/tmp/claude-0/s/767637191183/scratchpad
while IFS= read -r line; do [ -z "$line" ] && continue; echo "== $(date -u +%T) $line" >> $S/wf/mat-1/chain.log; $S/tools/gpu-run.sh bash -c "$line" >> $S/wf/mat-1/chain.log 2>&1; sleep 4; done < "$1"
echo "== $(date -u +%T) CHAIN DONE $1" >> $S/wf/mat-1/chain.log
