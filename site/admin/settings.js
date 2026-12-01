/* Settings: store details, delivery, payments, emails, fits/colours/prices, staff, import/export, search engines, activity. */
(function () {
  "use strict";
  const A = window.A, { $, $$, esc, icon } = A;
  const SECTIONS = [
    ["general", "store", "Store details", "Name, contact details and address"],
    ["fits", "palette", "Fits, colours & prices", "Mens, Unisex, Ladies, Kids: prices, colours and sizes"],
    ["shipping", "truck", "Shipping and delivery", "Delivery fee, free delivery and couriers"],
    ["payments", "card", "Payments", "Card payments through Yoco"],
    ["notifications", "mail", "Notifications", "Where order emails go and what customers receive"],
    ["users", "users", "Users and permissions", "Staff who can log in to this admin"],
    ["import", "downloadI", "Import, export and backup", "Spreadsheets of products, orders and customers"],
    ["search", "globe", "Search engines and Google", "Google visibility, sitemap and Shopping feed"],
    ["activity", "clock", "Activity log", "Who changed what, and when"],
    ["account", "lock", "Your account", "Change your password"],
    ["system", "check", "System check", "Is this hosting set up correctly for the shop?"],
  ];
  const owner = () => A.S.user.role === "owner";

  A.pages.settings = (v, parts) => {
    const sec = parts[0];
    if (!sec) {
      v.innerHTML = `<div class="page"><div class="ph"><h1>Settings</h1></div>
        <div class="card mb16"><div class="bd row gap12"><img src="${esc(A.S.store.logo)}" alt="" style="width:52px;height:52px;border-radius:12px;padding:4px;background:#fff"><div><h2>${esc(A.S.store.name)}</h2><span class="muted">${esc((A.S.store.siteUrl || "").replace(/^https?:\/\//, ""))}</span></div><div style="margin-left:auto" class="muted">Logged in as ${esc(A.S.user.name)} (${A.S.user.role === "owner" ? "Store owner" : "Staff"})</div></div></div>
        <div class="set-grid">${SECTIONS.map(([k, ic, t, d]) => `<a class="set-item" href="#/settings/${k}"><span class="ic">${icon(ic)}</span><div><b>${t}</b><span class="muted">${d}</span></div></a>`).join("")}</div>
        <div class="foot-sig"><img src="brand/logi-ink-mark.png" alt="">Logi-Ink Commerce · built by <a href="https://logi-ink.co.za" target="_blank" rel="noopener">Logi-Ink</a></div></div>`;
      return;
    }
    const s = SECTIONS.find((x) => x[0] === sec);
    if (!s) { A.go("#/settings"); return; }
    v.innerHTML = `<div class="page narrow"><div class="ph"><button class="back" onclick="location.hash='#/settings'">${icon("back")}</button><h1>${s[2]}</h1></div><div id="body"></div></div>`;
    const body = $("#body", v);
    ({ general, fits, shipping, payments, notifications, users, import: importExport, search, activity, account, system })[sec](body);
  };

  // ---------- simple settings forms (owner only) ----------
  function form(body, fields, note) {
    const st = A.S.settings;
    body.innerHTML = `${owner() ? "" : `<div class="banner info">${icon("lock")}<div><b>View only</b>Only the store owner can change these settings.</div></div>`}
      ${fields.map((grp) => `<div class="card mb12"><div class="hd"><h2>${grp.t}</h2></div><div class="bd">${grp.help ? `<p class="muted mb12">${grp.help}</p>` : ""}${grp.f.map((f) => field(f, st[f.k])).join("")}</div></div>`).join("")}${note || ""}`;
    const read = () => {
      const out = {};
      fields.forEach((g) => g.f.forEach((f) => {
        const el = $(`[name=${f.k}]`, body); if (!el) return;
        out[f.k] = f.type === "money" ? Math.round(parseFloat(el.value || "0") * 100) : f.type === "switch" ? el.checked : f.type === "lines" ? el.value.split("\n").map((x) => x.trim()).filter(Boolean) : el.value;
      }));
      return out;
    };
    const save = async () => { const r = await API.call("settings_save", read()); A.S.settings = r.settings; A.S.store = r.store; A.setDirty(false); A.toast("Settings saved"); };
    $$("input,textarea,select", body).forEach((el) => (el.oninput = el.onchange = () => owner() && A.setDirty(true, save, () => { A.setDirty(false); A.reload(); })));
    if (!owner()) $$("input,textarea,select", body).forEach((el) => (el.disabled = true));
  }
  function field(f, val) {
    if (f.type === "switch") return `<label class="row sb" style="padding:4px 0"><span><b>${f.l}</b>${f.h ? `<br><span class="muted">${f.h}</span>` : ""}</span><span class="switch"><input type="checkbox" name="${f.k}" ${val ? "checked" : ""}><span></span></span></label>`;
    const input = f.type === "money" ? `<div class="in-wrap"><span class="pre">R</span><input class="in" name="${f.k}" type="number" min="0" step="0.01" value="${(Number(val || 0) / 100).toFixed(2)}"></div>`
      : f.type === "lines" ? `<textarea class="in" name="${f.k}" rows="6">${esc((val || []).join("\n"))}</textarea>`
      : `<input class="in" name="${f.k}" type="${f.type || "text"}" value="${esc(val ?? "")}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ""}>`;
    return `<div class="field" ${f.half ? 'style="display:inline-grid;width:calc(50% - 6px);margin-right:6px"' : ""}><label>${f.l}</label>${input}${f.h ? `<span class="help">${f.h}</span>` : ""}</div>`;
  }
  const general = (b) => form(b, [
    { t: "Store", f: [{ k: "store_name", l: "Store name", h: "Shown in emails, on product pages and on Google." }, { k: "store_tagline", l: "Tagline", ph: "Die Bos Roep!" }, { k: "store_phone", l: "Phone number", type: "tel" }] },
    { t: "Business address", help: "Used for Google (your store's details) and shown to customers on product pages.", f: [{ k: "street", l: "Street address" }, { k: "city", l: "City", half: 1 }, { k: "postcode", l: "Postal code", half: 1 }, { k: "region", l: "Province" }] },
    { t: "Social media", f: [{ k: "facebook", l: "Facebook page", type: "url" }, { k: "instagram", l: "Instagram", type: "url" }, { k: "tiktok", l: "TikTok", type: "url" }] },
  ]);
  const shipping = (b) => form(b, [
    { t: "Delivery fee", help: "One courier fee for the whole order, added at checkout.", f: [{ k: "delivery_fee", l: "Delivery fee", type: "money", half: 1 }, { k: "free_delivery_from", l: "Free delivery from", type: "money", half: 1, h: "Set to 0 for never free." }] },
    { t: "Couriers", help: "The list you pick from when you fulfil an order. One per line.", f: [{ k: "couriers", l: "Couriers", type: "lines" }] },
  ], `<div class="banner info">${icon("note")}<div><b>Remember the delivery page</b>If you change the fee, also update the wording on the Delivery page of the shop (ask Logi-Ink).</div></div>`);
  const notifications = (b) => {
    form(b, [{ t: "Who gets the emails", f: [{ k: "owner_email", l: "New orders are emailed to", type: "email" }, { k: "custom_email", l: "Custom design requests are emailed to", type: "email" }] }],
      `<div class="card mb12"><div class="hd"><h2>Emails the shop sends</h2></div><div class="bd" style="padding:0">${[
        ["To you", "New order started (not paid yet)", "When a customer goes to pay"], ["To you", "PAID: order …", "When Yoco confirms the payment"], ["To the customer", "Order confirmed", "When Yoco confirms the payment"],
        ["To the customer", "Your order has shipped", "When you fulfil and tick “send shipping details”"], ["To you", "Custom design request", "With the customer's pictures attached"], ["To the customer", "We received your design idea", "Straight after they send the form"]]
        .map(([who, t, w]) => `<div class="todo"><span class="ic t-cyan">${icon("mail", "s")}</span><div><b>${t}</b><span class="muted">${who} · ${w}</span></div></div>`).join("")}</div></div>
      <div class="banner ${A.S.store.smtp ? "ok" : "warn"}">${icon("mail")}<div><b>${A.S.store.smtp ? "Sending through your own mailbox" : "Sending with the server's basic mail"}</b>${A.S.store.smtp ? "Emails go out through the store's mailbox, which gives the best delivery." : "Emails may land in spam. Ask Logi-Ink to connect the store's mailbox (SMTP) in api/config.php."}</div></div>`);
  };
  function payments(b) {
    const p = A.S.store.payments;
    b.innerHTML = `<div class="card mb12"><div class="bd row gap12"><div class="yoco">yoco</div>
      <div style="flex:1"><h2>Yoco online payments</h2><p class="muted">Card, Apple Pay and Google Pay on Yoco's secure page. Yoco charges per sale; there is no monthly fee.</p></div>
      ${p === "live" ? '<span class="badge ok">Live</span>' : p === "test" ? '<span class="badge attn">Test mode</span>' : '<span class="badge crit">Not set up</span>'}</div>
      <div class="bd"><div class="kv" style="grid-template-columns:auto 1fr"><span class="muted">Mode</span><span>${p === "live" ? "Live: real money" : p === "test" ? "Test: no real money moves" : "No Yoco key yet"}</span><span class="muted">Payment confirmations</span><span>${A.S.store.webhook ? "Connected (orders are marked Paid automatically)" : "Not connected yet"}</span></div></div>
      <div class="ft" style="justify-content:flex-start"><a class="btn primary" href="https://portal.yoco.com" target="_blank" rel="noopener">${icon("ext", "s")} Open Yoco portal</a></div></div>
      <div class="card"><div class="hd"><h2>Good to know</h2></div><div class="bd"><ul style="margin:0;padding-left:18px;line-height:1.8">
        <li>Refunds are done in the Yoco portal. Then mark the order as refunded here.</li>
        <li>Payouts to your bank account and Yoco fees are in the Yoco portal.</li>
        <li>For security, the Yoco keys are not shown or changed here. They live in <span class="mono">api/config.php</span> on the hosting.</li></ul></div></div>`;
  }
  function search(b) {
    const st = A.S.settings, url = A.S.store.siteUrl || "..";
    form(b, [{ t: "Google", f: [{ k: "hide_from_search", type: "switch", l: "Hide the store from Google", h: "Turn on while the shop is still being tested. Turn off when you are live." }] }],
      `<div class="card mb12"><div class="hd"><h2>Files Google reads</h2></div><div class="bd"><div class="kv" style="grid-template-columns:auto 1fr auto;align-items:center">
        <span>Sitemap</span><span class="muted">All product pages, for Google Search Console</span><a class="btn sm" href="${esc(url)}/sitemap.xml" target="_blank" rel="noopener">Open</a>
        <span>Shopping feed</span><span class="muted">Every shirt, colour and size, for Google Merchant Center</span><a class="btn sm" href="${esc(url)}/feeds/google-merchant.xml" target="_blank" rel="noopener">Open</a></div></div></div>
      <div class="card"><div class="hd"><h2>Rebuild the shop</h2></div><div class="bd"><p class="muted">The shop rebuilds by itself every time you save a product or a price. Use this only if something looks out of date.</p></div><div class="ft" style="justify-content:flex-start"><button class="btn" id="rep">${icon("refresh", "s")} Rebuild pages, sitemap and feed now</button></div></div>`);
    $("#rep", b).onclick = async (e) => { e.target.disabled = true; try { const r = await API.call("republish"); A.toast(`Rebuilt: ${r.publish.active} products live`); } catch (er) { A.fail(er); } e.target.disabled = false; };
    void st;
  }
  function activity(b) {
    b.innerHTML = `<div class="card"><ul class="feed">${A.S.activity.map((a) => `<li><span class="avatar alt" style="width:24px;height:24px;font-size:10px;border-radius:6px">${esc(A.initials(a.by))}</span><span><b>${esc(a.by)}</b> · ${esc(a.text)}</span><span class="when">${A.when(a.at)}</span></li>`).join("") || '<li class="muted">Nothing yet.</li>'}</ul></div><p class="muted mt8" style="font-size:12px">Shows the last 60 changes. Order history is on each order's timeline.</p>`;
  }
  function account(b) {
    b.innerHTML = `<div class="card"><div class="bd row gap12"><span class="avatar lg">${esc(A.initials(A.S.user.name))}</span><div><b>${esc(A.S.user.name)}</b><div class="muted">${esc(A.S.user.email)} · ${A.S.user.role === "owner" ? "Store owner" : "Staff"}</div></div></div>
      <form class="bd" id="pw"><h3 class="mb12">Change password</h3><div class="field"><label>Current password</label><input class="in" type="password" name="current" required autocomplete="current-password"></div>
      <div class="field"><label>New password</label><input class="in" type="password" name="password" required minlength="10" autocomplete="new-password"><span class="help">At least 10 characters. A short sentence is easy to remember and hard to guess.</span></div>
      <button class="btn primary">Change password</button></form></div>`;
    $("#pw", b).onsubmit = async (e) => { e.preventDefault(); try { await API.call("password", Object.fromEntries(new FormData(e.target))); e.target.reset(); A.toast("Password changed"); } catch (er) { A.fail(er); } };
  }
  async function system(b) {
    b.innerHTML = '<div class="card"><div class="bd"><div class="sk" style="height:220px"></div></div></div>';
    if (API.demo) { b.innerHTML = `<div class="banner info">${icon("spark")}<div><b>Demo store</b>The system check runs on the real hosting. It tests PHP, file permissions, payments, email and whether private files are blocked from the internet.</div></div>`; return; }
    let r; try { r = await API.get("health"); } catch (e) { A.fail(e); return; }
    const fails = r.checks.filter((c) => c.state === "fail").length, warns = r.checks.filter((c) => c.state === "warn").length;
    const badge = (s) => s === "ok" ? '<span class="badge ok">OK</span>' : s === "warn" ? '<span class="badge attn">Check</span>' : '<span class="badge crit">Fix</span>';
    const groups = [...new Set(r.checks.map((c) => c.group))];
    b.innerHTML = `<div class="banner ${fails ? "crit" : warns ? "warn" : "ok"}">${icon(fails ? "x" : "check")}<div><b>${fails ? fails + " thing" + (fails > 1 ? "s" : "") + " must be fixed before the shop can sell" : warns ? "Ready, with " + warns + " thing" + (warns > 1 ? "s" : "") + " to check" : "Everything checks out"}</b>Run this again after any change on the hosting.</div></div>
      ${groups.map((g) => `<div class="card mb12"><div class="hd"><h2>${esc(g)}</h2></div><div class="bd" style="padding:8px 0 0"><table class="tbl"><tbody>${r.checks.filter((c) => c.group === g).map((c) => `<tr style="cursor:default"><td style="width:70px">${badge(c.state)}</td><td class="strong" style="width:34%">${esc(c.name)}</td><td class="muted">${esc(c.detail)}</td></tr>`).join("")}</tbody></table></div></div>`).join("")}
      <button class="btn" id="again">${icon("refresh", "s")} Run again</button>`;
    $("#again", b).onclick = () => system(b);
  }
  async function users(b) {
    const draw = (list) => {
      b.innerHTML = `<div class="card"><div class="hd"><h2>Staff (${list.length})</h2>${owner() ? `<button class="btn primary sm" id="add">${icon("plus", "s")} Add staff</button>` : ""}</div><div class="bd" style="padding:8px 0 0"><table class="tbl"><tbody>
        ${list.map((u) => `<tr style="cursor:default"><td><div class="row"><span class="avatar alt">${esc(A.initials(u.name))}</span><div><b>${esc(u.name)}</b>${u.id === A.S.user.id ? ' <span class="badge nodot" style="height:18px">You</span>' : ""}<div class="muted">${esc(u.email)}</div></div></div></td><td>${u.role === "owner" ? '<span class="badge dark nodot">Store owner</span>' : '<span class="badge nodot">Staff</span>'}</td><td class="muted hide-m">${u.lastLogin ? "Last login " + A.when(u.lastLogin) : "Never logged in"}</td><td class="right">${owner() && u.id !== A.S.user.id ? `<button class="btn ghost sm" data-del="${u.id}" data-n="${esc(u.name)}">Remove</button>` : ""}</td></tr>`).join("")}</tbody></table></div></div>
        <div class="banner info mt12">${icon("users")}<div><b>Owners and staff</b>Staff can manage orders, products and requests. Only owners can change settings and staff accounts.</div></div>`;
      if ($("#add", b)) $("#add", b).onclick = () => A.modal({ title: "Add staff", ok: "Add staff", body: `<div class="field"><label>Name</label><input class="in" id="n"></div><div class="field"><label>Email</label><input class="in" id="e" type="email"></div><div class="field"><label>Temporary password</label><input class="in" id="p" type="text" minlength="10"><span class="help">At least 10 characters. Give it to them in person; they can change it under Your account.</span></div><div class="field"><label>Role</label><select class="in" id="r"><option value="staff">Staff</option><option value="owner">Store owner</option></select></div>`,
        onOk: async (m) => { const r = await API.call("user_add", { name: $("#n", m).value, email: $("#e", m).value, password: $("#p", m).value, role: $("#r", m).value }); A.toast("Staff added"); draw(r.users); } });
      $$("[data-del]", b).forEach((x) => (x.onclick = async () => { if (!(await A.confirm(`Remove ${x.dataset.n}?`, "They will no longer be able to log in.", "Remove", true))) return; try { const r = await API.call("user_delete", { id: x.dataset.del }); A.toast("Staff removed"); draw(r.users); } catch (e) { A.fail(e); } }));
    };
    b.innerHTML = '<div class="card"><div class="bd"><div class="sk" style="height:120px"></div></div></div>';
    try { draw((await API.get("users")).users); } catch (e) { A.fail(e); }
  }
  function importExport(b) {
    b.innerHTML = `<div class="card mb12"><div class="hd"><h2>Products</h2></div><div class="bd"><p class="muted">Add many products at once, or change names in bulk, using a spreadsheet.</p></div><div class="ft" style="justify-content:flex-start"><a class="btn" href="#/products">${icon("upload", "s")} Import products</a><a class="btn" href="#/products">${icon("downloadI", "s")} Export products</a></div></div>
      <div class="card mb12"><div class="hd"><h2>Orders and customers</h2></div><div class="bd"><p class="muted">Download everything as a CSV file that opens in Excel or Google Sheets.</p></div><div class="ft" style="justify-content:flex-start"><a class="btn" href="#/orders">${icon("downloadI", "s")} Export orders</a><a class="btn" href="#/customers">${icon("downloadI", "s")} Export customers</a></div></div>
      <div class="card"><div class="hd"><h2>Backup</h2></div><div class="bd"><p class="muted">One file with all products, prices, orders, custom requests and settings. Keep a copy somewhere safe every month.</p></div><div class="ft" style="justify-content:flex-start"><button class="btn primary" id="bk">${icon("downloadI", "s")} Download backup</button></div></div>`;
    $("#bk", b).onclick = () => { const S = A.S; A.download(`${S.store.name.replace(/\W+/g, "-").toLowerCase()}-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), store: S.store, settings: S.settings, catalog: S.catalog, orders: S.orders, requests: S.requests }, null, 1), "application/json"); A.toast("Backup downloaded"); };
  }

  // ---------- fits, colours & prices ----------
  function fits(b) {
    let lines = JSON.parse(JSON.stringify(A.S.catalog.lines));
    const pending = {}; // blank pictures made/uploaded but not saved yet: key LINE/CODE -> {big, small, url}
    const dirty = () => owner() && A.setDirty(true, save, () => { A.setDirty(false); A.reload(); });
    const draw = () => {
      b.innerHTML = `${owner() ? "" : `<div class="banner info">${icon("lock")}<div><b>View only</b>Only the store owner can change prices and colours.</div></div>`}
        <p class="muted mb12">Every product is sold in the fits and colours switched on for it. Changes here apply to <b>all</b> products and the shop updates as soon as you save.</p>
        ${lines.map((l, li) => `<div class="card mb12"><div class="hd"><h2>${esc(l.name)}</h2><span class="muted">${l.colours.length} colours</span></div><div class="bd">
          <div class="grid3"><div class="field"><label>Name in the shop</label><input class="in" data-li="${li}" data-k="name" value="${esc(l.name)}"></div><div class="field"><label>Fabric</label><input class="in" data-li="${li}" data-k="gsm" value="${esc(l.gsm)}"></div>
          <div class="field"><label>Price</label><div class="in-wrap"><span class="pre">R</span><input class="in" type="number" min="1" step="0.01" data-li="${li}" data-k="price" value="${(l.price / 100).toFixed(2)}"></div></div></div>
          <div class="lbl mt8">Colours</div>
          ${l.colours.map((c, ci) => { const k = `${l.code}/${c.code}`; const src = pending[k] ? pending[k].url : API.img(`img/blank/${l.code}/${c.code}-sm.jpg`); return `<div class="colrow"><input type="color" value="${esc(c.hex)}" data-li="${li}" data-ci="${ci}" data-k="hex" title="Swatch colour in the shop">
            <img class="blank" src="${esc(src)}" alt="" data-blank="${li}:${ci}" title="Blank shirt picture. Click to change." onerror="this.style.opacity=.3">
            <input class="in" data-li="${li}" data-ci="${ci}" data-k="name" value="${esc(c.name)}" placeholder="Colour name">
            <input class="in c-sizes" data-li="${li}" data-ci="${ci}" data-k="sizes" value="${esc(c.sizes.join(", "))}" placeholder="Sizes, e.g. S, M, L">
            <span class="mono c-code muted">${esc(c.code)}</span>
            <button class="btn ghost icon" data-rm="${li}:${ci}" title="Remove colour">${icon("trash", "s")}</button></div>`; }).join("")}
          <button class="btn sm mt8" data-add="${li}">${icon("plus", "s")} Add colour</button></div></div>`).join("")}`;
      $$("[data-k]", b).forEach((el) => (el.oninput = () => {
        const l = lines[+el.dataset.li], k = el.dataset.k;
        if (el.dataset.ci === undefined) l[k] = k === "price" ? Math.round(parseFloat(el.value || "0") * 100) : el.value;
        else { const c = l.colours[+el.dataset.ci]; c[k] = k === "sizes" ? el.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) : el.value; }
        dirty();
      }));
      $$("[data-rm]", b).forEach((x) => (x.onclick = async () => {
        const [li, ci] = x.dataset.rm.split(":").map(Number); const l = lines[li], c = l.colours[ci];
        const used = A.S.catalog.designs.filter((d) => d.options.some((o) => o.line === l.code && o.colour === c.code)).length;
        if (!(await A.confirm(`Remove ${c.name} from ${l.name}?`, `${used} product${used === 1 ? "" : "s"} will stop selling ${l.name} in ${c.name} once you save.`, "Remove colour", true))) return;
        l.colours.splice(ci, 1); dirty(); draw();
      }));
      $$("[data-add]", b).forEach((x) => (x.onclick = () => addColour(+x.dataset.add)));
      $$("[data-blank]", b).forEach((im) => (im.onclick = () => { if (!owner()) return; const [li, ci] = im.dataset.blank.split(":").map(Number); blankDialog(lines[li], lines[li].colours[ci]); }));
      if (!owner()) $$("input,button", b).forEach((el) => (el.disabled = true));
    };
    const addColour = (li) => {
      const l = lines[li];
      A.modal({ title: `Add a colour to ${l.name}`, ok: "Add colour", body: `<div class="grid2"><div class="field"><label>Colour name</label><input class="in" id="cn" placeholder="For example: Bottle Green"></div><div class="field"><label>Code (3 letters)</label><input class="in mono" id="cc" maxlength="3" placeholder="BGR"><span class="help">Becomes part of the SKU.</span></div></div>
        <div class="grid2"><div class="field"><label>Swatch colour</label><input type="color" id="cx" value="#2f6b4c" style="width:100%;height:36px;border:0;background:none"></div><div class="field"><label>Sizes</label><input class="in" id="cs" value="${esc((l.colours[0] || { sizes: [] }).sizes.join(", "))}"></div></div>
        <p class="muted">Next you add a picture of the blank shirt in this colour. You can also make one from the swatch.</p>`,
        onOk: (m) => {
          const code = $("#cc", m).value.toUpperCase().replace(/[^A-Z0-9]/g, ""), name = $("#cn", m).value.trim();
          if (!name) throw new Error("Give the colour a name."); if (code.length !== 3) throw new Error("The code must be exactly 3 letters or numbers.");
          if (l.colours.some((c) => c.code === code)) throw new Error("That code is already used in " + l.name + ".");
          const c = { code, name, hex: $("#cx", m).value, sizes: $("#cs", m).value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) };
          if (!c.sizes.length) throw new Error("Add at least one size.");
          l.colours.push(c); dirty(); draw(); setTimeout(() => blankDialog(l, c), 200);
        } });
    };
    const blankDialog = (l, c) => {
      const k = `${l.code}/${c.code}`;
      A.modal({ title: `Blank shirt: ${l.name} ${c.name}`, ok: "Use this picture", body: `
        <p class="muted mb12">The shop puts every design on this picture. Use a square photo of the empty shirt, front on, the same size and position as the other ${esc(l.name)} blanks, on a plain light background.</p>
        <div class="grid2"><div><div class="stage" style="aspect-ratio:1"><img id="pv" src="${esc(pending[k] ? pending[k].url : API.img(`img/blank/${l.code}/${c.code}.jpg`))}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.opacity=0" alt=""></div></div>
        <div class="stack" style="gap:8px"><button class="btn" id="up">${icon("upload", "s")} Upload a photo</button><button class="btn" id="mk">${icon("palette", "s")} Make one from the swatch colour</button>
        <p class="muted" style="font-size:12px">“Make one” dyes the ${esc(l.name)} white blank in the swatch colour. Quick and good enough for most colours; a real photo looks best.</p><input type="file" id="fi" accept="image/*" hidden></div></div>`,
        onOpen: (m) => {
          let made = null;
          const show = async (canvas) => { made = canvas; $("#pv", m).src = canvas.toDataURL("image/jpeg", 0.85); $("#pv", m).style.opacity = 1; };
          $("#up", m).onclick = () => $("#fi", m).click();
          $("#fi", m).onchange = async () => { const f = $("#fi", m).files[0]; if (!f) return; const url = URL.createObjectURL(f); const im = await load(url); URL.revokeObjectURL(url); const cv = sq(im); show(cv); };
          $("#mk", m).onclick = async () => { try { show(await dye(l, c.hex)); } catch (e) { A.fail(e); } };
          m._get = () => made;
        },
        onOk: async (m) => {
          const cv = m._get(); if (!cv) throw new Error("Upload a photo or make one first.");
          const big = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9));
          const s = document.createElement("canvas"); s.width = s.height = 520; s.getContext("2d").drawImage(cv, 0, 0, 520, 520);
          const small = await new Promise((r) => s.toBlob(r, "image/jpeg", 0.82));
          const fd = new FormData(); fd.append("files[]", new File([big], `${c.code}.jpg`, { type: "image/jpeg" })); fd.append("names[]", `blank/${l.code}/${c.code}.jpg`); fd.append("files[]", new File([small], `${c.code}-sm.jpg`, { type: "image/jpeg" })); fd.append("names[]", `blank/${l.code}/${c.code}-sm.jpg`);
          await API.upload(fd);
          pending[k] = { url: URL.createObjectURL(small) }; A.toast("Blank picture saved"); draw();
        } });
    };
    const load = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Could not load the picture")); i.src = src; });
    const sq = (im) => { const c = document.createElement("canvas"); c.width = c.height = 1200; const x = c.getContext("2d"); x.fillStyle = "#f4f1ec"; x.fillRect(0, 0, 1200, 1200); const s = Math.min(1200 / im.width, 1200 / im.height); x.drawImage(im, (1200 - im.width * s) / 2, (1200 - im.height * s) / 2, im.width * s, im.height * s); return c; };
    async function dye(l, hex) {
      const base = l.colours.find((c) => c.code === "WHT") || l.colours.slice().sort((a, b) => lum(b.hex) - lum(a.hex))[0];
      const im = await load(API.img(`img/blank/${l.code}/${base.code}.jpg`));
      const c = document.createElement("canvas"); c.width = c.height = 1200; const x = c.getContext("2d"); x.drawImage(im, 0, 0, 1200, 1200);
      const d = x.getImageData(0, 0, 1200, 1200), p = d.data, bg = [p[0], p[1], p[2]];
      const t = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16));
      const W = lum(base.hex) || 230;
      for (let i = 0; i < p.length; i += 4) {
        const dist = Math.abs(p[i] - bg[0]) + Math.abs(p[i + 1] - bg[1]) + Math.abs(p[i + 2] - bg[2]);
        if (dist < 18) continue;
        const k = Math.min(1.08, (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) / W);
        const a = Math.min(1, (dist - 18) / 30);
        for (let j = 0; j < 3; j++) p[i + j] = p[i + j] * (1 - a) + Math.min(255, t[j] * k) * a;
      }
      x.putImageData(d, 0, 0); return c;
    }
    const lum = (h) => { const n = parseInt(String(h).slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
    async function save() {
      for (const l of lines) { if (!l.name.trim()) throw new Error("Every fit needs a name."); if (!(l.price >= 100)) throw new Error(`Check the price of ${l.name}.`); for (const c of l.colours) if (!c.sizes.length) throw new Error(`${l.name} ${c.name} needs at least one size.`); }
      const r = await API.call("lines_save", { lines });
      A.S.catalog = r.catalog; A.setDirty(false); A.toast("Fits, colours and prices saved. The shop is updated."); A.reload();
    }
    draw();
  }
})();
