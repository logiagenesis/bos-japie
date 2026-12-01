"""Full shop audit: checks every SKU, price, size, picture, page and link against the client's product sheet.

Usage:  python3 tools/audit.py        (exit code 1 if anything fails; report in docs/site-audit.md)
"""
import json, re, sys, xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path

import openpyxl
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
fails, notes = [], []
ok = lambda cond, msg: cond or fails.append(msg)

# ---------- 1. the client's sheet ----------
wb = openpyxl.load_workbook(ROOT / "source/product-sheet.xlsx", read_only=True)
ref = {r[3]: (r[1], r[2]) for r in list(wb["Designs Reference"].iter_rows(values_only=True))[1:] if r and r[3]}
summary = {}
for r in wb["Catalog Summary"].iter_rows(values_only=True):
    if r and r[2] and isinstance(r[5], int):
        summary[(r[0], r[2])] = r
LINE_OF = {"Male Melange": "MEN", "Unisex": "UNI", "Female": "FEM", "Kids": "KID"}
expect_line = {(LINE_OF[k[0]], k[1]): v for k, v in summary.items()}

rows = [r for r in wb["Full Product Sheet"].iter_rows(values_only=True)][1:]
rows = [r for r in rows if r and r[3]]
sheet = {}
colour_names = {}
for title, desc, cat, sku, option, tags, size, gsm, price in rows:
    ok(sku not in sheet, f"Duplicate SKU in sheet: {sku}")
    parts = sku.split("-", 3)
    ok(len(parts) == 4, f"SKU format: {sku}")
    col, des, line, sz = parts
    ok(des in ref, f"{sku}: design code not in Designs Reference")
    ok(sz == str(size).replace("/", "-"), f"{sku}: size column says {size}")
    cname = option.split(" - ")[0].strip()
    colour_names.setdefault(col, cname)
    ok(colour_names[col] == cname, f"{sku}: colour name {cname} differs from {colour_names[col]}")
    ok(option.split(" - ")[1].strip() == ref[des][0], f"{sku}: option name '{option}' vs design '{ref[des][0]}'")
    s = expect_line.get((line, col))
    ok(s is not None, f"{sku}: line/colour {line}/{col} not in Catalog Summary")
    if s:
        ok(s[3] == gsm, f"{sku}: GSM {gsm} vs summary {s[3]}")
        ok(s[8] == price, f"{sku}: price {price} vs summary {s[8]}")
    sheet[sku] = {"design": des, "line": line, "colour": col, "size": str(size), "cents": int(round(float(price) * 100))}
notes.append(f"Sheet: {len(sheet)} SKUs, {len(ref)} designs, {len(colour_names)} colours, {len(expect_line)} fit/colour combos.")
for k, v in expect_line.items():
    n = sum(1 for x in sheet.values() if (x["line"], x["colour"]) == k)
    ok(n == v[5] * v[6], f"Summary says {v[5]}x{v[6]} SKUs for {k}, sheet has {n}")

# ---------- 2. catalogue vs sheet ----------
cat = json.loads((SITE / "assets/catalog.json").read_text(encoding="utf-8"))
mock = json.loads((ROOT / "tools/mockup/mockups.json").read_text(encoding="utf-8"))
lines = {l["code"]: l for l in cat["lines"]}
active = [d for d in cat["designs"] if d["active"]]
ok(len(cat["designs"]) == len(ref), "Catalogue design count differs from sheet")
rej = {k for k in json.loads((ROOT / "tools/mockup/rejected.json").read_text()) if not k.startswith("_")}
ok({d["code"] for d in active} == set(mock) - rej, "Live designs differ from the artwork list minus rejected")
expected_skus = {}
for d in cat["designs"]:
    ok(d["name"] == ref[d["code"]][0], f"{d['code']}: name {d['name']} vs sheet {ref[d['code']][0]}")
    if not d["active"]:
        ok(not d["options"], f"{d['code']}: inactive but has options")
        continue
    sheet_opts = defaultdict(list)
    for sku, x in sheet.items():
        if x["design"] == d["code"]:
            sheet_opts[(x["line"], x["colour"])].append(x["size"])
            expected_skus[sku] = x["cents"]
    cat_opts = {(o["line"], o["colour"]): o for o in d["options"]}
    ok(set(cat_opts) == set(sheet_opts), f"{d['code']}: fit/colour combos differ from sheet")
    for k, o in cat_opts.items():
        ok(sorted(o["sizes"]) == sorted(sheet_opts.get(k, [])), f"{d['code']} {k}: sizes differ from sheet")
        ok(o["colourName"] == colour_names[o["colour"]], f"{d['code']} {k}: colour name")
        f = SITE / o["image"]
        ok(f.exists(), f"Missing picture {o['image']}")
        if f.exists():
            ok(Image.open(f).size == (520, 520), f"{o['image']} is not 520x520")
    mk = d["mockup"]
    for f in (mk["art"], mk["image"]):
        ok((SITE / f).exists(), f"Missing {f}")
    ok((SITE / mk["image"]).exists() and Image.open(SITE / mk["image"]).size == (1200, 1200), f"{mk['image']} is not 1200x1200")
    ok((mk["line"], mk["colour"]) in cat_opts, f"{d['code']}: default colour not sold in that fit")
    for line in {o["line"] for o in d["options"]}:
        ok(line in mk["boxes"], f"{d['code']}: no print box for {line}")
        x, y, w, h = mk["boxes"].get(line, [0, 0, 0, 0])
        ok(0 < x and x + w < 1200 and 0 < y and y + h < 1200, f"{d['code']}: {line} print box outside picture")
