S=/tmp/claude-0/s/767637191183/scratchpad; cd $S/wf/fret-5
node clipscan.cjs 5187 alex,devon,chloe,maya strat,acoustic,bass > clipscan1.log 2>&1
node measure_fp.cjs 5187 > m_fp1.log 2>&1; cp measure.json m_fp1.json 2>/dev/null
node thigh.cjs 5187 > thigh1.log 2>&1
