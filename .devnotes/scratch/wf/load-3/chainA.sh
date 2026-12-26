#!/bin/bash
G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
echo "== tour full alex"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/tour.cjs "http://127.0.0.1:5398/" /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/t_full_alex.json patient alex
echo "== tour minimal devon"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/tour.cjs "http://127.0.0.1:5398/?quality=minimal" /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/t_min_devon.json patient devon
echo "== tour reduced chloe"; $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/tour.cjs "http://127.0.0.1:5398/?quality=reduced" /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/t_red_chloe.json patient chloe
echo "== eager tour"; TOUR_VENUES=hall,club TOUR_GUITARS=sunburst,ibanez $G node /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/tour.cjs "http://127.0.0.1:5398/" /tmp/claude-0/s/767637191183/scratchpad/wf/load-3/out/t_eager_maya.json eager maya
echo "== chainA done"
