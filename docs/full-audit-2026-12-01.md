# Bos-Japie shop + admin: full audit, 1 December 2026

Tested on Apache 2.4 + PHP 8.3 with .htaccess switched on (the same kind of setup cPanel hosting uses), running as a normal web user. Yoco was replaced by a local stand-in, so no real money moved.

## Result
PASS. The shop and the admin work on cPanel-style hosting. Real Yoco payments were not tested; that needs the client's Yoco test key on the real domain.

## What was checked
| Area | Check | Result |
|---|---|---|
| Catalogue | tools/audit.py: every SKU, price, size, picture, page and link against the client's sheet (19,581 SKUs, 55 live designs, 10,065 sellable SKUs, 63 pages) | PASS |
| Shop pages | 10 pages on desktop and phone: no script errors, no broken files, no sideways scrolling | PASS |
| Checkout | Shop -> cart -> terms -> pay: order saved, priced on the server (2 x R355 + R99 = R809), customer sent to Yoco | PASS |
| Checkout | Fake product code sent from the browser is refused | PASS |
| Payment confirmation | Signed Yoco message marks the order Paid; wrong signature refused (403); old message refused (400) | PASS |
| Refunds | Yoco refund message marks the order Refunded (new) | PASS |
| Yoco code vs Yoco docs | Checkout fields, line items, webhook signing (whsec_, HMAC-SHA256, 3-minute window), webhook registration: all match developer.yoco.com | PASS |
| Admin set-up | Wrong set-up code refused; owner account created | PASS |
| Admin orders | Open, fulfil with tracking, timeline | PASS |
| Admin products | New product from artwork: 25 pictures built and uploaded, product page made, 183 SKUs added | PASS |
| Admin prices | Kids price change flows into the price list the checkout charges | PASS |
| Admin settings | Delivery fee change used by the checkout | PASS |
| Admin staff, CSV import, shop order | Work | PASS |
| Security | config.php, price list, private code, orders, staff logins and settings all blocked from the internet (403) | PASS |
| Security | Login lock after 6 wrong passwords; every change needs a logged-in user + CSRF token; no reading files outside the requests folder; only JPEG pictures to fixed names | PASS |
| Custom design form | 3.8 MB phone photo is shrunk in the browser to 1.5 MB and goes through, even on a host with the 2 MB default upload limit | FIXED (was failing) |

## Fixed during the audit
1. Custom design photos over the host's upload limit failed with a wrong message. Photos are now shrunk to under 1.8 MB before upload, and the server says plainly when a file is too big.
2. Yoco refunds now show on the order automatically.
3. Private-folder rules now work whether or not the server has Apache's old access module.
4. New Settings > System check page: tests PHP version and extensions, upload limits, HTTPS, email, file permissions, Yoco key and webhook, and whether private files are really blocked from the internet.

## Not tested (needs the real hosting)
- Real Yoco test payment and webhook on the live domain (HTTPS).
- Real email delivery (order, shipping and custom-request emails).
- The host's own PHP limits and file permissions (the System check shows these after upload).
