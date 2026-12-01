/* Orders, customers and custom design requests. */
(function () {
  "use strict";
  const A = window.A, { $, $$, esc, icon } = A;
  const wa = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "27" + d.slice(1); return d.length >= 10 ? "https://wa.me/" + d : ""; };
  const addr = (c) => [c.address, c.suburb, `${c.city} ${c.postcode}`.trim(), "South Africa"].filter(Boolean).join("\n");
  const PAGE = 50;

  // ================================================================ ORDERS LIST
  const TABS = [
    ["all", "All", (o) => !o.archived && !A.isAbandoned(o)],
    ["unfulfilled", "Unfulfilled", (o) => A.isOpen(o) && o.fulfillment === "unfulfilled"],
    ["production", "In production", (o) => A.isOpen(o) && o.fulfillment === "in_production"],
    ["unpaid", "Payment pending", (o) => o.status === "AWAITING PAYMENT" && !A.isAbandoned(o)],
    ["fulfilled", "Fulfilled", (o) => !o.archived && o.fulfillment === "fulfilled"],
    ["abandoned", "Abandoned checkouts", (o) => A.isAbandoned(o)],
    ["archived", "Archived", (o) => o.archived],
  ];
  A.pages.orders = (v, parts, q) => {
    if (parts[0]) return orderPage(v, parts[0]);
    const tab = TABS.find((t) => t[0] === q.tab) || TABS[0];
    let page = +(q.p || 1), search = q.q || "", sort = q.sort || "new";
    const sel = new Set();
    v.innerHTML = `<div class="page wide">
      <div class="ph"><h1>Orders</h1><div class="acts"><button class="btn" id="exp">${icon("downloadI", "s")} Export</button><a class="btn primary" href="${esc(A.S.store.siteUrl || "..")}/" target="_blank" rel="noopener">${icon("store", "s")} Open shop</a></div></div>
      ${ordersSummary()}
      <div class="card"><div class="tabs">${TABS.map(([k, l, f]) => `<button data-t="${k}" class="${k === tab[0] ? "on" : ""}">${l}<span class="n">${A.S.orders.filter(f).length || ""}</span></button>`).join("")}</div>
        <div class="toolbar"><div class="in-wrap">${icon("search", "s")}<input class="in" id="q" placeholder="Search by order number, customer name, email or design" value="${esc(search)}"></div>
          <select class="in" id="sort" style="width:auto"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="hi">Highest total</option><option value="lo">Lowest total</option></select></div>
        <div id="bulk"></div><div id="list"></div></div></div>`;
    $("#sort", v).value = sort;
    const filtered = () => {
      const s = search.toLowerCase();
      let rows = A.S.orders.filter(tab[2]).filter((o) => !s || o.orderId.toLowerCase().includes(s) || o.customer.name.toLowerCase().includes(s) || o.customer.email.toLowerCase().includes(s) || o.items.some((i) => i.label.toLowerCase().includes(s)) || (o.tags || []).some((t) => t.toLowerCase().includes(s)));
      if (sort === "old") rows = rows.slice().reverse(); if (sort === "hi") rows = rows.slice().sort((a, b) => b.total - a.total); if (sort === "lo") rows = rows.slice().sort((a, b) => a.total - b.total);
      return rows;
    };
    const draw = () => {
      const rows = filtered(), pages = Math.max(1, Math.ceil(rows.length / PAGE)); page = Math.min(page, pages);
      const shown = rows.slice((page - 1) * PAGE, page * PAGE);
      $("#list", v).innerHTML = shown.length ? `<table class="tbl"><thead><tr><th class="ck"><input type="checkbox" id="all" aria-label="Select all"></th><th>Order</th><th>Date</th><th>Customer</th><th class="right">Total</th><th class="hide-m">Payment status</th><th class="hide-m">Fulfilment status</th><th class="hide-m">Items</th><th class="hide-m">Delivery</th></tr></thead><tbody>
        ${shown.map((o) => `<tr data-id="${o.orderId}" class="${sel.has(o.orderId) ? "sel" : ""}"><td class="ck"><input type="checkbox" ${sel.has(o.orderId) ? "checked" : ""} aria-label="Select"></td>
          <td class="strong nowrap">${esc(o.orderId)} ${o.note ? `<span title="${esc(o.note)}" class="subtle">${icon("note", "s")}</span>` : ""}</td><td class="nowrap">${A.when(o.createdAt)}</td>
          <td>${esc(o.customer.name)}${(o.tags || []).map((t) => ` <span class="badge nodot" style="height:18px;font-size:11px">${esc(t)}</span>`).join("")}</td><td class="right nowrap">${A.R(o.total)}</td>
          <td class="hide-m">${A.payBadge(o)}</td><td class="hide-m">${A.fulBadge(o)}</td><td class="hide-m nowrap">${A.itemCount(o)} item${A.itemCount(o) > 1 ? "s" : ""}</td><td class="hide-m nowrap muted">${o.delivery ? "Courier" : "Free courier"}</td></tr>`).join("")}
        </tbody></table>${pages > 1 ? `<div class="pager"><button class="btn icon sm" id="pv" ${page < 2 ? "disabled" : ""}>${icon("back", "s")}</button>Page ${page} of ${pages}<button class="btn icon sm" id="nx" ${page >= pages ? "disabled" : ""}>${icon("next", "s")}</button></div>` : ""}`
        : `<div class="empty"><div class="art"></div><h3>${search ? "No orders found" : tab[0] === "unfulfilled" ? "All caught up" : "No orders here yet"}</h3><p>${search ? "Try another search." : tab[0] === "unfulfilled" ? "Every paid order has been sent or is being printed." : "When customers order on the shop they show up here."}</p></div>`;
      $$("tbody tr", v).forEach((tr) => tr.onclick = (e) => {
        if (e.target.type === "checkbox") { e.target.checked ? sel.add(tr.dataset.id) : sel.delete(tr.dataset.id); tr.classList.toggle("sel", e.target.checked); bulk(); return; }
        location.hash = "#/orders/" + tr.dataset.id;
      });
      const all = $("#all", v); if (all) all.onclick = () => { shown.forEach((o) => (all.checked ? sel.add(o.orderId) : sel.delete(o.orderId))); draw(); bulk(); };
      if ($("#pv", v)) $("#pv", v).onclick = () => { page--; draw(); };
      if ($("#nx", v)) $("#nx", v).onclick = () => { page++; draw(); };
    };
    const bulk = () => {
      $("#bulk", v).innerHTML = sel.size ? `<div class="bulkbar"><b>${sel.size} selected</b><button class="btn sm" data-b="production">Mark as in production</button><button class="btn sm" data-b="slips">${icon("print", "s")} Packing slips</button><button class="btn sm" data-b="${tab[0] === "archived" ? "unarchive" : "archive"}">${tab[0] === "archived" ? "Unarchive" : "Archive"}</button><button class="btn sm" data-b="export">Export</button><button class="btn plain sm" data-b="clear">Clear</button></div>` : "";
      $$("[data-b]", v).forEach((b) => b.onclick = async () => {
        const ids = [...sel], op = b.dataset.b;
        if (op === "clear") { sel.clear(); draw(); bulk(); return; }
        if (op === "export") return exportOrders(A.S.orders.filter((o) => sel.has(o.orderId)));
        if (op === "slips") return slips(A.S.orders.filter((o) => sel.has(o.orderId)));
        b.disabled = true;
        try { for (const id of ids) { const r = await API.call("order_update", { id, op }); replace(r.order); } A.toast(`${ids.length} order${ids.length > 1 ? "s" : ""} updated`); sel.clear(); A.navRender(); A.reload(); }
        catch (e) { A.fail(e); b.disabled = false; }
      });
    };
    $$(".tabs button", v).forEach((b) => (b.onclick = () => (location.hash = "#/orders?tab=" + b.dataset.t)));
    $("#q", v).oninput = A.debounce((e) => { search = e.target.value; page = 1; draw(); }, 150);
    $("#sort", v).onchange = (e) => { sort = e.target.value; draw(); };
    $("#exp", v).onclick = () => exportOrders(filtered());
    draw();
  };
  function ordersSummary() {
    const S = A.S, today = new Date(); today.setHours(0, 0, 0, 0);
    const t = S.orders.filter((o) => new Date(o.createdAt) >= today);
    const cell = (k, val) => `<div class="kpi"><span class="k">${k}</span><div class="v" style="font-size:18px">${val}</div></div>`;
    return `<div class="card mb12"><div class="kpis">${cell("Orders today", t.filter(A.counts).length)}${cell("Sales today", A.R(t.filter(A.counts).reduce((s, o) => s + o.total, 0)))}${cell("Waiting to be sent", S.orders.filter(A.isOpen).length)}${cell("Sent in the last 7 days", S.orders.filter((o) => o.fulfilledAt && Date.now() - new Date(o.fulfilledAt) < 7 * 864e5).length)}</div></div>`;
  }
  const replace = (o) => { const i = A.S.orders.findIndex((x) => x.orderId === o.orderId); if (i >= 0) A.S.orders[i] = o; };
  function exportOrders(list) {
    const rows = [["Order", "Created", "Payment status", "Fulfilment", "Customer", "Email", "Phone", "Address", "Suburb", "City", "Postcode", "SKU", "Item", "Qty", "Unit price", "Subtotal", "Delivery", "Total", "Courier", "Tracking", "Tags", "Note"]];
    list.forEach((o) => o.items.forEach((it, i) => rows.push([o.orderId, o.createdAt.replace("T", " ").slice(0, 16), o.status, o.fulfillment, o.customer.name, o.customer.email, o.customer.phone, o.customer.address, o.customer.suburb, o.customer.city, o.customer.postcode,
      it.sku, it.label, it.qty, (it.price / 100).toFixed(2), i ? "" : (o.subtotal / 100).toFixed(2), i ? "" : (o.delivery / 100).toFixed(2), i ? "" : (o.total / 100).toFixed(2), o.tracking ? o.tracking.courier : "", o.tracking ? o.tracking.number : "", (o.tags || []).join("; "), o.note || ""])));
    A.download(`orders-${new Date().toISOString().slice(0, 10)}.csv`, A.csv(rows));
    A.toast(`Exported ${list.length} order${list.length === 1 ? "" : "s"}`);
  }
  function slips(list) {
    const S = A.S, w = window.open("", "_blank");
    if (!w) return A.toast("Your browser blocked the print window. Allow pop-ups for this site.", true);
    const one = (o) => `<section><header><div><img src="${location.origin}${location.pathname.replace(/admin\/.*$/, "")}img/brand/logo-sm.png" alt=""><h1>${esc(S.store.name)}</h1></div><div class="r"><b>Order ${esc(o.orderId)}</b><br>${A.date(o.createdAt)}</div></header>
      <div class="two"><div><h3>Ship to</h3><p>${esc(o.customer.name)}<br>${esc(addr(o.customer)).replace(/\n/g, "<br>")}<br>${esc(o.customer.phone)}</p></div><div><h3>Notes</h3><p>${esc(o.customer.notes || "None")}</p></div></div>
      <table><thead><tr><th>Item</th><th>SKU</th><th>Qty</th></tr></thead><tbody>${o.items.map((i) => `<tr><td>${esc(i.label)}</td><td>${esc(i.sku)}</td><td>${i.qty}</td></tr>`).join("")}</tbody></table>
      <footer>Thank you for shopping with ${esc(S.store.name)}. ${esc(S.store.tagline || "")}</footer></section>`;
    w.document.write(`<!doctype html><title>Packing slips</title><style>body{font:13px/1.5 system-ui,sans-serif;color:#1a1a1a;margin:0}section{padding:32px 40px;page-break-after:always;max-width:760px;margin:auto}header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1a1a1a;padding-bottom:12px}header div{display:flex;gap:10px;align-items:center}header img{width:44px}h1{font-size:20px;margin:0}.r{text-align:right;display:block}.two{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:20px 0}h3{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#616161;margin:0 0 4px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #ddd}th{font-size:11px;text-transform:uppercase;color:#616161}footer{margin-top:28px;color:#616161;text-align:center}</style>${list.map(one).join("")}<script>onload=()=>print()<\/script>`);
    w.document.close();
  }

  // ================================================================ ORDER DETAIL
  async function orderPage(v, id) {
    let o = A.S.orders.find((x) => x.orderId === id);
    if (!o) { v.innerHTML = `<div class="page"><div class="card empty"><div class="art"></div><h3>Order not found</h3><p><a href="#/orders">Back to orders</a></p></div></div>`; return; }
    const list = A.S.orders.filter((x) => !x.archived || x === o);
    const idx = list.indexOf(o);
    const run = async (op, data, msg) => {
      try { const r = await API.call("order_update", { id: o.orderId, op, data }); replace(r.order); o = r.order; if (msg) A.toast(msg); A.navRender(); draw(); return r; }
      catch (e) { A.fail(e); throw e; }
    };
    const draw = () => {
      if (!o.events || !o.events.length) { // orders from before the admin existed: rebuild a basic timeline
        o.events = [{ at: o.createdAt, by: "Shop", type: "created", text: "Customer started checkout on the online store." }];
        if (o.paidAt) o.events.push({ at: o.paidAt, by: "Yoco", type: "paid", text: `Payment of ${A.R(o.total)} was confirmed by Yoco.` });
      }
      const c = o.customer, cust = A.customers().find((x) => x.email === c.email.toLowerCase());
      const paid = A.isPaid(o), cancelled = /CANCEL/.test(o.status);
      const byDay = {}; o.events.slice().reverse().forEach((e) => { const k = A.date(e.at); (byDay[k] = byDay[k] || []).push(e); });
      v.innerHTML = `<div class="page">
        <div class="ph"><button class="back" onclick="location.hash='#/orders'" aria-label="Back">${icon("back")}</button>
          <h1>${esc(o.orderId)} ${A.payBadge(o)} ${A.fulBadge(o)} ${o.archived ? '<span class="badge nodot">Archived</span>' : ""}</h1>
          <div class="acts"><button class="btn" id="print">${icon("print", "s")} Print packing slip</button><button class="btn" id="more">More actions ${icon("down", "s")}</button>
            <div class="btn-group"><button class="btn icon" id="prev" ${idx <= 0 ? "disabled" : ""} aria-label="Newer order">${icon("back", "s")}</button><button class="btn icon" id="next" ${idx >= list.length - 1 ? "disabled" : ""} aria-label="Older order">${icon("next", "s")}</button></div></div>
          <div class="meta">${A.date(o.createdAt, true)} from the Online Store${o.mode === "test" ? " · <b>Yoco test payment</b>" : ""}</div></div>
        ${/^PAID - /.test(o.status) ? `<div class="banner crit">${icon("cash")}<div><b>Check this payment in Yoco</b>The amount Yoco received did not match the order total. Compare it in the Yoco portal before you send anything.</div></div>` : ""}
        ${o.status === "AWAITING PAYMENT" ? `<div class="banner warn">${icon("clock")}<div><b>${A.isAbandoned(o) ? "This checkout was never paid" : "Waiting for payment"}</b>${A.isAbandoned(o) ? "The customer started checkout but did not finish paying on Yoco. Do not send anything. You can email them to help them finish." : "The customer is busy paying on Yoco. This page updates when the payment is confirmed."}</div></div>` : ""}
        <div class="layout"><div class="stack">
          <div class="card"><div class="bd"><div class="fbox"><div class="fh">${A.fulBadge(o)}<span class="muted">${o.items.length} line${o.items.length > 1 ? "s" : ""} · ${A.itemCount(o)} shirt${A.itemCount(o) > 1 ? "s" : ""}</span>${o.tracking && o.tracking.number ? `<span style="margin-left:auto" class="muted">${icon("truck", "s")} ${esc(o.tracking.courier)} · ${o.tracking.url ? `<a href="${esc(o.tracking.url)}" target="_blank" rel="noopener">${esc(o.tracking.number)}</a>` : esc(o.tracking.number)}</span>` : ""}</div><div class="fb">
            ${o.items.map((it) => { const p = A.parseSku(it.sku); return `<div class="li"><img src="${esc(A.itemImg(it))}" alt="" onerror="this.src='../img/brand/logo-sm.png'"><div class="nm"><b>${esc(it.label.split(" · ")[0])}</b><span class="muted">${esc(it.label.split(" · ").slice(1).join(" / "))}</span><div class="subtle mono">SKU ${esc(it.sku)}</div></div><span class="qty">${A.R(it.price)} × ${it.qty}</span><b class="nowrap" style="width:90px;text-align:right">${A.R(it.price * it.qty)}</b></div>`; }).join("")}
            </div></div></div>
            ${paid && !cancelled ? `<div class="ft">${o.fulfillment === "unfulfilled" ? `<button class="btn" id="prod">${icon("print", "s")} Mark as in production</button>` : ""}${o.fulfillment !== "fulfilled" ? `<button class="btn primary" id="ful">${icon("truck", "s")} Fulfil items</button>` : `<button class="btn" id="unful">Undo fulfilment</button><button class="btn" id="track">Edit tracking</button>`}</div>` : ""}</div>
          <div class="card"><div class="hd"><h2>${paid ? '<span class="badge">Paid</span>' : A.payBadge(o)}</h2></div><div class="bd"><div class="kv k3">
            <span>Subtotal</span><span class="muted">${A.itemCount(o)} item${A.itemCount(o) > 1 ? "s" : ""}</span><span class="right">${A.R(o.subtotal)}</span>
            <span>Delivery</span><span class="muted">${o.delivery ? "Courier" : "Free courier"}</span><span class="right">${A.R(o.delivery)}</span>
            <span class="tot">Total</span><span></span><span class="right tot">${A.R(o.total)}</span><hr>
            <span>Paid by customer</span><span class="muted">${o.paidManually ? "Marked by hand" : paid ? "Card via Yoco" : ""}</span><span class="right">${A.R(paid ? o.total : 0)}</span>
          </div></div>${!paid && !cancelled ? `<div class="ft"><button class="btn" id="paid">${icon("cash", "s")} Mark as paid</button></div>` : ""}</div>
                    <div><h2 class="mb8" style="margin-top:8px">Timeline</h2>
            <div class="compose"><span class="avatar">${esc(A.initials(A.S.user.name))}</span><div class="card"><textarea id="cmt" placeholder="Leave a comment (only staff see this)"></textarea><div class="cf"><button class="btn sm" id="post">Post</button></div></div></div>
            <div class="timeline">${Object.entries(byDay).map(([d, evs]) => `<div class="tl-day">${d}</div>` + evs.map((e) => `<div class="tl ${e.type}"><div class="tw"><div class="txt">${esc(e.text)}${e.type === "comment" ? "" : ""}<div class="subtle" style="font-size:11.5px">${esc(e.by || "")}</div></div><span class="when">${new Date(e.at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}</span></div></div>`).join("")).join("")}</div>
          </div>
        </div>
        <div class="stack">
          <div class="card"><div class="hd"><h2>Notes</h2><button class="btn plain sm" id="editNote">Edit</button></div><div class="bd">${o.note ? `<p style="white-space:pre-wrap">${esc(o.note)}</p>` : '<p class="muted">No notes from staff</p>'}${c.notes ? `<div class="lbl mt12">From the customer</div><p style="white-space:pre-wrap">${esc(c.notes)}</p>` : ""}</div></div>
          <div class="card"><div class="hd"><h2>Customer</h2></div><div class="bd">
            <a href="#/customers/${encodeURIComponent(c.email.toLowerCase())}" class="strong">${esc(c.name)}</a><div class="muted">${cust ? cust.orders.length + " order" + (cust.orders.length > 1 ? "s" : "") : ""}</div></div>
            <div class="bd"><div class="lbl">Contact information</div>
              <div class="row sb"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a><button class="copy" data-copy="${esc(c.email)}" title="Copy">${icon("copy", "s")}</button></div>
              <div class="row sb mt8"><span>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '<span class="muted">No phone number</span>'}</span>${wa(c.phone) ? `<a class="btn sm" href="${wa(c.phone)}?text=${encodeURIComponent(`Hi ${c.name.split(" ")[0]}, this is ${A.S.store.name} about your order ${o.orderId}.`)}" target="_blank" rel="noopener">${icon("chat", "s")} WhatsApp</a>` : ""}</div>
              <button class="btn sm mt12" id="mail">${icon("mail", "s")} Email customer</button></div>
            <div class="bd"><div class="row sb"><div class="lbl">Shipping address</div><button class="copy" data-copy="${esc(c.name + "\n" + addr(c) + "\n" + c.phone)}" title="Copy address">${icon("copy", "s")}</button></div>
              <p class="addr">${esc(c.name)}\n${esc(addr(c))}</p><a class="mt8" style="display:inline-flex;gap:4px;align-items:center" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr(c).replace(/\n/g, ", "))}">${icon("pin", "s")} View map</a></div></div>
          <div class="card"><div class="hd"><h2>Tags</h2><button class="btn plain sm" id="editTags">Manage</button></div><div class="bd">${(o.tags || []).length ? (o.tags || []).map((t) => `<span class="badge nodot" style="margin:0 4px 4px 0">${esc(t)}</span>`).join("") : '<span class="muted">No tags</span>'}</div></div>
          <div class="card"><div class="hd"><h2>Payment details</h2></div><div class="bd"><div class="kv" style="grid-template-columns:auto 1fr;font-size:12.5px">
            <span class="muted">Yoco checkout</span><span class="mono" style="word-break:break-all">${esc(o.checkoutId || "-")}</span>
            <span class="muted">Payment ID</span><span class="mono" style="word-break:break-all">${esc(o.paymentId || "-")}</span>
            <span class="muted">Paid at</span><span>${o.paidAt ? A.date(o.paidAt, true) : "-"}</span></div>
            <a class="btn sm mt12" href="https://portal.yoco.com" target="_blank" rel="noopener">${icon("ext", "s")} Open Yoco portal</a></div></div>
        </div></div></div>`;
      $$("[data-copy]", v).forEach((b) => (b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy).then(() => A.toast("Copied")); }));
      $("#print", v).onclick = () => slips([o]);
      $("#prev", v).onclick = () => (location.hash = "#/orders/" + list[idx - 1].orderId);
      $("#next", v).onclick = () => (location.hash = "#/orders/" + list[idx + 1].orderId);
      if ($("#prod", v)) $("#prod", v).onclick = () => run("production", {}, "Marked as in production");
      if ($("#ful", v)) $("#ful", v).onclick = () => fulfil(o, run);
      if ($("#track", v)) $("#track", v).onclick = () => fulfil(o, run);
      if ($("#unful", v)) $("#unful", v).onclick = async () => { if (await A.confirm("Undo fulfilment?", "The order goes back to Unfulfilled. The customer is not emailed.", "Undo fulfilment")) run("unfulfil", {}, "Fulfilment undone"); };
      if ($("#paid", v)) $("#paid", v).onclick = () => A.modal({ title: "Mark as paid", size: "sm", ok: "Mark as paid", body: `<p class="mb12">Use this only when the customer paid another way, for example by EFT or cash. Card payments through Yoco are marked automatically.</p><div class="field"><label>How did they pay?</label><select class="in" id="pm"><option>EFT</option><option>Cash</option><option>Card machine</option><option>SnapScan</option><option>Other</option></select></div>`, onOk: (m) => run("mark_paid", { method: $("#pm", m).value }, "Order marked as paid") });
      $("#post", v).onclick = async () => { const t = $("#cmt", v).value.trim(); if (!t) return; await run("comment", { text: t }, "Comment posted"); };
      $("#editNote", v).onclick = () => A.modal({ title: "Edit note", body: `<textarea class="in" id="nt" rows="5" placeholder="Only staff see this note">${esc(o.note || "")}</textarea>`, onOk: (m) => run("note", { note: $("#nt", m).value }, "Note saved") });
      $("#editTags", v).onclick = () => {
        const known = [...new Set(A.S.orders.flatMap((x) => x.tags || []).concat(["Gift", "Wholesale", "Repeat buyer", "Market day", "Rush"]))];
        A.modal({ title: "Manage tags", body: `<div class="field"><label>Tags</label><input class="in" id="tg" value="${esc((o.tags || []).join(", "))}" placeholder="Separate tags with commas"></div><div class="tagsel">${known.map((t) => `<span class="badge nodot" data-t="${esc(t)}">+ ${esc(t)}</span>`).join("")}</div>`,
          onOpen: (m) => $$("[data-t]", m).forEach((b) => (b.onclick = () => { const i = $("#tg", m); const cur = i.value.split(",").map((s) => s.trim()).filter(Boolean); if (!cur.includes(b.dataset.t)) cur.push(b.dataset.t); i.value = cur.join(", "); })),
          onOk: (m) => run("tags", { tags: $("#tg", m).value.split(",").map((s) => s.trim()).filter(Boolean) }, "Tags saved") });
      };
      $("#mail", v).onclick = () => A.modal({ title: "Email " + c.name, body: `<div class="field"><label>Subject</label><input class="in" id="ms" value="Your ${esc(A.S.store.name)} order ${esc(o.orderId)}"></div><div class="field"><label>Message</label><textarea class="in" id="mm" rows="8">Hi ${esc(c.name.split(" ")[0])},\n\n\n\nKind regards\n${esc(A.S.store.name)}</textarea><span class="help">Sent from the shop's email address. Replies come to ${esc(A.S.settings.owner_email)}.</span></div>`, ok: "Send email",
        onOk: (m) => run("email_customer", { subject: $("#ms", m).value, text: $("#mm", m).value }, "Email sent") });
      $("#more", v).onclick = (e) => A.menu(e.currentTarget, [
        ...(o.status === "PAID" ? [{ label: "Mark as refunded", icon: "cash", run: async () => { if (await A.confirm("Mark as refunded?", "This only changes the status here. Do the actual refund in the Yoco portal first.", "Mark as refunded")) run("refunded", {}, "Marked as refunded"); } }] : []),
        ...(!cancelled ? [{ label: "Cancel order", icon: "x", danger: true, run: () => A.modal({ title: "Cancel order " + o.orderId, ok: "Cancel order", okClass: "danger", cancel: "Keep order", body: `<p class="mb12">${paid ? "This order is paid. Cancelling does <b>not</b> refund the money: refund it in the Yoco portal." : "The customer has not paid, so there is nothing to refund."}</p><div class="field"><label>Reason (optional)</label><input class="in" id="rs" placeholder="For example: customer asked to cancel"></div>`, onOk: (m) => run("cancel", { reason: $("#rs", m).value }, "Order cancelled") }) }] : []),
        { label: o.archived ? "Unarchive" : "Archive", icon: "archive", run: () => run(o.archived ? "unarchive" : "archive", {}, o.archived ? "Order unarchived" : "Order archived") },
        { label: "Export this order", icon: "downloadI", run: () => exportOrders([o]) },
      ]);
    };
    draw();
  }
  function fulfil(o, run) {
    const t = o.tracking || {};
    const couriers = A.S.settings.couriers || [];
    return A.modal({ title: o.fulfillment === "fulfilled" ? "Edit tracking" : "Fulfil items", ok: o.fulfillment === "fulfilled" ? "Save" : "Fulfil items", body: `
      <div class="fbox mb12"><div class="fb">${o.items.map((it) => `<div class="li"><img src="${esc(A.itemImg(it))}" alt=""><div class="nm"><b>${esc(it.label.split(" · ")[0])}</b><span class="muted">${esc(it.label.split(" · ").slice(1).join(" / "))}</span></div><span class="qty">× ${it.qty}</span></div>`).join("")}</div></div>
      <div class="grid2"><div class="field"><label>Courier</label><select class="in" id="cr">${couriers.map((c) => `<option ${c === t.courier ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="">Other / none</option></select></div>
      <div class="field"><label>Tracking number</label><input class="in" id="tn" value="${esc(t.number || "")}" placeholder="Optional"></div></div>
      <div class="field"><label>Tracking link</label><input class="in" id="tu" type="url" value="${esc(t.url || "")}" placeholder="https://… (optional; paste the link from the courier)"></div>
      <label class="check mt12"><input type="checkbox" id="nf" checked> <span><b>Send shipping details to the customer now</b><br><span class="muted">${esc(o.customer.email)} gets an email with the courier and tracking number.</span></span></label>`,
      onOk: (m) => run("fulfil", { courier: $("#cr", m).value, number: $("#tn", m).value, url: $("#tu", m).value, notify: $("#nf", m).checked }).then((r) => { A.toast(r.mailed ? "Fulfilled and customer emailed" : "Order fulfilled"); }) });
  }

  // ================================================================ CUSTOMERS
  A.pages.customers = (v, parts) => {
    if (parts[0]) return customerPage(v, parts[0]);
    const all = A.customers();
    let search = "";
    v.innerHTML = `<div class="page wide"><div class="ph"><h1>Customers</h1><div class="acts"><button class="btn" id="exp">${icon("downloadI", "s")} Export</button></div></div>
      <div class="card mb12"><div class="kpis">
        <div class="kpi"><span class="k">Customers</span><div class="v">${all.length}</div></div>
        <div class="kpi"><span class="k">Bought more than once</span><div class="v">${all.filter((c) => c.orders.filter(A.counts).length > 1).length}</div></div>
        <div class="kpi"><span class="k">Average spend</span><div class="v">${A.R(all.length ? all.reduce((s, c) => s + c.spent, 0) / all.length : 0)}</div></div>
        <div class="kpi"><span class="k">New in the last 30 days</span><div class="v">${all.filter((c) => Date.now() - new Date(c.first) < 30 * 864e5).length}</div></div></div></div>
      <div class="card"><div class="toolbar"><div class="in-wrap">${icon("search", "s")}<input class="in" id="q" placeholder="Search customers by name, email, phone or city"></div></div><div id="list"></div></div></div>`;
    const draw = () => {
      const s = search.toLowerCase();
      const rows = all.filter((c) => !s || [c.name, c.email, c.phone, c.city].some((x) => String(x || "").toLowerCase().includes(s)));
      $("#list", v).innerHTML = rows.length ? `<table class="tbl"><thead><tr><th>Customer name</th><th class="hide-m">Email</th><th class="hide-m">Location</th><th class="right">Orders</th><th class="right">Amount spent</th><th class="hide-m">Last order</th></tr></thead><tbody>
        ${rows.map((c) => `<tr data-h="#/customers/${encodeURIComponent(c.email)}"><td><div class="row"><span class="avatar" style="width:28px;height:28px;background:linear-gradient(135deg,#d8e6dc,#a9c7b3)">${esc(A.initials(c.name))}</span><span class="strong">${esc(c.name)}</span></div></td><td class="hide-m">${esc(c.email)}</td><td class="hide-m">${esc(c.city)}</td><td class="right">${c.orders.length}</td><td class="right strong">${A.R(c.spent)}</td><td class="hide-m">${A.when(c.last)}</td></tr>`).join("")}</tbody></table>`
        : `<div class="empty"><div class="art"></div><h3>${search ? "No customers found" : "No customers yet"}</h3><p>Customers are added automatically when they order.</p></div>`;
      $$("tr[data-h]", v).forEach((r) => (r.onclick = () => (location.hash = r.dataset.h)));
    };
    $("#q", v).oninput = A.debounce((e) => { search = e.target.value; draw(); }, 150);
    $("#exp", v).onclick = () => A.download("customers.csv", A.csv([["Name", "Email", "Phone", "Address", "Suburb", "City", "Postcode", "Orders", "Amount spent", "First order", "Last order"], ...all.map((c) => [c.name, c.email, c.phone, c.customer.address, c.customer.suburb, c.city, c.customer.postcode, c.orders.length, (c.spent / 100).toFixed(2), c.first.slice(0, 10), c.last.slice(0, 10)])]));
    draw();
  };
  function customerPage(v, email) {
    const c = A.customers().find((x) => x.email === email.toLowerCase());
    if (!c) { v.innerHTML = `<div class="page"><div class="card empty"><h3>Customer not found</h3><p><a href="#/customers">Back to customers</a></p></div></div>`; return; }
    const paid = c.orders.filter(A.counts);
    v.innerHTML = `<div class="page"><div class="ph"><button class="back" onclick="location.hash='#/customers'">${icon("back")}</button><h1><span class="avatar lg" style="background:linear-gradient(135deg,#d8e6dc,#a9c7b3)">${esc(A.initials(c.name))}</span>${esc(c.name)}</h1><div class="meta" style="padding-left:92px;margin-top:-18px">${esc(c.city)} · Customer since ${A.date(c.first)}</div></div>
      <div class="layout"><div class="stack">
        <div class="card"><div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi"><span class="k">Amount spent</span><div class="v">${A.R(c.spent)}</div></div><div class="kpi"><span class="k">Orders</span><div class="v">${c.orders.length}</div></div><div class="kpi"><span class="k">Average order</span><div class="v">${A.R(paid.length ? c.spent / paid.length : 0)}</div></div></div></div>
        <div class="card"><div class="hd"><h2>Orders</h2></div><div class="bd" style="padding:8px 0 0"><table class="tbl"><tbody>${c.orders.map((o) => `<tr data-h="#/orders/${o.orderId}"><td class="strong">${esc(o.orderId)}<div class="muted" style="font-weight:400">${A.date(o.createdAt, true)}</div></td><td>${A.payBadge(o)}</td><td>${A.fulBadge(o)}</td><td class="right strong">${A.R(o.total)}</td></tr>
          <tr data-h="#/orders/${o.orderId}"><td colspan="4" style="padding-top:0"><div class="row wrap">${o.items.map((it) => `<img class="thumb" src="${esc(A.itemImg(it))}" alt="" title="${esc(it.label)}">`).join("")}</div></td></tr>`).join("")}</tbody></table></div></div>
      </div><div class="stack">
        <div class="card"><div class="hd"><h2>Contact</h2></div><div class="bd"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a><div class="mt8">${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '<span class="muted">No phone number</span>'}</div>
          <div class="row mt12">${wa(c.phone) ? `<a class="btn sm" href="${wa(c.phone)}" target="_blank" rel="noopener">${icon("chat", "s")} WhatsApp</a>` : ""}<a class="btn sm" href="mailto:${esc(c.email)}">${icon("mail", "s")} Email</a></div></div>
          <div class="bd"><div class="lbl">Default address</div><p class="addr">${esc(addr(c.customer))}</p></div></div>
      </div></div></div>`;
    $$("tr[data-h]", v).forEach((r) => (r.onclick = () => (location.hash = r.dataset.h)));
  }

  // ================================================================ CUSTOM REQUESTS
  const RQ = { new: ["New", "attn"], quoted: ["Quote sent", "info"], approved: ["Approved", "ok"], in_production: ["In production", "info"], done: ["Done", ""], declined: ["Declined", "crit"] };
  const rqBadge = (s) => `<span class="badge ${RQ[s] ? RQ[s][1] : ""}">${esc(RQ[s] ? RQ[s][0] : s)}</span>`;
  A.pages.requests = (v, parts, q) => {
    if (parts[0]) return requestPage(v, parts[0]);
    const tab = q.tab || "open";
    const open = (r) => !["done", "declined"].includes(r.status);
    const rows = A.S.requests.filter((r) => (tab === "open" ? open(r) : tab === "closed" ? !open(r) : true));
    v.innerHTML = `<div class="page wide"><div class="ph"><h1>Custom design requests</h1><div class="acts"><a class="btn" href="${esc(A.S.store.siteUrl || "..")}/options.html#custom" target="_blank" rel="noopener">${icon("ext", "s")} See the request form</a></div></div>
      <div class="card"><div class="tabs">${[["open", "Open"], ["closed", "Done & declined"], ["all", "All"]].map(([k, l]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>
      ${rows.length ? `<table class="tbl"><thead><tr><th>Request</th><th>Customer</th><th class="hide-m">What they want</th><th class="hide-m">Qty</th><th>Status</th><th class="hide-m">Received</th></tr></thead><tbody>
        ${rows.map((r) => `<tr data-h="#/requests/${r.ref}"><td class="strong nowrap">${esc(r.ref)}</td><td>${esc(r.name)}<div class="muted" style="font-size:12px">${esc(r.email)}</div></td><td class="hide-m" style="max-width:360px"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.idea || "(pictures only)")}</div><div class="muted" style="font-size:12px">${[r.fit, r.colour].filter(Boolean).map(esc).join(" · ")} ${r.files && r.files.length ? `· ${icon("image", "s")} ${r.files.length}` : ""}</div></td><td class="hide-m">${r.qty || ""}</td><td>${rqBadge(r.status)}</td><td class="hide-m nowrap">${A.when(r.receivedAt)}</td></tr>`).join("")}</tbody></table>`
        : `<div class="empty"><div class="art"></div><h3>No requests here</h3><p>When someone uses “Create your own design” on the shop, it lands here with their pictures.</p></div>`}</div></div>`;
    $$(".tabs button", v).forEach((b) => (b.onclick = () => (location.hash = "#/requests?tab=" + b.dataset.t)));
    $$("tr[data-h]", v).forEach((r) => (r.onclick = () => (location.hash = r.dataset.h)));
  };
  function requestPage(v, ref) {
    let r = A.S.requests.find((x) => x.ref === ref);
    if (!r) { v.innerHTML = `<div class="page"><div class="card empty"><h3>Request not found</h3><p><a href="#/requests">Back</a></p></div></div>`; return; }
    const save = async (body, msg) => { try { const d = await API.call("request_update", { ref, ...body }); const i = A.S.requests.findIndex((x) => x.ref === ref); A.S.requests[i] = r = d.request; A.toast(msg); A.navRender(); draw(); } catch (e) { A.fail(e); } };
    const draw = () => {
      const files = r.files || [];
      const first = (r.name || "").split(" ")[0];
      v.innerHTML = `<div class="page"><div class="ph"><button class="back" onclick="location.hash='#/requests'">${icon("back")}</button><h1>${esc(r.ref)} ${rqBadge(r.status)}</h1><div class="acts">
        <a class="btn" href="mailto:${esc(r.email)}?subject=${encodeURIComponent(`Your custom design request ${r.ref} - ${A.S.store.name}`)}&body=${encodeURIComponent(`Hi ${first},\n\nThank you for your design idea (${r.ref}).\n\n`)}">${icon("mail", "s")} Reply by email</a>
        ${wa(r.phone) ? `<a class="btn" target="_blank" rel="noopener" href="${wa(r.phone)}?text=${encodeURIComponent(`Hi ${first}, this is ${A.S.store.name} about your custom design request ${r.ref}.`)}">${icon("chat", "s")} WhatsApp</a>` : ""}</div>
        <div class="meta">Received ${A.date(r.receivedAt, true)}</div></div>
        <div class="layout"><div class="stack">
          <div class="card"><div class="hd"><h2>Their idea</h2></div><div class="bd"><p style="white-space:pre-wrap;font-size:14px;line-height:1.6">${esc(r.idea || "No description. See the pictures.")}</p>
            <div class="grid3 mt16"><div><div class="lbl">Fit</div>${esc(r.fit || "Not sure")}</div><div><div class="lbl">Colour</div>${esc(r.colour || "Not sure")}</div><div><div class="lbl">Quantity</div>${esc(r.qty || 1)}</div></div></div></div>
          <div class="card"><div class="hd"><h2>Pictures they sent</h2><span class="muted">${files.length} file${files.length === 1 ? "" : "s"}</span></div><div class="bd">${files.length ? `<div class="gallery">${files.map((f) => /\.pdf$/i.test(f) ? `<a href="${esc(API.requestFile(r.ref, f))}" target="_blank" rel="noopener"><div class="pdf">PDF</div></a>` : `<a href="#" data-img="${esc(API.requestFile(r.ref, f))}"><img src="${esc(API.requestFile(r.ref, f))}" alt="" loading="lazy"></a>`).join("")}</div>
            <div class="row mt12">${files.map((f) => `<a class="btn sm" href="${esc(API.requestFile(r.ref, f, true))}">${icon("downloadI", "s")} ${esc(f)}</a>`).join("")}</div>` : '<p class="muted">No pictures were attached.</p>'}</div></div>
          <div><h2 class="mb8" style="margin-top:8px">Notes and history</h2>
            <div class="compose"><span class="avatar">${esc(A.initials(A.S.user.name))}</span><div class="card"><textarea id="cmt" placeholder="Add a note, for example the price you quoted"></textarea><div class="cf"><button class="btn sm" id="post">Add note</button></div></div></div>
            <div class="timeline">${(r.notes || []).slice().reverse().map((n) => `<div class="tl comment"><div class="tw"><div class="txt">${esc(n.text)}<div class="subtle" style="font-size:11.5px">${esc(n.by)}</div></div><span class="when">${A.when(n.at)}</span></div></div>`).join("")}<div class="tl"><div class="tw"><div>Request received from the website.</div><span class="when">${A.when(r.receivedAt)}</span></div></div></div></div>
        </div><div class="stack">
          <div class="card"><div class="hd"><h2>Status</h2></div><div class="bd"><select class="in" id="st">${Object.entries(RQ).map(([k, [l]]) => `<option value="${k}" ${k === r.status ? "selected" : ""}>${l}</option>`).join("")}</select><p class="muted mt8" style="font-size:12px">The customer is not notified when you change this.</p></div></div>
          <div class="card"><div class="hd"><h2>Customer</h2></div><div class="bd"><b>${esc(r.name)}</b><div class="mt8"><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></div><div class="mt8">${r.phone ? `<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : '<span class="muted">No phone number</span>'}</div></div></div>
          <div class="card"><div class="bd"><h3>Tip</h3><p class="muted mt8">Once the customer approves the proof, add the design as a product (status Draft) so you have the artwork on file, or keep it private.</p><a class="btn sm mt12" href="#/products/new">${icon("plus", "s")} Add product</a></div></div>
        </div></div></div>`;
      $$("[data-img]", v).forEach((a) => (a.onclick = (e) => { e.preventDefault(); const lb = document.createElement("div"); lb.className = "lightbox"; lb.innerHTML = `<img src="${a.dataset.img}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }));
      $("#st", v).onchange = (e) => save({ status: e.target.value }, "Status updated");
      $("#post", v).onclick = () => { const t = $("#cmt", v).value.trim(); if (t) save({ note: t }, "Note added"); };
    };
    draw();
  }
})();
