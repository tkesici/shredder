#!/bin/bash
# run.sh <path to FrameGovernor.ts> <tag> — bundles both simulations against that governor and writes <tag>_sim.txt / <tag>_sim2.txt / <tag>_sim3.txt
cd "$(dirname "$0")"
for f in sim sim2 sim3; do
  [ -f $f.mts ] || continue
  sed "s#GOVERNOR#$1#" $f.mts > .$f.$2.mts
  /home/user/shredder/node_modules/.bin/esbuild .$f.$2.mts --bundle --platform=node --format=cjs --outfile=.$f.$2.cjs --log-level=warning && node .$f.$2.cjs > $2_$f.txt
done
