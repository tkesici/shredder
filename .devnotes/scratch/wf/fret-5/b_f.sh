cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-5
node logic_test.cjs > logic2.log 2>&1
(cd rv && node a2.cjs 5187 alex strat > a2.log 2>&1)
(cd rv && node b4.cjs 5187 now misc > b4_misc_now.log 2>&1)
(cd rv && node f1.cjs 5187 > f1.log 2>&1)
node pov_shots.cjs 5187 shots2 modes > shots2.log 2>&1
