"""SEO + tracking build. Run after build_catalog.py and build_pages.py (tools/build_all.py does all of it).

Writes:
  site/assets/config.js            tracking IDs for analytics.js (from tools/site_config.json)
  site/t-shirts/<slug>.html        one indexable page per active design (title, description, Product JSON-LD)
  site/sitemap.xml, site/robots.txt
  site/feeds/google-merchant.xml   Google Merchant Center product feed (for Shopping / Performance Max ads)
  <head> block between <!--SEO--> markers in every top-level page (canonical, Open Graph, robots, JSON-LD)

While "preview": true (GitHub Pages), every page says noindex so the preview never competes with the real
domain in Google. Set it to false only on the live domain.
"""
import html, json, re
from pathlib import Path
from xml.sax.saxutils import escape as xesc

import build_pages as bp

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
CFG = json.loads((ROOT / "tools/site_config.json").read_text(encoding="utf-8"))
URL = CFG["site_url"].rstrip("/")
E = lambda s: html.escape(str(s), quote=True)
UPDATED = "2026-12-01"

cat = json.loads((SITE / "assets/catalog.json").read_text(encoding="utf-8"))
LINES = {l["code"]: l for l in cat["lines"]}
ACTIVE = [d for d in cat["designs"] if d["active"]]


def main_image(d):
    for o in d["options"]:
        if o["images"]:
            return o["images"][0], o
    if d.get("mockup"):
        mk = d["mockup"]
        return mk["image"], next(o for o in d["options"] if o["line"] == mk["line"] and o["colour"] == mk["colour"])
    return d["photos"][0]["src"], d["options"][0]


def seo_head(title, desc, path, image="img/products/fb297.jpg", kind="website", jsonld=None, noindex=False):
    tags = [f'<link rel="canonical" href="{URL}/{path}">',
            f'<meta property="og:type" content="{kind}">', f'<meta property="og:site_name" content="Bos-Japie">',
            f'<meta property="og:title" content="{E(title)}">', f'<meta property="og:description" content="{E(desc)}">',
            f'<meta property="og:url" content="{URL}/{path}">', f'<meta property="og:image" content="{URL}/{image}">',
            '<meta property="og:locale" content="en_ZA">', '<meta name="twitter:card" content="summary_large_image">']
    if CFG["preview"] or noindex:
        tags.append('<meta name="robots" content="noindex, nofollow">')
    if CFG.get("google_site_verification"):
        tags.append(f'<meta name="google-site-verification" content="{E(CFG["google_site_verification"])}">')
    tags.append('<link rel="apple-touch-icon" href="img/brand/logo-sm.png">')
    tags.append('<script src="assets/config.js"></script><script src="assets/analytics.js" defer></script>')
    for block in jsonld or []:
        tags.append('<script type="application/ld+json">' + json.dumps(block, ensure_ascii=False) + "</script>")
    return "<!--SEO-->\n" + "\n".join(tags) + "\n<!--/SEO-->"


def inject(page, block):
    p = SITE / page
    t = p.read_text(encoding="utf-8")
    t = re.sub(r"<!--SEO-->.*?<!--/SEO-->\n?", "", t, flags=re.S)
    t = t.replace("</head>", block + "\n</head>", 1)
    p.write_text(t, encoding="utf-8")


BIZ = CFG["business"]
ORG = {"@context": "https://schema.org", "@type": "ClothingStore", "@id": f"{URL}/#store", "name": BIZ["name"],
       "url": URL + "/", "logo": f"{URL}/img/brand/logo.png", "image": f"{URL}/img/products/fb297.jpg",
       "telephone": BIZ["phone"], "email": BIZ["email"], "priceRange": "R260 - R355",
       "address": {"@type": "PostalAddress", "streetAddress": BIZ["street"], "addressLocality": BIZ["city"],
                   "postalCode": BIZ["postcode"], "addressRegion": BIZ["region"], "addressCountry": BIZ["country"]},
       "sameAs": [CFG["facebook_page"], CFG["instagram"], CFG["tiktok"]]}
