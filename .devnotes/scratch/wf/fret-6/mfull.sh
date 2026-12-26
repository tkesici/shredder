#!/bin/bash
# full third- and first-person measurement: mfull.sh tag  -> m_tp_<tag>.json, m_fp_<tag>.json
cd /tmp/claude-0/s/767637191183/scratchpad/wf/fret-6; G=/tmp/claude-0/s/767637191183/scratchpad/tools/gpu-run.sh
$G node measure.cjs 5184 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass "" $PWD/m_tp_$1.json > m_tp_$1.log 2>&1; sleep 3
$G node measure_fp.cjs 5184 alex,devon,chloe,maya strat,sunburst,ibanez,acoustic,12string,classical,bass "" $PWD/m_fp_$1.json > m_fp_$1.log 2>&1
tail -1 m_tp_$1.log | cut -c1-200; tail -1 m_fp_$1.log | cut -c1-200
