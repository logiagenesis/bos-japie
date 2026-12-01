<?php
// Shared helpers for the Bos-Japie checkout.

function bj_config(): array {
    $file = __DIR__ . '/config.php';
    if (!is_file($file)) {
        bj_json(['error' => 'Shop is not configured yet (api/config.php missing).'], 500);
    }
    return require $file;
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
    $ch = curl_init('https://payments.yoco.com' . $path);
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

function bj_mail(array $cfg, string $to, string $subject, string $body, string $replyTo = ''): bool {
    $headers = 'From: Bos-Japie <' . $cfg['from_email'] . ">\r\n"
        . ($replyTo !== '' ? 'Reply-To: ' . $replyTo . "\r\n" : '')
        . "Content-Type: text/plain; charset=utf-8\r\n";
    return @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, $headers);
}
