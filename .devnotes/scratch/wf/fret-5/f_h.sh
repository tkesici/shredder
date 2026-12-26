cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-5; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh; P() { echo "$(date +%H:%M:%S) $1" >> f_h.progress; }
$G node measure_fp.cjs 5187 "" "" "" m_fpF.json > m_fpF.log 2>&1; P measure_fp
$G node measure.cjs 5187 "" "" "" m_tpF.json > m_tpF.log 2>&1; P measure
$G node pick5.cjs 5187 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0 > pick5_F_stand.log 2>&1; P pick_stand
$G node pick5.cjs 5187 alex,devon,chloe,maya ibanez fp,tp 0 960 > pick5_F_stand_ibanez.log 2>&1; P pick_stand_ib
$G node pick5.cjs 5187 alex,devon,chloe,maya strat,sunburst,acoustic,12string,classical,bass fp,tp 0.5 > pick5_F_walk.log 2>&1; P pick_walk
$G node pick5.cjs 5187 alex,devon,chloe,maya ibanez fp,tp 0.5 960 > pick5_F_walk_ibanez.log 2>&1; P pick_walk_ib
$G node pick5.cjs 5187 alex,devon,chloe,maya strat,12string,bass fp,tp 1 > pick5_F_run.log 2>&1; P pick_run
$G node thigh.cjs 5187 > thighF.log 2>&1; P thigh
$G node explore.cjs 5187 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass '[{"n":"derived","derived":true}]' > expF.json 2> expF.err; P explore
$G node steady.cjs 5187 > steadyF.log 2>&1; P steady
$G node ../fret-3/changes.cjs 5187 alex strat all > changesF.log 2>&1; P changes
$G node ../fret-3/b1.cjs 5187 > b1F.log 2>&1; P b1
P DONE
