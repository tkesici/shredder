#!/bin/bash
# run_reset.sh <path to FrameGovernor.ts> <tag> — the reviewer's reset sweep (G3) against that governor
cd "$(dirname "$0")"
sed "s#GOVERNOR#$1#" reset.mts > .reset.$2.mts
/home/user/shredder/node_modules/.bin/esbuild .reset.$2.mts --bundle --platform=node --format=cjs --outfile=.reset.$2.cjs --log-level=warning && node .reset.$2.cjs > $2_reset.txt
