<?php
// Shared helpers for the Bos-Japie checkout.

function bj_config(): array {
    $file = __DIR__ . '/config.php';
    if (!is_file($file)) {
        bj_json(['error' => 'Shop is not configured yet (api/config.php missing).'], 500);
    }
    $cfg = require $file;
    // Settings changed in the admin (Settings page) override config.php. Secrets (Yoco keys, SMTP password) never live here.
    $s = __DIR__ . '/data/settings.json';
    if (is_file($s)) {
        $over = json_decode((string) file_get_contents($s), true);
        foreach (['delivery_fee', 'free_delivery_from', 'owner_email', 'custom_email', 'store_name', 'store_phone'] as $k) {
            if (is_array($over) && array_key_exists($k, $over)) { $cfg[$k] = $over[$k]; }
        }
    }
    return $cfg;
}

function bj_data_dir(): string {
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) { mkdir($dir, 0750, true); }
    if (!is_file("$dir/.htaccess")) { file_put_contents("$dir/.htaccess", "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n"); }
    return $dir;
}

/** Write a file safely: temp file + rename, so a half-written catalogue is never served. */
function bj_write(string $path, string $data): void {
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    if (file_put_contents($tmp, $data, LOCK_EX) === false || !rename($tmp, $path)) {
        @unlink($tmp);
        throw new RuntimeException('Could not write ' . basename($path));
    }
}

function bj_json($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function bj_orders_dir(): string {
    $dir = __DIR__ . '/orders';
    if (!is_dir($dir)) { mkdir($dir, 0750, true); }
    if (!is_file("$dir/.htaccess")) { file_put_contents("$dir/.htaccess", "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n"); }
    return $dir;
}

function bj_save_order(array $order): void {
    $path = bj_orders_dir() . '/' . $order['orderId'] . '.json';
    file_put_contents($path, json_encode($order, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
}

function bj_find_order_by_checkout(string $checkoutId): ?array {
    foreach (glob(bj_orders_dir() . '/*.json') ?: [] as $f) {
        $o = json_decode((string) file_get_contents($f), true);
        if (is_array($o) && ($o['checkoutId'] ?? '') === $checkoutId) { return $o; }
    }
    return null;
}

function bj_rand(int $len): string {
    return substr(strtoupper(bin2hex(random_bytes($len))), 0, $len);
}

function bj_money(int $cents): string {
    return 'R' . number_format($cents / 100, 2, '.', ' ');
}

function bj_yoco(string $method, string $path, array $cfg, ?array $body = null, array $extraHeaders = []): array {
    $ch = curl_init(rtrim((string) ($cfg['yoco_api_base'] ?? 'https://payments.yoco.com'), '/') . $path); // yoco_api_base: only for local testing
    $headers = array_merge([
        'Authorization: Bearer ' . $cfg['yoco_secret_key'],
        'Content-Type: application/json',
    ], $extraHeaders);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => $method,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 20,
    ]);
    if ($body !== null) { curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body)); }
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    return ['status' => $status, 'body' => json_decode((string) $raw, true), 'raw' => $raw, 'error' => $err];
}

function bj_order_text(array $o): string {
    $c = $o['customer'];
    $lines = [];
    foreach ($o['items'] as $i) {
        $lines[] = sprintf('%d x %s  [%s]  %s', $i['qty'], $i['label'], $i['sku'], bj_money($i['price'] * $i['qty']));
    }
    return "Order: {$o['orderId']}\n"
        . "Placed: {$o['createdAt']}\n"
        . "Status: {$o['status']}\n\n"
        . implode("\n", $lines) . "\n\n"
        . 'Subtotal: ' . bj_money($o['subtotal']) . "\n"
        . 'Delivery: ' . bj_money($o['delivery']) . "\n"
        . 'TOTAL:    ' . bj_money($o['total']) . "\n\n"
        . "Customer: {$c['name']}\nEmail: {$c['email']}\nPhone: {$c['phone']}\n"
        . "Address: {$c['address']}, {$c['suburb']}, {$c['city']}, {$c['postcode']}\n"
        . ($c['notes'] !== '' ? "Notes: {$c['notes']}\n" : '');
}

/**
 * Send an email, optionally with attachments.
 * Uses the hosting mailbox over SMTP when smtp_host is set in config.php (best delivery, free with cPanel hosting),
 * otherwise PHP mail(). $attachments: [['name' => 'x.jpg', 'type' => 'image/jpeg', 'data' => <bytes>], ...]
 */
