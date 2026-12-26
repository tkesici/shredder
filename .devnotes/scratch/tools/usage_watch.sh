#!/bin/bash
# Exits when this job's price-weighted token use since SINCE reaches CAP (million units), or when UNTIL (UTC, HH:MM today) passes.
# usage: usage_watch.sh <since ISO> <cap in M units> <until ISO>
SINCE=$1; CAP=$2; UNTIL=$3; D=$(dirname "$0")
while true; do
  U=$(python3 $D/usage.py "$SINCE" | python3 -c "import sys,json; print(json.load(sys.stdin)['units_M'])")
  NOW=$(date -u +%Y-%m-%dT%H:%M)
  echo "$NOW units=$U cap=$CAP" >> $D/../wf/usage.log
  if python3 -c "import sys; sys.exit(0 if float('$U') >= float('$CAP') else 1)"; then echo "CAP REACHED at $NOW: $U M units since $SINCE (cap $CAP)"; exit 0; fi
  if [[ "$NOW" > "$UNTIL" || "$NOW" == "$UNTIL" ]]; then echo "WINDOW END at $NOW: $U M units since $SINCE (cap $CAP)"; exit 0; fi
  sleep 120
done
