/* Logi-Ink Commerce: store admin. Core (shell, router, helpers), Home and Analytics.
   Orders/customers/requests live in orders.js, products in products.js, settings in settings.js. */
(function () {
  "use strict";
  const A = (window.A = { S: {}, pages: {}, dirty: null });
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  A.$ = $; A.$$ = $$;

  // ---------------------------------------------------------------- helpers
  const esc = (A.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  A.R = (c, dec = true) => { const v = Number(c || 0) / 100, neg = v < 0, [i, f] = Math.abs(v).toFixed(dec ? 2 : 0).split("."); return (neg ? "-R" : "R") + i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (f ? "." + f : ""); };
  A.Rk = (c) => { const v = c / 100; return v >= 1e6 ? "R" + (v / 1e6).toFixed(1) + "m" : v >= 1e4 ? "R" + (v / 1e3).toFixed(1) + "k" : A.R(c, false); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  A.date = (iso, time) => { if (!iso) return ""; const d = new Date(iso); const s = `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : ""}`; return time ? s + " at " + d.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }) : s; };
  A.when = (iso) => {
    if (!iso) return ""; const d = new Date(iso), s = (Date.now() - d) / 1000;
    if (s < 60) return "Just now"; if (s < 3600) return Math.floor(s / 60) + " min ago";
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const t = d.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
    if (d >= today) return "Today at " + t;
    if (d >= today - 864e5) return "Yesterday at " + t;
    if (s < 6 * 864e5) return d.toLocaleDateString("en-ZA", { weekday: "long" }) + " at " + t;
    return A.date(iso, true);
  };
  A.initials = (n) => String(n || "?").replace(/\(.*?\)/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  A.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  A.download = (name, text, type = "text/csv") => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  A.csv = (rows) => rows.map((r) => r.map((v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
  A.parseCsv = (text) => {
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; } else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; } else if (c !== "\r") cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((v) => v.trim() !== ""));
  };

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    orders: '<path d="M4 4h16v12h-4.5l-1.5 2.5h-4L8.5 16H4z"/><path d="M4 16v4h16v-4"/>',
    products: '<path d="M3.5 12.6 11.4 4.7A2.4 2.4 0 0 1 13.1 4H19a1 1 0 0 1 1 1v5.9a2.4 2.4 0 0 1-.7 1.7l-7.9 7.9a1.6 1.6 0 0 1-2.3 0l-5.6-5.6a1.6 1.6 0 0 1 0-2.3z"/><circle cx="15.5" cy="8.5" r="1.3"/>',
    customers: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
    brush: '<path d="M14.5 4.5 19.5 9.5 11 18l-5-5z"/><path d="M6 13c-2 0-3 1.5-3 3.5S2 20 2 20s4 .5 5.5-1 1.5-3 1.5-3"/><path d="M16.5 2.5l5 5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    store: '<path d="M3 9.5 4.5 4h15L21 9.5M3 9.5h18M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M15 18l-6-6 6-6"/>', next: '<path d="M9 18l6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    print: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/>',
    truck: '<path d="M1 4h14v12H1zM15 9h4l3 3v4h-7z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', downloadI: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>', phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    pin: '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    archive: '<path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>', cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>', palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21a2 2 0 0 1 0-4h1.5a2.5 2.5 0 0 0 0-5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5 6.5-5s5.9 1.6 6.5 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .5 3.2 2 3.5 5"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', gridI: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>', file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  };
  const icon = (A.icon = (n, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`);

  // ---------------------------------------------------------------- toasts, modals, menus
  A.toast = (msg, err) => {
    const t = document.createElement("div"); t.className = "toast" + (err ? " err" : ""); t.innerHTML = (err ? "" : icon("check", "s")) + esc(msg);
    $("#toasts").appendChild(t); setTimeout(() => { t.style.transition = ".3s"; t.style.opacity = 0; t.style.transform = "translateY(10px)"; setTimeout(() => t.remove(), 300); }, err ? 5200 : 2800);
  };
  A.fail = (e) => { if (e && e.status === 401) { A.toast("You were logged out. Log in again.", true); setTimeout(() => location.reload(), 1200); return; } A.toast(e && e.message ? e.message : String(e), true); };

  /** modal({title, body (html), size, ok, okClass, cancel, onOpen(el), onOk(el) -> value|false}) → Promise */
  A.modal = (o) => new Promise((resolve) => {
    const ov = document.createElement("div"); ov.className = "overlay";
    ov.innerHTML = `<div class="modal ${o.size || ""}" role="dialog" aria-modal="true"><div class="mh"><h2>${esc(o.title)}</h2><button class="btn ghost icon" data-x>${icon("x")}</button></div>
      <div class="mb">${o.body || ""}</div>${o.ok === false ? "" : `<div class="mf">${o.extra || ""}<button class="btn" data-x>${esc(o.cancel || "Cancel")}</button><button class="btn ${o.okClass || "primary"}" data-ok>${esc(o.ok || "Save")}</button></div>`}</div>`;
    document.body.appendChild(ov);
    const close = (v) => { ov.remove(); document.removeEventListener("keydown", key); resolve(v); };
    const key = (e) => { if (e.key === "Escape") close(null); };
    document.addEventListener("keydown", key);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(null); });
    $$("[data-x]", ov).forEach((b) => (b.onclick = () => close(null)));
    const okBtn = $("[data-ok]", ov);
    if (okBtn) okBtn.onclick = async () => {
      okBtn.disabled = true; const label = okBtn.innerHTML; okBtn.innerHTML = '<span class="spin"></span>';
      try { const v = o.onOk ? await o.onOk(ov) : true; if (v !== false) close(v === undefined ? true : v); }
      catch (e) { A.fail(e); } finally { if (document.body.contains(ov)) { okBtn.disabled = false; okBtn.innerHTML = label; } }
    };
    if (o.onOpen) o.onOpen(ov);
    setTimeout(() => { const f = $("input:not([type=checkbox]),textarea,select", ov); if (f) f.focus(); }, 30);
  });
  A.confirm = (title, text, ok = "Confirm", danger) => A.modal({ title, body: `<p>${text}</p>`, ok, okClass: danger ? "danger" : "primary", size: "sm" });

  A.menu = (anchor, items) => {
    $$(".pop").forEach((p) => p.remove());
    const p = document.createElement("div"); p.className = "pop";
    p.innerHTML = items.map((it, i) => it === "-" ? "<hr>" : it.html ? it.html : `<button data-i="${i}" class="${it.danger ? "danger" : ""}">${it.icon ? icon(it.icon, "s") : ""}${esc(it.label)}</button>`).join("");
    document.body.appendChild(p);
    const r = anchor.getBoundingClientRect();
    p.style.top = window.scrollY + r.bottom + 6 + "px";
    p.style.left = Math.max(8, Math.min(window.scrollX + r.right - p.offsetWidth, window.innerWidth - p.offsetWidth - 8)) + "px";
    $$("button[data-i]", p).forEach((b) => (b.onclick = () => { p.remove(); items[+b.dataset.i].run(); }));
    setTimeout(() => document.addEventListener("mousedown", function off(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener("mousedown", off); } }), 0);
  };

  // ---------------------------------------------------------------- unsaved-changes bar
  A.setDirty = (on, save, discard) => {
    A.dirty = on ? { save, discard } : null;
    const bar = $("#savebar"); if (!bar) return;
    bar.classList.toggle("show", !!on);
  };
  A.guard = async () => {
    if (!A.dirty) return true;
    const ok = await A.confirm("Leave page with unsaved changes?", "Leaving this page will delete all unsaved changes.", "Leave page", true);
    if (ok) A.setDirty(false);
    return !!ok;
  };

  // ---------------------------------------------------------------- order helpers (used everywhere)
  A.isPaid = (o) => /^PAID/.test(o.status);
  A.counts = (o) => A.isPaid(o) && !/CANCEL/.test(o.status);
  A.isAbandoned = (o) => o.status === "AWAITING PAYMENT" && Date.now() - new Date(o.createdAt) > 36e5;
  A.isOpen = (o) => A.isPaid(o) && o.fulfillment !== "fulfilled" && !o.archived && !/CANCEL|REFUND/.test(o.status);
  A.payBadge = (o) => {
    const s = o.status;
    if (s === "PAID") return '<span class="badge">Paid</span>';
    if (/^PAID/.test(s)) return '<span class="badge crit">Check payment</span>';
    if (s === "AWAITING PAYMENT") return `<span class="badge attn">${A.isAbandoned(o) ? "Not paid" : "Payment pending"}</span>`;
    if (/REFUND/.test(s)) return '<span class="badge nodot">Refunded</span>';
    if (/CANCEL/.test(s)) return '<span class="badge crit nodot">Cancelled</span>';
    return `<span class="badge">${esc(s)}</span>`;
  };
  A.fulBadge = (o) => o.fulfillment === "fulfilled" ? '<span class="badge full">Fulfilled</span>'
    : o.fulfillment === "in_production" ? '<span class="badge info">In production</span>' : '<span class="badge warn">Unfulfilled</span>';
  A.itemCount = (o) => o.items.reduce((s, i) => s + i.qty, 0);
  A.parseSku = (sku) => { const [colour, design, line, ...rest] = sku.split("-"); return { colour, design, line, size: rest.join("-").replace("-", "/") }; };
  A.design = (code) => A.S.catalog.designs.find((d) => d.code === code);
  A.line = (code) => A.S.catalog.lines.find((l) => l.code === code);
  A.itemImg = (it) => { const p = A.parseSku(it.sku); return A.design(p.design) ? API.img(`img/mockup/${p.design}-${p.line}-${p.colour}-sm.jpg`) : "../img/brand/logo-sm.png"; };
  A.designImg = (d) => {
    if (!d) return ""; const mk = d.mockup;
    if (mk) { const o = d.options.find((x) => x.line === mk.line && x.colour === mk.colour) || d.options[0]; if (o) return API.img(o.image); if (API.has(mk.art)) return API.img(mk.art); }
    return "";
  };
  A.customers = () => {
    const m = new Map();
    A.S.orders.forEach((o) => {
      const k = (o.customer.email || "").toLowerCase(); if (!k) return;
      const c = m.get(k) || { email: k, name: o.customer.name, phone: o.customer.phone, city: o.customer.city, orders: [], spent: 0, first: o.createdAt, last: o.createdAt, customer: o.customer };
      c.orders.push(o); if (A.counts(o)) c.spent += o.total;
      if (o.createdAt > c.last) { c.last = o.createdAt; c.customer = o.customer; c.name = o.customer.name; c.city = o.customer.city; c.phone = o.customer.phone || c.phone; }
      if (o.createdAt < c.first) c.first = o.createdAt;
      m.set(k, c);
    });
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
  };

  // ---------------------------------------------------------------- charts (plain SVG)
  A.areaChart = (pts, o = {}) => {
    const W = o.w || 640, H = o.h || 220, P = { l: 48, r: 12, t: 12, b: 26 };
    const vals = pts.map((p) => p.v), cmp = o.compare || [];
    const max = Math.max(1, ...vals, ...cmp.map((p) => p.v));
    const nice = (m) => { const e = Math.pow(10, Math.floor(Math.log10(m))); return Math.ceil(m / e / (m / e > 5 ? 2 : 1)) * e * (m / e > 5 ? 2 : 1); };
    const top = nice(max);
    const x = (i) => P.l + (pts.length < 2 ? 0 : (i * (W - P.l - P.r)) / (pts.length - 1));
    const y = (v) => P.t + (H - P.t - P.b) * (1 - v / top);
    const line = (arr) => arr.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.v).toFixed(1)).join("");
    const id = "g" + Math.random().toString(36).slice(2, 7);
    let g = "";
    for (let k = 0; k <= 4; k++) { const v = (top * k) / 4, yy = y(v); g += `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" stroke="#20202f"/><text x="${P.l - 8}" y="${yy + 4}" text-anchor="end">${o.money ? A.Rk(v) : Math.round(v)}</text>`; }
    const step = Math.max(1, Math.ceil(pts.length / 7));
    pts.forEach((p, i) => { if (i % step === 0 || i === pts.length - 1) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.l)}</text>`; });
    const dots = pts.map((p, i) => `<g class="pt"><rect x="${x(i) - (W / pts.length) / 2}" y="${P.t}" width="${W / pts.length}" height="${H - P.t - P.b}" fill="transparent"><title>${esc(p.full || p.l)}: ${o.money ? A.R(p.v) : p.v}</title></rect></g>`).join("");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#00ffff" stop-opacity=".28"/><stop offset="1" stop-color="#00ffff" stop-opacity="0"/></linearGradient></defs>${g}
      ${cmp.length ? `<path d="${line(cmp)}" fill="none" stroke="#4a4a66" stroke-width="1.6" stroke-dasharray="4 4"/>` : ""}
      <path d="${line(pts)}L${x(pts.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="url(#${id})"/><path d="${line(pts)}" fill="none" stroke="#00ffff" stroke-width="2.2" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px rgba(0,255,255,.7))"/>${dots}</svg>`;
  };
  A.spark = (vals) => {
    const W = 120, H = 34, max = Math.max(1, ...vals);
    const d = vals.map((v, i) => (i ? "L" : "M") + ((i * W) / Math.max(1, vals.length - 1)).toFixed(1) + " " + (H - 3 - (v / max) * (H - 6)).toFixed(1)).join("");
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="#00ffff" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  };
  A.bars = (rows, money) => {
    const max = Math.max(1, ...rows.map((r) => r.v));
    return rows.map((r) => `<div style="display:grid;grid-template-columns:110px 1fr 90px;gap:10px;align-items:center;margin:8px 0"><span class="nowrap" style="overflow:hidden;text-overflow:ellipsis">${r.sw ? `<i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${r.sw};margin-right:6px;box-shadow:0 0 0 1px rgba(255,255,255,.2) inset"></i>` : ""}${esc(r.l)}</span>
      <div style="height:10px;border-radius:6px;background:#20202f;overflow:hidden"><i style="display:block;height:100%;width:${(r.v / max) * 100}%;background:linear-gradient(90deg,#00f0c0,#00ffff);box-shadow:0 0 8px rgba(0,255,255,.6);border-radius:6px"></i></div><span class="right strong">${money ? A.R(r.v, false) : r.v}</span></div>`).join("");
  };
  /** bucket orders by day over a range */
  A.series = (orders, days, val) => {
    const out = []; const end = new Date(); end.setHours(0, 0, 0, 0);
    const byDay = {};
    orders.forEach((o) => { const d = new Date(o.createdAt); d.setHours(0, 0, 0, 0); byDay[+d] = (byDay[+d] || 0) + val(o); });
    for (let i = days - 1; i >= 0; i--) { const d = new Date(+end - i * 864e5); out.push({ l: `${d.getDate()} ${MON[d.getMonth()]}`, full: d.toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" }), v: byDay[+d] || 0 }); }
    return out;
  };
  A.inRange = (o, from, to) => { const t = +new Date(o.createdAt); return t >= from && t < to; };

  // ---------------------------------------------------------------- shell
  const NAV = [
    ["home", "Home", "#/"],
    ["orders", "Orders", "#/orders", () => A.S.orders.filter(A.isOpen).length || ""],
    ["products", "Products", "#/products"],
    ["customers", "Customers", "#/customers"],
    ["brush", "Custom requests", "#/requests", () => A.S.requests.filter((r) => r.status === "new").length || ""],
    ["chart", "Analytics", "#/analytics"],
  ];
  function shell() {
    const S = A.S, u = S.user;
    $("#app").innerHTML = `
    <div class="savebar" id="savebar"><div class="msg">${icon("spark", "s")} Unsaved changes</div><button class="btn ghost" id="sbDiscard">Discard</button><button class="btn light" id="sbSave">Save</button></div>
    <header class="topbar">
      <a class="tb-brand" href="#/"><img src="brand/logi-ink-mark.png" alt=""><span>LOGI-INK<small>Commerce</small></span></a>
      <div class="row" style="justify-content:center"><button class="tb-btn menu-btn" id="menuBtn" aria-label="Menu">${icon("menu")}</button>
        <div class="tb-search" id="searchBtn" role="button" tabindex="0">${icon("search", "s")}<span>Search orders, products, customers</span><kbd>Ctrl K</kbd></div></div>
      <div class="tb-end">
        <button class="tb-btn" id="bellBtn" aria-label="Notifications">${icon("bell")}<i class="dot" id="bellDot" hidden></i></button>
        <button class="tb-btn" id="meBtn"><span class="tb-store">${esc(S.store.name)}</span><span class="avatar">${esc(A.initials(S.store.name))}</span></button>
      </div>
    </header>
    <aside class="side" id="side">
      <nav class="nav" id="nav"></nav>
      <h4>Sales channels</h4>
      <nav class="nav"><a href="${esc(S.store.siteUrl || "..")}/" target="_blank" rel="noopener">${icon("store")}Online store<span style="margin-left:auto">${icon("eye", "s")}</span></a></nav>
      <div class="grow"></div>
      <nav class="nav"><a href="#/settings" data-k="settings">${icon("gear")}Settings</a></nav>
      <div class="plan"><b>${esc(S.store.name)}</b><span>Payments: ${S.store.payments === "live" ? "Live with Yoco" : S.store.payments === "test" ? "Yoco test mode" : "Not set up yet"}</span></div>
    </aside>
    <main class="main" id="view"></main>
    ${API.demo ? `<div class="demo-ribbon">${icon("spark", "s")} Demo store · changes stay in this browser <button id="demoReset">Reset demo</button></div>` : ""}`;
    navRender();
    $("#searchBtn").onclick = palette;
    $("#menuBtn").onclick = () => $("#side").classList.toggle("open");
    $("#sbDiscard").onclick = () => A.dirty && A.dirty.discard();
    $("#sbSave").onclick = async (e) => { if (!A.dirty) return; const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spin"></span>'; try { await A.dirty.save(); } catch (er) { A.fail(er); } b.disabled = false; b.textContent = "Save"; };
    $("#meBtn").onclick = (e) => A.menu(e.currentTarget, [
      { html: `<div class="who"><div class="row"><span class="avatar lg">${esc(A.initials(u.name))}</span><div><b>${esc(u.name)}</b><div class="muted">${esc(u.email)}</div></div></div></div>` },
      { label: "View your store", icon: "ext", run: () => window.open((S.store.siteUrl || "..") + "/", "_blank") },
      { label: "Account and password", icon: "lock", run: () => (location.hash = "#/settings/account") },
      { label: "Activity log", icon: "clock", run: () => (location.hash = "#/settings/activity") },
      "-", { label: "Log out", icon: "logout", run: logout },
    ]);
    $("#bellBtn").onclick = (e) => {
      const n = notifications();
      A.menu(e.currentTarget, n.length ? n.map((x) => ({ label: x.t, icon: x.i, run: () => (location.hash = x.h) })) : [{ html: '<div class="muted" style="padding:10px">You are all caught up.</div>' }]);
    };
    if ($("#demoReset")) $("#demoReset").onclick = () => API.resetDemo();
    document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); palette(); } });
    window.addEventListener("beforeunload", (e) => { if (A.dirty) { e.preventDefault(); e.returnValue = ""; } });
  }
  function notifications() {
    const S = A.S, n = [];
    const open = S.orders.filter((o) => A.isOpen(o) && o.fulfillment === "unfulfilled").length;
    if (open) n.push({ t: `${open} order${open > 1 ? "s" : ""} to fulfil`, i: "orders", h: "#/orders?tab=unfulfilled" });
    const chk = S.orders.filter((o) => /^PAID - /.test(o.status)).length;
    if (chk) n.push({ t: `${chk} payment${chk > 1 ? "s" : ""} need checking in Yoco`, i: "cash", h: "#/orders" });
    const rq = S.requests.filter((r) => r.status === "new").length;
    if (rq) n.push({ t: `${rq} new custom design request${rq > 1 ? "s" : ""}`, i: "brush", h: "#/requests" });
    return n;
  }
  A.navRender = navRender;
  function navRender() {
    const k = location.hash.split("/")[1] || "";
    $("#nav").innerHTML = NAV.map(([ic, label, href, cnt]) => {
      const key = href.split("/")[1] || "";
      const c = cnt ? cnt() : "";
      return `<a href="${href}" class="${key === k.split("?")[0] ? "on" : ""}">${icon(ic)}${label}${c ? `<span class="count">${c}</span>` : ""}</a>`;
    }).join("");
    $$(".side .nav a[data-k]").forEach((a) => a.classList.toggle("on", k.startsWith(a.dataset.k)));
    const dot = $("#bellDot"); if (dot) dot.hidden = !notifications().length;
  }
  async function logout() { try { await API.call("logout"); } catch (e) {} location.hash = ""; location.reload(); }

  // ---------------------------------------------------------------- search palette
  function palette() {
    if ($(".palette")) return;
    const el = document.createElement("div"); el.className = "palette";
    el.innerHTML = `<div class="pbox"><input placeholder="Search orders, products, customers, settings" autofocus><div class="res"></div></div>`;
    document.body.appendChild(el);
    const inp = $("input", el), res = $(".res", el);
    let sel = 0, items = [];
    const pages = [["Home", "#/"], ["Orders", "#/orders"], ["Products", "#/products"], ["Add product", "#/products/new"], ["Customers", "#/customers"], ["Custom requests", "#/requests"], ["Analytics", "#/analytics"], ["Settings", "#/settings"], ["Fits, colours & prices", "#/settings/fits"], ["Shipping and delivery", "#/settings/shipping"], ["Staff accounts", "#/settings/users"], ["Import and export", "#/settings/import"]];
    const draw = () => {
      const q = inp.value.trim().toLowerCase(); const g = [];
      const hit = (s) => String(s || "").toLowerCase().includes(q);
      const pg = pages.filter(([l]) => !q || hit(l)).slice(0, q ? 4 : 6).map(([l, h]) => ({ h, html: `${icon("next", "s")}${esc(l)}` }));
      if (q) {
        const od = A.S.orders.filter((o) => hit(o.orderId) || hit(o.customer.name) || hit(o.customer.email)).slice(0, 5).map((o) => ({ h: "#/orders/" + o.orderId, html: `${icon("orders", "s")}<b>${esc(o.orderId)}</b> ${esc(o.customer.name)}<small>${A.R(o.total)}</small>` }));
        const pd = A.S.catalog.designs.filter((d) => hit(d.name) || hit(d.subject) || hit(d.code)).slice(0, 6).map((d) => ({ h: "#/products/" + d.code, html: `${A.designImg(d) ? `<img src="${esc(A.designImg(d))}" alt="">` : icon("products", "s")}${esc(d.name)} <span class="muted">${esc(d.subject)}</span><small>${d.active ? "Active" : "Draft"}</small>` }));
        const cu = A.customers().filter((c) => hit(c.name) || hit(c.email) || hit(c.phone)).slice(0, 4).map((c) => ({ h: "#/customers/" + encodeURIComponent(c.email), html: `${icon("customers", "s")}${esc(c.name)} <span class="muted">${esc(c.email)}</span>` }));
        if (od.length) g.push(["Orders", od]); if (pd.length) g.push(["Products", pd]); if (cu.length) g.push(["Customers", cu]);
      }
      if (pg.length) g.push(["Pages", pg]);
      items = g.flatMap(([, x]) => x); sel = Math.min(sel, Math.max(0, items.length - 1));
      let n = 0;
      res.innerHTML = g.length ? g.map(([t, x]) => `<div class="grp">${t}</div>` + x.map((it) => `<a href="${it.h}" class="${n++ === sel ? "on" : ""}">${it.html}</a>`).join("")).join("") : `<div class="empty">No results for “${esc(inp.value)}”</div>`;
    };
    const close = () => el.remove();
    inp.oninput = () => { sel = 0; draw(); };
    inp.onkeydown = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowDown") { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
      if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      if (e.key === "Enter" && items[sel]) { location.hash = items[sel].h; close(); }
    };
    el.onclick = (e) => { if (e.target === el || e.target.closest("a")) close(); };
    draw(); inp.focus();
  }

  // ---------------------------------------------------------------- router
  let lastHash = "";
  async function route() {
    if (location.hash === lastHash) return;
    if (A.dirty && !(await A.guard())) { history.replaceState(null, "", lastHash || "#/"); return; }
    lastHash = location.hash;
    const [path, qs] = (location.hash.slice(1) || "/").split("?");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
    const q = Object.fromEntries(new URLSearchParams(qs || ""));
    $$(".pop,.palette").forEach((p) => p.remove());
    $("#side").classList.remove("open");
    A.setDirty(false);
    navRender();
    const v = $("#view");
    const fn = { "": A.pages.home, orders: A.pages.orders, products: A.pages.products, customers: A.pages.customers, requests: A.pages.requests, analytics: A.pages.analytics, settings: A.pages.settings }[parts[0] || ""];
    window.scrollTo(0, 0);
    try { fn ? await fn(v, parts.slice(1), q) : (v.innerHTML = `<div class="page"><div class="card empty"><div class="art"></div><h3>Page not found</h3><p><a href="#/">Go to Home</a></p></div></div>`); }
    catch (e) { console.error(e); v.innerHTML = `<div class="page"><div class="banner crit">${icon("x")}<div><b>This page could not load</b>${esc(e.message)}</div></div></div>`; }
  }
  A.go = (h) => { if (location.hash === h) { lastHash = ""; route(); } else location.hash = h; };
  A.reload = () => { lastHash = ""; route(); };
  A.refresh = async () => { const d = await API.get("bootstrap"); Object.assign(A.S, d); navRender(); };

  // ---------------------------------------------------------------- login / first-run set-up
  function auth(state) {
    const shirts = [];
    const add = (cat) => { cat.designs.filter((d) => d.active).forEach((d) => shirts.push("../" + d.options[0].image)); render(); };
    const render = () => {
      const pics = shirts.length ? shirts : Array(16).fill("../img/brand/hero.jpg");
      const cols = [0, 1, 2, 3].map((c) => { const col = pics.filter((_, i) => i % 4 === c).slice(0, 8); return `<div class="col">${[...col, ...col].map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join("")}</div>`; }).join("");
      const wall = $(".auth .cols"); if (wall) wall.innerHTML = cols;
    };
    const setup = state.setup;
    $("#app").innerHTML = `<div class="auth">
      <div class="wall"><div class="cols"></div><div class="quote"><span>${esc(state.store.tagline || "Your store")}</span><b>Everything for ${esc(state.store.name)}, in one place.</b></div></div>
      <div class="side-f"><div class="box">
        <div class="brandline"><img src="brand/logi-ink-mark.png" alt=""><div><b>LOGI-INK</b><small>Commerce</small></div></div>
        <div class="logo"><img src="${esc(state.store.logo)}" alt=""><div><h1>${setup ? "Set up your store admin" : "Log in"}</h1><p class="muted">${setup ? "Create the owner account for " + esc(state.store.name) : "Continue to " + esc(state.store.name)}</p></div></div>
        <form class="card" id="authForm">
          ${setup ? `<div class="field"><label>Set-up code</label><input class="in" name="token" required autocomplete="off"><span class="help">The admin_token value in api/config.php. Your web developer has it.</span></div>
            <div class="field"><label>Your name</label><input class="in" name="name" required autocomplete="name"></div>` : ""}
          <div class="field"><label>Email</label><input class="in" type="email" name="email" required autocomplete="username" value="${API.demo ? "info@bos-japie.co.za" : ""}"></div>
          <div class="field"><label>Password</label><input class="in" type="password" name="password" required minlength="${setup ? 10 : 1}" autocomplete="${setup ? "new-password" : "current-password"}" value="${API.demo ? "demo-password" : ""}">${setup ? '<span class="help">At least 10 characters.</span>' : ""}</div>
          <p class="err" style="min-height:18px;margin:-4px 0 8px" id="authErr"></p>
          <button class="btn primary" type="submit">${setup ? "Create account" : "Log in"}</button>
          ${API.demo ? '<p class="muted center mt12" style="font-size:12px">Demo store: just press Log in.</p>' : ""}
        </form>
        <div class="foot"><a href="https://logi-ink.co.za" target="_blank" rel="noopener">Made by Logi-Ink</a><a href="${esc(state.store.siteUrl || "..")}/">Go to the online store</a></div>
      </div></div></div>`;
    fetch("../assets/catalog.json").then((r) => r.json()).then(add).catch(render);
    $("#authForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const b = $("button", e.target); b.disabled = true; b.innerHTML = '<span class="spin"></span>';
      try { const d = await API.call(setup ? "setup" : "login", f); A.S.user = d.user; await boot(); }
      catch (er) { $("#authErr").textContent = er.message; b.disabled = false; b.textContent = setup ? "Create account" : "Log in"; }
    };
  }

  // ---------------------------------------------------------------- HOME
  A.pages.home = (v, _, q) => {
    const S = A.S;
    const days = +(q.range || 30);
    const end = Date.now(), from = end - days * 864e5, prevFrom = from - days * 864e5;
    const cur = S.orders.filter((o) => A.inRange(o, from, end)), prev = S.orders.filter((o) => A.inRange(o, prevFrom, from));
    const paid = cur.filter(A.counts), pPaid = prev.filter(A.counts);
    const sum = (a) => a.reduce((s, o) => s + o.total, 0);
    const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);
    const delta = (a, b) => { const p = pct(a, b); return p ? `<span class="d ${p > 0 ? "up" : "dn"}">${p > 0 ? "↑" : "↓"} ${Math.abs(p)}%</span>` : ""; };
    const custs = A.customers();
    const returning = paid.filter((o) => { const c = custs.find((x) => x.email === o.customer.email.toLowerCase()); return c && c.orders.filter(A.counts).length > 1; }).length;
    const started = cur.length, conv = started ? Math.round((paid.length / started) * 100) : 0;
    const series = A.series(paid, days, (o) => o.total), seriesPrev = A.series(pPaid.map((o) => ({ ...o, createdAt: new Date(+new Date(o.createdAt) + days * 864e5).toISOString() })), days, (o) => o.total);
    const h = new Date().getHours();
    const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const toFulfil = S.orders.filter((o) => A.isOpen(o) && o.fulfillment === "unfulfilled");
    const inProd = S.orders.filter((o) => A.isOpen(o) && o.fulfillment === "in_production");
    const pending = S.orders.filter((o) => o.status === "AWAITING PAYMENT" && !A.isAbandoned(o));
    const newReq = S.requests.filter((r) => r.status === "new");
    const top = {};
    paid.forEach((o) => o.items.forEach((it) => { const c = A.parseSku(it.sku).design; top[c] = (top[c] || 0) + it.qty; }));
    const topList = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topMax = topList.length ? topList[0][1] : 1;
    const showcase = S.catalog.designs.filter((d) => d.active).slice(0, 3);
    const st = S.store;
    const steps = [
      [true, "Add your products", `${S.catalog.designs.filter((d) => d.active).length} products are live in the shop.`, "#/products"],
      [st.payments !== "not set up", "Connect card payments (Yoco)", "Your web developer adds the Yoco key in api/config.php.", "#/settings/payments"],
      [st.payments === "live", "Switch Yoco to live payments", "Do one real low-value order first.", "#/settings/payments"],
      [st.smtp, "Send email from your own mailbox", "Better delivery for order and shipping emails.", "#/settings/notifications"],
      [S.orders.some((o) => o.fulfillment === "fulfilled"), "Fulfil your first order", "Add the tracking number and the customer gets an email.", "#/orders"],
      [!S.settings.hide_from_search, "Let Google find your store", "Switch off “Hide the store from Google” when you launch.", "#/settings/search"],
    ];
    const done = steps.filter((s) => s[0]).length;
    v.innerHTML = `<div class="page wide">
      <section class="hero">
        <div class="eyebrow">${esc(st.name)} · ${new Date().toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long" })}</div>
        <h1>${greet}, ${esc(S.user.name.split(" ")[0])}</h1>
        <p>${toFulfil.length ? `You have <b>${toFulfil.length} order${toFulfil.length > 1 ? "s" : ""}</b> waiting to be printed and sent.` : "No orders are waiting. Everything is up to date."} ${newReq.length ? `${newReq.length} new custom design request${newReq.length > 1 ? "s" : ""} came in.` : ""}</p>
        <div class="hero-acts"><a class="btn light" href="#/orders?tab=unfulfilled">${icon("orders", "s")} Orders to fulfil</a><a class="btn" href="#/products/new">${icon("plus", "s")} Add product</a><a class="btn" href="${esc(st.siteUrl || "..")}/" target="_blank" rel="noopener">${icon("eye", "s")} View store</a></div>
        <div class="hero-shirts">${showcase.map((d, i) => `<img src="${esc(A.designImg(d))}" alt="" style="--r:${[-6, 3, 8][i]}deg">`).join("")}</div>
      </section>
      <div class="row sb mb12" style="margin-top:28px"><div class="range" id="range">${[[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]].map(([d, l]) => `<button data-d="${d}" class="${d === days ? "on" : ""}">${l}</button>`).join("")}</div><span class="muted">Compared to the previous ${days === 1 ? "day" : days + " days"}</span></div>
      <div class="card mb12"><div class="kpis">
        <div class="kpi"><span class="k">Total sales</span><div class="v">${A.R(sum(paid))}${delta(sum(paid), sum(pPaid))}</div>${A.spark(series.map((p) => p.v))}</div>
        <div class="kpi"><span class="k">Orders</span><div class="v">${paid.length}${delta(paid.length, pPaid.length)}</div>${A.spark(A.series(paid, days, () => 1).map((p) => p.v))}</div>
        <div class="kpi"><span class="k">Average order value</span><div class="v">${A.R(paid.length ? sum(paid) / paid.length : 0)}</div>${A.spark(series.map((p) => p.v))}</div>
        <div class="kpi"><span class="k">Checkouts paid</span><div class="v">${conv}%<span class="muted" style="font-size:12px;font-weight:500">${paid.length} of ${started}</span></div><div class="muted" style="font-size:12px;margin-top:10px">Returning customers: ${paid.length ? Math.round((returning / paid.length) * 100) : 0}%</div></div>
      </div><div class="bd sep">${A.areaChart(series, { money: true, compare: seriesPrev, h: 230, w: 1000 })}</div></div>
      <div class="layout" style="grid-template-columns:minmax(0,1fr) 380px">
        <div class="stack">
          <div class="card"><div class="hd"><h2>Things to do</h2></div><div class="bd" style="padding:8px 0 0">
            ${[[toFulfil.length, "orders", "t-yellow", toFulfil.length === 1 ? "Order to fulfil" : "Orders to fulfil", "Paid, waiting to be printed", "#/orders?tab=unfulfilled"],
               [inProd.length, "truck", "t-cyan", "In production", "Printing now, ready to ship soon", "#/orders?tab=production"],
               [pending.length, "cash", "t-gold", pending.length === 1 ? "Payment in progress" : "Payments in progress", "Customers busy paying on Yoco", "#/orders?tab=unpaid"],
               [newReq.length, "brush", "t-pink", newReq.length === 1 ? "New custom design request" : "New custom design requests", "Reply with a quote and a proof", "#/requests"]]
              .map(([n, ic, bg, t, s, hr]) => `<a class="todo" href="${hr}"><span class="ic ${bg}">${icon(ic)}</span><div><b>${n} ${t.toLowerCase()}</b><span class="muted">${s}</span></div><span class="go">${icon("next", "s")}</span></a>`).join("")}
          </div></div>
          <div class="card"><div class="hd"><h2>Recent orders</h2><a class="btn plain sm" href="#/orders">View all</a></div><div class="bd" style="padding:8px 0 0">
            <table class="tbl"><tbody>${S.orders.slice(0, 6).map((o) => `<tr data-h="#/orders/${o.orderId}"><td class="strong">${esc(o.orderId)}</td><td>${esc(o.customer.name)}<div class="subtle" style="font-size:12px">${A.when(o.createdAt)}</div></td><td class="hide-m">${A.payBadge(o)}</td><td class="hide-m">${A.fulBadge(o)}</td><td class="right strong">${A.R(o.total)}</td></tr>`).join("") || `<tr><td class="empty">No orders yet</td></tr>`}</tbody></table>
          </div></div>
        </div>
        <div class="stack">
          ${done < steps.length ? `<div class="card setup"><div class="bd"><div class="row sb"><h2>Setup guide</h2><span class="muted">${done} of ${steps.length} done</span></div><div class="prog"><i style="width:${(done / steps.length) * 100}%"></i></div></div>
            ${steps.map(([ok, t, s, hr]) => `<a class="step ${ok ? "done" : ""}" href="${hr}" style="color:inherit;text-decoration:none"><span class="ck">${ok ? icon("check", "s") : ""}</span><div><b>${t}</b><span class="muted">${s}</span></div></a>`).join("")}</div>` : ""}
          <div class="card"><div class="hd"><h2>Best sellers</h2><span class="muted">${days === 1 ? "today" : "last " + days + " days"}</span></div><div class="bd" style="padding:8px 0">
            ${topList.map(([c, n]) => { const d = A.design(c); return `<a class="top-p" href="#/products/${c}" style="color:inherit;text-decoration:none"><img src="${esc(A.designImg(d))}" alt=""><div style="flex:1"><b>${esc(d ? d.name : c)}</b><div class="bar"><i style="width:${(n / topMax) * 100}%"></i></div></div><span class="strong">${n} sold</span></a>`; }).join("") || '<div class="empty" style="padding:24px">No sales in this period yet.</div>'}
          </div></div>
          <div class="card"><div class="hd"><h2>Activity</h2><a class="btn plain sm" href="#/settings/activity">All</a></div><ul class="feed mt8">
            ${S.activity.slice(0, 6).map((a) => `<li><span class="avatar alt" style="width:24px;height:24px;font-size:10px;border-radius:6px">${esc(A.initials(a.by))}</span><span><b>${esc(a.by)}</b> ${esc(a.text.charAt(0).toLowerCase() + a.text.slice(1))}</span><span class="when">${A.when(a.at)}</span></li>`).join("") || '<li class="muted">Nothing yet.</li>'}
          </ul></div>
        </div>
      </div></div>`;
    $$("#range button", v).forEach((b) => (b.onclick = () => (location.hash = "#/?range=" + b.dataset.d)));
    $$("tr[data-h]", v).forEach((r) => (r.onclick = () => (location.hash = r.dataset.h)));
  };

  // ---------------------------------------------------------------- ANALYTICS
  A.pages.analytics = (v, _, q) => {
    const S = A.S; const days = +(q.range || 30);
    const end = Date.now(), from = end - days * 864e5;
    const all = S.orders.filter((o) => A.inRange(o, from, end));
    const paid = all.filter(A.counts);
    const sum = paid.reduce((s, o) => s + o.total, 0), items = paid.reduce((s, o) => s + A.itemCount(o), 0);
    const delivery = paid.reduce((s, o) => s + o.delivery, 0);
    const byFit = {}, byColour = {}, byDesign = {}, byCity = {}, byDow = [0, 0, 0, 0, 0, 0, 0], swatch = {};
    S.catalog.lines.forEach((l) => l.colours.forEach((c) => (swatch[c.name] = c.hex)));
    paid.forEach((o) => {
      byCity[o.customer.city || "Unknown"] = (byCity[o.customer.city || "Unknown"] || 0) + o.total;
      byDow[(new Date(o.createdAt).getDay() + 6) % 7] += o.total;
      o.items.forEach((it) => {
        const p = A.parseSku(it.sku), l = A.line(p.line), d = A.design(p.design);
        const cn = (l && (l.colours.find((c) => c.code === p.colour) || {}).name) || p.colour;
        byFit[l ? l.name : p.line] = (byFit[l ? l.name : p.line] || 0) + it.qty;
        byColour[cn] = (byColour[cn] || 0) + it.qty;
        const k = d ? d.code : p.design; byDesign[k] = byDesign[k] || { n: 0, r: 0 }; byDesign[k].n += it.qty; byDesign[k].r += it.qty * it.price;
      });
    });
    const sorted = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
    const tops = Object.entries(byDesign).sort((a, b) => b[1].r - a[1].r).slice(0, 10);
    v.innerHTML = `<div class="page wide">
      <div class="ph"><h1>Analytics</h1><div class="acts"><div class="range" id="range">${[[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "12 months"]].map(([d, l]) => `<button data-d="${d}" class="${d === days ? "on" : ""}">${l}</button>`).join("")}</div>
        <button class="btn" id="exp">${icon("downloadI", "s")} Export</button></div></div>
      <div class="card mb12"><div class="kpis">
        <div class="kpi"><span class="k">Total sales</span><div class="v">${A.R(sum)}</div><div class="muted" style="font-size:12px">incl. ${A.R(delivery)} delivery</div></div>
        <div class="kpi"><span class="k">Orders</span><div class="v">${paid.length}</div><div class="muted" style="font-size:12px">${all.length - paid.length} checkouts not paid</div></div>
        <div class="kpi"><span class="k">Shirts sold</span><div class="v">${items}</div><div class="muted" style="font-size:12px">${paid.length ? (items / paid.length).toFixed(1) : 0} per order</div></div>
        <div class="kpi"><span class="k">Average order value</span><div class="v">${A.R(paid.length ? sum / paid.length : 0)}</div></div>
      </div></div>
      <div class="card mb12"><div class="hd"><h2>Sales over time</h2></div><div class="bd">${A.areaChart(days > 90 ? weekly(paid, days) : A.series(paid, days, (o) => o.total), { money: true, h: 260, w: 1100 })}</div></div>
      <div class="grid2 mb12">
        <div class="card"><div class="hd"><h2>Shirts sold by fit</h2></div><div class="bd">${A.bars(sorted(byFit).map(([l, v]) => ({ l, v })))}</div></div>
        <div class="card"><div class="hd"><h2>Sales by day of the week</h2></div><div class="bd">${A.bars(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((l, i) => ({ l, v: byDow[i] })), true)}</div></div>
        <div class="card"><div class="hd"><h2>Most popular colours</h2></div><div class="bd">${A.bars(sorted(byColour).slice(0, 8).map(([l, v]) => ({ l, v, sw: swatch[l] })))}</div></div>
        <div class="card"><div class="hd"><h2>Sales by city</h2></div><div class="bd">${A.bars(sorted(byCity).slice(0, 8).map(([l, v]) => ({ l, v })), true)}</div></div>
      </div>
      <div class="card"><div class="hd"><h2>Top products</h2></div><div class="bd" style="padding:8px 0 0"><table class="tbl"><thead><tr><th></th><th>Product</th><th class="right">Shirts sold</th><th class="right">Sales</th></tr></thead><tbody>
        ${tops.map(([c, x]) => { const d = A.design(c); return `<tr data-h="#/products/${c}"><td style="width:56px">${d ? `<img class="thumb" src="${esc(A.designImg(d))}" alt="">` : ""}</td><td class="strong">${esc(d ? d.name : c)}<div class="muted" style="font-weight:400">${esc(d ? d.subject : "")}</div></td><td class="right">${x.n}</td><td class="right strong">${A.R(x.r)}</td></tr>`; }).join("") || '<tr><td colspan="4" class="empty">No sales in this period.</td></tr>'}
      </tbody></table></div></div></div>`;
    $$("#range button", v).forEach((b) => (b.onclick = () => (location.hash = "#/analytics?range=" + b.dataset.d)));
    $$("tr[data-h]", v).forEach((r) => (r.onclick = () => (location.hash = r.dataset.h)));
    $("#exp", v).onclick = () => A.download(`sales-${days}-days.csv`, A.csv([["Order", "Date", "Customer", "City", "Items", "Subtotal", "Delivery", "Total", "Status"], ...all.map((o) => [o.orderId, o.createdAt.slice(0, 10), o.customer.name, o.customer.city, A.itemCount(o), (o.subtotal / 100).toFixed(2), (o.delivery / 100).toFixed(2), (o.total / 100).toFixed(2), o.status])]));
  };
  function weekly(orders, days) {
    const pts = []; const end = Date.now();
    for (let w = Math.ceil(days / 7) - 1; w >= 0; w--) {
      const to = end - w * 7 * 864e5, fr = to - 7 * 864e5, d = new Date(fr);
      pts.push({ l: `${d.getDate()} ${MON[d.getMonth()]}`, full: "Week of " + A.date(d.toISOString()), v: orders.filter((o) => A.inRange(o, fr, to)).reduce((s, o) => s + o.total, 0) });
    }
    return pts;
  }

  // ---------------------------------------------------------------- boot
  async function boot() {
    const d = await API.get("bootstrap");
    Object.assign(A.S, d);
    shell();
    lastHash = "";
    window.addEventListener("hashchange", route);
    route();
  }
  A.boot = boot;
  window.addEventListener("DOMContentLoaded", async () => {
    try {
      const st = await API.start();
      A.S.store = st.store;
      if (st.user) { A.S.user = st.user; await boot(); } else auth(st);
    } catch (e) {
      $("#app").innerHTML = `<div style="max-width:520px;margin:15vh auto;padding:0 16px"><div class="banner crit">${icon("x")}<div><b>The admin could not start</b>${esc(e.message)}</div></div></div>`;
    }
  });
})();