function bj_mail(array $cfg, string $to, string $subject, string $body, string $replyTo = '', array $attachments = []): bool {
    $from = $cfg['from_email'];
    $enc = fn(string $s) => '=?UTF-8?B?' . base64_encode($s) . '?=';
    $boundary = 'bj_' . bin2hex(random_bytes(12));
    $headers = [
        'From: ' . $enc('Bos-Japie') . ' <' . $from . '>',
        'Date: ' . date('r'),
        'Message-ID: <' . bin2hex(random_bytes(10)) . '@' . substr(strrchr($from, '@'), 1) . '>',
        'MIME-Version: 1.0',
    ];
    if ($replyTo !== '' && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) { $headers[] = 'Reply-To: ' . $replyTo; }
    if ($attachments) {
        $headers[] = 'Content-Type: multipart/mixed; boundary="' . $boundary . '"';
        $msg = "--$boundary\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($body)) . "\r\n";
        foreach ($attachments as $a) {
            $name = preg_replace('/[^A-Za-z0-9._-]/', '_', $a['name']);
            $msg .= "--$boundary\r\nContent-Type: {$a['type']}; name=\"$name\"\r\nContent-Transfer-Encoding: base64\r\n"
                . "Content-Disposition: attachment; filename=\"$name\"\r\n\r\n" . chunk_split(base64_encode($a['data'])) . "\r\n";
        }
        $msg .= "--$boundary--\r\n";
    } else {
        $headers[] = 'Content-Type: text/plain; charset=utf-8';
        $headers[] = 'Content-Transfer-Encoding: base64';
        $msg = chunk_split(base64_encode($body));
    }
    if (!empty($cfg['smtp_host'])) {
        return bj_smtp($cfg, $to, $enc($subject), $headers, $msg);
    }
    return @mail($to, $enc($subject), $msg, implode("\r\n", $headers), '-f' . $from);
}

/** Minimal SMTP client: SSL (port 465) or STARTTLS (587), AUTH LOGIN. Logs failures to the PHP error log. */
function bj_smtp(array $cfg, string $to, string $subject, array $headers, string $msg): bool {
    $secure = $cfg['smtp_secure'] ?? 'ssl';
    $port = (int) ($cfg['smtp_port'] ?? ($secure === 'ssl' ? 465 : 587));
    $host = ($secure === 'ssl' ? 'ssl://' : 'tcp://') . $cfg['smtp_host'] . ':' . $port;
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
    $fp = @stream_socket_client($host, $errno, $errstr, 20, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) { error_log("SMTP connect failed: $errstr"); return false; }
    stream_set_timeout($fp, 30);
    $read = function () use ($fp) { $out = ''; while (($line = fgets($fp, 1024)) !== false) { $out .= $line; if (isset($line[3]) && $line[3] === ' ') break; } return $out; };
    $cmd = function (string $c, array $ok) use ($fp, $read) { if ($c !== '') fwrite($fp, $c . "\r\n"); $r = $read(); if (!in_array((int) substr($r, 0, 3), $ok, true)) { throw new RuntimeException(trim($r)); } return $r; };
    try {
        $cmd('', [220]);
        $me = $_SERVER['SERVER_NAME'] ?? 'localhost';
        $cmd("EHLO $me", [250]);
        if ($secure === 'tls') {   // 'none' = plain (local testing only)
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('STARTTLS failed');
            $cmd("EHLO $me", [250]);
        }
        if (!empty($cfg['smtp_user'])) {
            $cmd('AUTH LOGIN', [334]);
            $cmd(base64_encode($cfg['smtp_user']), [334]);
            $cmd(base64_encode($cfg['smtp_pass']), [235]);
        }
        $cmd('MAIL FROM:<' . $cfg['from_email'] . '>', [250]);
        $cmd('RCPT TO:<' . $to . '>', [250, 251]);
        $cmd('DATA', [354]);
        $data = 'To: <' . $to . ">\r\nSubject: " . $subject . "\r\n" . implode("\r\n", $headers) . "\r\n\r\n" . $msg;
        $data = preg_replace('/^\./m', '..', str_replace(["\r\n", "\n"], ["\n", "\r\n"], $data));
        $cmd($data . "\r\n.", [250]);
        $cmd('QUIT', [221]);
        fclose($fp);
        return true;
    } catch (Throwable $e) {
        error_log('SMTP failed: ' . $e->getMessage());
        @fclose($fp);
        return false;
    }
}
