#!/bin/bash
# pairs.sh <guitar> <afterdir> <out.jpg> [views...]: before|after contact sheet
g=$1; a=$2; out=$3; shift 3
views=${@:-pov_rest pov_neck pov_body cu_body cu_board cu_head front launch launch_b}
args=""
for v in $views; do args="$args out/before/${g}_$v.jpg $a/${g}_$v.jpg"; done
python3 /tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py $out 4 480 $args
