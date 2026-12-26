import sys, json, os
from PIL import Image, ImageChops, ImageStat
D='/tmp/claude-0/s/767637191183/scratchpad/wf/load-review/out/looks'
def luma(im): return ImageStat.Stat(im.convert('L')).mean[0]
def rgb(im): return [round(x,1) for x in ImageStat.Stat(im).mean]
rows=[]
for v in ('hall','club','festival'):
    for c in range(4):
        n=f'{v}_cam{c}'
        ims={t:Image.open(f'{D}/{t}_{n}.jpg').convert('RGB') for t in ('cand','trunk','base') if os.path.exists(f'{D}/{t}_{n}.jpg')}
        if 'cand' in ims and 'trunk' in ims:
            d=ImageChops.difference(ims['cand'],ims['trunk']).convert('L'); h=d.histogram(); tot=sum(h)
            mean=sum(i*x for i,x in enumerate(h))/tot; over24=sum(h[25:])/tot*100
            print(n,'mean|c-t| %.2f'%mean,'>24: %.2f%%'%over24,'luma c %.2f t %.2f'%(luma(ims['cand']),luma(ims['trunk'])),'b %.2f'%luma(ims['base']) if 'base' in ims else '', 'rgb c',rgb(ims['cand']),'t',rgb(ims['trunk']))
st={t:json.load(open(f'{D}/{t}_stats.json'))['stats'] for t in ('cand','trunk','base') if os.path.exists(f'{D}/{t}_stats.json')}
for k in st.get('cand',{}): print(k, {t:(st[t][k]['calls'],st[t][k]['tris']) for t in st})
