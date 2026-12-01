"""Build the text pages (terms, delivery, returns, privacy, options) with the shop's header and footer.

Usage:  python3 tools/build_pages.py      (then python3 tools/stamp_assets.py)
Edit the page bodies in tools/pages/*.html. Each starts with <!--title: ...--> and <!--desc: ...-->.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UPDATED = "1 December 2026"

HEAD = """<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f4f1ec">
<title>%%TITLE%% | Bos-Japie</title>
<meta name="description" content="%%DESC%%">
<link rel="icon" href="img/brand/logo-sm.png">
<link rel="stylesheet" href="assets/style.css">
</head>
<body>
"""

NOTE_BAR = """<p class="note-bar"><a href="tel:+27631478128"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1Z"/></svg>063 147 8128</a><a href="mailto:info@bos-japie.co.za"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M3 6h18v12H3zM3 7l9 6 9-6"/></svg>info@bos-japie.co.za</a></p>"""

HEADER = """<header class="top">
  <a class="brand" href="./" aria-label="Bos-Japie home">
    <img src="img/brand/logo-sm.png" alt="" width="40" height="39">
    <span>Bos-Japie</span>
  </a>
  <nav class="top-nav" aria-label="Main">
    <a href="./#shop">Shop</a>
    <a href="options.html">Fits &amp; colours</a>
    <a href="options.html#custom">Custom</a>
  </nav>
  <a class="btn btn-ink btn-sm" href="./#shop">Shop</a>
</header>"""

FOOTER = """<footer class="foot">
  <div class="foot-brand"><img src="img/brand/logo-sm.png" alt="" width="40" height="39" loading="lazy"><span>Bos-Japie</span></div>
  <p><a href="tel:+27631478128">063 147 8128</a><br><a href="mailto:info@bos-japie.co.za">info@bos-japie.co.za</a><br><a href="https://wa.me/27631478128">WhatsApp us</a> · <a href="https://www.facebook.com/bosjapie">Facebook</a></p>
  <p class="foot-links"><a href="options.html">Fits, colours &amp; sizes</a><a href="delivery.html">Delivery</a><a href="returns.html">Returns &amp; exchanges</a><a href="terms.html">Terms of sale</a><a href="privacy.html">Privacy &amp; cookies</a><a href="privacy.html#cookies" onclick="if(window.bjCookieSettings){bjCookieSettings();return false}">Cookie settings</a></p>
</footer>"""

SHELL = HEAD + NOTE_BAR + "\n" + HEADER + """
<main class="page">
%%BODY%%
%%UPDATED%%
</main>
""" + FOOTER + "\n</body>\n</html>\n"

POLICY = {"delivery", "returns", "terms", "privacy"}


def main():
    for src in sorted((ROOT / "tools/pages").glob("*.html")):
        raw = src.read_text(encoding="utf-8")
        title = re.search(r"<!--title: (.*?)-->", raw).group(1)
        desc = re.search(r"<!--desc: (.*?)-->", raw).group(1)
        body = re.sub(r"<!--(title|desc): .*?-->\n?", "", raw).strip()
        updated = ""
        if src.stem in POLICY:
            updated = (f'<p class="updated">Last updated {UPDATED}. '
                       'Draft wording for the shop preview, to be confirmed by Bos-Japie before launch.</p>')
        html = (SHELL.replace("%%TITLE%%", title.replace("&", "&amp;")).replace("%%DESC%%", desc)
                .replace("%%UPDATED%%", updated).replace("%%BODY%%", body))
        (ROOT / "site" / src.name).write_text(html, encoding="utf-8")
        print("built", src.name)


if __name__ == "__main__":
    main()
