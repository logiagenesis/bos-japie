"""Score every artwork and its shirt preview. Writes docs/image-audit.csv and contact sheets in /tmp/sheets."""
import json, csv
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = Path(__file__).resolve().parent.parent
cat = json.load(open(ROOT / "site/assets/catalog.json"))
act = [d for d in cat["designs"] if d["active"]]
rows = []
out = Path("/tmp/sheets"); out.mkdir(exist_ok=True)
for n, d in enumerate(act, 1):
    a = Image.open(ROOT / "site" / d["mockup"]["art"]).convert("L"); g = np.asarray(a, float)
    h, w = g.shape; box = d["mockup"]["boxes"][d["mockup"]["line"]]
    edge = np.concatenate([g[:8].ravel(), g[-8:].ravel(), g[:, :8].ravel(), g[:, -8:].ravel()])
    ink = (g < 100).mean(); mid = ((g >= 60) & (g < 215)).mean(); haze = ((g >= 215) & (g < 245)).mean()
    lap = np.asarray(a.filter(ImageFilter.FIND_EDGES), float).mean()
    rows.append(dict(no=n, code=d["code"], name=d["name"], w=w, h=h, shrink=round(max(w / box[2], h / box[3]), 2),
                     edge_mean=round(edge.mean(), 1), ink=round(ink, 3), mid_grey=round(mid, 3), haze=round(haze, 3), edges=round(lap, 1)))
with open(ROOT / "docs/image-audit.csv", "w", newline="") as f:
    wr = csv.DictWriter(f, fieldnames=rows[0].keys()); wr.writeheader(); wr.writerows(rows)
# contact sheets: source art (12 per sheet) and the shirt print at 100% (chest crop)
font = ImageFont.load_default()
def sheet(kind, items, idx):
    S = 330; im = Image.new("RGB", (S * 4, (S + 22) * 3), "white"); dr = ImageDraw.Draw(im)
    for i, d in enumerate(items):
        x, y = (i % 4) * S, (i // 4) * (S + 22)
        if kind == "art":
            t = Image.open(ROOT / "site" / d["mockup"]["art"]).convert("RGB"); t.thumbnail((S - 10, S - 10))
        else:
            m = Image.open(ROOT / "site" / d["mockup"]["image"]).convert("RGB"); bx, by, bw, bh = d["mockup"]["boxes"][d["mockup"]["line"]]
            t = m.crop((bx - 20, by - 20, bx + bw + 20, by + bh + 20)); t.thumbnail((S - 10, S - 10))
        im.paste(t, (x + 5, y + 5)); dr.text((x + 6, y + S + 4), f"{rows[act.index(d)]['no']:02d} {d['code']} {d['name']}", fill="black", font=font)
    im.save(out / f"{kind}_{idx}.png")
for k in ("art", "print"):
    for i in range(0, len(act), 12): sheet(k, act[i:i + 12], i // 12)
for r in sorted(rows, key=lambda r: r["h"])[:10]: print(r)
