<?php
// Shop admin: shared helpers. Everything the admin changes is written back to the same files the
// storefront already uses (assets/catalog.json, api/skus.json, t-shirts/*.html, sitemap.xml, feeds/).
declare(strict_types=1);
require_once __DIR__ . '/lib.php';

const BJ_SITE = __DIR__ . '/..';
const BJ_SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '1/2', '3/4', '5/6', '7/8', '9/10', '11/12', '13/14'];
const BJ_SWATCH = ['GGM' => '#635b64', 'GRM' => '#bbbbc1', 'RBM' => '#2d74b3', 'OLI' => '#666d57', 'OAT' => '#b4aaa3', 'WHT' => '#e8e8ea',
    'STO' => '#b7b29f', 'MIL' => '#676b59', 'IVO' => '#e2dbca', 'TEA' => '#28767e', 'SAG' => '#96a080', 'TOB' => '#8c5c37',
    'DPK' => '#c09294', 'PBL' => '#96b4cf', 'PNK' => '#d48aaa'];

// ---------- settings ----------
function bj_settings_defaults(array $cfg): array {
    return [
        'store_name' => 'Bos-Japie', 'store_tagline' => 'Die Bos Roep!', 'store_phone' => '+27631478128',
        'owner_email' => $cfg['owner_email'] ?? '', 'custom_email' => $cfg['custom_email'] ?? ($cfg['owner_email'] ?? ''),
        'street' => '710 Lobelia St, Moreleta Park', 'city' => 'Pretoria', 'postcode' => '0044', 'region' => 'Gauteng', 'country' => 'ZA',
        'delivery_fee' => (int) ($cfg['delivery_fee'] ?? 9900), 'free_delivery_from' => (int) ($cfg['free_delivery_from'] ?? 0),
        'hide_from_search' => true, // stays hidden from Google until the owner switches it off at launch
        'facebook' => 'https://www.facebook.com/bosjapie', 'instagram' => 'https://www.instagram.com/bos.japie', 'tiktok' => 'https://www.tiktok.com/@bos_japie',
        'couriers' => ['The Courier Guy', 'PostNet', 'Pargo', 'Aramex', 'Fastway / Aramex', 'Pudo', 'Collect in person'],
    ];
}
function bj_settings(array $cfg): array {
    $f = bj_data_dir() . '/settings.json';
    $s = is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
    return array_merge(bj_settings_defaults($cfg), $s);
}
function bj_settings_save(array $s): void {
    bj_write(bj_data_dir() . '/settings.json', json_encode($s, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
}

// ---------- users ----------
function bj_users(): array {
    $f = bj_data_dir() . '/users.json';
    return is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
}
function bj_users_save(array $u): void {
    bj_write(bj_data_dir() . '/users.json', json_encode(array_values($u), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
}
function bj_user_public(array $u): array {
    return ['id' => $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'role' => $u['role'] ?? 'staff', 'createdAt' => $u['createdAt'] ?? '', 'lastLogin' => $u['lastLogin'] ?? ''];
}

// ---------- activity log ----------
function bj_log(string $who, string $text): void {
    $f = bj_data_dir() . '/activity.log';
    file_put_contents($f, json_encode(['at' => date('c'), 'by' => $who, 'text' => $text], JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
}
function bj_activity(int $n = 60): array {
    $f = bj_data_dir() . '/activity.log';
    if (!is_file($f)) return [];
    $lines = array_slice(file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [], -$n);
    return array_reverse(array_values(array_filter(array_map(fn($l) => json_decode($l, true), $lines))));
}

// ---------- orders ----------
function bj_order_path(string $id): string {
    if (!preg_match('/^BJ-\d{6}-[A-Z0-9]{5}$/', $id)) { throw new InvalidArgumentException('Unknown order'); }
    return bj_orders_dir() . '/' . $id . '.json';
}
function bj_order_load(string $id): array {
    $p = bj_order_path($id);
    if (!is_file($p)) { throw new InvalidArgumentException('Order not found'); }
    return bj_order_norm(json_decode((string) file_get_contents($p), true) ?: []);
}
function bj_order_norm(array $o): array {
    $o += ['fulfillment' => 'unfulfilled', 'events' => [], 'tags' => [], 'note' => '', 'archived' => false, 'tracking' => null];
    return $o;
}
function bj_orders_all(): array {
    $out = [];
    foreach (glob(bj_orders_dir() . '/BJ-*.json') ?: [] as $f) {
        $o = json_decode((string) file_get_contents($f), true);
        if (is_array($o) && isset($o['orderId'])) { $out[] = bj_order_norm($o); }
    }
    usort($out, fn($a, $b) => strcmp($b['createdAt'], $a['createdAt']));
    return $out;
}

// ---------- catalogue ----------
function bj_catalog(): array {
    $c = json_decode((string) file_get_contents(BJ_SITE . '/assets/catalog.json'), true);
    if (!is_array($c) || !isset($c['designs'], $c['lines'])) { throw new RuntimeException('catalog.json is unreadable'); }
    return bj_catalog_fill_lines($c);
}

/** Give every fit its colour list (code, name, swatch, sizes). Older catalogues only had these inside each design. */
function bj_catalog_fill_lines(array $c): array {
    foreach ($c['lines'] as &$l) {
        if (!empty($l['colours'])) continue;
        $cols = [];
        foreach ($c['designs'] as $d) {
            foreach ($d['options'] as $o) {
                if ($o['line'] !== $l['code']) continue;
                $k = $o['colour'];
                $cols[$k] ??= ['code' => $k, 'name' => $o['colourName'], 'hex' => BJ_SWATCH[$k] ?? '#cccccc', 'sizes' => []];
                $cols[$k]['sizes'] = array_values(array_unique(array_merge($cols[$k]['sizes'], $o['sizes'])));
            }
        }
        foreach ($cols as &$x) { usort($x['sizes'], fn($a, $b) => array_search($a, BJ_SIZE_ORDER) <=> array_search($b, BJ_SIZE_ORDER)); }
        unset($x);
        ksort($cols);
        $l['colours'] = array_values($cols);
    }
    unset($l);
    return $c;
}

function bj_slugify(string ...$parts): string {
    $t = implode('-', $parts);
    $t = function_exists('iconv') ? (string) @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $t) : $t;
    return trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($t)), '-');
}
function bj_design_slug(array $d): string {
    $name = trim($d['name']); $subj = trim($d['subject'] ?: $d['name']);
    $parts = stripos($subj, $name) !== false ? [$subj] : [$name, $subj];
    return bj_slugify(...array_merge($parts, ['t-shirt']));
}

/** Clean one design coming from the admin, against the fits/colours that exist. */
function bj_design_clean(array $in, array $cat, ?array $old): array {
    $code = strtoupper(trim((string) ($in['code'] ?? '')));
    if (!preg_match('/^[A-Z0-9]{2,8}$/', $code)) { throw new InvalidArgumentException('The design code must be 2 to 8 letters or numbers (for example LEEU).'); }
    $name = trim(strip_tags((string) ($in['name'] ?? '')));
    if ($name === '' || mb_strlen($name) > 80) { throw new InvalidArgumentException('Give the product a title (up to 80 characters).'); }
    $subject = trim(strip_tags((string) ($in['subject'] ?? ''))) ?: $name;
    $lines = [];
    foreach ($cat['lines'] as $l) { $lines[$l['code']] = $l; }
    $opts = [];
    foreach ((array) ($in['options'] ?? []) as $o) {
        $lc = (string) ($o['line'] ?? ''); $cc = (string) ($o['colour'] ?? '');
        if (!isset($lines[$lc])) continue;
        $col = null;
        foreach ($lines[$lc]['colours'] as $x) { if ($x['code'] === $cc) { $col = $x; } }
        if (!$col) continue;
        $opts["$lc-$cc"] = ['line' => $lc, 'colour' => $cc, 'colourName' => $col['name'], 'image' => "img/mockup/$code-$lc-$cc-sm.jpg", 'sizes' => $col['sizes']];
    }
    $rank = array_keys($lines);
    usort($opts, fn($a, $b) => [array_search($a['line'], $rank), $a['colour']] <=> [array_search($b['line'], $rank), $b['colour']]);
    $active = !empty($in['active']);
    $mk = $in['mockup'] ?? ($old['mockup'] ?? null);
    if ($mk) {
        $boxes = [];
        foreach ($lines as $lc => $_) {
            $b = $mk['boxes'][$lc] ?? null;
            if (is_array($b) && count($b) === 4) { $boxes[$lc] = array_map(fn($v) => max(0, min(1200, (int) round((float) $v))), array_values($b)); }
        }
        $mk = ['art' => "img/art/$code.jpg", 'boxes' => $boxes, 'image' => "img/mockup/$code.jpg",
               'line' => (string) ($mk['line'] ?? ''), 'colour' => (string) ($mk['colour'] ?? '')] + (isset($mk['fbPhoto']) ? ['fbPhoto' => $mk['fbPhoto']] : []);
    }
    if ($active) {
        if (!$opts) { throw new InvalidArgumentException('An active product needs at least one fit and colour switched on.'); }
        if (!$mk || !is_file(BJ_SITE . "/img/art/$code.jpg")) { throw new InvalidArgumentException('Upload the artwork before setting the product to Active.'); }
        $hasDefault = false;
        foreach ($opts as $o) { if ($o['line'] === $mk['line'] && $o['colour'] === $mk['colour']) $hasDefault = true; }
        if (!$hasDefault) { $mk['line'] = $opts[0]['line']; $mk['colour'] = $opts[0]['colour']; }
        foreach ($opts as $o) {
            if (!is_file(BJ_SITE . '/' . $o['image'])) { throw new InvalidArgumentException("The preview picture for {$o['line']} {$o['colourName']} is missing. Open the product and press Save again to rebuild the pictures."); }
        }
    }
    $d = ['code' => $code, 'slug' => '', 'name' => $name, 'subject' => $subject, 'active' => $active, 'options' => array_values($opts)];
    if ($mk) $d['mockup'] = $mk;
    foreach (['description', 'tags', 'seoTitle', 'seoDescription'] as $k) {
        if (isset($in[$k]) && $in[$k] !== '' && $in[$k] !== []) $d[$k] = is_array($in[$k]) ? array_values(array_map('strval', $in[$k])) : mb_substr(trim(strip_tags((string) $in[$k])), 0, 2000);
    }
    $d['slug'] = bj_design_slug($d);
    return $d;
}

// ---------- publishing: everything the storefront reads ----------
function bj_publish(array $cat, array $cfg): array {
    $set = bj_settings($cfg);
    $url = rtrim((string) ($cfg['site_url'] ?? ''), '/');
    // unique slugs
    $seen = [];
    foreach ($cat['designs'] as &$d) {
        $base = $d['slug'] ?: bj_design_slug($d); $s = $base; $i = 2;
        while (isset($seen[$s])) { $s = preg_replace('/-t-shirt$/', '', $base) . '-' . $i++ . '-t-shirt'; }
        $d['slug'] = $s; $seen[$s] = true;
    }
    unset($d);
    $prices = [];
    foreach ($cat['lines'] as $l) { $prices[$l['code']] = (int) $l['price']; }
    $skus = [];
    foreach ($cat['designs'] as $d) {
        if (empty($d['active'])) continue;
        foreach ($d['options'] as $o) {
            foreach ($o['sizes'] as $sz) { $skus[$o['colour'] . '-' . $d['code'] . '-' . $o['line'] . '-' . str_replace('/', '-', $sz)] = $prices[$o['line']]; }
        }
    }
    bj_write(BJ_SITE . '/assets/catalog.json', json_encode($cat, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    bj_write(__DIR__ . '/skus.json', json_encode($skus, JSON_UNESCAPED_SLASHES));
    $pages = bj_build_product_pages($cat, $set, $url);
    bj_build_sitemap($pages, $url, $set);
    $feed = bj_build_feed($cat, $set, $url);
    return ['skus' => count($skus), 'pages' => count($pages), 'feed' => $feed, 'active' => count(array_filter($cat['designs'], fn($d) => !empty($d['active'])))];
}

function bj_e($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

function bj_build_product_pages(array $cat, array $set, string $url): array {
    $tpl = (string) @file_get_contents(__DIR__ . '/page-template.html');
    $dir = BJ_SITE . '/t-shirts';
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    if ($tpl === '') return array_map(fn($f) => 't-shirts/' . basename($f), glob("$dir/*.html") ?: []);
    $lines = [];
    foreach ($cat['lines'] as $l) { $lines[$l['code']] = $l; }
    $active = array_values(array_filter($cat['designs'], fn($d) => !empty($d['active'])));
    $keep = [];
    $mainOpt = function (array $d) {
        foreach ($d['options'] as $o) { if ($o['line'] === ($d['mockup']['line'] ?? '') && $o['colour'] === ($d['mockup']['colour'] ?? '')) return $o; }
        return $d['options'][0];
    };
    $store = ['@context' => 'https://schema.org', '@type' => 'ClothingStore', '@id' => "$url/#store", 'name' => $set['store_name'], 'url' => "$url/",
        'logo' => "$url/img/brand/logo.png", 'image' => "$url/img/brand/hero.jpg", 'telephone' => $set['store_phone'], 'email' => $set['owner_email'], 'priceRange' => '',
        'address' => ['@type' => 'PostalAddress', 'streetAddress' => $set['street'], 'addressLocality' => $set['city'], 'postalCode' => $set['postcode'],
            'addressRegion' => $set['region'], 'addressCountry' => $set['country']],
        'sameAs' => array_values(array_filter([$set['facebook'], $set['instagram'], $set['tiktok']]))];
    $allp = array_map(fn($l) => (int) $l['price'], $cat['lines']);
    $store['priceRange'] = $allp ? 'R' . intdiv(min($allp), 100) . ' - R' . intdiv(max($allp), 100) : '';
    $n = count($active);
    foreach ($active as $i => $d) {
        $opt = $mainOpt($d);
        $img = $d['mockup']['image'] ?? $opt['image'];
        $pr = array_values(array_unique(array_map(fn($o) => (int) $lines[$o['line']]['price'], $d['options']))); sort($pr);
        $subj = $d['subject'];
        $title = strcasecmp($subj, $d['name']) !== 0 ? "{$d['name']} ($subj) T-shirt | {$set['store_name']}" : "{$d['name']} T-shirt | {$set['store_name']}";
        if (!empty($d['seoTitle'])) $title = $d['seoTitle'];
        $ncol = count(array_unique(array_column($d['options'], 'colour')));
        $desc = $d['seoDescription'] ?? sprintf('%s %s T-shirt: %s print on the front. %s, %d colours, R%d%s. Printed to order, delivered in South Africa.',
            $set['store_name'], $d['name'], mb_strtolower($subj), 'Mens, unisex, ladies and kids fits', $ncol, intdiv($pr[0], 100), count($pr) > 1 ? ' to R' . intdiv(end($pr), 100) : '');
        $path = "t-shirts/{$d['slug']}.html";
        $offers = ['@type' => 'AggregateOffer', 'priceCurrency' => 'ZAR', 'lowPrice' => $pr[0] / 100, 'highPrice' => end($pr) / 100,
            'offerCount' => array_sum(array_map(fn($o) => count($o['sizes']), $d['options'])), 'availability' => 'https://schema.org/InStock',
            'url' => "$url/$path", 'seller' => ['@id' => "$url/#store"],
            'hasMerchantReturnPolicy' => ['@type' => 'MerchantReturnPolicy', 'applicableCountry' => 'ZA', 'returnPolicyCategory' => 'https://schema.org/MerchantReturnFiniteReturnWindow',
                'merchantReturnDays' => 7, 'returnMethod' => 'https://schema.org/ReturnByMail', 'returnFees' => 'https://schema.org/ReturnShippingFees'],
            'shippingDetails' => ['@type' => 'OfferShippingDetails', 'shippingRate' => ['@type' => 'MonetaryAmount', 'value' => ((int) $set['delivery_fee']) / 100, 'currency' => 'ZAR'],
                'shippingDestination' => ['@type' => 'DefinedRegion', 'addressCountry' => 'ZA'],
                'deliveryTime' => ['@type' => 'ShippingDeliveryTime', 'handlingTime' => ['@type' => 'QuantitativeValue', 'minValue' => 3, 'maxValue' => 5, 'unitCode' => 'DAY'],
                    'transitTime' => ['@type' => 'QuantitativeValue', 'minValue' => 2, 'maxValue' => 4, 'unitCode' => 'DAY']]]];
        $product = ['@context' => 'https://schema.org', '@type' => 'Product', 'name' => "{$d['name']} T-shirt", 'description' => $desc, 'sku' => $d['code'],
            'image' => ["$url/$img"], 'brand' => ['@type' => 'Brand', 'name' => $set['store_name']], 'category' => 'Apparel & Accessories > Clothing > Shirts & Tops', 'offers' => $offers];
        $crumbs = ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => [
            ['@type' => 'ListItem', 'position' => 1, 'name' => 'Shop', 'item' => "$url/"],
            ['@type' => 'ListItem', 'position' => 2, 'name' => "{$d['name']} T-shirt", 'item' => "$url/$path"]]];
        $seo = ["<link rel=\"canonical\" href=\"$url/$path\">", '<meta property="og:type" content="product">',
            '<meta property="og:site_name" content="' . bj_e($set['store_name']) . '">', '<meta property="og:title" content="' . bj_e($title) . '">',
            '<meta property="og:description" content="' . bj_e($desc) . '">', "<meta property=\"og:url\" content=\"$url/$path\">",
            "<meta property=\"og:image\" content=\"$url/$img\">", '<meta property="og:locale" content="en_ZA">', '<meta name="twitter:card" content="summary_large_image">'];
        if (!empty($set['hide_from_search'])) $seo[] = '<meta name="robots" content="noindex, nofollow">';
        $seo[] = '<link rel="apple-touch-icon" href="img/brand/logo-sm.png">';
        $seo[] = '<script src="assets/config.js"></script><script src="assets/analytics.js" defer></script>';
        foreach ([$store, $product, $crumbs] as $b) $seo[] = '<script type="application/ld+json">' . json_encode($b, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . '</script>';
        $fits = '';
        foreach ($lines as $lc => $l) {
            $cols = array_values(array_filter($d['options'], fn($o) => $o['line'] === $lc));
            if (!$cols) continue;
            $fits .= '<li><b>' . bj_e($l['name']) . '</b> · R' . intdiv((int) $l['price'], 100) . ' · ' . bj_e(str_replace('GSM', 'gsm', (string) $l['gsm'])) . ' · '
                . bj_e(implode(', ', array_column($cols, 'colourName'))) . ' · sizes ' . bj_e($cols[0]['sizes'][0] ?? '') . ' to ' . bj_e(end($cols)['sizes'][count(end($cols)['sizes']) - 1] ?? '') . '</li>';
        }
        $rel = '';
        for ($k = 1; $k <= min(4, $n - 1); $k++) {
            $o = $active[($i + $k) % $n];
            $rel .= '<a class="rel" href="t-shirts/' . bj_e($o['slug']) . '.html"><img src="' . bj_e($mainOpt($o)['image']) . '" alt="' . bj_e($o['name']) . ' T-shirt" width="520" height="520" loading="lazy"><span>' . bj_e($o['name']) . '</span></a>';
        }
        $article = preg_match('/^[aeiou]/i', $subj) ? 'an' : 'a';
        $priceTxt = 'R' . intdiv($pr[0], 100) . (count($pr) > 1 ? ' – R' . intdiv(end($pr), 100) : '');
        $lead = !empty($d['description']) ? bj_e($d['description'])
            : "{$set['store_name']} T-shirt with $article " . bj_e(mb_strtolower($subj)) . ' (' . bj_e($d['name']) . ') print on the front. Choose your fit, colour and size; every shirt is printed to order.';
        $body = '<nav class="crumbs" aria-label="Breadcrumb"><a href="./">Shop</a> › <span>' . bj_e($d['name']) . " T-shirt</span></nav>\n<article class=\"prod\">\n"
            . '  <figure class="prod-img"><img src="' . bj_e($img) . '" alt="' . bj_e($d['name']) . ' T-shirt in ' . bj_e($opt['colourName']) . '" width="1200" height="1200"><figcaption>Printed to order. Picture: a preview of the print on a blank shirt; the real print may differ slightly in size and position.</figcaption></figure>' . "\n"
            . "  <div class=\"prod-info\">\n    <p class=\"kicker\">" . bj_e($subj) . "</p>\n    <h1>" . bj_e($d['name']) . " T-shirt</h1>\n    <p class=\"price\">$priceTxt</p>\n"
            . "    <p class=\"lead\">$lead</p>\n    <p><a class=\"btn btn-ink\" href=\"./?d=" . bj_e($d['code']) . "\">Choose fit, colour &amp; size</a></p>\n"
            . "    <h2>Fits and colours</h2>\n    <ul class=\"fitlist\">$fits</ul>\n"
            . "    <p class=\"small muted\">Delivery 5–9 working days to main centres · <a href=\"delivery.html\">Delivery</a> · <a href=\"returns.html\">Returns</a></p>\n  </div>\n</article>\n"
            . "<section class=\"related\"><h2>More designs</h2><div class=\"rel-grid\">$rel</div></section>";
        $html = strtr($tpl, ['%%TITLE%%' => bj_e($title), '%%DESC%%' => bj_e($desc), '%%SEO%%' => "<!--SEO-->\n" . implode("\n", $seo) . "\n<!--/SEO-->", '%%BODY%%' => $body]);
        bj_write(BJ_SITE . "/$path", $html);
        $keep[basename($path)] = true;
    }
    foreach (glob("$dir/*.html") ?: [] as $f) { if (!isset($keep[basename($f)])) @unlink($f); }
    return array_map(fn($f) => "t-shirts/$f", array_keys($keep));
}

function bj_build_sitemap(array $pages, string $url, array $set): void {
    $today = date('Y-m-d');
    $u = [['', '1.0']];
    foreach ($pages as $p) $u[] = [$p, '0.8'];
    foreach (['options.html', 'delivery.html', 'returns.html', 'terms.html', 'privacy.html'] as $p) $u[] = [$p, '0.4'];
    $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
    foreach ($u as [$p, $pr]) $xml .= "<url><loc>$url/$p</loc><lastmod>$today</lastmod><priority>$pr</priority></url>\n";
    bj_write(BJ_SITE . '/sitemap.xml', $xml . "</urlset>\n");
    $robots = !empty($set['hide_from_search']) ? "User-agent: *\nDisallow: /\n"
        : "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin/\nDisallow: /audit.html\nDisallow: /thank-you.html\n";
    bj_write(BJ_SITE . '/robots.txt', $robots . "\nSitemap: $url/sitemap.xml\n");
}

function bj_build_feed(array $cat, array $set, string $url): int {
    $x = fn($s) => htmlspecialchars((string) $s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    $g = ['MEN' => ['male', 'adult'], 'UNI' => ['unisex', 'adult'], 'FEM' => ['female', 'adult'], 'KID' => ['unisex', 'kids']];
    $lines = [];
    foreach ($cat['lines'] as $l) { $lines[$l['code']] = $l; }
    $ship = number_format(((int) $set['delivery_fee']) / 100, 2, '.', '');
    $items = [];
    foreach ($cat['designs'] as $d) {
        if (empty($d['active'])) continue;
        foreach ($d['options'] as $o) {
            $L = $lines[$o['line']]; [$gender, $age] = $g[$o['line']] ?? ['unisex', 'adult'];
            foreach ($o['sizes'] as $sz) {
                $sku = $o['colour'] . '-' . $d['code'] . '-' . $o['line'] . '-' . str_replace('/', '-', $sz);
                $items[] = "<item><g:id>$sku</g:id><g:item_group_id>{$d['code']}-{$o['line']}</g:item_group_id>\n"
                    . '<g:title>' . $x("{$set['store_name']} {$d['name']} T-shirt - {$L['name']} {$o['colourName']} $sz") . "</g:title>\n"
                    . '<g:description>' . $x("{$set['store_name']} {$o['colourName']} T-shirt with a " . mb_strtolower($d['subject']) . " ({$d['name']}) print on the front. {$L['name']} fit, " . str_replace('GSM', 'gsm', (string) $L['gsm']) . '. Printed to order in South Africa.') . "</g:description>\n"
                    . "<g:link>$url/t-shirts/{$d['slug']}.html</g:link><g:image_link>$url/{$o['image']}</g:image_link>\n"
                    . '<g:price>' . number_format($L['price'] / 100, 2, '.', '') . " ZAR</g:price><g:availability>in_stock</g:availability><g:condition>new</g:condition>\n"
                    . '<g:brand>' . $x($set['store_name']) . "</g:brand><g:identifier_exists>no</g:identifier_exists><g:google_product_category>212</g:google_product_category>\n"
                    . '<g:color>' . $x($o['colourName']) . '</g:color><g:size>' . $x($sz) . "</g:size><g:gender>$gender</g:gender><g:age_group>$age</g:age_group>\n"
                    . "<g:shipping><g:country>ZA</g:country><g:price>$ship ZAR</g:price></g:shipping></item>";
            }
        }
    }
    if (!is_dir(BJ_SITE . '/feeds')) mkdir(BJ_SITE . '/feeds', 0755, true);
    bj_write(BJ_SITE . '/feeds/google-merchant.xml', "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\" xmlns:g=\"http://base.google.com/ns/1.0\"><channel><title>"
        . $x($set['store_name']) . "</title><link>$url/</link><description>" . $x($set['store_name']) . " T-shirts</description>\n" . implode("\n", $items) . "\n</channel></rss>\n");
    return count($items);
}

// ---------- custom design requests ----------
function bj_requests_dir(): string {
    $dir = __DIR__ . '/requests';
    if (!is_dir($dir)) { mkdir($dir, 0750, true); file_put_contents("$dir/.htaccess", "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n"); }
    return $dir;
}
function bj_request_load(string $ref): array {
    if (!preg_match('/^CD-\d{6}-[A-Z0-9]{4}$/', $ref)) throw new InvalidArgumentException('Unknown request');
    $dir = bj_requests_dir() . "/$ref";
    if (!is_dir($dir)) throw new InvalidArgumentException('Request not found');
    $m = is_file("$dir/meta.json") ? (json_decode((string) file_get_contents("$dir/meta.json"), true) ?: []) : [];
    if (!$m) { // requests saved before meta.json existed: read the text copy
        $t = (string) @file_get_contents("$dir/request.txt");
        $get = function ($k) use ($t) { return preg_match('/^' . $k . ':\s*(.*)$/m', $t, $mm) ? trim($mm[1]) : ''; };
        $idea = preg_match('/Idea \/ instructions:\n(.*?)\n\n/s', $t, $mm) ? trim($mm[1]) : '';
        $files = array_values(array_map('basename', glob("$dir/design-*") ?: []));
        $m = ['ref' => $ref, 'receivedAt' => $get('Received') ?: date('c', filemtime($dir)), 'status' => 'new', 'name' => $get('Name'), 'email' => $get('Email'),
            'phone' => $get('Phone'), 'fit' => $get('Fit'), 'colour' => $get('Colour'), 'qty' => (int) $get('Quantity'), 'idea' => $idea, 'files' => $files, 'notes' => []];
    }
    $m['ref'] = $ref;
    return $m;
}
function bj_request_save(array $m): void {
    bj_write(bj_requests_dir() . "/{$m['ref']}/meta.json", json_encode($m, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
}

// ---------- system check ----------
function bj_health(array $cfg): array {
    $out = [];
    $add = function (string $group, string $name, string $state, string $detail) use (&$out) { $out[] = compact('group', 'name', 'state', 'detail'); };
    $bytes = fn($v) => (int) $v * (['g' => 1073741824, 'm' => 1048576, 'k' => 1024][strtolower(substr(trim((string) $v), -1))] ?? 1);
    $add('Server', 'PHP version', version_compare(PHP_VERSION, '8.0.0', '>=') ? 'ok' : 'fail', 'PHP ' . PHP_VERSION . ' (needs 8.0 or newer; set it in cPanel > MultiPHP Manager)');
    foreach (['curl' => 'talks to Yoco', 'fileinfo' => 'checks uploaded pictures', 'mbstring' => 'text handling', 'json' => 'data files', 'openssl' => 'secure connections'] as $ext => $why) {
        $add('Server', "PHP extension: $ext", extension_loaded($ext) ? 'ok' : 'fail', extension_loaded($ext) ? "Installed ($why)" : "Missing: turn it on in cPanel > Select PHP Version > Extensions ($why)");
    }
    $u = $bytes(ini_get('upload_max_filesize')); $p = $bytes(ini_get('post_max_size'));
    $add('Server', 'Upload size limit', $u >= 8 * 1048576 ? 'ok' : 'warn', 'upload_max_filesize = ' . ini_get('upload_max_filesize') . ', post_max_size = ' . ini_get('post_max_size') . ($u >= 8 * 1048576 ? '' : '. Customers\' photos for custom designs can be bigger: set upload_max_filesize to 16M and post_max_size to 32M in cPanel > MultiPHP INI Editor.'));
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $add('Server', 'HTTPS', $https ? 'ok' : 'fail', $https ? 'The admin is on a secure connection' : 'Not on HTTPS. Turn on SSL (cPanel > SSL/TLS Status > Run AutoSSL). Yoco needs HTTPS.');
    $add('Server', 'Email sending', function_exists('mail') || !empty($cfg['smtp_host']) ? (empty($cfg['smtp_host']) ? 'warn' : 'ok') : 'fail', !empty($cfg['smtp_host']) ? 'Through the mailbox ' . ($cfg['smtp_user'] ?? '') : 'Using the server\'s basic mail. Works, but emails can land in spam. Set the smtp_ values in api/config.php.');
    // files the admin must be able to change
    $paths = ['assets/catalog.json' => 'product list', 'api/skus.json' => 'price list', 't-shirts' => 'product pages', 'img/mockup' => 'product pictures', 'img/art' => 'artwork', 'img/blank' => 'blank shirts',
        'sitemap.xml' => 'sitemap', 'robots.txt' => 'robots.txt', 'feeds' => 'Google feed', 'api' => 'orders, requests and settings'];
    foreach ($paths as $rel => $what) {
        $f = BJ_SITE . '/' . $rel; $ok = file_exists($f) ? is_writable($f) : is_writable(dirname($f));
        $add('Files', $rel, $ok ? 'ok' : 'fail', $ok ? "Can be updated ($what)" : "The server cannot write here ($what). In cPanel > File Manager, set permissions to 755 for folders and 644 for files, owned by your cPanel user.");
    }
    foreach (glob(BJ_SITE . '/img/blank/*', GLOB_ONLYDIR) ?: [] as $d) { if (!is_writable($d)) $add('Files', 'img/blank/' . basename($d), 'fail', 'The server cannot write here (blank shirts).'); }
    // configuration
    $key = (string) ($cfg['yoco_secret_key'] ?? '');
    $mode = str_starts_with($key, 'sk_live_') ? 'live' : (str_starts_with($key, 'sk_test_') && !str_contains($key, 'REPLACE') ? 'test' : '');
    $add('Payments', 'Yoco secret key', $mode === 'live' ? 'ok' : ($mode === 'test' ? 'warn' : 'fail'), $mode === 'live' ? 'Live key: real payments' : ($mode === 'test' ? 'Test key: no real money moves. Swap in the live key to launch.' : 'No Yoco key yet (api/config.php)'));
    $add('Payments', 'Payment confirmations (webhook)', !empty($cfg['yoco_webhook_secret']) ? 'ok' : 'fail', !empty($cfg['yoco_webhook_secret']) ? 'Webhook secret is set' : 'Not set: orders will never be marked Paid. Run api/register-webhook.php once.');
    $add('Payments', 'Set-up file removed', is_file(__DIR__ . '/register-webhook.php') ? 'warn' : 'ok', is_file(__DIR__ . '/register-webhook.php') ? 'api/register-webhook.php is still on the server. Delete it once the webhook is registered.' : 'register-webhook.php is gone');
    $site = rtrim((string) ($cfg['site_url'] ?? ''), '/');
    $add('Shop', 'Shop address (site_url)', $site !== '' && !str_contains($site, 'REPLACE') ? 'ok' : 'fail', $site ?: 'Not set in api/config.php');
    $tok = (string) ($cfg['admin_token'] ?? '');
    $add('Shop', 'Set-up code', strlen($tok) >= 16 && !str_contains($tok, 'REPLACE') ? 'ok' : 'warn', strlen($tok) >= 16 ? 'Long and random' : 'admin_token in api/config.php is short or still the sample value');
    $from = (string) ($cfg['from_email'] ?? ''); $host = parse_url($site, PHP_URL_HOST) ?: '';
    $add('Shop', 'Sender address', $from && $host && str_ends_with(strtolower($from), '@' . preg_replace('/^www\./', '', strtolower($host))) ? 'ok' : 'warn', $from ? "$from" . ($host && !str_ends_with(strtolower($from), '@' . preg_replace('/^www\./', '', strtolower($host))) ? ' is not on ' . $host . ', so emails may be marked as spam' : '') : 'from_email is not set');
    // the private files must not open from the internet
    if ($site !== '' && function_exists('curl_init')) {
        foreach (['api/config.php' => 'settings and keys', 'api/data/users.json' => 'staff logins', 'api/orders/' => 'order list'] as $rel => $what) {
            $ch = curl_init("$site/$rel"); curl_setopt_array($ch, [CURLOPT_NOBODY => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_FOLLOWLOCATION => false]);
            curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
            $add('Security', "Blocked from the internet: $rel", in_array($code, [401, 403, 404], true) ? 'ok' : ($code === 0 ? 'warn' : 'fail'), $code === 0 ? 'Could not test (the server could not reach its own address)' : "HTTP $code" . (in_array($code, [401, 403, 404], true) ? '' : " - anyone can open the $what! The .htaccess files are not working on this server."));
        }
    }
    return $out;
}
