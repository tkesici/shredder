#!/usr/bin/env python3
"""evidence.py <after dir> <out dir> — contact sheets from views2.cjs runs: out/base (production), out/trunk, <after dir>.
Columns are always production | trunk | after, from identical cameras and the same pinned frame."""
import sys, os
from PIL import Image, ImageDraw

here = os.path.dirname(os.path.abspath(__file__))
after, out = sys.argv[1], sys.argv[2]
runs = [('production', os.path.join(here, 'out/base')), ('trunk', os.path.join(here, 'out/trunk')), ('after', after)]
os.makedirs(out, exist_ok=True)
VENUES = ['hall', 'club', 'festival']
CAMS = ['tps', 'pov', 'front', 'arena']


def label(draw, x, y, text):
    draw.rectangle([x, y, x + 7 * len(text) + 8, y + 15], fill=(0, 0, 0))
    draw.text((x + 4, y + 2), text, fill=(255, 255, 0))


def grid(name, rows, cell_w, box=None, zoom=1):
    """rows: list of (row label, file name); one column per run."""
    first = Image.open(os.path.join(runs[0][1], rows[0][1]))
    src_w, src_h = (box[2] - box[0], box[3] - box[1]) if box else first.size
    cw = cell_w if not box else src_w * zoom
    ch = int(cw * src_h / src_w)
    sheet = Image.new('RGB', (cw * len(runs), ch * len(rows)), (16, 16, 16))
    d = ImageDraw.Draw(sheet)
    for r, (row_label, fname) in enumerate(rows):
        for c, (tag, folder) in enumerate(runs):
            path = os.path.join(folder, fname)
            if not os.path.exists(path):
                continue
            im = Image.open(path).convert('RGB')
            if box:
                im = im.crop(box)
            sheet.paste(im.resize((cw, ch), Image.LANCZOS), (c * cw, r * ch))
            label(d, c * cw, r * ch, f'{tag}: {row_label}')
    path = os.path.join(out, name)
    sheet.save(path, quality=88)
    print('wrote', path, sheet.size)


for cam in CAMS:
    grid(f'views_{cam}.jpg', [(f'{v} {cam}', f'v_{v}_{cam}.jpg') for v in VENUES], 640)
grid('crop_front_lead.jpg', [('hall front, lead', 'v_hall_front.jpg')], 0, box=(380, 300, 700, 600), zoom=2)
grid('crop_pov_body.jpg', [('hall first person, body and wedge', 'v_hall_pov.jpg')], 0, box=(0, 380, 640, 600), zoom=1)
grid('close_a.jpg', [(n, f'c_{n}.jpg') for n in ['wedge_pedals', 'micstand', 'feet']], 640)
grid('close_b.jpg', [(n, f'c_{n}.jpg') for n in ['lead_front', 'guitar_body', 'floor_graze', 'beams']], 640)
grid('close_c.jpg', [(n, f'c_{n}.jpg') for n in ['amp', 'drums', 'fretboard']], 640)
grid('hype.jpg', [(f'stress {cam}', f'hype_hall_{cam}.jpg') for cam in CAMS], 640)
grid('launch.jpg', [('launch screen', 'launch.jpg')], 640)
