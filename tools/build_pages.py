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
<meta name="theme-color" content="#ebe6dc">
<title>%%TITLE%% | Bos-Japie</title>
<meta name="description" content="%%DESC%%">
<link rel="icon" href="img/brand/logo-sm.png">
<link rel="preload" href="assets/fonts/caslon-display.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="assets/style.css">
</head>
<body>
"""

NOTE_BAR = """<div class="note-bar"><div class="nb-in"><p class="nb-msg">Printed to order in South Africa<span aria-hidden="true">·</span>Adults R355, kids R260</p><nav class="nb-contact" aria-label="Contact"><a href="tel:+27631478128"><span class="nb-k">Call</span>063 147 8128</a><a href="mailto:info@bos-japie.co.za"><span class="nb-k">Email</span>info@bos-japie.co.za</a><a class="nb-fb" href="https://www.facebook.com/bosjapie" rel="noopener" aria-label="Bos-Japie on Facebook"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.6V21h2.9Z"/></svg><span>Facebook</span></a><a class="nb-fb" href="https://www.instagram.com/bos.japie/" rel="noopener" aria-label="Bos-Japie on Instagram"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 7.3A4.7 4.7 0 1 0 12 16.7 4.7 4.7 0 0 0 12 7.3Zm0 7.8a3.1 3.1 0 1 1 0-6.2 3.1 3.1 0 0 1 0 6.2Zm6-8a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0ZM21 8.2c-.1-1.5-.4-2.8-1.5-3.8S17.3 3 15.8 3H8.2C6.7 3 5.4 3.4 4.4 4.4S3 6.7 3 8.2v7.6c0 1.5.4 2.8 1.4 3.8s2.3 1.3 3.8 1.4h7.6c1.5-.1 2.8-.4 3.8-1.4s1.4-2.3 1.4-3.8V8.2Zm-2 9.2a3 3 0 0 1-1.7 1.7c-1.2.5-3.9.4-5.3.4s-4.1.1-5.3-.4A3 3 0 0 1 5 17.4c-.5-1.2-.4-3.9-.4-5.4s-.1-4.1.4-5.3A3 3 0 0 1 6.7 5c1.2-.5 3.9-.4 5.3-.4s4.1-.1 5.3.4A3 3 0 0 1 19 6.7c.5 1.2.4 3.9.4 5.3s.1 4.2-.4 5.4Z"/></svg><span>Instagram</span></a></nav></div></div>"""

HEADER = """<header class="top">
  <nav class="top-nav" aria-label="Main">
    <a href="./#shop">Shop</a>
    <a href="options.html">Fits &amp; colours</a>
    <a href="options.html#custom">Custom design</a>
  </nav>
  <a class="brand" href="./" aria-label="Bos-Japie home">
    <img src="img/brand/logo-sm.png" alt="" width="40" height="39">
    <span>Bos-Japie</span>
  </a>
  <div class="top-end"><a class="top-link" href="./#shop">Shop all</a></div>
</header>"""

FOOTER = """<footer class="foot">
  <div class="foot-in">
    <div class="foot-top">
      <a class="foot-brand" href="./"><img src="img/brand/logo-sm.png" alt="" width="56" height="54" loading="lazy"><span>Bos-Japie</span></a>
      <p class="foot-tag">South African wildlife T-shirts from Moreleta Park, Pretoria. Every shirt is printed to order in the fit, colour and size you choose.</p>
    </div>
    <div class="foot-cols">
      <nav aria-label="Shop"><h3>Shop</h3><a href="./#shop">All designs</a><a href="./?fit=MEN#shop">Mens</a><a href="./?fit=UNI#shop">Unisex</a><a href="./?fit=FEM#shop">Ladies</a><a href="./?fit=KID#shop">Kids</a><a href="options.html#custom">Custom design</a></nav>
      <nav aria-label="Help"><h3>Help</h3><a href="options.html">Fits, colours &amp; sizes</a><a href="delivery.html">Delivery</a><a href="returns.html">Returns &amp; exchanges</a><a href="terms.html">Terms of sale</a><a href="privacy.html">Privacy &amp; cookies</a><a href="privacy.html#cookies" onclick="if(window.bjCookieSettings){bjCookieSettings();return false}">Cookie settings</a></nav>
      <div class="foot-contact"><h3>Contact</h3><a href="tel:+27631478128">063 147 8128</a><a href="mailto:info@bos-japie.co.za">info@bos-japie.co.za</a><a href="https://wa.me/27631478128">WhatsApp</a><p>Moreleta Park, Pretoria</p></div>
      <nav aria-label="Follow"><h3>Follow</h3><a href="https://www.facebook.com/bosjapie" rel="noopener">Facebook</a><a href="https://www.instagram.com/bos.japie/" rel="noopener">Instagram</a><a href="https://www.tiktok.com/@bos_japie" rel="noopener">TikTok</a></nav>
    </div>
    <p class="foot-sign" aria-hidden="true">Die Bos Roep!</p>
    <div class="foot-bottom"><span>© 2026 Bos-Japie</span><span>Card payments secured by Yoco</span><span>Website by <a href="https://logi-ink.co.za" rel="noopener">Logi-Ink</a></span></div>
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
