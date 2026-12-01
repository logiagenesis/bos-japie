<?php
// Creates an order and a Yoco checkout. Prices are always taken from skus.json, never from the browser.
require __DIR__ . '/lib.php';
$cfg = bj_config();

if (isset($_GET['settings'])) {
    bj_json(['deliveryFee' => (int) $cfg['delivery_fee'], 'freeDeliveryFrom' => (int) $cfg['free_delivery_from']]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { bj_json(['error' => 'Method not allowed'], 405); }

$in = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($in) || empty($in['items']) || !is_array($in['items']) || !is_array($in['customer'] ?? null)) {
    bj_json(['error' => 'Invalid order.'], 400);
}

// ---- customer ----
$fields = ['name' => 120, 'email' => 160, 'phone' => 30, 'address' => 200, 'suburb' => 100, 'city' => 100, 'postcode' => 10, 'notes' => 500];
$customer = [];
foreach ($fields as $k => $max) {
    $v = trim(str_replace(["\r", "\n"], ' ', (string) ($in['customer'][$k] ?? '')));
    if ($k !== 'notes' && $v === '') { bj_json(['error' => 'Please fill in all delivery details.'], 400); }
    $customer[$k] = mb_substr($v, 0, $max);
}
if (!filter_var($customer['email'], FILTER_VALIDATE_EMAIL)) { bj_json(['error' => 'Please enter a valid email address.'], 400); }

// ---- items, priced server-side ----
$skus = json_decode((string) file_get_contents(__DIR__ . '/skus.json'), true);
$catalog = json_decode((string) file_get_contents(dirname(__DIR__) . '/assets/catalog.json'), true);
$designNames = array_column($catalog['designs'], 'name', 'code');
$lineNames = array_column($catalog['lines'], 'name', 'code');
$colourNames = [];
foreach ($catalog['designs'] as $d) {
    foreach ($d['options'] as $o) { $colourNames[$o['colour']] = $o['colourName']; }
}

$items = [];
$subtotal = 0;
if (count($in['items']) > 50) { bj_json(['error' => 'Too many lines in one order. Please WhatsApp us for bulk orders.'], 400); }
foreach ($in['items'] as $it) {
    $sku = (string) ($it['sku'] ?? '');
    $qty = (int) ($it['qty'] ?? 0);
    if (!isset($skus[$sku]) || $qty < 1 || $qty > 50) { bj_json(['error' => 'One of the items in your cart is no longer available. Please remove it and try again.'], 400); }
    [$colour, $design, $line, $size] = explode('-', $sku, 4);
    $label = sprintf('%s · %s · %s · %s', $designNames[$design] ?? $design, $lineNames[$line] ?? $line, $colourNames[$colour] ?? $colour, str_replace('-', '/', $size));
    $price = (int) $skus[$sku];
    $items[] = ['sku' => $sku, 'qty' => $qty, 'price' => $price, 'label' => $label];
    $subtotal += $price * $qty;
}
$delivery = ($cfg['free_delivery_from'] > 0 && $subtotal >= $cfg['free_delivery_from']) ? 0 : (int) $cfg['delivery_fee'];
$total = $subtotal + $delivery;

$orderId = 'BJ-' . gmdate('ymd') . '-' . bj_rand(5);
$order = [
    'orderId' => $orderId, 'createdAt' => date('c'), 'status' => 'AWAITING PAYMENT',
    'items' => $items, 'subtotal' => $subtotal, 'delivery' => $delivery, 'total' => $total,
    'customer' => $customer, 'checkoutId' => null,
    'fulfillment' => 'unfulfilled',
    'events' => [['at' => date('c'), 'by' => 'Shop', 'type' => 'created', 'text' => 'Customer started checkout on the online store.']],
];

// ---- Yoco checkout ----
$lineItems = array_map(fn($i) => ['displayName' => mb_substr($i['label'], 0, 100), 'quantity' => $i['qty'], 'pricingDetails' => ['price' => $i['price']]], $items);
if ($delivery > 0) { $lineItems[] = ['displayName' => 'Courier delivery', 'quantity' => 1, 'pricingDetails' => ['price' => $delivery]]; }
$base = rtrim($cfg['site_url'], '/');
$res = bj_yoco('POST', '/api/checkouts', $cfg, [
    'amount' => $total,
    'currency' => 'ZAR',
    'successUrl' => $base . '/thank-you.html?order=' . $orderId,
    'cancelUrl' => $base . '/?cancelled=1',
    'failureUrl' => $base . '/?failed=1',
    'externalId' => $orderId,
    'clientReferenceId' => $orderId,
    'metadata' => ['orderId' => $orderId, 'customerEmail' => $customer['email']],
    'subtotalAmount' => $total,
    'lineItems' => $lineItems,
], ['Idempotency-Key: ' . $orderId]);

if ($res['status'] !== 200 || empty($res['body']['redirectUrl'])) {
    error_log('Yoco checkout failed for ' . $orderId . ': HTTP ' . $res['status'] . ' ' . $res['error'] . ' ' . $res['raw']);
    bj_json(['error' => 'Payment could not be started. Please try again in a minute, or WhatsApp us on 063 147 8128.'], 502);
}

$order['checkoutId'] = $res['body']['id'];
$order['mode'] = $res['body']['processingMode'] ?? '';
bj_save_order($order);

// Heads-up to the owner. The PAID email follows from webhook.php once Yoco confirms payment.
bj_mail($cfg, $cfg['owner_email'], "New order started {$orderId} (not paid yet)", bj_order_text($order), $customer['email']);

bj_json(['orderId' => $orderId, 'redirectUrl' => $res['body']['redirectUrl']]);
