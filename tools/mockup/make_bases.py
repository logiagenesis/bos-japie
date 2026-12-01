"""Blank shirts in all 15 colours, made from one real Bos-Japie photo (fb278, white unisex)
with the chest print removed. Same shape for every colour, so switching colours never jumps."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
sys.path.insert(0, os.path.join(HERE, '..', 'recolour'))
import numpy as np
from PIL import Image, ImageFilter
from recolour import load, analyse, _inner, MEL
from targets import T

SRC = 278
CHEST = (420, 230, 800, 580)   # x0,y0,x1,y1 of the area whose print is removed (shoulder logo stays)

from scipy import ndimage
def gblur(a, r):
    return ndimage.gaussian_filter(np.asarray(a, np.float32), r)

def blank_shading():
    im, m = load(SRC); L, bl, ink, base = analyse(im, m); ink = ink * _inner(SRC, m)
    x0, y0, x1, y1 = CHEST
    chest = np.zeros_like(ink); chest[y0:y1, x0:x1] = 1
    # remove the whole print area (its bounding box, grown and feathered), not just the dark pixels
    yy, xx = np.where((ink * chest) > 0.08)
    bx0, bx1 = np.percentile(xx, [0.2, 99.8]); by0, by1 = np.percentile(yy, [0.2, 99.8])
    box = np.zeros_like(ink); box[int(by0) - 18:int(by1) + 18, int(bx0) - 18:int(bx1) + 18] = 1
    kill = np.clip(gblur(box, 6) * 1.6, 0, 1)
    shade = L / bl
    w = (1 - kill) * (m > 0.5)
    fill = gblur(shade * w, 40) / np.maximum(gblur(w, 40), 1e-3)  # normalised blur fills the holes
    s = shade * (1 - kill) + fill * kill
    keep_ink = ink * (1 - chest)                               # shoulder logo + neck label stay
    return im, m, L, s, keep_ink

def make(code, t, im, m, L, s, keep_ink):
    sm_ = np.asarray(Image.fromarray(np.clip(s * 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), np.float32) / 128
    detail = 0.9 if code in MEL else 0.12
    ss = sm_ + (s - sm_) * detail
    if code in MEL:
        rng = np.random.default_rng(7)
        g = rng.normal(0, 1, ss.shape).astype(np.float32)
        g = np.asarray(Image.fromarray(np.clip(g * 40 + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 40 - 3.2
        ss = ss * (1 + 0.07 * g)
    tt = np.array(t, np.float32); lt = tt @ np.array([.299, .587, .114], np.float32)
    ss = 1 + (ss - 1) * (1.0 if lt < 140 else 0.8); ss = np.clip(ss, 0.45, 1.25)
    fab = np.clip(tt[None, None, :] * ss[..., None], 0, 255)
    inkc = np.repeat(L[..., None], 3, 2) * 0.6 + 28 * 0.4
    a = keep_ink[..., None]
    shirt = fab * (1 - a) + inkc * a
    mm = m[..., None]
    return Image.fromarray(np.clip(im * (1 - mm) + shirt * mm, 0, 255).astype(np.uint8))

if __name__ == '__main__':
    parts = blank_shading()
    out = os.path.join(ROOT, 'site', 'img', 'blank'); os.makedirs(out, exist_ok=True)
    for code, t in T.items():
        img = make(code, t, *parts)
        img.save(os.path.join(out, f'{code}.jpg'), quality=86, optimize=True, progressive=True)
        img.resize((520, 520), Image.LANCZOS).save(os.path.join(out, f'{code}-sm.jpg'), quality=80, optimize=True, progressive=True)
    print('bases', len(T))
