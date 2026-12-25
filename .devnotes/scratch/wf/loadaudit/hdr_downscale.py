#!/usr/bin/env python3 -I
"""Offline size check for option 6.7: box-downscale a Radiance .hdr by 2 (and 4) and report raw / gzip sizes.
   usage: python3 -I hdr_downscale.py <in.hdr> <outdir>      (writes <name>_512.hdr, <name>_256.hdr; not product assets)"""
import sys, os, gzip, math
import numpy as np

def read_hdr(path):
    f = open(path, 'rb'); data = f.read(); f.close()
    pos = 0; header = []
    while True:
        end = data.index(b'\n', pos); line = data[pos:end]; pos = end + 1
        if line == b'': break
        header.append(line)
    end = data.index(b'\n', pos); res = data[pos:end].split(); pos = end + 1
    assert res[0] == b'-Y' and res[2] == b'+X', res
    h, w = int(res[1]), int(res[3])
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        assert data[pos] == 2 and data[pos + 1] == 2, 'only new-style RLE supported'
        assert (data[pos + 2] << 8 | data[pos + 3]) == w
        pos += 4
        for c in range(4):
            x = 0
            while x < w:
                n = data[pos]; pos += 1
                if n > 128:
                    n -= 128; img[y, x:x + n, c] = data[pos]; pos += 1
                else:
                    img[y, x:x + n, c] = np.frombuffer(data, np.uint8, n, pos); pos += n
                x += n
    return header, img

def to_float(img):
    e = img[..., 3].astype(np.float32)
    scale = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(np.int32)), 0.0).astype(np.float32)
    return img[..., :3].astype(np.float32) * scale[..., None]

def to_rgbe(rgb):
    m = rgb.max(axis=2)
    e = np.where(m > 1e-32, np.floor(np.log2(np.maximum(m, 1e-32))) + 1, 0)
    scale = np.where(m > 1e-32, np.ldexp(256.0, (-e).astype(np.int32)), 0.0)
    out = np.zeros(rgb.shape[:2] + (4,), np.uint8)
    out[..., :3] = np.clip(rgb * scale[..., None], 0, 255).astype(np.uint8)
    out[..., 3] = np.where(m > 1e-32, e + 128, 0).astype(np.uint8)
    return out

def rle_channel(row):
    out = bytearray(); i = 0; n = len(row)
    while i < n:
        run = 1
        while i + run < n and run < 127 and row[i + run] == row[i]: run += 1
        if run >= 4:
            out += bytes([128 + run, row[i]]); i += run
        else:
            j = i; lit = bytearray()
            while j < n and len(lit) < 128:
                r = 1
                while j + r < n and r < 4 and row[j + r] == row[j]: r += 1
                if r >= 4: break
                lit.append(row[j]); j += 1
            out += bytes([len(lit)]) + lit; i = j
    return out

def write_hdr(path, header, img):
    h, w = img.shape[:2]
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + b'-Y %d +X %d\n' % (h, w))
        for y in range(h):
            f.write(bytes([2, 2, w >> 8, w & 255]))
            for c in range(4): f.write(rle_channel(bytes(img[y, :, c])))

src, outdir = sys.argv[1], sys.argv[2]
name = os.path.splitext(os.path.basename(src))[0].replace('_1k', '')
header, img = read_hdr(src); rgb = to_float(img)
raw = os.path.getsize(src); gz = len(gzip.compress(open(src, 'rb').read(), 6))
print(f'{os.path.basename(src):22s} {img.shape[1]}x{img.shape[0]}  raw {raw:8d}  gzip {gz:8d}  max {rgb.max():.1f}')
for factor in (2, 4):
    h, w = rgb.shape[0] // factor, rgb.shape[1] // factor
    small = rgb[:h * factor, :w * factor].reshape(h, factor, w, factor, 3).mean(axis=(1, 3))
    out = os.path.join(outdir, f'{name}_{w}.hdr'); write_hdr(out, header, to_rgbe(small))
    b = open(out, 'rb').read(); print(f'  -> {w}x{h}: raw {len(b):8d}  gzip {len(gzip.compress(b, 6)):8d}')
