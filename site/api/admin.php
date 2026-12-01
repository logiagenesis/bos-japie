<?php
// Shop admin API. Called only by /admin/ (same site). JSON in, JSON out.
// Login is a normal PHP session cookie (HttpOnly, SameSite=Strict); every change also needs the CSRF token.
declare(strict_types=1);
require __DIR__ . '/admin-lib.php';

$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('BJADMIN');
session_set_cookie_params(['lifetime' => 0, 'path' => rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/admin.php'), '/') . '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
ini_set('session.use_strict_mode', '1');
session_start();
header('X-Robots-Tag: noindex');
header('X-Content-Type-Options: nosniff');

$cfg = bj_config();
$action = (string) ($_GET['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$in = [];
if ($method === 'POST' && str_starts_with((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
    $in = json_decode((string) file_get_contents('php://input'), true) ?: [];
}
$users = bj_users();
$me = null;
foreach ($users as $u) { if (($u['id'] ?? '') === ($_SESSION['uid'] ?? '')) { $me = $u; } }
if (!$me) { unset($_SESSION['uid']); }
$_SESSION['csrf'] ??= bin2hex(random_bytes(24));

function fail(string $msg, int $code = 400): void { bj_json(['error' => $msg], $code); }
function need_user(?array $me): array { if (!$me) fail('Please log in again.', 401); return $me; }
function need_csrf(): void {
    if (!hash_equals((string) $_SESSION['csrf'], (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) fail('Your session expired. Refresh the page.', 403);
}
function need_owner(array $me): void { if (($me['role'] ?? '') !== 'owner') fail('Only the store owner can do this.', 403); }
function store_info(array $cfg): array {
    $s = bj_settings($cfg);
    $key = (string) ($cfg['yoco_secret_key'] ?? '');
    return ['name' => $s['store_name'], 'tagline' => $s['store_tagline'], 'siteUrl' => rtrim((string) ($cfg['site_url'] ?? ''), '/'),
        'logo' => '../img/brand/logo-sm.png', 'payments' => str_starts_with($key, 'sk_live_') ? 'live' : (str_starts_with($key, 'sk_test_') && !str_contains($key, 'REPLACE') ? 'test' : 'not set up'),
        'webhook' => !empty($cfg['yoco_webhook_secret']), 'smtp' => !empty($cfg['smtp_host'])];
}
function login_throttle(bool $failed = false): void {
    $f = bj_data_dir() . '/login-throttle.json';
    $all = is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
    $k = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'x');
    $all = array_filter(array_map(fn($l) => array_values(array_filter($l, fn($t) => $t > time() - 900)), $all));
    if ($failed) { $all[$k][] = time(); bj_write($f, json_encode($all)); return; }
    if (count($all[$k] ?? []) >= 6) fail('Too many attempts. Wait 15 minutes and try again.', 429);
}

try {
    switch ($action) {

    // ---------------- session ----------------
    case 'state':
        bj_json(['setup' => !$users, 'user' => $me ? bj_user_public($me) : null, 'csrf' => $_SESSION['csrf'], 'store' => store_info($cfg)]);

    case 'setup':
        if ($users) fail('The store already has an owner. Log in instead.');
        need_csrf();
        $tok = (string) ($cfg['admin_token'] ?? '');
        if ($tok === '' || str_contains($tok, 'REPLACE') || !hash_equals($tok, (string) ($in['token'] ?? ''))) { login_throttle(true); fail('That set-up code is wrong. It is the admin_token value in api/config.php.'); }
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address.');
        if (strlen((string) ($in['password'] ?? '')) < 10) fail('Use a password of at least 10 characters.');
        $u = ['id' => bin2hex(random_bytes(8)), 'name' => trim((string) ($in['name'] ?? '')) ?: 'Owner', 'email' => $email, 'role' => 'owner',
            'hash' => password_hash((string) $in['password'], PASSWORD_DEFAULT), 'createdAt' => date('c'), 'lastLogin' => date('c')];
        bj_users_save([$u]);
        session_regenerate_id(true); $_SESSION['uid'] = $u['id'];
        bj_log($u['name'], 'Created the store owner account');
        bj_json(['ok' => true, 'user' => bj_user_public($u), 'csrf' => $_SESSION['csrf']]);

    case 'login':
        need_csrf(); login_throttle();
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        foreach ($users as $i => $u) {
            if ($u['email'] === $email && password_verify((string) ($in['password'] ?? ''), $u['hash'])) {
                session_regenerate_id(true); $_SESSION['uid'] = $u['id'];
                $users[$i]['lastLogin'] = date('c');
                if (password_needs_rehash($u['hash'], PASSWORD_DEFAULT)) $users[$i]['hash'] = password_hash((string) $in['password'], PASSWORD_DEFAULT);
                bj_users_save($users);
                bj_json(['ok' => true, 'user' => bj_user_public($u), 'csrf' => $_SESSION['csrf']]);
            }
        }
        login_throttle(true); usleep(400000);
        fail('Email or password is wrong.', 401);

    case 'logout':
        need_csrf(); $_SESSION = []; session_destroy(); bj_json(['ok' => true]);
    }

    // ---------------- everything below needs a logged-in user ----------------
    $me = need_user($me);
    if (!in_array($action, ['bootstrap', 'order', 'request_file', 'users', 'health'], true) && $method !== 'POST') fail('Use POST for changes.', 405);
    if ($method === 'POST') need_csrf();
    $who = $me['name'];

    switch ($action) {

    case 'bootstrap':
        $cat = bj_catalog();
        $req = [];
        foreach (glob(bj_requests_dir() . '/CD-*', GLOB_ONLYDIR) ?: [] as $d) { try { $req[] = bj_request_load(basename($d)); } catch (Throwable $e) {} }
        usort($req, fn($a, $b) => strcmp((string) $b['receivedAt'], (string) $a['receivedAt']));
        bj_json(['orders' => bj_orders_all(), 'catalog' => $cat, 'requests' => $req, 'settings' => bj_settings($cfg),
            'store' => store_info($cfg), 'activity' => bj_activity(), 'user' => bj_user_public($me)]);

    // ---------------- orders ----------------
    case 'order':
        bj_json(['order' => bj_order_load((string) ($_GET['id'] ?? ''))]);

    case 'order_update':
        $o = bj_order_load((string) ($in['id'] ?? ''));
        $op = (string) ($in['op'] ?? ''); $d = (array) ($in['data'] ?? []);
        $ev = function (string $type, string $text) use (&$o, $who): void { $o['events'][] = ['at' => date('c'), 'by' => $who, 'type' => $type, 'text' => $text]; };
        $mailed = false;
        switch ($op) {
            case 'production': $o['fulfillment'] = 'in_production'; $ev('production', 'Marked as in production (printing).'); break;
            case 'unfulfil': $o['fulfillment'] = 'unfulfilled'; $o['tracking'] = null; $ev('unfulfil', 'Fulfilment was undone.'); break;
            case 'fulfil':
                $t = ['courier' => mb_substr(trim((string) ($d['courier'] ?? '')), 0, 60), 'number' => mb_substr(trim((string) ($d['number'] ?? '')), 0, 80),
                      'url' => filter_var((string) ($d['url'] ?? ''), FILTER_VALIDATE_URL) ? (string) $d['url'] : ''];
                $o['fulfillment'] = 'fulfilled'; $o['tracking'] = $t; $o['fulfilledAt'] = date('c');
                $ev('fulfil', 'Fulfilled' . ($t['courier'] ? " with {$t['courier']}" : '') . ($t['number'] ? ", tracking {$t['number']}" : '') . '.');
                if (!empty($d['notify']) && filter_var($o['customer']['email'] ?? '', FILTER_VALIDATE_EMAIL)) {
                    $s = bj_settings($cfg);
                    $body = "Hi {$o['customer']['name']},\n\nGood news: your {$s['store_name']} order {$o['orderId']} is on its way.\n\n"
                        . ($t['courier'] ? "Courier: {$t['courier']}\n" : '') . ($t['number'] ? "Tracking number: {$t['number']}\n" : '') . ($t['url'] ? "Track it here: {$t['url']}\n" : '')
                        . "\nDelivering to: {$o['customer']['address']}, {$o['customer']['suburb']}, {$o['customer']['city']}, {$o['customer']['postcode']}\n\n"
                        . "Questions? Reply to this email.\n\n{$s['store_name']} - {$s['store_tagline']}\n";
                    $mailed = bj_mail($cfg, $o['customer']['email'], "Your {$s['store_name']} order {$o['orderId']} has shipped", $body, (string) $cfg['owner_email']);
                    $ev('email', $mailed ? "Shipping confirmation emailed to {$o['customer']['email']}." : 'The shipping email could NOT be sent. Check the email settings.');
                }
                break;
            case 'mark_paid':
                if (str_starts_with($o['status'], 'PAID')) fail('This order is already paid.');
                $o['status'] = 'PAID'; $o['paidAt'] = date('c'); $o['paidManually'] = true;
                $ev('paid', 'Marked as paid by hand (' . (mb_substr(trim((string) ($d['method'] ?? 'EFT')), 0, 40) ?: 'EFT') . ').'); break;
            case 'refunded':
                $o['status'] = 'REFUNDED'; $ev('refund', 'Marked as refunded. Do the actual refund in the Yoco portal.'); break;
            case 'cancel':
                $o['status'] = str_starts_with($o['status'], 'PAID') ? 'CANCELLED (PAID - REFUND IN YOCO)' : 'CANCELLED';
                $o['cancelledAt'] = date('c'); $ev('cancel', 'Order cancelled' . (!empty($d['reason']) ? ': ' . mb_substr((string) $d['reason'], 0, 200) : '.')); break;
            case 'archive': $o['archived'] = true; $ev('archive', 'Archived.'); break;
            case 'unarchive': $o['archived'] = false; $ev('archive', 'Moved back out of the archive.'); break;
            case 'note': $o['note'] = mb_substr(trim((string) ($d['note'] ?? '')), 0, 2000); break;
            case 'tags': $o['tags'] = array_values(array_unique(array_filter(array_map(fn($t) => mb_substr(trim((string) $t), 0, 30), (array) ($d['tags'] ?? []))))); break;
            case 'comment':
                $txt = trim((string) ($d['text'] ?? '')); if ($txt === '') fail('Write a comment first.');
                $ev('comment', mb_substr($txt, 0, 2000)); break;
            case 'email_customer':
                $subj = mb_substr(trim((string) ($d['subject'] ?? '')), 0, 150); $txt = trim((string) ($d['text'] ?? ''));
                if ($subj === '' || $txt === '') fail('Add a subject and a message.');
                $mailed = bj_mail($cfg, $o['customer']['email'], $subj, $txt, (string) $cfg['owner_email']);
                if (!$mailed) fail('The email could not be sent. Check the email settings in api/config.php.', 502);
                $ev('email', "Emailed the customer: \"$subj\""); break;
            default: fail('Unknown order action.');
        }
        bj_save_order($o);
        bj_log($who, "Order {$o['orderId']}: $op");
        bj_json(['order' => bj_order_norm($o), 'mailed' => $mailed]);

    // ---------------- products ----------------
    case 'product_save':
        $cat = bj_catalog();
        $idx = null;
        $orig = strtoupper((string) ($in['originalCode'] ?? ''));
        foreach ($cat['designs'] as $i => $d) { if ($d['code'] === ($orig ?: strtoupper((string) ($in['design']['code'] ?? '')))) $idx = $i; }
        $old = $idx !== null ? $cat['designs'][$idx] : null;
        if ($orig === '' && $old) fail('A product with that code already exists. Pick another code.');
        $new = bj_design_clean((array) ($in['design'] ?? []), $cat, $old);
        if ($old && $new['code'] !== $old['code']) fail('The design code cannot be changed after the product is created.');
        if ($idx === null) { array_unshift($cat['designs'], $new); } else { $cat['designs'][$idx] = $new; }
        $res = bj_publish($cat, $cfg);
        bj_log($who, ($old ? 'Updated' : 'Created') . " product {$new['name']} ({$new['code']})" . ($new['active'] ? '' : ' as draft'));
        foreach (bj_catalog()['designs'] as $d) { if ($d['code'] === $new['code']) $new = $d; }
        bj_json(['design' => $new, 'publish' => $res]);

    case 'product_delete':
        $code = strtoupper((string) ($in['code'] ?? ''));
        $cat = bj_catalog(); $before = count($cat['designs']);
        $cat['designs'] = array_values(array_filter($cat['designs'], fn($d) => $d['code'] !== $code));
        if (count($cat['designs']) === $before) fail('Product not found.');
        $res = bj_publish($cat, $cfg);
        foreach (array_merge(glob(BJ_SITE . "/img/mockup/$code-*.jpg") ?: [], [BJ_SITE . "/img/mockup/$code.jpg", BJ_SITE . "/img/art/$code.jpg"]) as $f) {
            if (is_file($f) && preg_match('/^' . preg_quote($code, '/') . '(-|\.)/', basename($f))) @unlink($f);
        }
        bj_log($who, "Deleted product $code");
        bj_json(['ok' => true, 'publish' => $res]);

    case 'products_bulk':
        $codes = array_map('strtoupper', (array) ($in['codes'] ?? []));
        $cat = bj_catalog(); $changed = 0; $skipped = [];
        foreach ($cat['designs'] as &$d) {
            if (!in_array($d['code'], $codes, true)) continue;
            if (($in['op'] ?? '') === 'activate') {
                if (empty($d['mockup']) || !$d['options'] || !is_file(BJ_SITE . "/img/art/{$d['code']}.jpg")) { $skipped[] = $d['name']; continue; }
                $d['active'] = true;
            } elseif (($in['op'] ?? '') === 'draft') { $d['active'] = false; }
            $changed++;
        }
        unset($d);
        $res = bj_publish($cat, $cfg);
        bj_log($who, "Set $changed product(s) to " . (($in['op'] ?? '') === 'activate' ? 'Active' : 'Draft'));
        bj_json(['changed' => $changed, 'skipped' => $skipped, 'catalog' => bj_catalog(), 'publish' => $res]);

    case 'products_reorder':
        $order = array_map('strtoupper', (array) ($in['codes'] ?? []));
        $cat = bj_catalog();
        $pos = array_flip($order);
        usort($cat['designs'], fn($a, $b) => ($pos[$a['code']] ?? 9999) <=> ($pos[$b['code']] ?? 9999));
        $res = bj_publish($cat, $cfg);
        bj_log($who, 'Changed the order of products in the shop');
        bj_json(['ok' => true, 'publish' => $res]);

    case 'products_import':
        $cat = bj_catalog(); $byCode = [];
        foreach ($cat['designs'] as $i => $d) $byCode[$d['code']] = $i;
        $upd = 0; $add = 0; $errors = [];
        foreach ((array) ($in['rows'] ?? []) as $n => $r) {
            $code = strtoupper(trim((string) ($r['code'] ?? '')));
            if (!preg_match('/^[A-Z0-9]{2,8}$/', $code)) { $errors[] = 'Row ' . ($n + 2) . ': design code missing or not valid'; continue; }
            if (isset($byCode[$code])) {
                $d = &$cat['designs'][$byCode[$code]];
                foreach (['name', 'subject', 'description'] as $k) { if (isset($r[$k]) && trim((string) $r[$k]) !== '') $d[$k] = mb_substr(trim(strip_tags((string) $r[$k])), 0, $k === 'description' ? 2000 : 80); }
                if (isset($r['status']) && $r['status'] !== '') {
                    $want = strtolower(trim((string) $r['status'])) === 'active';
                    if ($want && (empty($d['mockup']) || !is_file(BJ_SITE . "/img/art/$code.jpg"))) { $errors[] = "$code: no artwork yet, left as Draft"; }
                    else $d['active'] = $want;
                }
                $d['slug'] = bj_design_slug($d);
                unset($d); $upd++;
            } else {
                $name = trim(strip_tags((string) ($r['name'] ?? '')));
                if ($name === '') { $errors[] = "$code: new product needs a title"; continue; }
                $d = ['code' => $code, 'slug' => '', 'name' => mb_substr($name, 0, 80), 'subject' => mb_substr(trim(strip_tags((string) ($r['subject'] ?? ''))) ?: $name, 0, 80), 'active' => false, 'options' => []];
                if (!empty($r['description'])) $d['description'] = mb_substr(trim(strip_tags((string) $r['description'])), 0, 2000);
                $d['slug'] = bj_design_slug($d);
                $cat['designs'][] = $d; $byCode[$code] = count($cat['designs']) - 1; $add++;
                if (strtolower(trim((string) ($r['status'] ?? ''))) === 'active') $errors[] = "$code: added as Draft. Upload its artwork, then set it to Active";
            }
        }
        $res = bj_publish($cat, $cfg);
        bj_log($who, "Imported products: $upd updated, $add added");
        bj_json(['updated' => $upd, 'added' => $add, 'errors' => $errors, 'catalog' => bj_catalog(), 'publish' => $res]);

    case 'upload': // product pictures and blank shirts, generated in the browser
        $saved = [];
        $files = $_FILES['files'] ?? null;
        if (!$files || !is_array($files['name'])) fail('No pictures received.');
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $names = (array) ($_POST['names'] ?? []); // PHP drops folders from upload file names, so the paths come separately
        foreach ($files['name'] as $i => $_) {
            $target = (string) ($names[$i] ?? '');
            if (!preg_match('#^(art/[A-Z0-9]{2,8}|mockup/[A-Z0-9]{2,8}(-sm)?|mockup/[A-Z0-9]{2,8}-[A-Z]{3}-[A-Z0-9]{3}-sm|blank/[A-Z]{3}/[A-Z0-9]{3}(-sm)?)\.jpg$#', $target)) fail("Picture name not allowed: $target");
            if ($files['error'][$i] !== UPLOAD_ERR_OK || $files['size'][$i] > 4 * 1024 * 1024) fail('A picture failed to upload (max 4 MB each).');
            if ($finfo->file($files['tmp_name'][$i]) !== 'image/jpeg') fail('Pictures must be JPEG.');
            $dest = BJ_SITE . '/img/' . $target;
            if (!is_dir(dirname($dest))) mkdir(dirname($dest), 0755, true);
            if (!move_uploaded_file($files['tmp_name'][$i], $dest)) fail('Could not save ' . $target);
            @chmod($dest, 0644);
            $saved[] = $target;
        }
        bj_json(['saved' => $saved]);

    case 'lines_save': // fits, prices, colours, sizes
        $cat = bj_catalog();
        $incoming = [];
        foreach ((array) ($in['lines'] ?? []) as $l) { $incoming[(string) ($l['code'] ?? '')] = $l; }
        $removedCols = [];
        foreach ($cat['lines'] as &$l) {
            $n = $incoming[$l['code']] ?? null;
            if (!$n) continue;
            $l['name'] = mb_substr(trim(strip_tags((string) ($n['name'] ?? $l['name']))), 0, 30) ?: $l['name'];
            $l['gsm'] = mb_substr(trim(strip_tags((string) ($n['gsm'] ?? $l['gsm']))), 0, 20);
            $price = (int) round(((float) ($n['price'] ?? 0)));
            if ($price < 100 || $price > 10000000) fail("Check the price of {$l['name']}.");
            $l['price'] = $price;
            $cols = [];
            foreach ((array) ($n['colours'] ?? []) as $c) {
                $cc = strtoupper(trim((string) ($c['code'] ?? '')));
                if (!preg_match('/^[A-Z0-9]{3}$/', $cc)) fail('Colour codes are 3 letters or numbers (for example OLI).');
                $sizes = array_values(array_filter((array) ($c['sizes'] ?? []), fn($s) => preg_match('#^[A-Z0-9/]{1,6}$#', (string) $s)));
                if (!$sizes) fail("Colour $cc in {$l['name']} needs at least one size.");
                if (!is_file(BJ_SITE . "/img/blank/{$l['code']}/$cc.jpg")) fail("Upload a blank shirt picture for {$l['name']} $cc first.");
                $cols[] = ['code' => $cc, 'name' => mb_substr(trim(strip_tags((string) ($c['name'] ?? $cc))), 0, 40) ?: $cc,
                    'hex' => preg_match('/^#[0-9a-f]{6}$/i', (string) ($c['hex'] ?? '')) ? strtolower((string) $c['hex']) : '#cccccc', 'sizes' => $sizes];
            }
            $keepCodes = array_column($cols, 'code');
            foreach ($l['colours'] as $c) { if (!in_array($c['code'], $keepCodes, true)) $removedCols[] = "{$l['name']} {$c['name']}"; }
            $l['colours'] = $cols;
        }
        unset($l);
        $lineCols = [];
        foreach ($cat['lines'] as $l) foreach ($l['colours'] as $c) $lineCols[$l['code']][$c['code']] = $c;
        foreach ($cat['designs'] as &$d) { // keep every product in step: names and sizes follow the fit; removed colours disappear
            $d['options'] = array_values(array_filter(array_map(function ($o) use ($lineCols) {
                $c = $lineCols[$o['line']][$o['colour']] ?? null;
                return $c ? array_merge($o, ['colourName' => $c['name'], 'sizes' => $c['sizes']]) : null;
            }, $d['options'])));
            if (!$d['options']) $d['active'] = false;
        }
        unset($d);
        $res = bj_publish($cat, $cfg);
        bj_log($who, 'Updated fits, prices and colours' . ($removedCols ? ' (removed: ' . implode(', ', $removedCols) . ')' : ''));
        bj_json(['catalog' => bj_catalog(), 'publish' => $res]);

    case 'republish':
        $res = bj_publish(bj_catalog(), $cfg);
        bj_log($who, 'Rebuilt the shop pages, sitemap and Google feed');
        bj_json(['publish' => $res]);

    // ---------------- custom design requests ----------------
    case 'request_file':
        $m = bj_request_load((string) ($_GET['ref'] ?? ''));
        $name = basename((string) ($_GET['name'] ?? ''));
        if (!in_array($name, (array) $m['files'], true)) fail('File not found', 404);
        $p = bj_requests_dir() . "/{$m['ref']}/$name";
        if (!is_file($p)) fail('File not found', 404);
        header('Content-Type: ' . ((new finfo(FILEINFO_MIME_TYPE))->file($p) ?: 'application/octet-stream'));
        header('Content-Disposition: ' . (isset($_GET['download']) ? 'attachment' : 'inline') . '; filename="' . $m['ref'] . '-' . $name . '"');
        header('Cache-Control: private, max-age=3600');
        readfile($p); exit;

    case 'request_update':
        $m = bj_request_load((string) ($in['ref'] ?? ''));
        if (isset($in['status']) && in_array($in['status'], ['new', 'quoted', 'approved', 'in_production', 'done', 'declined'], true)) {
            $m['status'] = $in['status']; $m['notes'][] = ['at' => date('c'), 'by' => $who, 'text' => 'Status changed to ' . str_replace('_', ' ', $in['status']) . '.'];
        }
        if (!empty($in['note'])) $m['notes'][] = ['at' => date('c'), 'by' => $who, 'text' => mb_substr(trim((string) $in['note']), 0, 2000)];
        bj_request_save($m);
        bj_log($who, "Custom request {$m['ref']} updated");
        bj_json(['request' => $m]);

    // ---------------- settings & staff ----------------
    case 'settings_save':
        need_owner($me);
        $s = bj_settings($cfg);
        foreach (['store_name' => 60, 'store_tagline' => 80, 'store_phone' => 30, 'street' => 120, 'city' => 60, 'postcode' => 10, 'region' => 60, 'facebook' => 200, 'instagram' => 200, 'tiktok' => 200] as $k => $max) {
            if (isset($in[$k])) $s[$k] = mb_substr(trim(strip_tags((string) $in[$k])), 0, $max);
        }
        foreach (['owner_email', 'custom_email'] as $k) {
            if (isset($in[$k])) { if (!filter_var($in[$k], FILTER_VALIDATE_EMAIL)) fail('Check the email addresses.'); $s[$k] = strtolower(trim((string) $in[$k])); }
        }
        foreach (['delivery_fee', 'free_delivery_from'] as $k) { if (isset($in[$k])) $s[$k] = max(0, min(10000000, (int) $in[$k])); }
        if (isset($in['hide_from_search'])) $s['hide_from_search'] = (bool) $in['hide_from_search'];
        if (isset($in['couriers'])) $s['couriers'] = array_values(array_filter(array_map(fn($c) => mb_substr(trim((string) $c), 0, 40), (array) $in['couriers'])));
        bj_settings_save($s);
        $res = bj_publish(bj_catalog(), bj_config());
        bj_log($who, 'Changed store settings');
        bj_json(['settings' => bj_settings(bj_config()), 'store' => store_info(bj_config()), 'publish' => $res]);

    case 'health': // System check: will this hosting run the shop?
        bj_json(['checks' => bj_health($cfg)]);

    case 'users':
        bj_json(['users' => array_map('bj_user_public', $users)]);

    case 'user_add':
        need_owner($me);
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address.');
        foreach ($users as $u) if ($u['email'] === $email) fail('That person already has an account.');
        if (strlen((string) ($in['password'] ?? '')) < 10) fail('Use a password of at least 10 characters.');
        $users[] = ['id' => bin2hex(random_bytes(8)), 'name' => mb_substr(trim((string) ($in['name'] ?? '')), 0, 60) ?: $email, 'email' => $email,
            'role' => ($in['role'] ?? '') === 'owner' ? 'owner' : 'staff', 'hash' => password_hash((string) $in['password'], PASSWORD_DEFAULT), 'createdAt' => date('c')];
        bj_users_save($users);
        bj_log($who, "Added staff account $email");
        bj_json(['users' => array_map('bj_user_public', $users)]);

    case 'user_delete':
        need_owner($me);
        if (($in['id'] ?? '') === $me['id']) fail('You cannot delete your own account.');
        $users = array_values(array_filter($users, fn($u) => $u['id'] !== ($in['id'] ?? '')));
        if (!array_filter($users, fn($u) => ($u['role'] ?? '') === 'owner')) fail('The store needs at least one owner.');
        bj_users_save($users);
        bj_log($who, 'Removed a staff account');
        bj_json(['users' => array_map('bj_user_public', $users)]);

    case 'password':
        if (!password_verify((string) ($in['current'] ?? ''), $me['hash'])) fail('Your current password is wrong.');
        if (strlen((string) ($in['password'] ?? '')) < 10) fail('Use a password of at least 10 characters.');
        foreach ($users as &$u) { if ($u['id'] === $me['id']) { $u['hash'] = password_hash((string) $in['password'], PASSWORD_DEFAULT); } }
        unset($u);
        bj_users_save($users);
        bj_log($who, 'Changed their password');
        bj_json(['ok' => true]);

    default:
        fail('Unknown action.', 404);
    }
} catch (InvalidArgumentException $e) {
    fail($e->getMessage());
} catch (Throwable $e) {
    error_log('admin.php: ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine());
    fail('Something went wrong on the server: ' . $e->getMessage(), 500);
}