for line, code in {(o["line"], o["colour"]) for d in active for o in d["options"]}:
    ok((SITE / f"img/blank/{line}/{code}.jpg").exists(), f"Missing blank shirt {line}/{code}")
for l in cat["lines"]:
    prices = {x["cents"] for x in sheet.values() if x["line"] == l["code"]}
    ok(prices == {l["price"]}, f"Line {l['code']} price {l['price']} vs sheet {prices}")

# ---------- 3. server price list (checkout trusts only this) ----------
skus = json.loads((SITE / "api/skus.json").read_text(encoding="utf-8"))
ok(skus == expected_skus, f"api/skus.json differs from sheet for live designs ({len(skus)} vs {len(expected_skus)})")
notes.append(f"Live: {len(active)} designs, {len(expected_skus)} sellable SKUs; inactive: {len(cat['designs']) - len(active)}.")

# ---------- 4. design pages, sitemap, feed ----------
slugs = Counter(d["slug"] for d in cat["designs"])
ok(all(v == 1 for v in slugs.values()), "Duplicate slugs")
pages = {p.stem for p in (SITE / "t-shirts").glob("*.html")}
ok(pages == {d["slug"] for d in active}, "Design pages don't match live designs")
titles = Counter()
for d in active:
    t = (SITE / f"t-shirts/{d['slug']}.html").read_text(encoding="utf-8")
    titles[re.search(r"<title>(.*?)</title>", t).group(1)] += 1
    ld = [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', t)]
    prod = next(b for b in ld if b.get("@type") == "Product")
    lo, hi = prod["offers"]["lowPrice"], prod["offers"]["highPrice"]
    ok((lo, hi) == (min(lines[o["line"]]["price"] for o in d["options"]) / 100, max(lines[o["line"]]["price"] for o in d["options"]) / 100), f"{d['slug']}: JSON-LD price range")
    ok(prod["offers"]["offerCount"] == sum(len(o["sizes"]) for o in d["options"]), f"{d['slug']}: offerCount")
ok(all(v == 1 for v in titles.values()), "Duplicate page titles")
sm = (SITE / "sitemap.xml").read_text(encoding="utf-8")
for d in active:
    ok(f"t-shirts/{d['slug']}.html" in sm, f"Sitemap missing {d['slug']}")
feed = ET.parse(SITE / "feeds/google-merchant.xml").getroot()
g = "{http://base.google.com/ns/1.0}"
ids = {}
for it in feed.iter("item"):
    ids[it.find(g + "id").text] = it
ok(set(ids) == set(expected_skus), f"Merchant feed SKUs differ ({len(ids)} vs {len(expected_skus)})")
for sku, it in ids.items():
    ok(it.find(g + "price").text == f"{expected_skus.get(sku, 0) / 100:.2f} ZAR", f"Feed price {sku}")
    img = it.find(g + "image_link").text.split("/", 3)[-1]
    ok((SITE / img).exists(), f"Feed image missing {img}")
    ok(it.find(g + "color").text == colour_names[sku.split("-")[0]], f"Feed colour {sku}")

# ---------- 5. every link and asset in every page ----------
class Links(HTMLParser):
    def __init__(self): super().__init__(); self.refs = []; self.base = ""
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "base": self.base = a.get("href", "")
        for k in ("href", "src"):
            v = a.get(k)
            if v and not re.match(r"^(https?:|mailto:|tel:|#|data:|javascript:)", v):
                self.refs.append(v)
broken = []
html_files = list(SITE.glob("*.html")) + list((SITE / "t-shirts").glob("*.html"))
for f in html_files:
    p = Links(); p.feed(f.read_text(encoding="utf-8"))
    base = (f.parent / p.base).resolve() if p.base else f.parent
    for r in p.refs:
        path = r.split("#")[0].split("?")[0]
        if path in ("", "./"): continue
        if not (base / path).resolve().exists():
            broken.append(f"{f.relative_to(SITE)} -> {r}")
ok(not broken, "Broken links: " + "; ".join(sorted(set(broken))[:20]))
notes.append(f"Checked links in {len(html_files)} pages.")

# ---------- 6. wording that no longer applies ----------
for f in html_files:
    t = f.read_text(encoding="utf-8").lower()
    for bad in ("cotton", "colour preview", "digital mock-up", "photo shows", "real photo"):
        ok(bad not in t, f"{f.relative_to(SITE)} still says '{bad}'")
js = (SITE / "assets/app.js").read_text(encoding="utf-8").lower()
for bad in ("digital mock-up", "colour preview", "photo shows"):
    ok(bad not in js, f"app.js still says '{bad}'")

# ---------- report ----------
rep = ["# Bos-Japie shop audit", "", *[f"- {n}" for n in notes], "",
       "Result: **PASS**" if not fails else f"Result: **{len(fails)} problem(s)**", ""] + [f"- {x}" for x in fails[:200]]
(ROOT / "docs/site-audit.md").write_text("\n".join(rep) + "\n", encoding="utf-8")
print("\n".join(rep[:12 + min(len(fails), 40)]))
sys.exit(1 if fails else 0)
