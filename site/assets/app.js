/* Bos-Japie shop front end. Catalogue comes from assets/catalog.json (built from the product sheet). */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const R = (cents) => "R" + (cents / 100).toLocaleString("en-ZA", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let catalog = null, settings = { deliveryFee: 0, freeDeliveryFrom: 0 }, activeLine = "ALL", current = null;

  // ---- cart storage (browser storage can fail; fall back to memory) ----
  let memCart = [];
  const loadCart = () => { try { return JSON.parse(localStorage.getItem("bj_cart") || "[]"); } catch (e) { return memCart; } };
  const saveCart = (c) => { memCart = c; try { localStorage.setItem("bj_cart", JSON.stringify(c)); } catch (e) {} updateCount(); };
  const updateCount = () => { $("cartCount").textContent = loadCart().reduce((n, l) => n + l.qty, 0); };

  // ---- images: per-colour photo, else design photo, else text placeholder ----
  function imageInto(el, design, colourCode) {
    const tries = [];
    if (colourCode) tries.push(`img/designs/${design.code}-${colourCode}.jpg`);
    tries.push(`img/designs/${design.code}.jpg`, `img/designs/${design.code}.png`);
    const img = new Image();
    img.alt = design.name + " T-shirt";
    img.loading = "lazy";
    let i = 0;
    img.onerror = () => { i++; if (i < tries.length) img.src = tries[i]; else el.innerHTML = `<div class="ph">${esc(design.name)}</div>`; };
    img.onload = () => { el.innerHTML = ""; el.appendChild(img); };
    el.innerHTML = `<div class="ph">${esc(design.name)}</div>`;
    img.src = tries[0];
  }

  const lineByCode = (c) => catalog.lines.find((l) => l.code === c);
  const minPrice = () => Math.min(...catalog.lines.filter((l) => activeLine === "ALL" || l.code === activeLine).map((l) => l.price));

  function renderTabs() {
    const tabs = [{ code: "ALL", name: "All" }, ...catalog.lines];
    $("lineTabs").innerHTML = tabs.map((t) => `<button data-line="${t.code}" class="${t.code === activeLine ? "on" : ""}">${esc(t.name)}</button>`).join("");
    $("lineTabs").querySelectorAll("button").forEach((b) => b.onclick = () => { activeLine = b.dataset.line; renderTabs(); renderGrid(); });
  }

  function renderGrid() {
    const q = $("search").value.trim().toLowerCase();
    const list = catalog.designs.filter((d) => !q || d.name.toLowerCase().includes(q) || d.subject.toLowerCase().includes(q));
    const grid = $("grid");
    grid.innerHTML = "";
    if (!list.length) { grid.innerHTML = `<p class="muted">No designs match "${esc(q)}".</p>`; return; }
    const from = minPrice();
    list.forEach((d) => {
      const card = document.createElement("button");
      card.className = "card";
      card.innerHTML = `<div class="thumb"></div><div class="meta"><h3>${esc(d.name)}</h3><p>${esc(d.subject)}</p><p class="from">from ${R(from)}</p></div>`;
      imageInto(card.querySelector(".thumb"), d);
      card.onclick = () => openProduct(d);
      grid.appendChild(card);
    });
  }

  function fillSelect(sel, items, keep) {
    sel.innerHTML = items.map((i) => `<option value="${esc(i.value)}">${esc(i.label)}</option>`).join("");
    if (keep && items.some((i) => i.value === keep)) sel.value = keep;
  }

  function refreshProduct() {
    const line = lineByCode($("pLine").value);
    const keepColour = $("pColour").value, keepSize = $("pSize").value;
    fillSelect($("pColour"), line.colours.map((c) => ({ value: c.code, label: c.name })), keepColour);
    const colour = line.colours.find((c) => c.code === $("pColour").value);
    fillSelect($("pSize"), colour.sizes.map((s) => ({ value: s, label: s })), keepSize);
    $("pPrice").textContent = R(line.price);
    $("pGsm").textContent = `${line.name} fit · ${line.gsm} cotton · printed to order`;
    imageInto($("pImg"), current, colour.code);
  }

  function openProduct(d) {
    current = d;
    $("pName").textContent = d.name;
    $("pSubject").textContent = d.subject;
    const startLine = activeLine === "ALL" ? catalog.lines[0].code : activeLine;
    fillSelect($("pLine"), catalog.lines.map((l) => ({ value: l.code, label: `${l.name} (${R(l.price)})` })), startLine);
    $("pColour").innerHTML = ""; $("pSize").innerHTML = "";
    $("pQty").value = 1;
    refreshProduct();
    $("productDlg").showModal();
  }

  function addToCart() {
    const line = lineByCode($("pLine").value);
    const colour = line.colours.find((c) => c.code === $("pColour").value);
    const size = $("pSize").value;
    const qty = Math.max(1, Math.min(50, parseInt($("pQty").value, 10) || 1));
    const sku = `${colour.code}-${current.code}-${line.code}-${size.replace("/", "-")}`;
    const cart = loadCart();
    const found = cart.find((l) => l.sku === sku);
    if (found) found.qty = Math.min(50, found.qty + qty);
    else cart.push({ sku, qty, label: `${current.name} · ${line.name} · ${colour.name} · ${size}`, price: line.price });
    saveCart(cart);
    $("productDlg").close();
    openCart();
  }

  function totals(cart) {
    const sub = cart.reduce((s, l) => s + l.price * l.qty, 0);
    const delivery = sub === 0 ? 0 : (settings.freeDeliveryFrom && sub >= settings.freeDeliveryFrom ? 0 : settings.deliveryFee);
    return { sub, delivery, total: sub + delivery };
  }

  function renderCart() {
    const cart = loadCart();
    $("cartLines").innerHTML = cart.length ? cart.map((l, i) =>
      `<div class="line"><span>${l.qty} × ${esc(l.label)}</span><span>${R(l.price * l.qty)} <button data-i="${i}" aria-label="Remove">remove</button></span></div>`).join("")
      : `<p class="muted">Your cart is empty.</p>`;
    $("cartLines").querySelectorAll("button").forEach((b) => b.onclick = () => { const c = loadCart(); c.splice(+b.dataset.i, 1); saveCart(c); renderCart(); });
    const t = totals(cart);
    $("cartTotals").innerHTML = cart.length ? `<div><span>Subtotal</span><span>${R(t.sub)}</span></div><div><span>Delivery</span><span>${t.delivery ? R(t.delivery) : "Free"}</span></div><div><span>Total</span><span>${R(t.total)}</span></div>` : "";
    $("checkoutForm").style.display = cart.length ? "" : "none";
  }

  function openCart() { renderCart(); $("checkoutErr").textContent = ""; $("cartDlg").showModal(); }

  async function checkout(ev) {
    ev.preventDefault();
    const cart = loadCart();
    if (!cart.length) return;
    const form = new FormData($("checkoutForm"));
    const customer = Object.fromEntries(["name", "email", "phone", "address", "suburb", "city", "postcode", "notes"].map((k) => [k, (form.get(k) || "").toString().trim()]));
    $("payBtn").disabled = true; $("payBtn").textContent = "Connecting to payment…"; $("checkoutErr").textContent = "";
    try {
      const res = await fetch("api/checkout.php", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cart.map((l) => ({ sku: l.sku, qty: l.qty })), customer }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.redirectUrl) throw new Error(data.error || "Payment could not be started. Please try again or WhatsApp us.");
      try { sessionStorage.setItem("bj_last_order", data.orderId || ""); } catch (e) {}
      window.location.href = data.redirectUrl;
    } catch (e) {
      $("checkoutErr").textContent = e.message;
      $("payBtn").disabled = false; $("payBtn").textContent = "Pay securely with card";
    }
  }

  async function init() {
    updateCount();
    try {
      catalog = await (await fetch("assets/catalog.json", { cache: "no-cache" })).json();
    } catch (e) {
      $("grid").innerHTML = `<p class="err">The shop could not load. Please refresh, or WhatsApp us on 063 147 8128.</p>`;
      return;
    }
    try {
      const s = await (await fetch("api/checkout.php?settings=1")).json();
      if (s && typeof s.deliveryFee === "number") settings = s;
    } catch (e) { /* page still works; delivery is confirmed server-side */ }
    renderTabs();
    renderGrid();
    $("search").oninput = renderGrid;
    $("pLine").onchange = refreshProduct;
    $("pColour").onchange = refreshProduct;
    $("addBtn").onclick = addToCart;
    $("cartBtn").onclick = openCart;
    $("cartClose").onclick = () => $("cartDlg").close();
    $("checkoutForm").onsubmit = checkout;
  }
  init();
})();
