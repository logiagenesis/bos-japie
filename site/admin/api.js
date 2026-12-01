/* Talks to api/admin.php on the real hosting. When the page is opened where PHP does not run
   (the GitHub Pages preview), it switches to a demo store kept in this browser, so the admin can be shown off safely. */
(function () {
  "use strict";
  const BASE = "../api/admin.php";
  let csrf = "";
  const uploaded = {}; // demo only: path -> object URL of pictures made in this session

  async function real(action, body, method) {
    const opt = { method: method || (body !== undefined ? "POST" : "GET"), credentials: "same-origin", headers: { "X-CSRF": csrf } };
    if (body instanceof FormData) opt.body = body;
    else if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    const q = typeof action === "string" ? "?action=" + encodeURIComponent(action) : "?" + new URLSearchParams(action);
    let res;
    try { res = await fetch(BASE + q, opt); } catch (e) { throw new Error("No connection to the server. Check your internet and try again."); }
    let data = {};
    try { data = await res.json(); } catch (e) { throw new Error("The server sent an unexpected reply (HTTP " + res.status + ")."); }
    if (data.csrf) csrf = data.csrf;
    if (!res.ok) { const err = new Error(data.error || "Something went wrong."); err.status = res.status; throw err; }
    return data;
  }

  // ------------------------------------------------------------------ demo store
  const KEY = "lic-demo-v3";
  let D = null;
  const now = () => new Date().toISOString();
  const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const SWATCH = { GGM: "#635b64", GRM: "#bbbbc1", RBM: "#2d74b3", OLI: "#666d57", OAT: "#b4aaa3", WHT: "#e8e8ea", STO: "#b7b29f", MIL: "#676b59", IVO: "#e2dbca", TEA: "#28767e", SAG: "#96a080", TOB: "#8c5c37", DPK: "#c09294", PBL: "#96b4cf", PNK: "#d48aaa" };
  const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "1/2", "3/4", "5/6", "7/8", "9/10", "11/12", "13/14"];

  function fillLines(c) {
    c.lines.forEach((l) => {
      if (l.colours && l.colours.length) return;
      const cols = {};
      c.designs.forEach((d) => d.options.forEach((o) => {
        if (o.line !== l.code) return;
        const x = (cols[o.colour] = cols[o.colour] || { code: o.colour, name: o.colourName, hex: SWATCH[o.colour] || "#cccccc", sizes: [] });
        o.sizes.forEach((s) => x.sizes.includes(s) || x.sizes.push(s));
      }));
      l.colours = Object.values(cols).sort((a, b) => a.code.localeCompare(b.code));
      l.colours.forEach((x) => x.sizes.sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b)));
    });
    return c;
  }

  async function demoInit() {
    try { D = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { D = null; }
    if (D && D.catalog) return;
    const cat = fillLines(await (await fetch("../assets/catalog.json?v=" + Date.now())).json());
    const r = rnd(20261201);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const first = ["Annelie", "Johan", "Thandi", "Pieter", "Lerato", "Karin", "Sipho", "Marelize", "Werner", "Naledi", "Hennie", "Elsabé", "Riaan", "Zanele", "Charl", "Mia", "Divan", "Busi", "Ruan", "Liezel", "Francois", "Nomvula", "Jaco", "Carla"];
    const last = ["van der Merwe", "Botha", "Nkosi", "Pretorius", "Mokoena", "Steyn", "Dlamini", "du Toit", "Venter", "Khumalo", "Coetzee", "Fourie", "Naidoo", "Erasmus", "Smit", "Ndlovu"];
    const places = [["Moreleta Park", "Pretoria", "0044"], ["Waterkloof", "Pretoria", "0181"], ["Centurion", "Centurion", "0157"], ["Bryanston", "Sandton", "2191"], ["Durbanville", "Cape Town", "7550"], ["Umhlanga", "Durban", "4319"], ["Brandwag", "Bloemfontein", "9301"], ["Walmer", "Gqeberha", "6070"], ["Faerie Glen", "Pretoria", "0081"], ["Stellenbosch Central", "Stellenbosch", "7600"], ["Nelspruit Ext 5", "Mbombela", "1201"], ["Bendor", "Polokwane", "0699"]];
    const streets = ["Lobelia St", "Kremetart Ave", "Protea Rd", "Jakaranda St", "Kiaat Cres", "Bosveld Rd", "Marula Ln", "Kameeldoring St"];
    const active = cat.designs.filter((d) => d.active);
    const lines = Object.fromEntries(cat.lines.map((l) => [l.code, l]));
    const people = Array.from({ length: 38 }, () => {
      const f = pick(first), l = pick(last), p = pick(places);
      return { name: `${f} ${l}`, email: `${f}.${l.replace(/ /g, "")}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "") + pick(["@gmail.com", "@outlook.com", "@icloud.com", "@mweb.co.za"]),
        phone: "0" + pick(["82", "83", "72", "71", "64", "61"]) + " " + Math.floor(100 + r() * 899) + " " + Math.floor(1000 + r() * 8999),
        address: `${Math.floor(3 + r() * 400)} ${pick(streets)}`, suburb: p[0], city: p[1], postcode: p[2], notes: r() < 0.15 ? pick(["Please call before delivery", "Gift - no invoice in the parcel please", "Leave with security at the gate"]) : "" };
    });
    const orders = [];
    const t0 = Date.now();
    for (let i = 0; i < 84; i++) {
      const ageDays = Math.pow(r(), 1.25) * 75;
      const created = new Date(t0 - ageDays * 864e5 - r() * 36e5);
      const cust = r() < 0.3 ? people[Math.floor(r() * 8)] : pick(people);
      const items = Array.from({ length: r() < 0.7 ? 1 : r() < 0.7 ? 2 : 3 }, () => {
        const d = r() < 0.4 ? active[Math.floor(r() * 9)] : pick(active);
        const o = pick(d.options);
        const size = pick(o.sizes);
        return { sku: `${o.colour}-${d.code}-${o.line}-${size.replace("/", "-")}`, qty: r() < 0.8 ? 1 : 2, price: lines[o.line].price, label: `${d.name} · ${lines[o.line].name} · ${o.colourName} · ${size}` };
      });
      const subtotal = items.reduce((s, x) => s + x.price * x.qty, 0);
      const delivery = subtotal >= 100000 ? 0 : 9900;
      const ymd = created.toISOString().slice(2, 10).replace(/-/g, "");
      const id = `BJ-${ymd}-${Math.floor(r() * 0xfffff).toString(16).toUpperCase().padStart(5, "0")}`;
      const abandoned = r() < 0.12;
      const paidAt = new Date(+created + 4 * 60e3);
      const o = { orderId: id, createdAt: created.toISOString(), status: abandoned ? "AWAITING PAYMENT" : "PAID", items, subtotal, delivery, total: subtotal + delivery,
        customer: { ...cust }, checkoutId: "ch_demo" + i, mode: "test", fulfillment: "unfulfilled", tags: [], note: "", archived: false, tracking: null,
        events: [{ at: created.toISOString(), by: "Shop", type: "created", text: "Customer started checkout on the online store." }] };
      if (!abandoned) {
        o.paidAt = paidAt.toISOString();
        o.events.push({ at: o.paidAt, by: "Yoco", type: "paid", text: `Payment of R${(o.total / 100).toFixed(2)} was confirmed by Yoco.` });
        if (ageDays > 2.5) { const at = new Date(+created + 1.2 * 864e5).toISOString(); o.fulfillment = "in_production"; o.events.push({ at, by: "Owner", type: "production", text: "Marked as in production (printing)." }); }
        if (ageDays > 6) {
          const at = new Date(+created + 4.5 * 864e5).toISOString();
          o.fulfillment = "fulfilled"; o.fulfilledAt = at; o.tracking = { courier: pick(["The Courier Guy", "Pudo", "PostNet"]), number: "TCG" + Math.floor(1e7 + r() * 9e7), url: "" };
          o.events.push({ at, by: "Owner", type: "fulfil", text: `Fulfilled with ${o.tracking.courier}, tracking ${o.tracking.number}.` }, { at, by: "Owner", type: "email", text: `Shipping confirmation emailed to ${cust.email}.` });
          if (ageDays > 40) o.archived = r() < 0.6;
        }
        if (r() < 0.05) { o.status = "REFUNDED"; o.events.push({ at: new Date(+created + 2 * 864e5).toISOString(), by: "Owner", type: "refund", text: "Marked as refunded. Do the actual refund in the Yoco portal." }); }
      }
      if (r() < 0.12) o.tags.push(pick(["Gift", "Wholesale", "Repeat buyer", "Market day"]));
      orders.push(o);
    }
    orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const reqDays = [0.3, 2.2, 6, 13];
    const requests = [
      { name: "Marelize Steyn", email: "marelize.steyn@gmail.com", phone: "082 455 1290", fit: "Ladies", colour: "Olive", qty: 12, idea: "Hi! Our hiking club (Magalies Stappers) wants shirts for our December trip. Can you put our club logo on the front with the name underneath, and the year on the back?", files: ["AFRI.jpg"], status: "new" },
      { name: "Johan Pretorius", email: "johan.p@outlook.com", phone: "083 201 7744", fit: "Mens", colour: "Grey Melange", qty: 3, idea: "Ek wil graag 'n koedoe kop hê soos in die foto, maar met my plaas se naam 'Rietfontein' bo-aan.", files: ["KOED.jpg"], status: "quoted" },
      { name: "Lerato Mokoena", email: "lerato.m@icloud.com", phone: "", fit: "Kids", colour: "Pink", qty: 6, idea: "Birthday party shirts for 6 kids, flamingo design with each child's name.", files: [], status: "in_production" },
      { name: "Charl du Toit", email: "charl@dutoitboerdery.co.za", phone: "072 990 1234", fit: "Unisex", colour: "Stone", qty: 40, idea: "Staff shirts for the farm stall. Logo attached. Need it before the Easter weekend.", files: ["AARD.jpg"], status: "done" },
    ].map((q, i) => ({ ...q, ref: `CD-${new Date(t0 - reqDays[i] * 864e5).toISOString().slice(2, 10).replace(/-/g, "")}-${["7Q2K", "M4ZP", "T81A", "R2DX"][i]}`, receivedAt: new Date(t0 - reqDays[i] * 864e5).toISOString(),
      notes: q.status !== "new" ? [{ at: new Date(t0 - reqDays[i] * 864e5 + 5e6).toISOString(), by: "Owner", text: "Status changed to " + q.status.replace("_", " ") + "." }] : [] }));
    D = {
      catalog: cat, orders, requests,
      settings: { store_name: "Bos-Japie", store_tagline: "Die Bos Roep!", store_phone: "+27631478128", owner_email: "info@bos-japie.co.za", custom_email: "info@bos-japie.co.za",
        street: "710 Lobelia St, Moreleta Park", city: "Pretoria", postcode: "0044", region: "Gauteng", country: "ZA", delivery_fee: 9900, free_delivery_from: 100000, hide_from_search: false,
        facebook: "https://www.facebook.com/bosjapie", instagram: "https://www.instagram.com/bos.japie", tiktok: "https://www.tiktok.com/@bos_japie",
        couriers: ["The Courier Guy", "PostNet", "Pargo", "Aramex", "Pudo", "Collect in person"] },
      users: [{ id: "u1", name: "Bos-Japie", email: "info@bos-japie.co.za", role: "owner", createdAt: now(), lastLogin: now() }, { id: "u2", name: "Dennis (Logi-Ink)", email: "dennis@logia.co.za", role: "staff", createdAt: now(), lastLogin: "" }],
      activity: [{ at: new Date(t0 - 36e5).toISOString(), by: "Bos-Japie", text: "Updated product Koedoe (KOED)" }, { at: new Date(t0 - 2 * 864e5).toISOString(), by: "Dennis (Logi-Ink)", text: "Updated fits, prices and colours" }],
      me: null,
    };
    save();
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { console.warn("Demo store too big to keep", e); } };
  const log = (t) => { D.activity.unshift({ at: now(), by: D.me ? D.me.name : "Demo", text: t }); D.activity = D.activity.slice(0, 60); };
  const fail = (m) => { throw new Error(m); };
  const store = () => ({ name: D.settings.store_name, tagline: D.settings.store_tagline, siteUrl: location.href.replace(/admin\/.*$/, "").replace(/\/$/, ""), logo: "../img/brand/logo-sm.png", payments: "test", webhook: true, smtp: true });
  const exists = (p) => !!uploaded[p] || p.startsWith("img/") && D.catalog.designs.some((d) => d.mockup && (d.mockup.art === p || d.mockup.image === p || d.options.some((o) => o.image === p)));

  async function demo(action, body) {
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 180));
    if (!D) await demoInit();
    const a = typeof action === "string" ? action : action.action;
    const b = body || {};
    switch (a) {
      case "state": return { setup: false, user: D.me, csrf: "demo", store: store() };
      case "login": if (!b.email) fail("Enter your email."); D.me = { ...D.users[0] }; save(); return { ok: true, user: D.me };
      case "logout": D.me = null; save(); return { ok: true };
      case "bootstrap": return { orders: D.orders, catalog: D.catalog, requests: D.requests, settings: D.settings, store: store(), activity: D.activity, user: D.me };
      case "order_update": {
        const o = D.orders.find((x) => x.orderId === b.id); if (!o) fail("Order not found");
        const d = b.data || {}; const ev = (type, text) => o.events.push({ at: now(), by: D.me.name, type, text });
        switch (b.op) {
          case "production": o.fulfillment = "in_production"; ev("production", "Marked as in production (printing)."); break;
          case "unfulfil": o.fulfillment = "unfulfilled"; o.tracking = null; ev("unfulfil", "Fulfilment was undone."); break;
          case "fulfil": o.fulfillment = "fulfilled"; o.fulfilledAt = now(); o.tracking = { courier: d.courier || "", number: d.number || "", url: d.url || "" };
            ev("fulfil", "Fulfilled" + (d.courier ? " with " + d.courier : "") + (d.number ? ", tracking " + d.number : "") + ".");
            if (d.notify) ev("email", "Shipping confirmation emailed to " + o.customer.email + " (demo: no email is really sent)."); break;
          case "mark_paid": o.status = "PAID"; o.paidAt = now(); ev("paid", `Marked as paid by hand (${d.method || "EFT"}).`); break;
          case "refunded": o.status = "REFUNDED"; ev("refund", "Marked as refunded. Do the actual refund in the Yoco portal."); break;
          case "cancel": o.status = o.status.startsWith("PAID") ? "CANCELLED (PAID - REFUND IN YOCO)" : "CANCELLED"; ev("cancel", "Order cancelled" + (d.reason ? ": " + d.reason : ".")); break;
          case "archive": o.archived = true; ev("archive", "Archived."); break;
          case "unarchive": o.archived = false; ev("archive", "Moved back out of the archive."); break;
          case "note": o.note = d.note || ""; break;
          case "tags": o.tags = d.tags || []; break;
          case "comment": if (!d.text) fail("Write a comment first."); ev("comment", d.text); break;
          case "email_customer": ev("email", `Emailed the customer: "${d.subject}" (demo: not really sent)`); break;
        }
        log(`Order ${o.orderId}: ${b.op}`); save(); return { order: o, mailed: !!d.notify };
      }
      case "upload": {
        const saved = [];
        const names = b.getAll("names[]"); for (const [i, f] of b.getAll("files[]").entries()) { const p = "img/" + names[i]; if (uploaded[p]) URL.revokeObjectURL(uploaded[p]); uploaded[p] = URL.createObjectURL(f); saved.push(names[i]); }
        return { saved };
      }
      case "product_save": {
        const inD = b.design; const code = (inD.code || "").toUpperCase();
        if (!/^[A-Z0-9]{2,8}$/.test(code)) fail("The design code must be 2 to 8 letters or numbers (for example LEEU).");
        if (!inD.name) fail("Give the product a title.");
        const idx = D.catalog.designs.findIndex((d) => d.code === (b.originalCode || code));
        if (!b.originalCode && idx >= 0) fail("A product with that code already exists. Pick another code.");
        const lines = Object.fromEntries(D.catalog.lines.map((l) => [l.code, l]));
        const options = inD.options.map((o) => { const c = lines[o.line].colours.find((x) => x.code === o.colour); return { line: o.line, colour: o.colour, colourName: c.name, image: `img/mockup/${code}-${o.line}-${o.colour}-sm.jpg`, sizes: c.sizes }; });
        if (inD.active && !options.length) fail("An active product needs at least one fit and colour switched on.");
        if (inD.active && (!inD.mockup || !exists(`img/art/${code}.jpg`))) fail("Upload the artwork before setting the product to Active.");
        const d = { ...inD, code, options, slug: (inD.subject || inD.name).toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-t-shirt" };
        if (d.mockup) d.mockup = { ...d.mockup, art: `img/art/${code}.jpg`, image: `img/mockup/${code}.jpg` };
        if (idx >= 0) D.catalog.designs[idx] = d; else D.catalog.designs.unshift(d);
        log(`${idx >= 0 ? "Updated" : "Created"} product ${d.name} (${code})`); save();
        return { design: d, publish: { active: D.catalog.designs.filter((x) => x.active).length } };
      }
      case "product_delete": D.catalog.designs = D.catalog.designs.filter((d) => d.code !== b.code); log("Deleted product " + b.code); save(); return { ok: true };
      case "products_bulk": { let n = 0; const skipped = []; D.catalog.designs.forEach((d) => { if (!b.codes.includes(d.code)) return; if (b.op === "activate" && !d.mockup) { skipped.push(d.name); return; } d.active = b.op === "activate"; n++; }); log(`Set ${n} product(s) to ${b.op === "activate" ? "Active" : "Draft"}`); save(); return { changed: n, skipped, catalog: D.catalog }; }
      case "products_reorder": { const pos = Object.fromEntries(b.codes.map((c, i) => [c, i])); D.catalog.designs.sort((x, y) => (pos[x.code] ?? 9999) - (pos[y.code] ?? 9999)); log("Changed the order of products in the shop"); save(); return { ok: true }; }
      case "products_import": {
        let updated = 0, added = 0; const errors = [];
        b.rows.forEach((r, i) => {
          const code = (r.code || "").toUpperCase().trim(); if (!/^[A-Z0-9]{2,8}$/.test(code)) { errors.push(`Row ${i + 2}: design code missing or not valid`); return; }
          const d = D.catalog.designs.find((x) => x.code === code);
          if (d) { ["name", "subject", "description"].forEach((k) => r[k] && (d[k] = r[k])); if (r.status) { const want = r.status.toLowerCase() === "active"; if (want && !d.mockup) errors.push(code + ": no artwork yet, left as Draft"); else d.active = want; } updated++; }
          else { if (!r.name) { errors.push(code + ": new product needs a title"); return; } D.catalog.designs.push({ code, slug: "", name: r.name, subject: r.subject || r.name, active: false, options: [], description: r.description || undefined }); added++; }
        });
        log(`Imported products: ${updated} updated, ${added} added`); save(); return { updated, added, errors, catalog: D.catalog };
      }
      case "lines_save": {
        b.lines.forEach((n) => { const l = D.catalog.lines.find((x) => x.code === n.code); Object.assign(l, { name: n.name, gsm: n.gsm, price: Math.round(n.price), colours: n.colours }); });
        const lc = {}; D.catalog.lines.forEach((l) => l.colours.forEach((c) => ((lc[l.code] = lc[l.code] || {})[c.code] = c)));
        D.catalog.designs.forEach((d) => { d.options = d.options.filter((o) => lc[o.line] && lc[o.line][o.colour]).map((o) => ({ ...o, colourName: lc[o.line][o.colour].name, sizes: lc[o.line][o.colour].sizes })); if (!d.options.length) d.active = false; });
        log("Updated fits, prices and colours"); save(); return { catalog: D.catalog };
      }
      case "republish": log("Rebuilt the shop pages, sitemap and Google feed"); save(); return { publish: { active: D.catalog.designs.filter((d) => d.active).length } };
      case "request_update": { const q = D.requests.find((x) => x.ref === b.ref); if (b.status) { q.status = b.status; q.notes.push({ at: now(), by: D.me.name, text: "Status changed to " + b.status.replace("_", " ") + "." }); } if (b.note) q.notes.push({ at: now(), by: D.me.name, text: b.note }); save(); return { request: q }; }
      case "settings_save": Object.assign(D.settings, b); log("Changed store settings"); save(); return { settings: D.settings, store: store() };
      case "users": return { users: D.users };
      case "user_add": if (!b.email) fail("Enter a valid email address."); D.users.push({ id: "u" + Date.now(), name: b.name || b.email, email: b.email, role: b.role || "staff", createdAt: now(), lastLogin: "" }); save(); return { users: D.users };
      case "user_delete": D.users = D.users.filter((u) => u.id !== b.id); save(); return { users: D.users };
      case "password": return { ok: true };
      default: fail("This action is not available in the demo.");
    }
  }

  // ------------------------------------------------------------------ public
  window.API = {
    demo: false,
    async start() {
      try {
        const res = await fetch(BASE + "?action=state", { credentials: "same-origin" });
        if ((res.headers.get("content-type") || "").includes("application/json")) { const d = await res.json(); csrf = d.csrf || ""; return d; }
      } catch (e) { /* fall through to demo */ }
      this.demo = true;
      await demoInit();
      return demo("state");
    },
    call(action, body) { return this.demo ? demo(action, body) : real(action, body === undefined ? {} : body, "POST"); },
    get(action) { return this.demo ? demo(action) : real(action); },
    upload(fd) { return this.demo ? demo("upload", fd) : real("upload", fd, "POST"); },
    img(path) { return uploaded[path] || "../" + path; },
    has(path) { return !!uploaded[path]; },
    requestFile(ref, name, dl) { return this.demo ? "../img/art/" + name : BASE + "?action=request_file&ref=" + encodeURIComponent(ref) + "&name=" + encodeURIComponent(name) + (dl ? "&download=1" : ""); },
    resetDemo() { localStorage.removeItem(KEY); location.reload(); },
  };
})();
