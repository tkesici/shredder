#!/bin/bash
# chain.sh <queue file>: runs each line as one browser job through the semaphore, serially.
R=/tmp/claude-0/s/767637191183/scratchpad/wf/mat-review
while IFS= read -r line; do [ -z "$line" ] && continue
  /tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh bash -c "cd $R/t && $line"; echo "done [$line] exit $? $(date -u +%T)" >> $R/progress.log; sleep 4
done < "$1"
echo "CHAIN END $1 $(date -u +%T)" >> $R/progress.log
