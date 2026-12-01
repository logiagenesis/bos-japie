"""Put the owner's own artwork (from the Bos-Japie Facebook page) on the blank shirts, per fit.

Input : a folder of NNN_CODE.jpg artwork files (NNN = Facebook photo number in the scrape index)
Output: site/img/art/CODE.jpg                     artwork for the in-browser preview (multiply blend)
        site/img/mockup/CODE.jpg|-sm.jpg          picture in the design's default fit and colour
        site/img/mockup/CODE-LINE-COLOUR-sm.jpg   small picture for every fit and colour (cards, cart, feed)
        tools/mockup/mockups.json                 print box per fit + default fit/colour + source post
Blanks and print areas come from make_bases.py (run that first).
"""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/art')
sys.path.insert(0, HERE)
from make_bases import LINES, PRINT

OLD = json.load(open(os.path.join(HERE, 'mockups.json'))) if os.path.exists(os.path.join(HERE, 'mockups.json')) else {}
DEFAULTS = [('UNI', 'STO'), ('UNI', 'OLI'), ('MEN', 'GRM'), ('UNI', 'WHT'), ('UNI', 'SAG'), ('MEN', 'OAT')]


def prep_art(path):
    g = Image.open(path).convert('L')
    g = ImageOps.autocontrast(g, cutoff=(0.5, 0))                      # clean black point
    g = g.point(lambda v: 255 if v > 238 else int(v * 255 / 238))      # paper to pure white (invisible in multiply)
    g.thumbnail((760, 760), Image.LANCZOS)
    return g


def place(g, line):
    cx, top, mw, mh = PRINT[line]
    s = min(mw / g.width, mh / g.height)
    w, h = round(g.width * s), round(g.height * s)
    return [cx - w // 2, top + round((mh - h) * 0.35), w, h]


def render(line, colour, art, box):
    base = Image.open(os.path.join(ROOT, f'site/img/blank/{line}/{colour}.jpg')).convert('RGB')
    x, y, w, h = box
    a = np.asarray(art.resize((w, h), Image.LANCZOS).convert('RGB'), np.float32)
    region = np.asarray(base.crop((x, y, x + w, y + h)), np.float32)
    base.paste(Image.fromarray((region * a / 255).astype(np.uint8)), (x, y))
    return base


def main():
    for sub in ('art', 'mockup'):
        os.makedirs(os.path.join(ROOT, 'site/img', sub), exist_ok=True)
        for old in glob.glob(os.path.join(ROOT, f'site/img/{sub}/*.jpg')):
            os.remove(old)
    out = {}
    for i, f in enumerate(sorted(glob.glob(os.path.join(SRC, '*_*.jpg')))):
        n, code = os.path.basename(f)[:-4].split('_')
        art = prep_art(f)
        art.save(os.path.join(ROOT, f'site/img/art/{code}.jpg'), quality=90, optimize=True, progressive=True)
        boxes = {line: place(art, line) for line in LINES}
        d = OLD.get(code, {}).get('default') or dict(zip(('line', 'colour'), DEFAULTS[i % len(DEFAULTS)]))
        for line, cols in LINES.items():
            for c in cols:
                img = render(line, c, art, boxes[line])
                if (line, c) == (d['line'], d['colour']):
                    img.save(os.path.join(ROOT, f'site/img/mockup/{code}.jpg'), quality=88, optimize=True, progressive=True)
                    img.resize((520, 520), Image.LANCZOS).save(os.path.join(ROOT, f'site/img/mockup/{code}-sm.jpg'), quality=82, optimize=True, progressive=True)
                    if code == 'SPRI':
                        img.save(os.path.join(ROOT, 'site/img/brand/hero.jpg'), quality=88, optimize=True, progressive=True)
                img.resize((520, 520), Image.LANCZOS).save(os.path.join(ROOT, f'site/img/mockup/{code}-{line}-{c}-sm.jpg'), quality=80, optimize=True, progressive=True)
        out[code] = {'fb_photo': int(n), 'boxes': boxes, 'default': d}
    json.dump(out, open(os.path.join(HERE, 'mockups.json'), 'w'), indent=1)
    print('mockups', len(out))


if __name__ == '__main__':
    main()
