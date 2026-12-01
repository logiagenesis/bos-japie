<?php
// Run ONCE in a browser after config.php is filled in:
//   https://YOUR-SITE/api/register-webhook.php?token=YOUR_ADMIN_TOKEN
// Copy the whsec_... secret it shows into config.php ('yoco_webhook_secret'), then delete this file from the server.
require __DIR__ . '/lib.php';
$cfg = bj_config();
header('Content-Type: text/plain; charset=utf-8');

if (!hash_equals((string) $cfg['admin_token'], (string) ($_GET['token'] ?? '')) || str_starts_with($cfg['admin_token'], 'REPLACE')) {
    http_response_code(403);
    exit("Forbidden\n");
}
$res = bj_yoco('POST', '/api/webhooks', $cfg, [
    'name' => 'bos-japie-shop',
    'url'  => rtrim($cfg['site_url'], '/') . '/api/webhook.php',
]);
echo "HTTP {$res['status']}\n\n";
echo json_encode($res['body'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n\n";
echo "Copy the 'secret' value (starts with whsec_) into config.php, then delete register-webhook.php.\n";