WEBSITE = {"@context": "https://schema.org", "@type": "WebSite", "name": "Bos-Japie", "url": URL + "/", "inLanguage": "en-ZA"}
RETURNS = {"@type": "MerchantReturnPolicy", "applicableCountry": "ZA", "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
           "merchantReturnDays": 7, "returnMethod": "https://schema.org/ReturnByMail", "returnFees": "https://schema.org/ReturnShippingFees"}
SHIPPING = {"@type": "OfferShippingDetails", "shippingRate": {"@type": "MonetaryAmount", "value": 99, "currency": "ZAR"},
            "shippingDestination": {"@type": "DefinedRegion", "addressCountry": "ZA"},
            "deliveryTime": {"@type": "ShippingDeliveryTime", "handlingTime": {"@type": "QuantitativeValue", "minValue": 3, "maxValue": 5, "unitCode": "DAY"},
                             "transitTime": {"@type": "QuantitativeValue", "minValue": 2, "maxValue": 4, "unitCode": "DAY"}}}


def product_page(d, others):
    img, opt = main_image(d)
    prices = sorted({LINES[o["line"]]["price"] for o in d["options"]})
    subj = d["subject"]
    title = f"{d['name']} ({subj}) T-shirt | Bos-Japie" if subj.lower() != d["name"].lower() else f"{d['name']} T-shirt | Bos-Japie"
    desc = (f"Bos-Japie {d['name']} T-shirt: {subj.lower()} print on the front. Mens, unisex, ladies and kids fits, "
            f"{len({o['colour'] for o in d['options']})} colours, from R{prices[0] // 100}. Printed to order, delivered in South Africa.")
    path = f"t-shirts/{d['slug']}.html"
    pjson = {"@context": "https://schema.org", "@type": "Product", "name": f"{d['name']} T-shirt",
             "description": desc, "sku": d["code"], "image": [f"{URL}/{img}"], "brand": {"@type": "Brand", "name": "Bos-Japie"},
             "category": "Apparel & Accessories > Clothing > Shirts & Tops",
             "offers": {"@type": "AggregateOffer", "priceCurrency": "ZAR", "lowPrice": prices[0] / 100, "highPrice": prices[-1] / 100,
                        "offerCount": sum(len(o["sizes"]) for o in d["options"]), "availability": "https://schema.org/InStock",
                        "url": f"{URL}/{path}", "seller": {"@id": f"{URL}/#store"},
                        "hasMerchantReturnPolicy": RETURNS, "shippingDetails": SHIPPING}}
    crumbs = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Shop", "item": URL + "/"},
        {"@type": "ListItem", "position": 2, "name": f"{d['name']} T-shirt", "item": f"{URL}/{path}"}]}
    fits = []
    for code, l in LINES.items():
        cols = [o for o in d["options"] if o["line"] == code]
        if not cols:
            continue
        sizes = cols[0]["sizes"]
        fits.append(f'<li><b>{E(l["name"])}</b> · R{l["price"] // 100} · {E(l["gsm"].replace("GSM", "gsm"))} · '
                    f'{E(", ".join(o["colourName"] for o in cols))} · sizes {E(sizes[0])} to {E(cols[-1]["sizes"][-1])}</li>')
    note = ("Picture: a real photo of this shirt." if opt["images"] else
            "Picture: a digital mock-up of Bos-Japie's own artwork on a blank shirt; it is not a photo.")
    rel = "".join(f'<a class="rel" href="t-shirts/{o["slug"]}.html"><img src="{E(main_image(o)[0].replace(".jpg", "-sm.jpg"))}" alt="{E(o["name"])} T-shirt" width="520" height="520" loading="lazy"><span>{E(o["name"])}</span></a>' for o in others)
    body = f"""<nav class="crumbs" aria-label="Breadcrumb"><a href="./">Shop</a> › <span>{E(d['name'])} T-shirt</span></nav>
<article class="prod">
  <figure class="prod-img"><img src="{E(img)}" alt="{E(d['name'])} T-shirt in {E(opt['colourName'])}" width="1200" height="1200"><figcaption>{E(note)}</figcaption></figure>
  <div class="prod-info">
    <p class="kicker">{E(subj)}</p>
    <h1>{E(d['name'])} T-shirt</h1>
    <p class="price">{'From ' if len(prices) > 1 else ''}R{prices[0] // 100}</p>
    <p class="lead">Bos-Japie T-shirt with {'an' if subj[:1].lower() in 'aeiou' else 'a'} {E(subj.lower())} ({E(d['name'])}) print on the front. Choose your fit, colour and size; every shirt is printed to order.</p>
    <p><a class="btn btn-ink" href="./?d={E(d['code'])}">Choose fit, colour &amp; size</a></p>
    <h2>Fits and colours</h2>
    <ul class="fitlist">{''.join(fits)}</ul>
    <p class="small muted">Delivery 5–9 working days to main centres · <a href="delivery.html">Delivery</a> · <a href="returns.html">Returns</a></p>
  </div>
</article>
<section class="related"><h2>More designs</h2><div class="rel-grid">{rel}</div></section>"""
    page = (bp.HEAD.replace("%%TITLE%% | Bos-Japie", E(title)).replace("%%DESC%%", E(desc))
            .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">')
            + bp.NOTE_BAR + "\n" + bp.HEADER + '\n<main class="page page-wide">\n' + body + "\n</main>\n" + bp.FOOTER + "\n</body>\n</html>\n")
    page = page.replace("</head>", seo_head(title, desc, path, img, "product", [ORG | {"@context": "https://schema.org"}, pjson, crumbs]) + "\n</head>", 1)
    (SITE / "t-shirts").mkdir(exist_ok=True)
    (SITE / path).write_text(page, encoding="utf-8")
    return path


