<?php
// "Create your own design" requests: up to 3 images + instructions, emailed to the owner (custom_email),
// with a short confirmation to the customer. A copy is kept in api/requests/ (not web-accessible).
declare(strict_types=1);
require __DIR__ . '/lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') bj_json(['error' => 'POST only'], 405);
$toBytes = fn(string $v) => (int) $v * (['g' => 1073741824, 'm' => 1048576, 'k' => 1024][strtolower(substr(trim($v), -1))] ?? 1);
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $toBytes((string) ini_get('post_max_size'))) bj_json(['error' => 'Those files are too big together for our server. Please send smaller photos, or WhatsApp them to us on 063 147 8128.'], 400);
$cfg = bj_config();

// --- spam protection: honeypot, minimum fill time, and 5 requests per hour per IP ---
if (trim((string) ($_POST['website'] ?? '')) !== '') bj_json(['ok' => true, 'ref' => 'CD-0']);      // bots fill hidden fields
if (time() - (int) ($_POST['t0'] ?? 0) < 4) bj_json(['error' => 'Please take a moment to fill in the form.'], 400);
$dir = __DIR__ . '/requests';
if (!is_dir($dir)) { mkdir($dir, 0750, true); file_put_contents("$dir/.htaccess", "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n"); }
$ipFile = $dir . '/.rate-' . hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'x');
$hits = array_filter(array_map('intval', @file($ipFile, FILE_IGNORE_NEW_LINES) ?: []), fn($t) => $t > time() - 3600);
if (count($hits) >= 5) bj_json(['error' => 'Too many requests from this connection. Please WhatsApp us on 063 147 8128.'], 429);

// --- fields ---
$f = fn(string $k, int $max) => mb_substr(trim(strip_tags((string) ($_POST[$k] ?? ''))), 0, $max);
$name = $f('name', 80); $email = $f('email', 120); $phone = $f('phone', 30);
$idea = $f('idea', 3000); $fit = $f('fit', 40); $colour = $f('colour', 40); $qty = max(1, min(9999, (int) ($_POST['qty'] ?? 1)));
$consent = !empty($_POST['consent']);
$err = [];
if ($name === '') $err[] = 'your name';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $err[] = 'a valid email address';
if ($idea === '' && empty($_FILES['files']['name'][0])) $err[] = 'a picture or a description of your idea';
if (!$consent) $err[] = 'confirmation that you may use the image';
if ($err) bj_json(['error' => 'Please add ' . implode(', ', $err) . '.'], 400);

// --- files: max 3, 8 MB each, 15 MB total, images or PDF only (checked by content, not by name) ---
$allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/heic' => 'heic', 'image/heif' => 'heif', 'application/pdf' => 'pdf'];
$attachments = []; $total = 0;
$files = $_FILES['files'] ?? null;
if ($files && is_array($files['name'])) {
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    foreach ($files['name'] as $i => $orig) {
        if ($files['error'][$i] === UPLOAD_ERR_NO_FILE) continue;
        if (in_array($files['error'][$i], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) bj_json(['error' => 'One of the files is too big for our server (limit ' . ini_get('upload_max_filesize') . 'B per file). Please send a smaller photo, or WhatsApp it to us on 063 147 8128.'], 400);
        if ($files['error'][$i] !== UPLOAD_ERR_OK) bj_json(['error' => 'One of the files could not be uploaded. Please try again, or WhatsApp it to us on 063 147 8128.'], 400);
        if (count($attachments) >= 3) bj_json(['error' => 'Please upload at most 3 files.'], 400);
        $size = (int) $files['size'][$i]; $total += $size;
        if ($size > 8 * 1024 * 1024 || $total > 15 * 1024 * 1024) bj_json(['error' => 'Files are too big (max 8 MB each, 15 MB together).'], 400);
        $type = $finfo->file($files['tmp_name'][$i]);
        if (!isset($allowed[$type])) bj_json(['error' => 'Only photos (JPG, PNG, WEBP, HEIC) or PDF files, please.'], 400);
        $attachments[] = ['name' => 'design-' . (count($attachments) + 1) . '.' . $allowed[$type], 'type' => $type, 'data' => (string) file_get_contents($files['tmp_name'][$i])];
    }
}

$ref = 'CD-' . gmdate('ymd') . '-' . bj_rand(4);
$body = "New custom design request $ref\n\n"
    . "Name:    $name\nEmail:   $email\nPhone:   " . ($phone ?: '-') . "\n"
    . "Fit:     " . ($fit ?: 'not sure') . "\nColour:  " . ($colour ?: 'not sure') . "\nQuantity: $qty\n\n"
    . "Idea / instructions:\n" . ($idea ?: '-') . "\n\n"
    . count($attachments) . " file(s) attached. Reply to this email to answer the customer directly.\n";

// keep a copy (for follow-up and POPIA access requests); deleted manually once the job is done
$keep = "$dir/$ref"; mkdir($keep, 0750);
file_put_contents("$keep/request.txt", $body . "\nReceived: " . date('c') . "\nIP: " . ($_SERVER['REMOTE_ADDR'] ?? '') . "\n");
foreach ($attachments as $a) file_put_contents("$keep/{$a['name']}", $a['data']);
file_put_contents("$keep/meta.json", json_encode(['ref' => $ref, 'receivedAt' => date('c'), 'status' => 'new', 'name' => $name, 'email' => $email,
    'phone' => $phone, 'fit' => $fit, 'colour' => $colour, 'qty' => $qty, 'idea' => $idea, 'files' => array_column($attachments, 'name'), 'notes' => []],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

$to = $cfg['custom_email'] ?? $cfg['owner_email'];
if (!bj_mail($cfg, $to, "Custom design request $ref from $name", $body, $email, $attachments)) {
    error_log("Custom request $ref saved but email failed");
    bj_json(['error' => "We saved your request ($ref) but could not send the email. Please WhatsApp us on 063 147 8128 and mention $ref."], 502);
}
file_put_contents($ipFile, implode("\n", array_merge($hits, [time()])));

bj_mail($cfg, $email, "We received your design idea ($ref)",
    "Hi $name\n\nThank you for your custom design request ($ref). We will look at your idea and get back to you, "
    . "usually within 1 to 2 working days, with a quote and a digital proof.\n\n"
    . "Questions? Reply to this email or WhatsApp 063 147 8128.\n\nBos-Japie | Die Bos Roep!\n", $to);

bj_json(['ok' => true, 'ref' => $ref]);
