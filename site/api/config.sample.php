<?php
// Copy this file to config.php on the server and fill it in. config.php is never committed to GitHub.
return [
    // Yoco secret key: Yoco App or portal > Sales channels / Online payments > API keys.
    // Use the TEST key (sk_test_...) until a test order has gone through end to end.
    'yoco_secret_key'     => 'sk_test_REPLACE_ME',

    // Filled in after running api/register-webhook.php once (it prints the whsec_... value).
    'yoco_webhook_secret' => '',

    // Public address of the shop, no trailing slash, e.g. https://bos-japie.co.za
    'site_url'            => 'https://REPLACE.example.co.za',

    // Where new orders are emailed.
    'owner_email'         => 'info@bos-japie.co.za',
    // Sender address. Must be a mailbox on the hosting domain or mail may be rejected as spam.
    'from_email'          => 'orders@REPLACE.example.co.za',

    // Outgoing mail through the hosting mailbox (free with the cPanel hosting; much better delivery than PHP mail()).
    // cPanel > Email Accounts > (mailbox) > Connect Devices shows these values. Leave smtp_host empty to use PHP mail().
    'smtp_host'           => '',            // e.g. mail.bos-japie.co.za
    'smtp_port'           => 465,
    'smtp_secure'         => 'ssl',         // 'ssl' for 465, 'tls' for 587
    'smtp_user'           => '',            // the full mailbox address, same as from_email
    'smtp_pass'           => '',

    // Where "Create your own design" requests (with the uploaded images) are emailed.
    'custom_email'        => 'info@bos-japie.co.za',

    // Delivery charge in cents. R99 / free from R1,000 matches the DRAFT delivery page. CONFIRM WITH THE CLIENT.
    'delivery_fee'        => 9900,
    // Free delivery from this subtotal in cents (0 = never free).
    'free_delivery_from'  => 100000,

    // Long random string. Needed once to run register-webhook.php: ...?token=THIS_VALUE
    'admin_token'         => 'REPLACE_WITH_A_LONG_RANDOM_STRING',
];
