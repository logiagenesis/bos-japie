/* Bos-Japie shop front end. Data: assets/catalog.json (built from the client's sheet by tools/build_catalog.py).
   Only designs with a verified photo (active=true) are shown. Each active design is sold in every
   fit / colour / size the sheet lists. When the chosen colour has no photo of its own, the shop shows the
   design's verified photo and says plainly which colour that photo is. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const R = (c) => "R" + (c / 100).toLocaleString("en-ZA", { maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // On-screen guide colours for the 15 garment colours (approximate, for display only).
  const SWATCH = { GGM: "#56535a", GRM: "#b7b6b3", MIL: "#6c7055", OAT: "#d2c8b6", RBM: "#3a6fb0",
    OLI: "#5d6644", STO: "#d8d0bd", WHT: "#ffffff", IVO: "#f3ecda", TEA: "#2f7f86", SAG: "#a7b18f", TOB: "#97633a", DPK: "#d3a1a3",
    PBL: "#a9c8e4", PNK: "#e79cbc" };
  const FIT_BLURB = { MEN: "Melange, 185gsm", UNI: "Classic, 165gsm", FEM: "Ladies cut, 165gsm", KID: "Ages 1 to 14, 145gsm" };

  let catalog, lines = {}, fit = "ALL", settings = { deliveryFee: 0, freeDeliveryFrom: 0 };
  let cur = null, sel = {}, lastFocus = null;

  let mem = [];
  const loadCart = () => { try { return JSON.parse(localStorage.getItem("bj_cart") || "[]"); } catch (e) { return mem; } };
  const saveCart = (c) => { mem = c; try { localStorage.setItem("bj_cart", JSON.stringify(c)); } catch (e) {} count(); };
  const count = () => { const n = loadCart().reduce((s, l) => s + l.qty, 0); $("cartCount").textContent = n; $("cartCount").hidden = !n; };

  const active = () => catalog.designs.filter((d) => d.active);
  const optsFor = (d, f) => d.options.filter((o) => f === "ALL" || o.line === f);
  const sm = (src) => src.replace(/\.jpg$/, "-sm.jpg");
  const article = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");
  const lineColours = (code) => [...new Map(active()[0].options.filter((o) => o.line === code).map((o) => [o.colour, o.colourName])).entries()];
  const dotsHtml = (codes, max) => codes.slice(0, max).map((c) => `<i class="dot" style="background:${SWATCH[c] || "#ccc"}"></i>`).join("") + (codes.length > max ? `<em>+${codes.length - max}</em>` : "");
  // photo for a card / option: exact colour if photographed, otherwise the design's first verified photo
  const photoFor = (d, o) => (o && o.images.length ? o.images[0] : d.photos[0].src);

  function renderFitTiles() {
    $("fitTiles").innerHTML = catalog.lines.map((l) => {
      const cols = lineColours(l.code).map(([c]) => c);
      return `<button class="fit-tile" data-f="${l.code}"><b>${esc(l.name)}</b><small>${esc(FIT_BLURB[l.code] || l.gsm)} · ${R(l.price)}</small>
        <span class="dots">${dotsHtml(cols, 8)}</span><small>${cols.length} colours</small></button>`;
    }).join("");
    $("fitTiles").querySelectorAll("button").forEach((b) => (b.onclick = () => { setFit(b.dataset.f); $("shop").scrollIntoView(); }));
  }

  function renderColourRange() {
    $("colourRange").innerHTML = catalog.lines.map((l) => `<div><h3>${esc(l.name)} · ${esc(l.gsm.replace("GSM", "gsm"))}</h3><ul>${
      lineColours(l.code).map(([c, n]) => `<li><i style="background:${SWATCH[c]}"></i>${esc(n)}</li>`).join("")}</ul></div>`).join("");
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
    $("grid").innerHTML = list.map((d, i) => {
      const o = optsFor(d, fit);
      const prices = [...new Set(o.map((x) => lines[x.line].price))];
      const cols = [...new Set(o.map((x) => x.colour))];
      const exact = o.find((x) => x.images.length);
      const img = exact ? exact.images[0] : d.photos[0].src;
      return `<button class="card" data-c="${d.code}"><div class="ph"><img ${i > 3 ? 'loading="lazy"' : ""} decoding="async" width="520" height="520" src="${esc(sm(img))}" alt="${esc(d.name)} T-shirt"></div>
        <h3>${esc(d.name)}</h3><p class="sub">${esc(d.subject)}</p>
        <div class="meta"><span class="pr">${prices.length > 1 ? "From " : ""}${R(Math.min(...prices))}</span><span class="dots" aria-label="${cols.length} colours">${dotsHtml(cols, 5)}</span></div></button>`;
    }).join("");
    $("grid").querySelectorAll(".card").forEach((b) => (b.onclick = () => open(b.dataset.c, b)));
  }

  const opt = () => cur.options.find((o) => o.line === sel.line && o.colour === sel.colour);

  function showImages(o) {
    const imgs = o.images.length ? o.images : cur.photos.map((p) => p.src);
    const main = $("pMain");
    const set = (src) => {
      main.innerHTML = `<img src="${esc(src)}" alt="${esc(cur.name)} T-shirt" width="1200" height="1200">` +
        (o.images.length ? "" : `<span class="chosen"><i style="background:${SWATCH[o.colour]}"></i>Your colour: ${esc(o.colourName)}</span>`);
    };
    set(imgs[0]);
    $("pThumbs").innerHTML = imgs.length > 1 ? imgs.map((s, i) => `<button class="${i ? "" : "on"}" data-s="${esc(s)}" aria-label="Photo ${i + 1}"><img src="${esc(sm(s))}" alt=""></button>`).join("") : "";
    $("pThumbs").querySelectorAll("button").forEach((b) => (b.onclick = () => { set(b.dataset.s); $("pThumbs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
    if (o.images.length) { $("pPhotoNote").textContent = ""; return; }
    const p = cur.photos[0];
    $("pPhotoNote").textContent = `Photo shows the ${lines[p.line].name} ${p.colourName} shirt. Yours will be ${lines[o.line].name} ${o.colourName} with the same print.`;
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
    $("pFacts").innerHTML = [`${L.name} fit, ${L.gsm.replace("GSM", "gsm")} cotton`, `Sizes ${o.sizes[0]} to ${o.sizes[o.sizes.length - 1]}`, `${cols.length} colours in this fit`].map((x) => `<li>${esc(x)}</li>`).join("");
    showImages(o);
  }

  const qty = () => Math.max(1, Math.min(50, parseInt($("pQty").value, 10) || 1));

  function open(code, from) {
    lastFocus = from || null;
    cur = catalog.designs.find((d) => d.code === code);
    const pool = optsFor(cur, fit);
    const start = pool.find((o) => o.images.length) || pool[0];
    sel = { line: start.line, colour: start.colour, size: null };
    $("pName").textContent = cur.name; $("pSubject").textContent = cur.subject;
    $("pQty").value = 1;
    renderProduct();
    $("productDlg").showModal();
    $("productDlg").scrollTop = 0;
  }

  function add() {
    if (!sel.size) { $("pSize").scrollIntoView({ block: "center", behavior: "smooth" }); $("pSize").animate?.([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], 260); return; }
    const o = opt(), L = lines[sel.line], n = qty();
    const sku = `${o.colour}-${cur.code}-${o.line}-${sel.size.replace("/", "-")}`;
    const cart = loadCart(); const f = cart.find((l) => l.sku === sku);
    if (f) f.qty = Math.min(50, f.qty + n);
    else cart.push({ sku, qty: n, name: cur.name, detail: `${L.name} · ${o.colourName} · ${sel.size}`, price: L.price, img: sm(photoFor(cur, o)) });
    saveCart(cart); $("productDlg").close(); openCart();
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
  function openCart() { renderCart(); $("checkoutErr").textContent = ""; $("cartDlg").showModal(); }

  async function checkout(e) {
    e.preventDefault();
    const c = loadCart(); if (!c.length) return;
    const fd = new FormData($("checkoutForm"));
    const customer = Object.fromEntries(["name", "email", "phone", "address", "suburb", "city", "postcode", "notes"].map((k) => [k, String(fd.get(k) || "").trim()]));
    $("payBtn").disabled = true; $("payBtn").textContent = "Connecting to payment…"; $("checkoutErr").textContent = "";
    try {
      const res = await fetch("api/checkout.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: c.map((l) => ({ sku: l.sku, qty: l.qty })), customer }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.redirectUrl) throw new Error(d.error || "Payment could not be started. Please try again or WhatsApp us on 063 147 8128.");
      location.href = d.redirectUrl;
    } catch (err) { $("checkoutErr").textContent = err.message; $("payBtn").disabled = false; $("payBtn").textContent = "Pay securely with card"; }
  }

  // close a dialog by tapping its backdrop
  const backdropClose = (dlg) => dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  async function init() {
    count();
    try { catalog = await (await fetch("assets/catalog.json?v=" + Date.now().toString(36).slice(0, -3))).json(); }
    catch (e) { $("grid").innerHTML = `<p class="err">The shop could not load. Please refresh, or WhatsApp us on 063 147 8128.</p>`; return; }
    catalog.lines.forEach((l) => (lines[l.code] = l));
    try { const s = await (await fetch("api/checkout.php?settings=1")).json(); if (s && typeof s.deliveryFee === "number") settings = s; } catch (e) {}
    renderFitTiles(); renderNav(); renderGrid(); renderColourRange();
    $("search").oninput = renderGrid;
    $("addBtn").onclick = add;
    $("qMinus").onclick = () => { $("pQty").value = qty() - 1 || 1; renderProduct(); };
    $("qPlus").onclick = () => { $("pQty").value = Math.min(50, qty() + 1); renderProduct(); };
    $("pQty").oninput = () => { $("bbPrice").textContent = R(lines[sel.line].price * qty()); };
    $("pClose").onclick = () => $("productDlg").close();
    $("productDlg").addEventListener("close", () => lastFocus && lastFocus.focus({ preventScroll: true }));
    $("cartBtn").onclick = openCart;
    $("cartClose").onclick = () => $("cartDlg").close();
    backdropClose($("productDlg")); backdropClose($("cartDlg"));
    $("checkoutForm").onsubmit = checkout;
  }
  init();
})();
