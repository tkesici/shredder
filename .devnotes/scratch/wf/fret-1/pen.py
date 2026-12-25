import json,sys,collections
rows=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'measure.json'))
names=['I0','I1','I2','M0','M1','M2','R0','R1','R2','L0','L1','L2','T0','T1','T2','palm']
bad=[r for r in rows if r['pen']>0.001]
print(len(bad),'poses pen>1mm; by slot:',dict(collections.Counter(names[r['penSlot']] for r in bad)))
for r in sorted(bad,key=lambda r:-r['pen'])[:int(sys.argv[2]) if len(sys.argv)>2 else 45]:
    pp=r['penPrism']
    print(f"{r['char']:6s}{r['guitar']:10s}{r['chord']:10s} {names[r['penSlot']]:5s} mesh {r['pen']*1000:5.1f} prism {pp*1000:6.1f} fret {r['penFret']:5.1f} y {r['penAt'][1]*1000:6.1f} z {r['penAt'][2]*1000:6.1f}  parts>0.5: "+' '.join(f"{names[i]}:{d*1000:.1f}" for i,d in enumerate(r['penBySlot']) if d>0.0005))
