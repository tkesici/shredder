#!/bin/bash
# usage: batch_view.sh outDir "char guitar chords views" ...
out=$1; shift
for spec in "$@"; do set -- $spec; node /tmp/claude-0/s/767637191183/scratchpad/wf/fret-1/view.cjs 5181 $out $1 $2 "$3" $4 ${5:-400} | tail -1; done
