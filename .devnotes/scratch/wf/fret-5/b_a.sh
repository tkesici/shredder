S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-5
node pick5.cjs 5187 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass fp,tp 0 > pick5_a_stand.log 2>&1
node pick5.cjs 5187 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass fp,tp 0.5 > pick5_a_walk.log 2>&1
node pick5.cjs 5187 alex,chloe strat,12string,bass fp,tp 1 > pick5_a_run.log 2>&1
