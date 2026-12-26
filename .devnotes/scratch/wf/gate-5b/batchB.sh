#!/bin/bash
cd /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t
node logic_test.cjs 5179 > /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/logic.log 2>&1; echo "logic $(date -u +%T)" >> /tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/progress.log
