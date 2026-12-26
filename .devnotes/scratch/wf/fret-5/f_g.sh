cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-5; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date +%H:%M:%S) $1" >> f_g.progress; }
$G node pov_shots.cjs 5187 shotsF open,power,chars,guitars1,guitars2,views,modes > shotsF.log 2>&1; P shots
$G node logic_test.cjs > logicF.log 2>&1; P logic
$G node tp.cjs tpF 5187 now 5287 trunk > tpF.log 2>&1; P tp
$G node clipscan.cjs 5187 alex,devon,chloe,maya strat,acoustic,bass > clipscanF.log 2>&1; P clipscan
$G node shadow.cjs 5187 shadowF > shadowF.log 2>&1; P shadow
(cd rv && $G node b3.cjs 5187 > b3F.log 2>&1); P b3
(cd rv && $G node g1.cjs 5187 > g1F.log 2>&1); P g1
(cd rv && $G node a2.cjs 5187 alex strat > a2F.log 2>&1); P a2
(cd rv && $G node b4.cjs 5187 now misc > b4F.log 2>&1); P b4
$G node pov_shots.cjs 5187 tiersF one full club > tiersF_1.log 2>&1; P t1
$G node pov_shots.cjs 5187 tiersF one full festival > tiersF_2.log 2>&1; P t2
$G node pov_shots.cjs 5187 tiersF one reduced hall > tiersF_3.log 2>&1; P t3
$G node pov_shots.cjs 5187 tiersF one minimal hall > tiersF_4.log 2>&1; P t4
$G node ../fret-1/game_shots.cjs 5187 gsF alex strat tp both > gsF.log 2>&1; P game_shots
P DONE
