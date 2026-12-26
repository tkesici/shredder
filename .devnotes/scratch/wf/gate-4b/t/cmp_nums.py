import json, sys, math
a = json.load(open(sys.argv[1]))['nums']; b = json.load(open(sys.argv[2]))['nums']   # trunk, cand
for k in a:
    if k not in b: print(k, 'missing in cand'); continue
    out = []
    for f, va in a[k].items():
        vb = b[k].get(f)
        if isinstance(va, list) and va and isinstance(va[0], (int, float)) and vb:
            d = [round(y - x, 1) for x, y in zip(va, vb)]; n = round(math.sqrt(sum(x * x for x in d)), 1)
            out.append(f"{f} d={d} |{n}|")
        elif va != vb: out.append(f"{f}: {va} -> {vb}")
    print(k.ljust(18), ' ; '.join(out))
