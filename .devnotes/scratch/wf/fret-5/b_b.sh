S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-5
node pov_shots.cjs 5187 shots1 open,chars,guitars1,guitars2,views > shots1.log 2>&1
node logic_test.cjs > logic1.log 2>&1
