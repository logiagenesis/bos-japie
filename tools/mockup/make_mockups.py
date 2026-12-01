"""Put the owner's own artwork (from the Bos-Japie Facebook page) on the blank shirts.

Input : ~/art/NNN_CODE.jpg  (artwork, cropped, max 1100px; NNN = Facebook photo number in the scrape index)
Output: site/img/art/CODE.jpg            artwork for the in-browser colour switcher (multiply blend)
        site/img/mockup/CODE.jpg|-sm.jpg static picture in the design's default colour (cards, Google, sharing)
        tools/mockup/mockups.json        placement + default colour + source post, read by build_catalog.py
The browser draws blank shirt + artwork (multiply) for every other colour, so we don't store 825 images.
"""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/art')
# print area on the 1200px blank (fb278 shape): centre x, centre y, max width, max height
CX, CY, MAXW, MAXH = 600, 405, 285, 255
COLOURS = ['GGM', 'GRM', 'MIL', 'OAT', 'RBM', 'OLI', 'STO', 'WHT', 'IVO', 'TEA', 'SAG', 'TOB', 'DPK', 'PBL', 'PNK']
DEFAULTS = [('UNI', 'STO'), ('UNI', 'OLI'), ('MEN', 'GRM'), ('UNI', 'WHT'), ('UNI', 'SAG'), ('MEN', 'OAT')]

def prep_art(path):
    g = Image.open(path).convert('L')
    g = ImageOps.autocontrast(g, cutoff=(0.5, 0))          # clean black point
    g = g.point(lambda v: 255 if v > 238 else int(v * 255 / 238))  # paper to pure white (invisible in multiply)
    g.thumbnail((760, 760), Image.LANCZOS)
    return g

def place(g):
    s = min(MAXW / g.width, MAXH / g.height)
    w, h = round(g.width * s), round(g.height * s)
    return [CX - w // 2, CY - h // 2, w, h]

def render(base_path, art, box):
    base = Image.open(base_path).convert('RGB')
    x, y, w, h = box
    a = art.resize((w, h), Image.LANCZOS).convert('RGB')
    region = base.crop((x, y, x + w, y + h))
    mixed = Image.fromarray((np.asarray(region, np.float32) * np.asarray(a, np.float32) / 255).astype(np.uint8))
    base.paste(mixed, (x, y))
    return base

def main():
    os.makedirs(os.path.join(ROOT, 'site/img/art'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'site/img/mockup'), exist_ok=True)
    for old in glob.glob(os.path.join(ROOT, 'site/img/mockup/*.jpg')) + glob.glob(os.path.join(ROOT, 'site/img/art/*.jpg')):
        os.remove(old)
    out = {}
    for i, f in enumerate(sorted(glob.glob(os.path.join(SRC, '*_*.jpg')))):
        n, code = os.path.basename(f)[:-4].split('_')
        art = prep_art(f)
        art.save(os.path.join(ROOT, f'site/img/art/{code}.jpg'), quality=88, optimize=True, progressive=True)
        box = place(art)
        line, col = DEFAULTS[i % len(DEFAULTS)]
        img = render(os.path.join(ROOT, f'site/img/blank/{col}.jpg'), art, box)
        img.save(os.path.join(ROOT, f'site/img/mockup/{code}.jpg'), quality=86, optimize=True, progressive=True)
        img.resize((520, 520), Image.LANCZOS).save(os.path.join(ROOT, f'site/img/mockup/{code}-sm.jpg'), quality=80, optimize=True, progressive=True)
        # small picture in every colour (cards, cart, instant colour switching, Google Merchant feed)
        for c in COLOURS:
            sm = img if c == col else render(os.path.join(ROOT, f'site/img/blank/{c}.jpg'), art, box)
            sm.resize((520, 520), Image.LANCZOS).save(os.path.join(ROOT, f'site/img/mockup/{code}-{c}-sm.jpg'), quality=78, optimize=True, progressive=True)
        if code == 'SPRI':
            render(os.path.join(ROOT, 'site/img/blank/STO.jpg'), art, box).save(os.path.join(ROOT, 'site/img/brand/hero.jpg'), quality=86, optimize=True, progressive=True)
        out[code] = {'fb_photo': int(n), 'box': box, 'default': {'line': line, 'colour': col}}
    json.dump(out, open(os.path.join(HERE, 'mockups.json'), 'w'), indent=1)
    print('mockups', len(out))

if __name__ == '__main__':
    main()
