<?php
// Yoco calls this when a payment succeeds. Verified per https://developer.yoco.com/guides/online-payments/webhooks/verifying-the-events
require __DIR__ . '/lib.php';
$cfg = bj_config();

$raw = (string) file_get_contents('php://input');
$id = $_SERVER['HTTP_WEBHOOK_ID'] ?? '';
$ts = $_SERVER['HTTP_WEBHOOK_TIMESTAMP'] ?? '';
$sigHeader = $_SERVER['HTTP_WEBHOOK_SIGNATURE'] ?? '';

if ($cfg['yoco_webhook_secret'] === '' || $id === '' || $ts === '' || $sigHeader === '') { http_response_code(400); exit; }
if (abs(time() - (int) $ts) > 180) { http_response_code(400); exit; } // replay protection: 3 minutes

$secret = base64_decode(explode('_', $cfg['yoco_webhook_secret'], 2)[1] ?? '');
$expected = base64_encode(hash_hmac('sha256', $id . '.' . $ts . '.' . $raw, $secret, true));
$ok = false;
foreach (explode(' ', $sigHeader) as $part) {
    $sig = explode(',', $part, 2)[1] ?? '';
    if ($sig !== '' && hash_equals($expected, $sig)) { $ok = true; break; }
}
if (!$ok) { http_response_code(403); exit; }

$event = json_decode($raw, true);
if (($event['type'] ?? '') === 'refund.succeeded') { // refund done in the Yoco portal: show it on the order
    $order = bj_find_order_by_checkout((string) ($event['payload']['metadata']['checkoutId'] ?? ''));
    if ($order && !str_starts_with($order['status'], 'REFUNDED')) {
        $amt = (int) ($event['payload']['amount'] ?? 0);
        $order['status'] = ($amt === 0 || $amt >= (int) $order['total']) ? 'REFUNDED' : 'PAID';
        $order['events'][] = ['at' => date('c'), 'by' => 'Yoco', 'type' => 'refund', 'text' => 'Yoco refunded ' . bj_money($amt) . ($amt && $amt < (int) $order['total'] ? ' (part of the order).' : '.')];
        bj_save_order($order);
    }
    http_response_code(200); exit;
}
if (($event['type'] ?? '') !== 'payment.succeeded') { http_response_code(200); exit; }

$checkoutId = (string) ($event['payload']['metadata']['checkoutId'] ?? '');
$order = $checkoutId !== '' ? bj_find_order_by_checkout($checkoutId) : null;
if (!$order) { http_response_code(200); exit; } // not one of ours
if ($order['status'] === 'PAID') { http_response_code(200); exit; } // retry of an event already handled

$paidAmount = (int) ($event['payload']['amount'] ?? 0);
$order['status'] = ($paidAmount === 0 || $paidAmount === (int) $order['total']) ? 'PAID' : 'PAID - AMOUNT MISMATCH, CHECK YOCO';
$order['paidAt'] = date('c');
$order['paymentId'] = $event['payload']['id'] ?? '';
$order['events'][] = ['at' => date('c'), 'by' => 'Yoco', 'type' => 'paid', 'text' => 'Payment of ' . bj_money($paidAmount ?: (int) $order['total']) . ' was confirmed by Yoco.'];
bj_save_order($order);

$text = bj_order_text($order);
bj_mail($cfg, $cfg['owner_email'], "PAID: order {$order['orderId']} - " . bj_money($order['total']), $text, $order['customer']['email']);
bj_mail($cfg, $order['customer']['email'], "Bos-Japie order {$order['orderId']} confirmed",
    "Hi {$order['customer']['name']},\n\nThank you! We've received your payment. Your shirts are printed to order and couriered to you; we'll be in touch with tracking details.\n\n"
    . $text . "\nQuestions? Reply to this email or WhatsApp 063 147 8128.\n\nBos-Japie - Die Bos Roep!\n",
    $cfg['owner_email']);

http_response_code(200);
