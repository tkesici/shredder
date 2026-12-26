#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/t
node boot3.cjs 5279 5179 >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/boot.log 2>&1
node leak4.cjs 5279 /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/out/leak_trunk.json > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-4b/leak_trunk.log 2>&1
