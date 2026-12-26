"""repack(glb_in, glb_out, {image_index: webp_bytes}, patch_json=None): swaps embedded images of a GLB, leaving every other byte range as it is."""
import json, struct

def repack(src, dst, images, patch_json=None):
    b = open(src, 'rb').read()
    jl = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + jl].decode())
    bl = struct.unpack_from('<I', b, 20 + jl)[0]
    binc = b[20 + jl + 8:20 + jl + 8 + bl]
    segs = []  # (old offset, old length, owner dict)
    for i, bv in enumerate(j['bufferViews']):
        e = bv.get('extensions', {}).get('EXT_meshopt_compression')
        if e: assert e['buffer'] == 0; segs.append((e.get('byteOffset', 0), e['byteLength'], e, None))
        else: assert bv['buffer'] == 0; segs.append((bv.get('byteOffset', 0), bv['byteLength'], bv, i))
    img_of_view = {im['bufferView']: k for k, im in enumerate(j['images'])}
    out = bytearray()
    for off, ln, owner, view in sorted(segs, key=lambda s: s[0]):
        data = binc[off:off + ln]
        if view is not None and view in img_of_view and img_of_view[view] in images:
            data = images[img_of_view[view]]
        while len(out) % 4: out.append(0)
        owner['byteOffset'] = len(out); owner['byteLength'] = len(data)
        out += data
    while len(out) % 4: out.append(0)
    j['buffers'][0]['byteLength'] = len(out)
    if patch_json: patch_json(j)
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(out), 0x004E4942)); f.write(bytes(out))
    return total
