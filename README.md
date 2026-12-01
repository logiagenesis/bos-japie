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

## Shop admin (/admin/)
A Shopify-style back end at `https://YOUR-SITE/admin/` (Logi-Ink Commerce). Everything runs on the same cPanel hosting, with no database and no monthly fee.
- **Home**: sales, orders to fulfil, best sellers, setup guide, activity.
- **Orders**: tabs (unfulfilled, in production, payment pending, abandoned checkouts, archived), search, bulk actions, packing slips, CSV export. Each order has a timeline, notes, tags, "Mark as paid" (EFT/cash), cancel/refund status, and "Fulfil" with courier + tracking that emails the customer.
- **Products**: grid/list, Active/Draft, drag-and-drop shop order, CSV import/export. The editor takes the artwork, cleans it into black ink, shows it live on every fit and colour (drag/resize the print), and builds and uploads all shop pictures on Save.
- **Customers**, **Custom requests** (with the customer's pictures), **Analytics**.
- **Settings**: store details, fits/colours/prices (incl. new colours and blank-shirt pictures), delivery fee and couriers, emails, staff accounts (owner/staff), search-engine toggle, backup download, activity log.

How it works: `api/admin.php` (with `api/admin-lib.php`) writes straight to the files the shop already uses: `assets/catalog.json`, `api/skus.json`, `t-shirts/*.html` (built from `api/page-template.html`), `sitemap.xml`, `robots.txt` and `feeds/google-merchant.xml`. Staff accounts, settings and the activity log are in `api/data/` (blocked from the web, not in Git).

First login: open `/admin/`, enter the `admin_token` from `api/config.php` as the set-up code, and create the owner account. Settings saved in the admin (delivery fee, emails) override `config.php`; Yoco keys and SMTP stay in `config.php` only.

Once the shop is live, **the admin is the source of truth for products and prices**. Do not run `tools/build_catalog.py` / `build_all.py` against the live site afterwards, or the owner's changes will be overwritten. Download a backup first (Settings > Import, export and backup) and copy the live `assets/catalog.json` back into the repo if you need to rebuild.

On GitHub Pages (no PHP) the admin opens as a **demo store** with sample orders, kept in the visitor's browser. That is the preview link to show clients.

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
3. Open `https://YOUR-SITE/admin/`, use the `admin_token` as the set-up code and create the owner's login. The store starts hidden from Google; at launch, turn off "Hide the store from Google" in Settings > Search engines and Google.
4. Open `https://YOUR-SITE/api/register-webhook.php?token=YOUR_ADMIN_TOKEN` once. Copy the `whsec_...` secret it shows into `config.php`, then delete `register-webhook.php`.
5. In the admin, open Settings > System check and fix anything marked Fix (PHP version, permissions, HTTPS, upload limits).
6. Place a test order with the Yoco **test** key. Check that both emails arrive and that the order file shows `PAID`.
7. Swap in the **live** key, run step 4 again with the live key (webhooks are registered per key), and do one real low-value order.

Requirements: PHP 8.0+ with the cURL extension, HTTPS on the domain, and `mail()` enabled (standard on cPanel).
