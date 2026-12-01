/* Bos-Japie analytics + cookie consent (POPIA-friendly, Google Consent Mode v2).
   Settings come from assets/config.js (generated from tools/site_config.json).
   Nothing from Google loads until a visitor accepts. The cart uses local storage only (no cookie). */
(function () {
  "use strict";
  var C = window.BJ_CONFIG || {};
  var KEY = "bj_consent"; // "granted" | "denied"
  var hasTags = !!(C.ga4 || C.adsId);
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 500 });

  var loaded = false;
  function loadTags() {
    if (loaded || !hasTags) return; loaded = true;
    var s = document.createElement("script"); s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(C.ga4 || C.adsId);
    document.head.appendChild(s);
    gtag("js", new Date());
    if (C.ga4) gtag("config", C.ga4, { currency: "ZAR" });
    if (C.adsId) gtag("config", C.adsId);
  }
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function apply(v) {
    var g = v === "granted" ? "granted" : "denied";
    gtag("consent", "update", { ad_storage: g, ad_user_data: g, ad_personalization: g, analytics_storage: g });
    if (g === "granted") loadTags();
  }

  // Events used by the shop (GA4 ecommerce names). Safe to call before consent: they wait in dataLayer.
  window.bjTrack = function (name, params) {
    if (!hasTags) return;
    gtag("event", name, Object.assign({ currency: "ZAR" }, params || {}));
    if (name === "purchase" && C.adsId && C.adsPurchaseLabel) {
      gtag("event", "conversion", { send_to: C.adsId + "/" + C.adsPurchaseLabel, value: params.value, currency: "ZAR", transaction_id: params.transaction_id });
    }
  };

  function banner() {
    if (document.getElementById("cookieBar")) return;
    var b = document.createElement("div");
    b.id = "cookieBar"; b.className = "cookie-bar"; b.setAttribute("role", "dialog"); b.setAttribute("aria-label", "Cookie settings");
    b.innerHTML = '<p>We use cookies to see how the shop is used and to measure our adverts. Nothing is set unless you accept. <a href="privacy.html#cookies">Privacy &amp; cookies</a></p>' +
      '<div class="cookie-btns"><button type="button" class="btn btn-line btn-sm" data-c="denied">Reject</button><button type="button" class="btn btn-ink btn-sm" data-c="granted">Accept</button></div>';
    document.body.appendChild(b);
    b.querySelectorAll("button").forEach(function (x) {
      x.onclick = function () { set(x.dataset.c); apply(x.dataset.c); b.remove(); };
    });
  }
  window.bjCookieSettings = function () { banner(); };

  var v = get();
  if (v) apply(v);
  else if (hasTags) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", banner); else banner();
  }
})();
