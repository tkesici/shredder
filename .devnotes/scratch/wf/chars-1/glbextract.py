# Extracts the embedded images of GLB files into a directory and prints their sizes.
import json, struct, sys, os, io
from PIL import Image
out = sys.argv[1]
for f in sys.argv[2:]:
    data = open(f, 'rb').read()
    jlen = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + jlen])
    bin_off = 20 + jlen + 8
    base = os.path.basename(f).replace('.glb', '')
    os.makedirs(os.path.join(out, base), exist_ok=True)
    for i, im in enumerate(js.get('images', [])):
        bv = js['bufferViews'][im['bufferView']]
        raw = data[bin_off + bv.get('byteOffset', 0): bin_off + bv.get('byteOffset', 0) + bv['byteLength']]
        img = Image.open(io.BytesIO(raw))
        name = f"{i:02d}_{im.get('name', 'img')}"
        img.save(os.path.join(out, base, name + '.png'))
        print(base, name, img.size, img.mode)
