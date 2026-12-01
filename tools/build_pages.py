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

NOTE_BAR = """<div class="note-bar"><div class="nb-in"><a href="tel:+27631478128"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1Z"/></svg><span>063 147 8128</span></a><span class="nb-sep" aria-hidden="true"></span><a href="mailto:info@bos-japie.co.za"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M3 6h18v12H3zM3 7l9 6 9-6"/></svg><span>info@bos-japie.co.za</span></a><span class="nb-sep" aria-hidden="true"></span><a class="nb-fb" href="https://www.facebook.com/bosjapie" rel="noopener" aria-label="Bos-Japie on Facebook"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.6V21h2.9Z"/></svg></a></div></div>"""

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
  <div class="foot-in">
    <div class="foot-top">
      <a class="foot-brand" href="./"><img src="img/brand/logo-sm.png" alt="" width="56" height="54" loading="lazy"><span>Bos-Japie<small>Die Bos Roep!</small></span></a>
      <p class="foot-tag">Original South African wildlife T-shirts. Printed to order and couriered nationwide.</p>
      <div class="foot-social">
        <a href="https://www.facebook.com/bosjapie" rel="noopener" aria-label="Facebook"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.6V21h2.9Z"/></svg></a>
        <a href="https://www.instagram.com/bos.japie" rel="noopener" aria-label="Instagram"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.5h.01"/></svg></a>
        <a href="https://www.tiktok.com/@bos_japie" rel="noopener" aria-label="TikTok"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M16.6 3c.4 2.1 1.7 3.4 3.9 3.6v3a7 7 0 0 1-3.9-1.2v6.3a5.7 5.7 0 1 1-5.7-5.7h.6v3.1a2.6 2.6 0 1 0 2 2.5V3h3.1Z"/></svg></a>
        <a href="https://wa.me/27631478128" rel="noopener" aria-label="WhatsApp"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .2-1.2c-.1-.2-.3-.2-.5-.3Z"/></svg></a>
      </div>
    </div>
    <div class="foot-cols">
      <nav aria-label="Shop"><h3>Shop</h3><a href="./#shop">All designs</a><a href="./?fit=MEN#shop">Mens</a><a href="./?fit=UNI#shop">Unisex</a><a href="./?fit=FEM#shop">Ladies</a><a href="./?fit=KID#shop">Kids</a><a href="options.html">Fits, colours &amp; sizes</a><a href="options.html#custom">Create your own design</a></nav>
      <nav aria-label="Help"><h3>Help</h3><a href="delivery.html">Delivery</a><a href="returns.html">Returns &amp; exchanges</a><a href="terms.html">Terms of sale</a><a href="privacy.html">Privacy &amp; cookies</a><a href="privacy.html#cookies" onclick="if(window.bjCookieSettings){bjCookieSettings();return false}">Cookie settings</a></nav>
      <div class="foot-contact"><h3>Contact</h3><a href="tel:+27631478128">063 147 8128</a><a href="mailto:info@bos-japie.co.za">info@bos-japie.co.za</a><a href="https://wa.me/27631478128">WhatsApp us</a><p>Moreleta Park, Pretoria</p></div>
    </div>
    <div class="foot-bottom"><span>© 2026 Bos-Japie</span><span>Secure card payments by Yoco</span></div>
  </div>
</footer>
<a class="wa-fab" href="https://wa.me/27631478128?text=Hi%20Bos-Japie%2C%20" rel="noopener" aria-label="Chat to Bos-Japie on WhatsApp"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .2-1.2c-.1-.2-.3-.2-.5-.3Z"/></svg><span>Chat to us</span></a>"""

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
