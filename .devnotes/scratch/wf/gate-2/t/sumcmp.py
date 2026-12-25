import re,sys,subprocess
S='/tmp/claude-0/s/767637191183/scratchpad/'; G=S+'wf/gate-2/'
tr,ca=sys.argv[1],sys.argv[2]
def load(f,ctx):
    out=subprocess.run(['node',G+'t/summary.cjs',f,'--ctx',ctx,'--worst','3'],capture_output=True,text=True).stdout
    d={}; head=''
    for l in out.splitlines():
        if l.startswith('poses'): head=l.strip(); continue
        m=re.match(r'(PASS|FAIL) (.{52}) +(\d+) ok +(\d+) fail  worst: (.*)',l)
        if m: d[m.group(2).strip()]=(int(m.group(3)),int(m.group(4)),m.group(5)[:170])
    return head,d
for ctx in ('lead','pov'):
    ht,t=load(tr,ctx); hc,c=load(ca,ctx)
    print('=====',ctx); print('TRUNK',ht[:300]); print('CAND ',hc[:300])
    for k in list(dict.fromkeys(list(t)+list(c))):
        a=t.get(k,(0,0,'')); b=c.get(k,(0,0,''))
        if a[1]==b[1] and a[2].split(' ')[0]==b[2].split(' ')[0]: continue
        flag = '  <<< WORSE' if b[1]>a[1] else ('  better' if b[1]<a[1] else '')
        print(f"{k[:50]:50s} trunk {a[0]:4d}/{a[1]:3d}  cand {b[0]:4d}/{b[1]:3d}{flag}")
        print('      T:',a[2]); print('      C:',b[2])
