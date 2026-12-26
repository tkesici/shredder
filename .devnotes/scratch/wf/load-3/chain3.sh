#!/bin/bash
# Four more paired cold boots with frames held (candidate and trunk only), to firm up the 30 % figure. Starts when chain2 has ended.
S=/tmp/claude-0/s/767637191183/scratchpad; R=$S/wf/load-3; G=$S/tools/gpu-run.sh
while kill -0 $(cat $R/chain2.pid) 2>/dev/null; do sleep 5; done
sleep 20
for spec in "4 cand trunk" "5 trunk cand" "6 cand trunk" "7 trunk cand"; do set -- $spec; echo "== round $1 held $(date -u +%H:%M:%S)"; $G $R/round.sh $1 "$2 $3" 2>&1 | grep revealMs | cut -c1-200; sleep 6; done
node -e "
const fs=require('fs');const med=(a)=>{const s=a.slice().sort((x,y)=>x-y);return s.length%2?s[s.length>>1]:(s[s.length/2-1]+s[s.length/2])/2;};
const get=(b)=>[1,2,3,4,5,6,7].map((n)=>{const f='$R/out/a_'+b+'_'+n+'.json';return fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):null;});
const c=get('cand'),t=get('trunk');const rc=c.map((r)=>Math.round(r.P.reveal)),rt=t.map((r)=>Math.round(r.P.reveal));
console.log('held reveal cand',rc.join(' / '),'median',med(rc));console.log('held reveal trunk',rt.join(' / '),'median',med(rt));
const pct=rc.map((v,i)=>+(100*(1-v/rt[i])).toFixed(1));console.log('paired % below trunk',pct.join(' / '),'median of pairs',med(pct),'by medians',(100*(1-med(rc)/med(rt))).toFixed(1));
console.log('load',c.map((r)=>r.load0.toFixed(1)).join(' / '),'|',t.map((r)=>r.load0.toFixed(1)).join(' / '));
const sp=(x)=>x.map((r)=>Math.round(r.P.stagePainted));console.log('stage painted cand',sp(c).join(' / '),'median',med(sp(c)),'trunk',sp(t).join(' / '),'median',med(sp(t)));
"
echo "== chain3 done $(date -u +%H:%M:%S)"