def merchant_feed():
    """One item per design x fit x colour x size, only where the picture shows that exact colour
    (real photo, colour preview of a real photo, or the mock-up's default colour)."""
    items = []
    GENDER = {"MEN": ("male", "adult"), "UNI": ("unisex", "adult"), "FEM": ("female", "adult"), "KID": ("unisex", "kids")}
    for d in ACTIVE:
        for o in d["options"]:
            if o["images"]:
                img = o["images"][0]
            elif o.get("preview"):
                img = o["preview"]
            elif d.get("mockup") and o["colour"] == d["mockup"]["colour"]:
                img = d["mockup"]["image"]
            else:
                continue
            g, age = GENDER[o["line"]]
            L = LINES[o["line"]]
            for size in o["sizes"]:
                sku = f"{o['colour']}-{d['code']}-{o['line']}-{size.replace('/', '-')}"
                items.append(f"""<item><g:id>{sku}</g:id><g:item_group_id>{d['code']}-{o['line']}</g:item_group_id>
<g:title>{xesc(f"Bos-Japie {d['name']} T-shirt - {L['name']} {o['colourName']} {size}")}</g:title>
<g:description>{xesc(f"Bos-Japie {o['colourName']} T-shirt with a {d['subject'].lower()} ({d['name']}) print on the front. {L['name']} fit, {L['gsm'].replace('GSM', 'gsm')}. Printed to order in South Africa.")}</g:description>
<g:link>{URL}/t-shirts/{d['slug']}.html</g:link><g:image_link>{URL}/{img}</g:image_link>
<g:price>{L['price'] / 100:.2f} ZAR</g:price><g:availability>in_stock</g:availability><g:condition>new</g:condition>
<g:brand>Bos-Japie</g:brand><g:identifier_exists>no</g:identifier_exists><g:google_product_category>212</g:google_product_category>
<g:color>{xesc(o['colourName'])}</g:color><g:size>{xesc(size)}</g:size><g:gender>{g}</g:gender><g:age_group>{age}</g:age_group>
<g:shipping><g:country>ZA</g:country><g:price>99.00 ZAR</g:price></g:shipping></item>""")
    xml = ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>'
           f"<title>Bos-Japie</title><link>{URL}/</link><description>Bos-Japie T-shirts</description>\n" + "\n".join(items) + "\n</channel></rss>\n")
    (SITE / "feeds").mkdir(exist_ok=True)
    (SITE / "feeds/google-merchant.xml").write_text(xml, encoding="utf-8")
    return len(items)


