/* Products: list, sorting, import/export, and the product editor with the live print studio.
   Every shop picture is a preview of the artwork printed on a blank shirt. The editor builds those
   pictures in the browser (the same "multiply" blend the shop uses) and uploads them when you save. */
(function () {
  "use strict";
  const A = window.A, { $, $$, esc, icon } = A;
  const PRINT = { MEN: [600, 285, 330, 360], UNI: [600, 285, 330, 360], FEM: [600, 285, 290, 330], KID: [600, 285, 320, 350] };
  const printArea = (line) => PRINT[line] || [600, 285, 320, 350];
  const sold = () => { const m = {}; A.S.orders.filter(A.counts).forEach((o) => o.items.forEach((i) => { const c = A.parseSku(i.sku).design; m[c] = (m[c] || 0) + i.qty; })); return m; };
  const statusBadge = (d) => d.active ? '<span class="badge ok nodot">Active</span>' : '<span class="badge info nodot">Draft</span>';
  const priceRange = (d) => { const p = [...new Set(d.options.map((o) => (A.line(o.line) || {}).price))].filter(Boolean).sort((a, b) => a - b); return p.length ? (p.length > 1 ? `${A.R(p[0], false)} – ${A.R(p[p.length - 1], false)}` : A.R(p[0], false)) : "—"; };
  const variants = (d) => d.options.reduce((s, o) => s + o.sizes.length, 0);

  // ================================================================ LIST
  A.pages.products = (v, parts, q) => {
    if (parts[0]) return editor(v, parts[0] === "new" ? null : parts[0]);
    const tab = q.tab || "all"; let view = localStorage.getItem("lic-pview") || "grid", search = "", sorting = false;
    const sel = new Set(); const sales = sold();
    v.innerHTML = `<div class="page wide"><div class="ph"><h1>Products</h1><div class="acts">
      <button class="btn" id="exp">Export</button><button class="btn" id="imp">Import</button><button class="btn" id="sortBtn">${icon("grip", "s")} Sort</button><a class="btn primary" href="#/products/new">${icon("plus", "s")} Add product</a></div></div>
      <div class="card"><div class="tabs">${[["all", "All"], ["active", "Active"], ["draft", "Draft"]].map(([k, l]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${l}<span class="n">${A.S.catalog.designs.filter((d) => k === "all" || (k === "active") === d.active).length}</span></button>`).join("")}</div>
      <div class="toolbar"><div class="in-wrap">${icon("search", "s")}<input class="in" id="q" placeholder="Search products by name, animal or code"></div><div class="viewsw"><button data-v="grid" aria-label="Grid">${icon("gridI", "s")}</button><button data-v="list" aria-label="List">${icon("list", "s")}</button></div></div>
      <div id="bulk"></div><div id="list"></div></div></div>`;
    const rows = () => { const s = search.toLowerCase(); return A.S.catalog.designs.filter((d) => (tab === "all" || (tab === "active") === d.active) && (!s || [d.name, d.subject, d.code].some((x) => String(x).toLowerCase().includes(s)))); };
    const draw = () => {
      $$(".viewsw button", v).forEach((b) => b.classList.toggle("on", b.dataset.v === view));
      const list = sorting ? A.S.catalog.designs : rows();
      if (sorting) {
        $("#bulk", v).innerHTML = `<div class="bulkbar" style="background:#eaf4ff">${icon("grip", "s")}<b>Drag products into the order you want them in the shop.</b> The first product shows first.<span style="margin-left:auto"></span><button class="btn sm" id="sCancel">Cancel</button><button class="btn primary sm" id="sSave">Save order</button></div>`;
        $("#list", v).innerHTML = `<table class="tbl"><tbody>${list.map((d, i) => `<tr draggable="true" data-c="${d.code}"><td style="width:32px" class="drag">${icon("grip", "s")}</td><td style="width:40px" class="muted">${i + 1}</td><td style="width:56px">${thumb(d)}</td><td class="strong">${esc(d.name)}</td><td>${statusBadge(d)}</td></tr>`).join("")}</tbody></table>`;
        dnd($("tbody", v)); $("#sCancel", v).onclick = () => { sorting = false; draw(); };
        $("#sSave", v).onclick = async (e) => {
          e.target.disabled = true; const codes = $$("tbody tr", v).map((r) => r.dataset.c);
          try { await API.call("products_reorder", { codes }); const pos = Object.fromEntries(codes.map((c, i) => [c, i])); A.S.catalog.designs.sort((a, b) => pos[a.code] - pos[b.code]); A.toast("Shop order saved"); sorting = false; draw(); } catch (er) { A.fail(er); e.target.disabled = false; }
        };
        return;
      }
      $("#bulk", v).innerHTML = sel.size ? `<div class="bulkbar"><b>${sel.size} selected</b><button class="btn sm" data-b="activate">Set as active</button><button class="btn sm" data-b="draft">Set as draft</button><button class="btn plain sm" data-b="clear">Clear</button></div>` : "";
      $$("[data-b]", v).forEach((b) => (b.onclick = async () => {
        if (b.dataset.b === "clear") { sel.clear(); draw(); return; }
        b.disabled = true;
        try { const r = await API.call("products_bulk", { codes: [...sel], op: b.dataset.b }); A.S.catalog = r.catalog; A.toast(`${r.changed} product${r.changed === 1 ? "" : "s"} updated`); if (r.skipped && r.skipped.length) A.toast("No artwork yet, left as draft: " + r.skipped.join(", "), true); sel.clear(); A.reload(); }
        catch (e) { A.fail(e); b.disabled = false; }
      }));
      if (!list.length) { $("#list", v).innerHTML = `<div class="empty"><div class="art"></div><h3>No products found</h3><p>${search ? "Try another search." : "Add your first product."}</p></div>`; return; }
      if (view === "grid") {
        $("#list", v).innerHTML = `<div class="pgrid">${list.map((d) => `<div class="ptile" data-c="${d.code}">${A.designImg(d) ? `<img src="${esc(A.designImg(d))}" alt="" loading="lazy">` : '<div class="noimg">No artwork yet</div>'}${statusBadge(d)}<div class="pt"><b>${esc(d.name)}</b><div class="row sb"><span class="muted">${priceRange(d)}</span><span class="subtle" style="font-size:12px">${sales[d.code] || 0} sold</span></div></div></div>`).join("")}</div>`;
        $$(".ptile", v).forEach((t) => (t.onclick = () => (location.hash = "#/products/" + t.dataset.c)));
      } else {
        $("#list", v).innerHTML = `<table class="tbl"><thead><tr><th class="ck"><input type="checkbox" id="all"></th><th></th><th>Product</th><th>Status</th><th class="hide-m">Fits and colours</th><th class="hide-m right">Variants</th><th class="right">Price</th><th class="hide-m right">Sold</th></tr></thead><tbody>
          ${list.map((d) => `<tr data-c="${d.code}" class="${sel.has(d.code) ? "sel" : ""}"><td class="ck"><input type="checkbox" ${sel.has(d.code) ? "checked" : ""}></td><td style="width:56px">${thumb(d)}</td><td><span class="strong">${esc(d.name)}</span><div class="muted">${esc(d.subject)} · <span class="mono">${esc(d.code)}</span></div></td><td>${statusBadge(d)}</td>
          <td class="hide-m">${new Set(d.options.map((o) => o.line)).size} fits · ${d.options.length} combinations</td><td class="hide-m right">${variants(d)}</td><td class="right nowrap">${priceRange(d)}</td><td class="hide-m right">${sales[d.code] || 0}</td></tr>`).join("")}</tbody></table>`;
        $$("tbody tr", v).forEach((tr) => (tr.onclick = (e) => { if (e.target.type === "checkbox") { e.target.checked ? sel.add(tr.dataset.c) : sel.delete(tr.dataset.c); draw(); return; } location.hash = "#/products/" + tr.dataset.c; }));
        $("#all", v).onclick = (e) => { list.forEach((d) => (e.target.checked ? sel.add(d.code) : sel.delete(d.code))); draw(); };
      }
    };
    const thumb = (d) => A.designImg(d) ? `<img class="thumb" src="${esc(A.designImg(d))}" alt="" loading="lazy">` : `<div class="thumb noimg" style="font-size:9px">—</div>`;
    $$(".tabs button", v).forEach((b) => (b.onclick = () => (location.hash = "#/products?tab=" + b.dataset.t)));
    $$(".viewsw button", v).forEach((b) => (b.onclick = () => { view = b.dataset.v; localStorage.setItem("lic-pview", view); draw(); }));
    $("#q", v).oninput = A.debounce((e) => { search = e.target.value; draw(); }, 120);
    $("#sortBtn", v).onclick = () => { sorting = true; draw(); };
    $("#exp", v).onclick = () => {
      const url = (A.S.store.siteUrl || "");
      A.download("products.csv", A.csv([["code", "name", "subject", "status", "description", "fits", "colour combinations", "variants", "price", "page"], ...A.S.catalog.designs.map((d) => [d.code, d.name, d.subject, d.active ? "active" : "draft", d.description || "", [...new Set(d.options.map((o) => (A.line(o.line) || {}).name))].join(" / "), d.options.length, variants(d), priceRange(d), d.active ? `${url}/t-shirts/${d.slug}.html` : ""])]));
      A.toast("Products exported");
    };
    $("#imp", v).onclick = importDialog;
    draw();
  };
  function dnd(tbody) {
    let drag = null;
    $$("tr", tbody).forEach((tr) => {
      tr.ondragstart = () => { drag = tr; tr.classList.add("dragging"); };
      tr.ondragend = () => { tr.classList.remove("dragging"); $$("tr", tbody).forEach((r) => r.classList.remove("drop-before")); $$("tr", tbody).forEach((r, i) => (r.children[1].textContent = i + 1)); };
      tr.ondragover = (e) => { e.preventDefault(); if (!drag || drag === tr) return; const r = tr.getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2; tbody.insertBefore(drag, after ? tr.nextSibling : tr); };
    });
  }
  function importDialog() {
    let rows = [];
    A.modal({ title: "Import products", ok: "Import products", body: `
      <p class="mb12">Use a CSV file (Excel: <i>File › Save As › CSV</i>). One row per product. Columns: <span class="mono">code, name, subject, status, description</span>.</p>
      <ul class="muted mb12" style="padding-left:18px;margin-top:0"><li>Existing codes are updated. Empty cells are left as they are.</li><li>New codes are added as <b>Draft</b>. Open each one to upload its artwork, then set it to Active.</li><li>Prices, fits and colours are set under <a href="#/settings/fits">Settings › Fits, colours &amp; prices</a>.</li></ul>
      <div class="drop" id="dz"><button class="btn" type="button">${icon("upload", "s")} Choose CSV file</button><div class="muted">or drop it here</div><input type="file" accept=".csv,text/csv" hidden></div>
      <div id="pv" class="mt12"></div><button class="btn plain sm mt8" id="tpl" type="button">Download a template</button>`,
      onOpen: (m) => {
        const dz = $("#dz", m), fi = $("input", dz);
        $("#tpl", m).onclick = () => A.download("products-template.csv", A.csv([["code", "name", "subject", "status", "description"], ["LEEU", "Leeu", "Lion", "draft", "Our lion design"], ...A.S.catalog.designs.slice(0, 3).map((d) => [d.code, d.name, d.subject, d.active ? "active" : "draft", d.description || ""])]));
        dz.onclick = () => fi.click();
        dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over");
        dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove("over"); read(e.dataTransfer.files[0]); };
        fi.onchange = () => read(fi.files[0]);
        const read = async (f) => {
          if (!f) return; const t = await f.text(); const data = A.parseCsv(t.replace(/^﻿/, ""));
          const head = (data.shift() || []).map((h) => h.trim().toLowerCase());
          if (!head.includes("code")) { $("#pv", m).innerHTML = `<div class="banner crit">${icon("x")}<div><b>No "code" column found</b>The first row must have the column names.</div></div>`; return; }
          rows = data.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
          const known = new Set(A.S.catalog.designs.map((d) => d.code));
          const upd = rows.filter((r) => known.has((r.code || "").toUpperCase())).length;
          $("#pv", m).innerHTML = `<div class="banner info">${icon("file")}<div><b>${esc(f.name)}: ${rows.length} rows</b>${upd} existing product${upd === 1 ? "" : "s"} will be updated, ${rows.length - upd} new product${rows.length - upd === 1 ? "" : "s"} added as draft.</div></div>`;
        };
      },
      onOk: async () => {
        if (!rows.length) throw new Error("Choose a CSV file first.");
        const r = await API.call("products_import", { rows });
        A.S.catalog = r.catalog;
        A.toast(`${r.updated} updated, ${r.added} added`);
        if (r.errors.length) setTimeout(() => A.modal({ title: "Some rows need attention", ok: false, body: `<ul>${r.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` }), 300);
        A.reload();
      },
    });
  }

  // ================================================================ EDITOR
  const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Could not load " + src)); i.src = src; });
  const blanks = {};
  const blank = (line, colour) => (blanks[line + colour] = blanks[line + colour] || loadImg(API.img(`img/blank/${line}/${colour}.jpg`) + (API.has(`img/blank/${line}/${colour}.jpg`) ? "" : "?v=1")));
  const place = (art, line) => { const [cx, top, mw, mh] = printArea(line); const s = Math.min(mw / art.width, mh / art.height); const w = Math.round(art.width * s), h = Math.round(art.height * s); return [cx - Math.floor(w / 2), top + Math.round((mh - h) * 0.35), w, h]; };
  const toBlob = (c, q) => new Promise((ok) => c.toBlob(ok, "image/jpeg", q));

  /** Clean up uploaded artwork like the original build script: grey ink, clean black point, paper becomes pure white. */
  async function prepArt(file, ink) {
    const url = URL.createObjectURL(file);
    let img; try { img = await loadImg(url); } finally { URL.revokeObjectURL(url); }
    const max = 760, s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    if (ink) {
      const hist = new Uint32Array(256); const L = new Uint8ClampedArray(p.length / 4);
      for (let i = 0, j = 0; i < p.length; i += 4, j++) { const l = Math.round(0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]); L[j] = l; hist[l]++; }
      let acc = 0, bp = 0; const cut = L.length * 0.005; while (bp < 255 && (acc += hist[bp]) < cut) bp++;
      for (let i = 0, j = 0; i < p.length; i += 4, j++) {
        let v = bp < 250 ? ((L[j] - bp) * 255) / (255 - bp) : L[j]; v = Math.max(0, Math.min(255, v));
        v = v > 238 ? 255 : (v * 255) / 238;
        p[i] = p[i + 1] = p[i + 2] = v;
      }
    } else {
      for (let i = 0; i < p.length; i += 4) { if (p[i] > 238 && p[i + 1] > 238 && p[i + 2] > 238) p[i] = p[i + 1] = p[i + 2] = 255; }
    }
    x.putImageData(d, 0, 0);
    return c;
  }

  async function editor(v, code) {
    const orig = code ? A.design(code) : null;
    if (code && !orig) { v.innerHTML = `<div class="page"><div class="card empty"><div class="art"></div><h3>Product not found</h3><p><a href="#/products">Back to products</a></p></div></div>`; return; }
    const lines = A.S.catalog.lines;
    const fresh = () => orig ? JSON.parse(JSON.stringify(orig)) : { code: "", name: "", subject: "", description: "", active: false, options: lines.flatMap((l) => l.colours.map((c) => ({ line: l.code, colour: c.code }))), mockup: null };
    let ed = fresh();
    let art = null, artChanged = false, boxChanged = false;
    let view = { line: ed.mockup ? ed.mockup.line : lines[0].code, colour: ed.mockup ? ed.mockup.colour : lines[0].colours[0].code };
    const has = (l, c) => ed.options.some((o) => o.line === l && o.colour === c);
    const markDirty = () => A.setDirty(true, save, discard);
    const discard = () => { A.setDirty(false); A.reload(); };

    if (ed.mockup) { try { art = await loadImg(API.img(ed.mockup.art)); } catch (e) { art = null; } }

    v.innerHTML = `<div class="page"><div class="ph"><button class="back" id="bk">${icon("back")}</button><h1 id="ttl">${orig ? esc(orig.name) : "Add product"} ${orig ? statusBadge(orig) : ""}</h1>
      <div class="acts">${orig && orig.active ? `<a class="btn" href="${esc(A.S.store.siteUrl || "..")}/t-shirts/${esc(orig.slug)}.html" target="_blank" rel="noopener">${icon("eye", "s")} Preview</a>` : ""}</div></div>
      <div class="layout"><div class="stack">
        <div class="card"><div class="bd">
          <div class="field"><label for="fName">Title</label><input class="in" id="fName" maxlength="80" placeholder="For example: Koedoe" value="${esc(ed.name)}"></div>
          <div class="field"><label for="fSub">Animal / subtitle</label><input class="in" id="fSub" maxlength="80" placeholder="For example: Kudu" value="${esc(ed.subject)}"><span class="help">Shown under the title in the shop and used for Google. Afrikaans title + English animal name works well.</span></div>
          <div class="field"><label for="fDesc">Description</label><textarea class="in" id="fDesc" rows="4" maxlength="2000" placeholder="Optional. A sentence or two about the design.">${esc(ed.description || "")}</textarea></div>
        </div></div>
        <div class="card"><div class="hd"><h2>Artwork and print preview</h2><span class="muted" id="artInfo"></span></div><div class="bd">
          <div id="noArt" ${art ? "hidden" : ""}><div class="drop" id="dz" style="padding:40px 20px"><div style="width:64px;height:64px;margin:0 auto 10px;border-radius:16px;background:#f1f1f1;display:grid;place-items:center">${icon("image")}</div><button class="btn primary" type="button">${icon("upload", "s")} Upload artwork</button><div class="muted mt8">JPG or PNG. Black ink on a white background works best. Drop the file here.</div></div></div>
          <div id="hasArt" ${art ? "" : "hidden"}><div class="studio">
            <div class="stage" id="stage"><canvas id="cv" width="1200" height="1200"></canvas><div class="box" id="box"><span class="tag" id="boxTag"></span><span class="h"></span></div><div class="hint">Drag the print to move it. Drag the corner to resize.</div></div>
            <div><div class="lbl">Fit</div><div class="fitpick" id="fits"></div><div class="lbl mt12">Colour</div><div class="swatches" id="sws"></div>
              <div class="lbl mt16">Print size</div><input type="range" id="size" min="20" max="140" style="width:100%">
              <div class="grid2 mt8" style="gap:6px"><button class="btn sm" id="ctr">Centre</button><button class="btn sm" id="rst">Reset</button></div>
              <button class="btn sm mt8" id="all" style="width:100%">Use this position on all fits</button>
              <button class="btn sm mt8" id="main" style="width:100%">${icon("check", "s")} Make this the main picture</button>
              <div class="sep mt12" style="padding-top:12px"><button class="btn sm" id="repl" style="width:100%">${icon("upload", "s")} Replace artwork</button>
              <label class="check mt8" style="font-size:12px"><input type="checkbox" id="ink" checked> Clean up as black ink</label></div></div>
          </div></div>
          <input type="file" id="fi" accept="image/jpeg,image/png,image/webp" hidden>
        </div></div>
        <div class="card"><div class="hd"><h2>Fits and colours</h2><span class="muted" id="vcount"></span></div><div class="bd" style="padding:8px 0" id="vars"></div></div>
        <div class="card"><div class="hd"><h2>Search engine listing</h2><button class="btn plain sm" id="seoEdit">Edit</button></div><div class="bd"><div class="serp" id="serp"></div>
          <div id="seoF" hidden class="mt12"><div class="field"><label>Page title</label><input class="in" id="fSeoT" maxlength="70" value="${esc(ed.seoTitle || "")}" placeholder="Leave empty to use the automatic title"></div><div class="field"><label>Meta description</label><textarea class="in" id="fSeoD" rows="3" maxlength="320" placeholder="Leave empty to use the automatic description">${esc(ed.seoDescription || "")}</textarea></div></div></div></div>
        ${orig ? `<div class="row"><button class="btn danger" id="del">${icon("trash", "s")} Delete product</button></div>` : ""}
      </div>
      <div class="stack">
        <div class="card"><div class="hd"><h2>Status</h2></div><div class="bd"><select class="in" id="fStatus"><option value="1">Active</option><option value="0">Draft</option></select><p class="muted mt8" style="font-size:12px" id="stHelp"></p></div></div>
        <div class="card"><div class="hd"><h2>Product code</h2></div><div class="bd"><input class="in mono" id="fCode" maxlength="8" value="${esc(ed.code)}" ${orig ? "readonly" : ""} placeholder="Made from the title">
          <p class="muted mt8" style="font-size:12px">${orig ? "Part of every SKU, so it cannot change." : "2 to 8 letters or numbers. Part of every SKU, for example GRM-<b>" + "CODE" + "</b>-MEN-L."}</p></div></div>
        <div class="card"><div class="hd"><h2>Summary</h2></div><div class="bd" id="sum"></div></div>
        ${orig ? `<div class="card"><div class="hd"><h2>Sales</h2></div><div class="bd" id="sales"></div></div>` : ""}
      </div></div>
      <div class="card mt16" id="prog" hidden><div class="bd"><div class="row sb mb8"><b id="progT">Building pictures…</b><span class="muted" id="progN"></span></div><div class="progress"><i id="progB"></i></div></div></div></div>`;

    const cv = $("#cv", v), cx = cv.getContext("2d"), box = $("#box", v), stage = $("#stage", v);
    $("#fStatus", v).value = ed.active ? "1" : "0";
    $("#bk", v).onclick = () => (location.hash = "#/products");

    // ---- form fields
    const autoCode = () => {
      if (orig) return;
      const base = (ed.name || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4);
      if (base.length < 2) return;
      let c = base, n = 2; while (A.design(c)) c = base.slice(0, 3) + n++;
      ed.code = c; $("#fCode", v).value = c;
    };
    $("#fName", v).oninput = (e) => { ed.name = e.target.value; if (!orig && !ed.codeTouched) autoCode(); $("#ttl", v).textContent = ed.name || "Add product"; markDirty(); summary(); };
    $("#fSub", v).oninput = (e) => { ed.subject = e.target.value; markDirty(); summary(); };
    $("#fDesc", v).oninput = (e) => { ed.description = e.target.value; markDirty(); summary(); };
    $("#fCode", v).oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); ed.code = e.target.value; ed.codeTouched = true; markDirty(); };
    $("#fStatus", v).onchange = (e) => { ed.active = e.target.value === "1"; markDirty(); summary(); };
    $("#fSeoT", v).oninput = (e) => { ed.seoTitle = e.target.value; markDirty(); summary(); };
    $("#fSeoD", v).oninput = (e) => { ed.seoDescription = e.target.value; markDirty(); summary(); };
    $("#seoEdit", v).onclick = () => { $("#seoF", v).hidden = !$("#seoF", v).hidden; };

    // ---- artwork
    const fi = $("#fi", v);
    const pickFile = () => fi.click();
    $("#dz", v).onclick = pickFile; $("#repl", v).onclick = pickFile;
    $("#dz", v).ondragover = (e) => { e.preventDefault(); e.currentTarget.classList.add("over"); };
    $("#dz", v).ondragleave = (e) => e.currentTarget.classList.remove("over");
    $("#dz", v).ondrop = (e) => { e.preventDefault(); e.currentTarget.classList.remove("over"); useFile(e.dataTransfer.files[0]); };
    stage.ondragover = (e) => e.preventDefault(); stage.ondrop = (e) => { e.preventDefault(); useFile(e.dataTransfer.files[0]); };
    fi.onchange = () => { useFile(fi.files[0]); fi.value = ""; };
    let lastFile = null;
    $("#ink", v).onchange = () => lastFile && useFile(lastFile);
    async function useFile(f) {
      if (!f) return; if (!/^image\//.test(f.type)) return A.toast("Choose a JPG or PNG picture.", true);
      if (f.size > 25e6) return A.toast("That picture is very big. Use one under 25 MB.", true);
      lastFile = f;
      try {
        art = await prepArt(f, $("#ink", v).checked); artChanged = true;
        const boxes = {}; lines.forEach((l) => (boxes[l.code] = place(art, l.code)));
        ed.mockup = { ...(ed.mockup || {}), boxes, line: ed.mockup ? ed.mockup.line : view.line, colour: ed.mockup ? ed.mockup.colour : view.colour };
        $("#noArt", v).hidden = true; $("#hasArt", v).hidden = false; markDirty(); render(); summary();
      } catch (e) { A.fail(e); }
    }

    // ---- studio
    const vars = () => {
      $("#vars", v).innerHTML = lines.map((l) => {
        const on = l.colours.filter((c) => has(l.code, c.code)).length;
        return `<div class="vfit"><div class="vh"><label class="switch"><input type="checkbox" data-l="${l.code}" ${on ? "checked" : ""}><span></span></label><b>${esc(l.name)}</b><span class="muted">${A.R(l.price, false)} · ${esc(l.gsm)} · ${on} of ${l.colours.length} colours</span>
          <span style="margin-left:auto" class="muted">${esc(l.colours[0] ? l.colours[0].sizes[0] + "–" + l.colours[0].sizes[l.colours[0].sizes.length - 1] : "")}</span></div>
          <div class="chips">${l.colours.map((c) => `<button class="chip ${has(l.code, c.code) ? "on" : ""}" data-l="${l.code}" data-c="${c.code}" title="Sizes ${esc(c.sizes.join(", "))}"><i style="background:${esc(c.hex)}"></i>${esc(c.name)}</button>`).join("")}</div></div>`;
      }).join("") + `<div class="vfit muted" style="font-size:12px">Prices, colours and sizes per fit are set in <a href="#/settings/fits">Settings › Fits, colours &amp; prices</a>.</div>`;
      $$(".chip", v).forEach((b) => (b.onclick = () => {
        const l = b.dataset.l, c = b.dataset.c;
        if (has(l, c)) ed.options = ed.options.filter((o) => !(o.line === l && o.colour === c)); else ed.options.push({ line: l, colour: c });
        view = { line: l, colour: c }; markDirty(); vars(); render(); summary();
      }));
      $$(".switch input", v).forEach((s) => (s.onchange = () => {
        const l = lines.find((x) => x.code === s.dataset.l);
        ed.options = ed.options.filter((o) => o.line !== l.code);
        if (s.checked) l.colours.forEach((c) => ed.options.push({ line: l.code, colour: c.code }));
        markDirty(); vars(); render(); summary();
      }));
      const n = ed.options.reduce((s, o) => { const l = lines.find((x) => x.code === o.line); const c = l && l.colours.find((x) => x.code === o.colour); return s + (c ? c.sizes.length : 0); }, 0);
      $("#vcount", v).textContent = `${ed.options.length} combinations · ${n} variants (SKUs)`;
    };
    const render = async () => {
      const l = lines.find((x) => x.code === view.line) || lines[0];
      if (!l.colours.some((c) => c.code === view.colour)) view.colour = l.colours[0].code;
      $("#fits", v).innerHTML = lines.map((x) => `<button data-l="${x.code}" class="${x.code === view.line ? "on" : ""}">${esc(x.name)}<span>${ed.options.filter((o) => o.line === x.code).length}</span></button>`).join("");
      $$("#fits button", v).forEach((b) => (b.onclick = () => { view.line = b.dataset.l; render(); }));
      $("#sws", v).innerHTML = l.colours.map((c) => `<button class="sw ${c.code === view.colour ? "on" : ""} ${has(l.code, c.code) ? "" : "off"}" style="background:${esc(c.hex)}" data-c="${c.code}" title="${esc(c.name)}${has(l.code, c.code) ? "" : " (not sold)"}"></button>`).join("");
      $$("#sws .sw", v).forEach((b) => (b.onclick = () => { view.colour = b.dataset.c; render(); }));
      const isMain = ed.mockup && ed.mockup.line === view.line && ed.mockup.colour === view.colour;
      $("#main", v).innerHTML = isMain ? `${icon("check", "s")} This is the main picture` : "Make this the main picture";
      $("#main", v).disabled = isMain || !has(view.line, view.colour);
      if (!art) return;
      try {
        const b = await blank(view.line, view.colour);
        cx.globalCompositeOperation = "source-over"; cx.drawImage(b, 0, 0, 1200, 1200);
        if (!ed.mockup.boxes[view.line]) ed.mockup.boxes[view.line] = place(art, view.line);
        const bx = ed.mockup.boxes[view.line];
        cx.globalCompositeOperation = "multiply"; cx.drawImage(art, bx[0], bx[1], bx[2], bx[3]); cx.globalCompositeOperation = "source-over";
        positionBox();
        $("#artInfo", v).textContent = `${art.width} × ${art.height}px`;
      } catch (e) { cx.fillStyle = "#f4f1ec"; cx.fillRect(0, 0, 1200, 1200); }
    };
    const positionBox = () => {
      const bx = ed.mockup.boxes[view.line]; const k = stage.clientWidth / 1200;
      Object.assign(box.style, { left: bx[0] * k + "px", top: bx[1] * k + "px", width: bx[2] * k + "px", height: bx[3] * k + "px" });
      const pa = printArea(view.line); $("#size", v).value = Math.round((bx[2] / Math.min(pa[2], (pa[3] * art.width) / art.height)) * 100);
      $("#boxTag", v).textContent = (lines.find((x) => x.code === view.line) || {}).name + " print";
    };
    // drag & resize the print box (pointer events: mouse, touch and pen)
    const drag = (e, mode) => {
      e.preventDefault(); e.stopPropagation();
      const k = 1200 / stage.clientWidth, start = [e.clientX, e.clientY], b0 = ed.mockup.boxes[view.line].slice(), ratio = b0[3] / b0[2];
      const move = (ev) => {
        const dx = (ev.clientX - start[0]) * k, dy = (ev.clientY - start[1]) * k; const b = b0.slice();
        if (mode === "move") { b[0] = Math.round(Math.max(0, Math.min(1200 - b[2], b0[0] + dx))); b[1] = Math.round(Math.max(0, Math.min(1200 - b[3], b0[1] + dy))); }
        else { const w = Math.max(60, Math.min(800, b0[2] + Math.max(dx, dy / ratio))); b[2] = Math.round(w); b[3] = Math.round(w * ratio); }
        ed.mockup.boxes[view.line] = b; boxChanged = true; markDirty(); render();
      };
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    };
    box.onpointerdown = (e) => drag(e, e.target.classList.contains("h") ? "size" : "move");
    $("#size", v).oninput = (e) => {
      const pa = printArea(view.line), base = Math.min(pa[2], (pa[3] * art.width) / art.height), b = ed.mockup.boxes[view.line];
      const w = Math.round((base * e.target.value) / 100), h = Math.round((w * art.height) / art.width), cxm = b[0] + b[2] / 2;
      ed.mockup.boxes[view.line] = [Math.round(cxm - w / 2), b[1], w, h]; boxChanged = true; markDirty(); render();
    };
    $("#ctr", v).onclick = () => { const b = ed.mockup.boxes[view.line]; b[0] = Math.round(600 - b[2] / 2); boxChanged = true; markDirty(); render(); };
    $("#rst", v).onclick = () => { ed.mockup.boxes[view.line] = place(art, view.line); boxChanged = true; markDirty(); render(); };
    $("#all", v).onclick = () => {
      const src = ed.mockup.boxes[view.line], pa0 = printArea(view.line);
      lines.forEach((l) => { if (l.code === view.line) return; const pa = printArea(l.code), s = pa[2] / pa0[2]; const w = Math.round(src[2] * s), h = Math.round(src[3] * s); ed.mockup.boxes[l.code] = [Math.round(pa[0] - (pa0[0] - src[0]) * s - (src[2] * s - w)), Math.round(pa[1] + (src[1] - pa0[1]) * s), w, h]; });
      boxChanged = true; markDirty(); A.toast("Position copied to all fits");
    };
    $("#main", v).onclick = () => { ed.mockup.line = view.line; ed.mockup.colour = view.colour; ed.mainChanged = true; markDirty(); render(); summary(); };
    window.addEventListener("resize", () => art && document.body.contains(stage) && positionBox());

    // ---- summary & SEO preview
    const summary = () => {
      const fits = [...new Set(ed.options.map((o) => o.line))].map((c) => (lines.find((l) => l.code === c) || {}).name);
      const prices = [...new Set(ed.options.map((o) => (lines.find((l) => l.code === o.line) || {}).price))].sort((a, b) => a - b);
      const problems = [];
      if (!ed.name.trim()) problems.push("Add a title");
      if (!art) problems.push("Upload the artwork");
      if (!ed.options.length) problems.push("Switch on at least one fit and colour");
      $("#sum", v).innerHTML = `<div class="kv" style="grid-template-columns:auto 1fr;font-size:12.5px"><span class="muted">Fits</span><span>${esc(fits.join(", ") || "None")}</span><span class="muted">Combinations</span><span>${ed.options.length}</span><span class="muted">Price</span><span>${prices.length ? prices.map((p) => A.R(p, false)).join(" / ") : "—"}</span>
        <span class="muted">Main picture</span><span>${ed.mockup ? esc(((lines.find((l) => l.code === ed.mockup.line) || {}).name || "") + " · " + (((lines.find((l) => l.code === ed.mockup.line) || { colours: [] }).colours.find((c) => c.code === ed.mockup.colour) || {}).name || "")) : "—"}</span></div>
        ${problems.length && ed.active ? `<div class="banner warn mt12" style="margin-bottom:0">${icon("spark", "s")}<div><b>Before it can go live</b>${problems.join(" · ")}</div></div>` : ""}`;
      $("#stHelp", v).textContent = ed.active ? "Visible in the online store." : "Hidden from customers. Only you see it here.";
      const name = ed.name || "Product title", subj = ed.subject || name;
      const t = ed.seoTitle || (subj.toLowerCase() !== name.toLowerCase() ? `${name} (${subj}) T-shirt | ${A.S.store.name}` : `${name} T-shirt | ${A.S.store.name}`);
      const slug = ((subj.toLowerCase().includes(name.toLowerCase()) ? subj : name + "-" + subj) + "-t-shirt").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const d = ed.seoDescription || ed.description || `${A.S.store.name} ${name} T-shirt: ${subj.toLowerCase()} print on the front. ${fits.length} fits, ${new Set(ed.options.map((o) => o.colour)).size} colours. Printed to order, delivered in South Africa.`;
      $("#serp", v).innerHTML = `<div class="u">${esc((A.S.store.siteUrl || "").replace(/^https?:\/\//, ""))} › t-shirts › ${esc(slug)}</div><div class="t">${esc(t)}</div><div class="d">${esc(d.slice(0, 160))}${d.length > 160 ? "…" : ""}</div>`;
      if (orig && $("#sales", v)) {
        const os = A.S.orders.filter(A.counts).filter((o) => o.items.some((i) => A.parseSku(i.sku).design === orig.code));
        const n = os.reduce((s, o) => s + o.items.filter((i) => A.parseSku(i.sku).design === orig.code).reduce((a, i) => a + i.qty, 0), 0);
        const rev = os.reduce((s, o) => s + o.items.filter((i) => A.parseSku(i.sku).design === orig.code).reduce((a, i) => a + i.qty * i.price, 0), 0);
        $("#sales", v).innerHTML = `<div class="kv" style="grid-template-columns:auto 1fr;font-size:12.5px"><span class="muted">Shirts sold</span><span class="strong">${n}</span><span class="muted">Sales</span><span class="strong">${A.R(rev)}</span><span class="muted">Orders</span><span>${os.length}</span></div>`;
      }
    };

    // ---- save: build pictures, upload, then save the product
    async function save() {
      ed.name = ed.name.trim();
      if (!ed.name) throw new Error("Give the product a title.");
      if (!orig) autoCode();
      if (!/^[A-Z0-9]{2,8}$/.test(ed.code || "")) throw new Error("The product code must be 2 to 8 letters or numbers.");
      if (!orig && A.design(ed.code)) throw new Error("Product code " + ed.code + " is already used. Choose another one.");
      if (ed.active && !art) throw new Error("Upload the artwork before setting the product to Active.");
      const c = ed.code;
      if (art) {
        if (!has(ed.mockup.line, ed.mockup.colour) && ed.options[0]) { ed.mockup.line = ed.options[0].line; ed.mockup.colour = ed.options[0].colour; ed.mainChanged = true; }
        const before = new Set(orig ? orig.options.map((o) => o.line + o.colour) : []);
        const all = artChanged || boxChanged;
        const todo = ed.options.filter((o) => all || !before.has(o.line + o.colour));
        const jobs = todo.map((o) => ({ name: `mockup/${c}-${o.line}-${o.colour}-sm.jpg`, line: o.line, colour: o.colour, size: 520, q: 0.8 }));
        if (all || ed.mainChanged || !orig) { jobs.push({ name: `mockup/${c}.jpg`, line: ed.mockup.line, colour: ed.mockup.colour, size: 1200, q: 0.88 }, { name: `mockup/${c}-sm.jpg`, line: ed.mockup.line, colour: ed.mockup.colour, size: 520, q: 0.82 }); }
        if (artChanged) jobs.push({ name: `art/${c}.jpg`, art: true });
        if (jobs.length) { try { await build(jobs); } catch (e) { $("#prog", v).hidden = true; throw e; } }
      }
      const payload = { code: c, name: ed.name, subject: (ed.subject || "").trim() || ed.name, description: ed.description || "", active: ed.active, options: ed.options.map((o) => ({ line: o.line, colour: o.colour })),
        mockup: ed.mockup ? { boxes: ed.mockup.boxes, line: ed.mockup.line, colour: ed.mockup.colour, ...(ed.mockup.fbPhoto ? { fbPhoto: ed.mockup.fbPhoto } : {}) } : null, seoTitle: ed.seoTitle || "", seoDescription: ed.seoDescription || "" };
      const r = await API.call("product_save", { originalCode: orig ? orig.code : "", design: payload });
      const i = A.S.catalog.designs.findIndex((d) => d.code === c);
      if (i >= 0) A.S.catalog.designs[i] = r.design; else A.S.catalog.designs.unshift(r.design);
      A.setDirty(false);
      A.toast(orig ? "Product saved" : "Product created");
      $("#prog", v).hidden = true;
      A.go("#/products/" + c);
    }
    async function build(jobs) {
      $("#prog", v).hidden = false; $("#prog", v).scrollIntoView({ behavior: "smooth", block: "center" });
      const set = (n, t) => { $("#progB", v).style.width = (n / jobs.length) * 100 + "%"; $("#progN", v).textContent = `${n} of ${jobs.length}`; if (t) $("#progT", v).textContent = t; };
      const work = document.createElement("canvas"), wx = work.getContext("2d");
      let fd = new FormData(), inBatch = 0, done = 0;
      const flush = async () => { if (!inBatch) return; await API.upload(fd); fd = new FormData(); inBatch = 0; };
      set(0, "Building the shop pictures…");
      for (const j of jobs) {
        let blob;
        if (j.art) { blob = await toBlob(art, 0.9); }
        else {
          const b = await blank(j.line, j.colour); work.width = work.height = 1200;
          wx.globalCompositeOperation = "source-over"; wx.drawImage(b, 0, 0, 1200, 1200);
          const bx = ed.mockup.boxes[j.line] || place(art, j.line);
          wx.globalCompositeOperation = "multiply"; wx.drawImage(art, bx[0], bx[1], bx[2], bx[3]); wx.globalCompositeOperation = "source-over";
          if (j.size !== 1200) { const s = document.createElement("canvas"); s.width = s.height = j.size; const sx = s.getContext("2d"); sx.imageSmoothingQuality = "high"; sx.drawImage(work, 0, 0, j.size, j.size); blob = await toBlob(s, j.q); }
          else blob = await toBlob(work, j.q);
        }
        fd.append("files[]", new File([blob], j.name.split("/").pop(), { type: "image/jpeg" })); fd.append("names[]", j.name); inBatch++;
        if (inBatch >= 6) await flush();
        set(++done, "Uploading the shop pictures…");
      }
      await flush();
      set(jobs.length, "Saving the product…");
    }

    if ($("#del", v)) $("#del", v).onclick = async () => {
      if (!(await A.confirm(`Delete ${orig.name}?`, "The product, its pictures and its shop page are removed. Past orders keep their details. This cannot be undone. To hide it for now, set it to Draft instead.", "Delete product", true))) return;
      try { await API.call("product_delete", { code: orig.code }); A.S.catalog.designs = A.S.catalog.designs.filter((d) => d.code !== orig.code); A.setDirty(false); A.toast("Product deleted"); A.go("#/products"); } catch (e) { A.fail(e); }
    };

    vars(); summary();
    if (art) { $("#noArt", v).hidden = true; $("#hasArt", v).hidden = false; render(); }
  }
})();
