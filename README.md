# Bos-Japie shop

A small online shop for Bos-Japie wildlife T-shirts. It runs on ordinary cPanel hosting (PHP 8+), with no WordPress and no monthly platform fee. Card payments go through Yoco's hosted payment page, and Yoco charges per sale only.

## How it works
- `source/product-sheet.xlsx` is the client's product sheet (107 designs, 19,581 variants).
- `tools/build_catalog.py` turns the sheet into `site/assets/catalog.json` (what shoppers see) and `site/api/skus.json` (the price list the server charges from).
- `site/` is the whole website. Upload the contents of this folder to the domain's document root.
- Shoppers pick a design, then a fit (Mens/Unisex/Ladies/Kids), colour and size. The cart is kept in their browser.
- `api/checkout.php` re-prices the cart from `skus.json`, saves the order, emails the owner "order started", and sends the shopper to Yoco.
- `api/webhook.php` receives Yoco's signed `payment.succeeded` event, marks the order PAID, and emails the owner and the customer.
- Orders are stored as JSON files in `site/api/orders/`. The web can't reach that folder, because `.htaccess` blocks it.

## Updating products or prices
1. Edit the spreadsheet and save it over `source/product-sheet.xlsx`.
2. Run `python3 tools/build_catalog.py` (needs `pip install openpyxl`).
3. Upload `site/assets/catalog.json` and `site/api/skus.json` again.

## Product photos
Put images in `site/img/designs/`:
- `KOED.jpg` is one photo per design (the design code comes from the "Designs Reference" sheet).
- `KOED-OLI.jpg` is an optional photo per colour. It is used instead of the design photo when that colour is picked.
- If a design has no photo, the shop shows the design name instead.

## Going live on cPanel
1. In cPanel, open File Manager > `public_html` (or the subdomain folder) and upload everything inside `site/`.
2. Copy `api/config.sample.php` to `api/config.php` and fill in the Yoco secret key, `site_url`, `owner_email`, `from_email` (a mailbox on the hosting domain), the delivery fee and `admin_token`.
3. Open `https://YOUR-SITE/api/register-webhook.php?token=YOUR_ADMIN_TOKEN` once. Copy the `whsec_...` secret it shows into `config.php`, then delete `register-webhook.php`.
4. Place a test order with the Yoco **test** key. Check that both emails arrive and that the order file shows `PAID`.
5. Swap in the **live** key, run step 3 again with the live key (webhooks are registered per key), and do one real low-value order.

Requirements: PHP 8.0+ with the cURL extension, HTTPS on the domain, and `mail()` enabled (standard on cPanel).