def main():
    (SITE / "assets/config.js").write_text("window.BJ_CONFIG = " + json.dumps({
        "siteUrl": URL, "ga4": CFG["ga4_measurement_id"], "adsId": CFG["google_ads_id"],
        "adsPurchaseLabel": CFG["google_ads_purchase_label"], "preview": CFG["preview"]}) + ";\n", encoding="utf-8")

    for old in (SITE / "t-shirts").glob("*.html") if (SITE / "t-shirts").exists() else []:
        old.unlink()
    paths = []
    for i, d in enumerate(ACTIVE):
        others = [ACTIVE[(i + k) % len(ACTIVE)] for k in (1, 2, 3, 4)]
        paths.append(product_page(d, others))

    pages = {
        "index.html": ("Bos-Japie | South African wildlife T-shirts", "Original South African wildlife T-shirts by Bos-Japie, Pretoria. 68 animal designs, mens, unisex, ladies and kids fits, 15 colours. Printed to order, delivered nationwide.", "", [ORG, WEBSITE]),
        "options.html": ("Fits, colours & sizes | Bos-Japie", "Every Bos-Japie fit, all 15 garment colours and the sizes each fit comes in.", "options.html", None),
        "delivery.html": ("Delivery | Bos-Japie", "How long Bos-Japie orders take, what delivery costs and how tracking works.", "delivery.html", None),
        "returns.html": ("Returns & exchanges | Bos-Japie", "Returns, exchanges and refunds for Bos-Japie T-shirts.", "returns.html", None),
        "terms.html": ("Terms of sale | Bos-Japie", "Terms and conditions for buying Bos-Japie T-shirts online.", "terms.html", None),
        "privacy.html": ("Privacy & cookies | Bos-Japie", "How Bos-Japie collects, uses and protects your personal information under POPIA.", "privacy.html", None),
        "thank-you.html": ("Thank you | Bos-Japie", "Order received.", "thank-you.html", None),
        "audit.html": ("Product audit | Bos-Japie", "Internal product audit.", "audit.html", None),
    }
    for page, (t, desc, path, ld) in pages.items():
        inject(page, seo_head(t, desc, path, jsonld=ld, noindex=page in ("thank-you.html", "audit.html")))

    urls = [("", "1.0")] + [(p, "0.8") for p in paths] + [(p, "0.4") for p in ("options.html", "delivery.html", "returns.html", "terms.html", "privacy.html")]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sm += [f"<url><loc>{URL}/{p}</loc><lastmod>{UPDATED}</lastmod><priority>{pr}</priority></url>" for p, pr in urls]
    sm.append("</urlset>")
    (SITE / "sitemap.xml").write_text("\n".join(sm) + "\n", encoding="utf-8")
    robots = ("User-agent: *\nDisallow: /\n" if CFG["preview"] else
              "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /audit.html\nDisallow: /thank-you.html\n") + f"\nSitemap: {URL}/sitemap.xml\n"
    (SITE / "robots.txt").write_text(robots, encoding="utf-8")
    n = merchant_feed()
    print(f"seo: {len(paths)} design pages, sitemap {len(urls)} urls, merchant feed {n} items, preview={CFG['preview']}")


if __name__ == "__main__":
    main()
