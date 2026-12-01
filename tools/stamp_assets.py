"""Stamp ?v=<content hash> on style.css / app.js links so phones never mix old CSS with new HTML.
Run after editing site/assets/style.css or app.js:  python3 tools/stamp_assets.py"""
import hashlib, re
from pathlib import Path
site = Path(__file__).resolve().parent.parent / "site"
for name in ("style.css", "app.js"):
    h = hashlib.sha256((site / "assets" / name).read_bytes()).hexdigest()[:10]
    for page in list(site.glob("*.html")) + list(site.glob("t-shirts/*.html")) + [site / "api/page-template.html"]:
        t = page.read_text(encoding="utf-8")
        n = re.sub(rf"assets/{re.escape(name)}(\?v=[0-9a-f]+)?\"", f'assets/{name}?v={h}"', t)
        if n != t:
            page.write_text(n, encoding="utf-8")
    print(name, h)
