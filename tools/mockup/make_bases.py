"""Blank shirts for every fit and colour the shop sells.

Source: four studio blanks, one per fit (tools/mockup/bases/{MEN,UNI,FEM,KID}.jpg), generated in Gemini
on 2026-12-01 to match the shirts Bos-Japie sells: regular crew neck (Mens melange 185gsm, Unisex 165gsm),
fitted Ladies cut (165gsm) and Kids (145gsm). The Mens blank is grey melange, so the melange colours keep
a real heather texture. The small "BOS-JAPIE" lettering on the left shoulder copies the mark on their real
shirts (redrawn in a matching hand-lettered font, because the only copy we have is a blurry phone photo).

Output: site/img/blank/{LINE}/{COLOUR}.jpg (1200px) and -sm.jpg (520px), plus prints.json (print box per fit).
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'recolour'))
from targets import T

SIZE = 1200
BG = (244, 241, 236)                      # site background #F4F1EC
LINES = {'MEN': ['GGM', 'GRM', 'MIL', 'OAT', 'RBM'],
         'UNI': ['DPK', 'IVO', 'OLI', 'SAG', 'STO', 'TEA', 'TOB', 'WHT'],
         'FEM': ['GRM', 'OLI', 'STO', 'WHT'],
         'KID': ['GRM', 'OLI', 'PBL', 'PNK', 'STO', 'WHT']}
MELANGE = {'GGM', 'GRM', 'MIL', 'OAT', 'RBM'}
# print area per fit on the 1200px picture: centre x, top y, max width, max height
PRINT = {'MEN': (600, 285, 330, 360), 'UNI': (600, 285, 330, 360),
         'FEM': (600, 285, 290, 330), 'KID': (600, 285, 320, 350)}
# collar lettering (next to the neck rib, wearer's left, as on their real shirts): centre x, centre y, cap height px, angle (deg, anticlockwise)
LOGO = {"MEN": (742, 152, 10, 42), "UNI": (742, 152, 10, 42), "FEM": (734, 152, 9, 42), "KID": (742, 152, 10, 42)}
FONT = os.path.join(HERE, 'bases', 'PermanentMarker.ttf')


def segment(path):
    im = Image.open(path).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
    a = np.asarray(im, np.float32)
    edge = np.concatenate([a[:20].reshape(-1, 3), a[-20:].reshape(-1, 3), a[:, :20].reshape(-1, 3), a[:, -20:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    d = np.sqrt(((a - bg) ** 2).sum(2))
    m = (d > 9) | ((a[..., 0] - a[..., 2]) < (bg[0] - bg[2]) - 6)
    m = ndimage.binary_opening(m, iterations=2)
    lab, n = ndimage.label(m)
    m = lab == (np.argmax(ndimage.sum(m, lab, range(1, n + 1))) + 1)
    m = ndimage.binary_closing(ndimage.binary_fill_holes(m), iterations=3)
    soft = np.clip((ndimage.gaussian_filter(m.astype(np.float32), 1.4) - 0.5) * 1.6 + 0.5, 0, 1)
    return a, bg, soft


def logo_mask(line):
    cx, cy, cap, ang = LOGO[line]
    ft = ImageFont.truetype(FONT, int(cap * 1.45))
    w = int(ft.getlength('BOS-JAPIE')) + 20
    t = Image.new('L', (w, cap * 3), 0)
    ImageDraw.Draw(t).text((10, cap // 2), 'BOS-JAPIE', font=ft, fill=255)
    t = t.rotate(ang, resample=Image.BICUBIC, expand=True)
    full = Image.new('L', (SIZE, SIZE), 0)
    full.paste(t, (cx - t.width // 2, cy - t.height // 2))
    return np.asarray(full, np.float32) / 255


def build(line):
    a, bg, m = segment(os.path.join(HERE, 'bases', f'{line}.jpg'))
    L = a @ np.array([.299, .587, .114], np.float32)
    inside = m > 0.99
    ref = np.percentile(L[inside], 60)            # typical lit fabric
    shade = L / ref
    ink = logo_mask(line) * m
    out = {}
    for code in LINES[line]:
        t = np.array(T[code], np.float32)
        lt = t @ np.array([.299, .587, .114], np.float32)
        s = shade.copy()
        if code in MELANGE and line != 'MEN':       # white blank: add a fine heather grain
            rng = np.random.default_rng(7)
            g = ndimage.gaussian_filter(rng.normal(0, 1, s.shape).astype(np.float32), 0.6)
            s = s * (1 + 0.05 * g)
        if line == 'MEN' and code != 'GRM':
            s = 1 + (s - 1) * 1.15                  # keep the heather visible on darker melange
        if lt > 200:                                 # light shirts: soften so white does not blow out
            s = 1 + (s - 1) * 0.85
        fab = np.clip(t[None, None, :] * np.clip(s, 0.35, 1.12)[..., None], 0, 255)
        inkc = np.full(3, 30.0 if lt > 90 else 235.0)   # shoulder mark: black on light, white on dark
        fab = fab * (1 - ink[..., None] * 0.92) + inkc * ink[..., None] * 0.92
        bgimg = np.array(BG, np.float32)[None, None, :] * np.clip(L / np.median(L[~inside & (m < 0.01)]), 0.6, 1.05)[..., None]
        img = bgimg * (1 - m[..., None]) + fab * m[..., None]
        out[code] = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    return out


if __name__ == '__main__':
    root = os.path.join(ROOT, 'site', 'img', 'blank')
    for f in os.listdir(root):                       # old single-shirt blanks
        if f.endswith('.jpg'):
            os.remove(os.path.join(root, f))
    n = 0
    for line in LINES:
        d = os.path.join(root, line); os.makedirs(d, exist_ok=True)
        for code, img in build(line).items():
            img.save(os.path.join(d, f'{code}.jpg'), quality=90, optimize=True, progressive=True)
            img.resize((520, 520), Image.LANCZOS).save(os.path.join(d, f'{code}-sm.jpg'), quality=82, optimize=True, progressive=True)
            n += 1
    json.dump(PRINT, open(os.path.join(HERE, 'prints.json'), 'w'), indent=1)
    print('bases', n)
