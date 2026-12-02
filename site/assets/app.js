/* Bos-Japie shop front end. Data: assets/catalog.json (built from the client's sheet by tools/build_catalog.py).
   Only designs with a verified photo (active=true) are shown. Each active design is sold in every
   fit / colour / size the sheet lists. When the chosen colour has no photo of its own, the shop shows the
   design's verified photo and says plainly which colour that photo is. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const R = (c) => "R" + (c / 100).toLocaleString("en-ZA", { maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Swatch colours = fabric colour as it appears in the product photos (tools/recolour/targets.py).
  const SWATCH = { GGM: "#635b64", GRM: "#bbbbc1", RBM: "#2d74b3", OLI: "#666d57", OAT: "#b4aaa3", WHT: "#e8e8ea", STO: "#b7b29f", MIL: "#676b59", IVO: "#e2dbca", TEA: "#28767e", SAG: "#96a080", TOB: "#8c5c37", DPK: "#c09294", PBL: "#96b4cf", PNK: "#d48aaa" };
  const FIT_BLURB = { MEN: "Melange · 185 gsm", UNI: "Classic · 165 gsm", FEM: "Ladies cut · 165 gsm", KID: "Ages 1–14 · 145 gsm" };

  let catalog, lines = {}, fit = "ALL", settings = { deliveryFee: 9900, freeDeliveryFrom: 100000 };
  let cur = null, sel = {}, lastFocus = null;

  let mem = [];
  const loadCart = () => { try { return JSON.parse(localStorage.getItem("bj_cart") || "[]"); } catch (e) { return mem; } };
  const saveCart = (c) => { mem = c; try { localStorage.setItem("bj_cart", JSON.stringify(c)); } catch (e) {} count(); };
  const count = () => { const n = loadCart().reduce((s, l) => s + l.qty, 0); $("cartCount").textContent = n; $("cartBtn").classList.toggle("has", n > 0); };

  const active = () => catalog.designs.filter((d) => d.active);
  const track = (n, p) => { try { window.bjTrack && window.bjTrack(n, p); } catch (e) {} };
  const optsFor = (d, f) => d.options.filter((o) => f === "ALL" || o.line === f);
  const sm = (src) => src.replace(/\.jpg$/, "-sm.jpg");
  const article = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");
  const lineColours = (code) => [...new Map(active()[0].options.filter((o) => o.line === code).map((o) => [o.colour, o.colourName])).entries()];
  const dotsHtml = (codes, max) => codes.slice(0, max).map((c) => `<i class="dot" style="background:${SWATCH[c] || "#ccc"}"></i>`).join("") + (codes.length > max ? `<em>+${codes.length - max}</em>` : "");
  // photo for a card / option: exact colour if photographed, otherwise the design's first verified photo
  const photoFor = (d, o) => (o ? o.image : d.mockup.image.replace(/\.jpg$/, "-sm.jpg"));

  // Previews: blank shirt in the chosen colour + the owner's artwork, multiplied like ink on fabric.
  const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const mockCache = {};
  function mockupURL(d, line, colour) {
    const k = d.code + "-" + line + "-" + colour;
    if (!mockCache[k]) mockCache[k] = Promise.all([loadImg(`img/blank/${line}/${colour}.jpg`), loadImg(d.mockup.art)]).then(([base, art]) => {
      const c = document.createElement("canvas"); c.width = base.naturalWidth; c.height = base.naturalHeight;
      const x = c.getContext("2d"); x.drawImage(base, 0, 0);
      x.globalCompositeOperation = "multiply";
      const [bx, by, bw, bh] = d.mockup.boxes[line]; x.drawImage(art, bx, by, bw, bh);
      return c.toDataURL("image/jpeg", 0.88);
    });
    return mockCache[k];
  }

  function renderFitTiles() {
    $("fitTiles").innerHTML = catalog.lines.map((l) => {
      const cols = lineColours(l.code).map(([c]) => c);
      const sz = [...new Set(catalog.designs.filter((d) => d.active).flatMap((d) => d.options.filter((o) => o.line === l.code).flatMap((o) => o.sizes)))];
      const range = sz.length ? `${sz[0]}–${sz[sz.length - 1]}` : "";
      return `<button class="fit-tile" data-f="${l.code}"><span class="ft-name">${esc(l.name)}</span><span class="ft-meta">${esc(FIT_BLURB[l.code] || l.gsm)}<br>${cols.length} colours · ${esc(range)}</span><span class="ft-price">${R(l.price)}<i aria-hidden="true">→</i></span></button>`;
    }).join("");
    $("fitTiles").querySelectorAll("button").forEach((b) => (b.onclick = () => { setFit(b.dataset.f); $("shop").scrollIntoView(); }));
  }

  function setFit(f) { fit = f; renderNav(); renderGrid(); }

  function renderNav() {
    const tabs = [{ code: "ALL", name: "All" }, ...catalog.lines];
    $("fitNav").innerHTML = tabs.map((t) => `<button role="tab" aria-selected="${t.code === fit}" data-f="${t.code}" class="${t.code === fit ? "on" : ""}">${esc(t.name)}</button>`).join("");
    $("fitNav").querySelectorAll("button").forEach((b) => (b.onclick = () => setFit(b.dataset.f)));
  }

  function renderGrid() {
    const q = $("search").value.trim().toLowerCase();
    const list = active().filter((d) => !q || d.name.toLowerCase().includes(q) || d.subject.toLowerCase().includes(q));
    $("shopTitle").textContent = fit === "ALL" ? "All designs" : `${lines[fit].name} T-shirts`;
    $("shopCount").textContent = `${list.length} design${list.length === 1 ? "" : "s"}`;
    if (!list.length) { $("grid").innerHTML = `<p class="empty">No designs match "${esc(q)}".</p>`; return; }
    const numOf = {}; active().forEach((d, n) => (numOf[d.code] = n + 1));
    const hc = document.querySelector(".hero-img figcaption span"); if (hc && numOf.SPRI) hc.textContent = "No. " + String(numOf.SPRI).padStart(2, "0");
    $("grid").innerHTML = list.map((d, i) => {
      const o = optsFor(d, fit);
      const prices = [...new Set(o.map((x) => lines[x.line].price))].sort((x, y) => x - y);
      const def = o.find((x) => x.line === d.mockup.line && x.colour === d.mockup.colour) || o[0];
      const priceTxt = prices.length > 1 ? `${R(prices[0])} – ${R(prices[prices.length - 1])}` : R(prices[0]);
      return `<a class="card" href="t-shirts/${d.slug}.html" data-c="${d.code}"><div class="ph"><img ${i > 3 ? 'loading="lazy"' : ""} decoding="async" width="520" height="520" src="${esc(def.image)}" alt="${esc(d.name)} T-shirt"></div>
        <p class="no">No. ${String(numOf[d.code]).padStart(2, "0")}</p><div class="nm"><h3>${esc(d.name)}</h3><p class="pr">${priceTxt}</p></div>${d.subject.toLowerCase() !== d.name.toLowerCase() ? `<p class="sub">${esc(d.subject)}</p>` : ""}</a>`;
    }).join("");
    $("grid").querySelectorAll(".card").forEach((b) => (b.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(b.dataset.c, b); }));
    track("view_item_list", { item_list_name: $("shopTitle").textContent, items: list.slice(0, 20).map((d) => ({ item_id: d.code, item_name: d.name })) });
  }

  const opt = () => cur.options.find((o) => o.line === sel.line && o.colour === sel.colour);

  // Every shirt is printed to order: the picture is always a preview of the owner's artwork on a blank shirt
  // in the chosen colour. Small version shows instantly; the full-size one is drawn in the browser.
  // Product picture with click-to-zoom: hover shows a magnifier, click zooms in at that spot
  // (the picture follows the mouse while zoomed), click again zooms out.
  const ZOOM_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="m15.5 15.5 5 5M7.5 10.5h6"/><path class="zi-v" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M10.5 7.5v6"/></svg>`;
  function setMain(src, alt) {
    const main = $("pMain");
    const wasZoomed = main.classList.contains("zoomed");
    const origin = main.querySelector("img") ? main.querySelector("img").style.transformOrigin : "";
    main.innerHTML = `<img src="${esc(src)}" alt="${esc(alt)}" width="1200" height="1200"><button type="button" class="zoom-btn" aria-label="Zoom in" aria-pressed="false">${ZOOM_ICON}</button>`;
    if (wasZoomed) { main.querySelector("img").style.transformOrigin = origin; setZoom(true); }
  }
  function setZoom(on) {
    const main = $("pMain"), b = main.querySelector(".zoom-btn");
    main.classList.toggle("zoomed", on);
    if (b) { b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Zoom out" : "Zoom in"); }
  }
  function zoomAt(e) {
    const main = $("pMain"), img = main.querySelector("img"); if (!img) return;
    const r = main.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    img.style.transformOrigin = `${x}% ${y}%`;
  }
  function initZoom() {
    const main = $("pMain");
    main.addEventListener("click", (e) => {
      const on = !main.classList.contains("zoomed");
      const btn = e.target.closest(".zoom-btn");
      const img = main.querySelector("img");
      if (on && img) { if (btn || !e.clientX) img.style.transformOrigin = "50% 50%"; else zoomAt(e); }
      setZoom(on);
    });
    main.addEventListener("mousemove", (e) => { if (main.classList.contains("zoomed")) zoomAt(e); });
    $("productDlg").addEventListener("close", () => setZoom(false));
  }

  function showImages(o) {
    const main = $("pMain");
    const alt = `${cur.name} T-shirt in ${o.colourName}`;
    setMain(o.image, alt);
    $("pThumbs").innerHTML = "";
    $("pPhotoNote").textContent = `Printed to order. This is a preview of the ${cur.name} print on a ${lines[o.line].name} ${o.colourName} shirt; the real print may differ slightly in size and position.`;
    mockupURL(cur, o.line, o.colour).then((url) => {
      if (sel.colour !== o.colour || sel.line !== o.line) return;
      setMain(url, alt);
    }).catch(() => {});
  }

  // warm the cache with the small pictures of every colour in this fit, so switching is instant
  function preloadFit() {
    loadImg(cur.mockup.art).catch(() => {});
    cur.options.filter((o) => o.line === sel.line).forEach((o) => { const i = new Image(); i.src = o.image; });
  }

  function renderProduct() {
    const fits = [...new Set(cur.options.map((o) => o.line))];
    $("pFit").innerHTML = fits.map((f) => `<button type="button" class="${f === sel.line ? "on" : ""}" data-v="${f}">${esc(lines[f].name)}</button>`).join("");
    $("pFit").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      sel.line = b.dataset.v;
      if (!cur.options.some((o) => o.line === sel.line && o.colour === sel.colour)) sel.colour = cur.options.find((o) => o.line === sel.line).colour;
      renderProduct();
    }));
    const cols = cur.options.filter((o) => o.line === sel.line);
    $("pColour").innerHTML = cols.map((o) => `<button type="button" class="${o.colour === sel.colour ? "on" : ""}" data-v="${o.colour}" style="background:${SWATCH[o.colour]}" aria-label="${esc(o.colourName)}" title="${esc(o.colourName)}"></button>`).join("");
    $("pColour").querySelectorAll("button").forEach((b) => (b.onclick = () => { sel.colour = b.dataset.v; renderProduct(); }));
    const o = opt();
    $("pColourName").textContent = o.colourName;
    if (!o.sizes.includes(sel.size)) sel.size = null;
    $("pSize").innerHTML = o.sizes.map((s) => `<button type="button" class="${s === sel.size ? "on" : ""}" data-v="${esc(s)}">${esc(s)}</button>`).join("");
    $("pSize").querySelectorAll("button").forEach((b) => (b.onclick = () => { sel.size = b.dataset.v; renderProduct(); }));
    $("pSizeName").textContent = sel.size || "";
    const L = lines[sel.line];
    $("pPrice").textContent = R(L.price);
    $("bbPrice").textContent = R(L.price * qty());
    $("bbSel").textContent = `${L.name} · ${o.colourName} · ${sel.size ? sel.size : "pick a size"}`;
    $("addBtn").textContent = sel.size ? "Add to cart" : "Pick a size";
    const subj = cur.subject.toLowerCase();
    $("pDesc").textContent = `Bos-Japie ${o.colourName} T-shirt with ${article(subj)} ${subj}${subj === cur.name.toLowerCase() ? "" : ` (${cur.name})`} print on the front.`;
    $("pFacts").innerHTML = [`${L.name} fit, ${L.gsm.replace("GSM", "gsm")}`, `Sizes ${o.sizes[0]} to ${o.sizes[o.sizes.length - 1]}`, `${cols.length} colours in this fit`].map((x) => `<li>${esc(x)}</li>`).join("") +
      `<li>Printed to order: about 5 to 9 working days to main centres. <a href="delivery.html">Delivery</a> · <a href="returns.html">Returns</a></li>`;
    showImages(o);
    preloadFit();
  }

  const qty = () => Math.max(1, Math.min(50, parseInt($("pQty").value, 10) || 1));

  function open(code, from) {
    lastFocus = from || null;
    cur = catalog.designs.find((d) => d.code === code);
    const pool = optsFor(cur, fit);
    const start = pool.find((o) => o.line === cur.mockup.line && o.colour === cur.mockup.colour) || pool[0];
    sel = { line: start.line, colour: start.colour, size: null };
    $("pName").textContent = cur.name; $("pSubject").textContent = cur.subject;
    $("pQty").value = 1;
    renderProduct();
    $("productDlg").showModal();
    track("view_item", { value: lines[sel.line].price / 100, items: [{ item_id: cur.code, item_name: cur.name, item_category: cur.subject }] });
    $("productDlg").scrollTop = 0;
  }

  function add() {
    if (!sel.size) { $("pSize").scrollIntoView({ block: "center", behavior: "smooth" }); $("pSize").animate?.([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], 260); return; }
    const o = opt(), L = lines[sel.line], n = qty();
    const sku = `${o.colour}-${cur.code}-${o.line}-${sel.size.replace("/", "-")}`;
    const cart = loadCart(); const f = cart.find((l) => l.sku === sku);
    if (f) f.qty = Math.min(50, f.qty + n);
    else cart.push({ sku, qty: n, name: cur.name, detail: `${L.name} · ${o.colourName} · ${sel.size}`, price: L.price, img: photoFor(cur, o) });
    saveCart(cart); $("productDlg").close(); openCart();
    track("add_to_cart", { value: L.price * n / 100, items: [{ item_id: sku, item_name: cur.name, item_variant: `${L.name} ${o.colourName} ${sel.size}`, price: L.price / 100, quantity: n }] });
  }

  const totals = (c) => { const sub = c.reduce((s, l) => s + l.price * l.qty, 0); const del = !sub ? 0 : (settings.freeDeliveryFrom && sub >= settings.freeDeliveryFrom ? 0 : settings.deliveryFee); return { sub, del, tot: sub + del }; };

  function renderCart() {
    const c = loadCart();
    $("cartLines").innerHTML = c.length ? c.map((l, i) => `<div class="line"><img src="${esc(l.img || "")}" alt=""><div class="t">${l.qty} × ${esc(l.name)}<small>${esc(l.detail || "")}</small><button data-i="${i}">Remove</button></div><b>${R(l.price * l.qty)}</b></div>`).join("") : `<p class="muted">Your cart is empty.</p>`;
    $("cartLines").querySelectorAll("button").forEach((b) => (b.onclick = () => { const x = loadCart(); x.splice(+b.dataset.i, 1); saveCart(x); renderCart(); }));
    const t = totals(c);
    $("cartTotals").innerHTML = c.length ? `<div><span>Subtotal</span><span>${R(t.sub)}</span></div><div><span>Delivery</span><span>${t.del ? R(t.del) : "Free"}</span></div><div class="grand"><span>Total</span><span>${R(t.tot)}</span></div>` : "";
    $("checkoutForm").style.display = c.length ? "" : "none";
  }
  function openCart() { renderCart(); $("checkoutErr").textContent = ""; $("cartDlg").showModal();
    const c = loadCart(); if (c.length) track("view_cart", { value: totals(c).tot / 100 }); }

  async function checkout(e) {
    e.preventDefault();
    const c = loadCart(); if (!c.length) return;
    const fd = new FormData($("checkoutForm"));
    const customer = Object.fromEntries(["name", "email", "phone", "address", "suburb", "city", "postcode", "notes"].map((k) => [k, String(fd.get(k) || "").trim()]));
    $("payBtn").disabled = true; $("payBtn").textContent = "Connecting to payment…"; $("checkoutErr").textContent = "";
    const t0 = totals(c);
    const gaItems = c.map((l) => ({ item_id: l.sku, item_name: l.name, item_variant: l.detail, price: l.price / 100, quantity: l.qty }));
    track("begin_checkout", { value: t0.tot / 100, items: gaItems });
    try {
      const res = await fetch("api/checkout.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: c.map((l) => ({ sku: l.sku, qty: l.qty })), customer }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.redirectUrl) throw new Error(d.error || "Payment could not be started. Please try again or WhatsApp us on 063 147 8128.");
      try { localStorage.setItem("bj_last_order", JSON.stringify({ id: d.orderId || "", value: t0.tot / 100, shipping: t0.del / 100, items: gaItems })); } catch (e) {}
      location.href = d.redirectUrl;
    } catch (err) { $("checkoutErr").textContent = err.message; $("payBtn").disabled = false; $("payBtn").textContent = "Pay securely with card"; }
  }

  // "Latest from Facebook": assets/facebook.json is refreshed 3x a day by GitHub Actions (tools/fetch_facebook.py)
  async function renderFacebook() {
    try {
      const f = await (await fetch("assets/facebook.json?v=" + Date.now().toString(36).slice(0, -4))).json();
      const fresh = Date.now() - new Date(f.fetchedAt).getTime() < 14 * 864e5;   // hide if the refresh has been broken for 2 weeks
      if (!fresh || !f.posts || !f.posts.length) return;
      const fmt = new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short" });
      $("fbGrid").innerHTML = f.posts.slice(0, 3).map((p) => {
        const t = (p.text || "").replace(/\s+/g, " ").trim();
        return `<a class="fb-post" href="${esc(p.url)}" rel="noopener" target="_blank"><span class="fb-img"><img src="${esc(p.img)}" alt="" loading="lazy" decoding="async" onload="var r=this.naturalWidth/this.naturalHeight;if(r>0.8&&r<1.25)this.parentNode.classList.add('photo')"></span>
          <span class="fb-meta">${esc(fmt.format(new Date(p.time)))}</span><span class="fb-text">${esc(t || "View the post on Facebook")}</span></a>`;
      }).join("");
      $("fbFeed").hidden = false;
    } catch (e) {}
  }

  // close a dialog by tapping its backdrop
  const backdropClose = (dlg) => dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  async function init() {
    count();
    try { catalog = await (await fetch("assets/catalog.json?v=" + Date.now().toString(36).slice(0, -3))).json(); }
    catch (e) { $("grid").innerHTML = `<p class="err">The shop could not load. Please refresh, or WhatsApp us on 063 147 8128.</p>`; return; }
    catalog.lines.forEach((l) => { lines[l.code] = l; (l.colours || []).forEach((c) => c.hex && (SWATCH[c.code] = c.hex)); }); // swatches set in the admin
    try { const s = await (await fetch("api/checkout.php?settings=1")).json(); if (s && typeof s.deliveryFee === "number") settings = s; } catch (e) {}
    const wantFit = new URLSearchParams(location.search).get("fit");
    if (wantFit && lines[wantFit]) fit = wantFit;
    renderFitTiles(); renderNav(); renderGrid(); renderFacebook();
    $("search").oninput = renderGrid;
    $("addBtn").onclick = add;
    $("qMinus").onclick = () => { $("pQty").value = qty() - 1 || 1; renderProduct(); };
    $("qPlus").onclick = () => { $("pQty").value = Math.min(50, qty() + 1); renderProduct(); };
    $("pQty").oninput = () => { $("bbPrice").textContent = R(lines[sel.line].price * qty()); };
    $("pClose").onclick = () => $("productDlg").close();
    initZoom();
    $("productDlg").addEventListener("close", () => lastFocus && lastFocus.focus({ preventScroll: true }));
    $("cartBtn").onclick = openCart;
    $("cartClose").onclick = () => $("cartDlg").close();
    backdropClose($("productDlg")); backdropClose($("cartDlg"));
    $("checkoutForm").onsubmit = checkout;
    // deep link from the design pages: ./?d=CODE opens that design
    const want = new URLSearchParams(location.search).get("d");
    if (want && catalog.designs.some((d) => d.code === want && d.active)) open(want);
  }
  init();
})();
