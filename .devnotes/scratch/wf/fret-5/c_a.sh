cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-5
node measure.cjs 5187 alex,devon,chloe,maya bass "" m_tp_bass2.json > m_tp_bass2.log 2>&1
node pick5.cjs 5187 alex ibanez fp,tp 0 960 > pick5_c_ibanez960.log 2>&1
node pick5.cjs 5187 alex,devon,chloe,maya bass fp,tp 0 > pick5_c_bass.log 2>&1
