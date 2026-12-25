import { FrameGovernor } from '/home/user/shredder/src/engine/FrameGovernor.ts';
const run=(n:string,f:(s:number,t:number)=>number,sec=60)=>{const g=new FrameGovernor(0.55,1.48,1);let t=0;let ch=0;const at:any[]=[];while(t<sec*1000){t+=f(g.scale,t);if(g.sample(t)){ch++;at.push((t/1000).toFixed(0)+':'+g.scale.toFixed(2))}}console.log(n,'final',g.scale.toFixed(2),'changes',ch,at.slice(0,12).join(' '))};
run('60Hz fast',()=>16.7);
run('30fps cap',()=>33.3);
run('gpu 40ms',s=>Math.max(16.7,40*s*s));
run('gpu heavy vsync',s=>Math.ceil(30*s*s/16.7)*16.7);
run('50Hz hitch',(s,t)=>t>5000&&t<8000?45*s*s:20);
run('cpu 60ms',()=>60);
