/* Bos-Japie shop front end.
   Only designs with active=true (a verified photo) are shown, and inside a design only the
   fit/colour combinations that have a verified photo can be chosen. Data: assets/catalog.json */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const R = (c) => "R" + (c / 100).toLocaleString("en-ZA", { maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Swatch tints are for display next to the colour name only.
  const SWATCH = { GGM: "#5b585c", OAT: "#cfc6b8", MIL: "#6e7458", RBM: "#2f7fc4", GRM: "#b9b9b9", OLI: "#5d6b45",
    STO: "#d9d3c3", WHT: "#ffffff", IVO: "#f3eedf", TEA: "#3c8d93", SAG: "#a3ae8c", TOB: "#a0683c", DPK: "#d9a0a6", PBL: "#a9cbe6", PNK: "#e070a6" };

  let catalog, lines = {}, fit = "ALL", settings = { deliveryFee: 0, freeDeliveryFrom: 0 };
  let cur = null, sel = {};

  let mem = [];
  const loadCart = () => { try { return JSON.parse(localStorage.getItem("bj_cart") || "[]"); } catch (e) { return mem; } };
  const saveCart = (c) => { mem = c; try { localStorage.setItem("bj_cart", JSON.stringify(c)); } catch (e) {} count(); };
  const count = () => { $("cartCount").textContent = loadCart().reduce((n, l) => n + l.qty, 0); };

  const active = () => catalog.designs.filter((d) => d.active);
  const optsFor = (d, f) => d.options.filter((o) => f === "ALL" || o.line === f);
  const article = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");

  function renderNav() {
    const used = new Set(active().flatMap((d) => d.options.map((o) => o.line)));
    const tabs = [{ code: "ALL", name: "All" }, ...catalog.lines.filter((l) => used.has(l.code))];
    $("fitNav").innerHTML = tabs.map((t) => `<button data-f="${t.code}" class="${t.code === fit ? "on" : ""}">${esc(t.name)}</button>`).join("");
    $("fitNav").querySelectorAll("button").forEach((b) => (b.onclick = () => { fit = b.dataset.f; renderNav(); renderGrid(); document.getElementById("shop").scrollIntoView(); }));
  }

  function renderGrid() {
    const q = $("search").value.trim().toLowerCase();
    const list = active().filter((d) => optsFor(d, fit).length && (!q || d.name.toLowerCase().includes(q) || d.subject.toLowerCase().includes(q)));
    $("shopTitle").textContent = fit === "ALL" ? "All designs" : `${lines[fit].name} T-shirts`;
    if (!list.length) { $("grid").innerHTML = `<p class="empty">No designs match "${esc(q)}".</p>`; return; }
    $("grid").innerHTML = list.map((d) => {
      const o = optsFor(d, fit);
      const minP = Math.min(...o.map((x) => lines[x.line].price));
      const cols = [...new Set(o.map((x) => x.colour))];
      return `<button class="card" data-c="${d.code}"><div class="ph"><img loading="lazy" src="${esc(o[0].images[0])}" alt="${esc(d.name)} T-shirt"></div>
        <h3>${esc(d.name)}</h3><p class="sub">${esc(d.subject)}</p>
        <div class="meta"><span class="pr">${o.length > 1 && new Set(o.map((x) => lines[x.line].price)).size > 1 ? "from " : ""}${R(minP)}</span>
        <span class="dots">${cols.map((c) => `<i class="dot" style="background:${SWATCH[c] || "#ccc"}"></i>`).join("")}</span></div></button>`;
    }).join("");
    $("grid").querySelectorAll(".card").forEach((b) => (b.onclick = () => open(b.dataset.c)));
  }

  function chips(el, items, onPick, swatch) {
    el.innerHTML = items.map((i) => `<button type="button" class="chip${swatch ? " sw" : ""}${i.on ? " on" : ""}" data-v="${esc(i.v)}" title="${esc(i.label)}" ${swatch ? `style="background:${i.bg}"` : ""}>${swatch ? "" : esc(i.label)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => onPick(b.dataset.v)));
  }

  function opt() { return cur.options.find((o) => o.line === sel.line && o.colour === sel.colour); }

  function showImages(o) {
    const main = $("pMain");
    const set = (src) => { main.innerHTML = `<img src="${esc(src)}" alt="${esc(cur.name)} ${esc(o.colourName)} T-shirt">`; };
    set(o.images[0]);
    $("pThumbs").innerHTML = o.images.length > 1 ? o.images.map((s, i) => `<button class="${i ? "" : "on"}" data-s="${esc(s)}"><img src="${esc(s)}" alt=""></button>`).join("") : "";
    $("pThumbs").querySelectorAll("button").forEach((b) => (b.onclick = () => { set(b.dataset.s); $("pThumbs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
  }

  function renderProduct() {
    const fits = [...new Set(cur.options.map((o) => o.line))];
    chips($("pFit"), fits.map((f) => ({ v: f, label: lines[f].name, on: f === sel.line })), (v) => {
      sel.line = v; const first = cur.options.find((o) => o.line === v); sel.colour = first.colour; sel.size = null; renderProduct();
    });
    const cols = cur.options.filter((o) => o.line === sel.line);
    chips($("pColour"), cols.map((o) => ({ v: o.colour, label: o.colourName, on: o.colour === sel.colour, bg: SWATCH[o.colour] })), (v) => { sel.colour = v; sel.size = null; renderProduct(); }, true);
    const o = opt();
    $("pColourName").textContent = o.colourName;
    if (!o.sizes.includes(sel.size)) sel.size = o.sizes.includes("M") ? "M" : o.sizes[Math.floor(o.sizes.length / 2)];
    chips($("pSize"), o.sizes.map((s) => ({ v: s, label: s, on: s === sel.size })), (v) => { sel.size = v; renderProduct(); });
    const L = lines[sel.line];
    $("pPrice").textContent = R(L.price);
    $("pDesc").textContent = `Bos-Japie ${o.colourName} T-shirt with ${article(cur.subject)} ${cur.subject} (${cur.name}) print on the front.`;
    $("pFacts").innerHTML = [`${L.name} fit`, `${L.gsm} cotton`, "Original hand-drawn Bos-Japie artwork", "Printed to order in Pretoria, couriered nationwide"].map((x) => `<li>${esc(x)}</li>`).join("");
    showImages(o);
  }

  function open(code) {
    cur = catalog.designs.find((d) => d.code === code);
    const start = optsFor(cur, fit)[0] || cur.options[0];
    sel = { line: start.line, colour: start.colour, size: null };
    $("pName").textContent = cur.name; $("pSubject").textContent = cur.subject;
    $("pQty").value = 1;
    renderProduct();
    $("productDlg").showModal();
  }

  function add() {
    const o = opt(), L = lines[sel.line];
    const qty = Math.max(1, Math.min(50, parseInt($("pQty").value, 10) || 1));
    const sku = `${o.colour}-${cur.code}-${o.line}-${sel.size.replace("/", "-")}`;
    const cart = loadCart(); const f = cart.find((l) => l.sku === sku);
    if (f) f.qty = Math.min(50, f.qty + qty);
    else cart.push({ sku, qty, name: cur.name, detail: `${L.name} · ${o.colourName} · ${sel.size}`, price: L.price, img: o.images[0] });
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

  async function init() {
    count();
    try { catalog = await (await fetch("assets/catalog.json", { cache: "no-cache" })).json(); }
    catch (e) { $("grid").innerHTML = `<p class="err">The shop could not load. Please refresh, or WhatsApp us on 063 147 8128.</p>`; return; }
    catalog.lines.forEach((l) => (lines[l.code] = l));
    try { const s = await (await fetch("api/checkout.php?settings=1")).json(); if (s && typeof s.deliveryFee === "number") settings = s; } catch (e) {}
    // Hero: a verified product photo (Renoster, Unisex Olive, photo #252) if it is active.
    const reno = catalog.designs.find((d) => d.code === "RENO" && d.active);
    const heroSrc = reno && reno.options.flatMap((o) => o.images).find((s) => s.endsWith("fb252.jpg"));
    const first = active()[0];
    const src = heroSrc || (first && first.options[0].images[0]);
    if (src) $("heroImg").innerHTML = `<img src="${esc(src)}" alt="Bos-Japie T-shirt">`;
    renderNav(); renderGrid();
    $("search").oninput = renderGrid;
    $("addBtn").onclick = add;
    $("pClose").onclick = () => $("productDlg").close();
    $("cartBtn").onclick = openCart;
    $("cartClose").onclick = () => $("cartDlg").close();
    $("checkoutForm").onsubmit = checkout;
  }
  init();
})();
