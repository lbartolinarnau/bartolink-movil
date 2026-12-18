/* BARTOLINK · Cosecha y ventas: resumen con gráficas, lotes IGP, ventas, parcelas y declaración anual */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.igp = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  let root;
  let season = null;
  let tab = "resumen";
  let data = { harvests: [], seasons: [] };

  const TABS = [
    ["resumen", "fa-chart-column", "Resumen"],
    ["cosechas", "fa-basket-shopping", "Cosechas"],
    ["ventas", "fa-receipt", "Ventas"],
  ];

  const MUNICIPALITIES = [
    "Sarrión", "Mora de Rubielos", "Manzanera", "Albentosa", "Rubielos de Mora", "Teruel", "Cedrillas", "Alcalá de la Selva",
    "Formiche Alto", "Formiche Bajo", "Valbona", "Cabra de Mora", "Camarena de la Sierra", "El Castellar", "Mosqueruela",
    "Fortanete", "Villarluengo", "Gúdar", "Valdelinares", "Linares de Mora", "Nogueruelas", "Puertomingalvo", "San Agustín",
    "Olba", "Fuentes de Rubielos", "Torrijas", "Abejuela", "Arcos de las Salinas", "Torrijo del Campo", "Monreal del Campo",
  ];

  const visible = () => root && !root.classList.contains("hidden");
  // El trabajador no ve la pestaña de ventas
  const tabs = () => TABS.filter(([id]) => id !== "ventas" || BL.isAdmin());

  function init(el) {
    root = el;
    S.on("mode:changed", () => { if (visible()) render(); });
    S.on("sales:changed", () => { if (visible()) load(); });
    S.on("harvests:changed", () => { if (visible()) load(); });
  }

  async function show(params) {
    await S.ensureLoaded();
    season = season || A.seasonOf(U.todayISODate());
    if (params.tab && tabs().some(([id]) => id === params.tab)) tab = params.tab;
    if (!tabs().some(([id]) => id === tab)) tab = "resumen";
    // El alta y la gestión de parcelas viven ahora en Mapa
    if (params.alta || params.tab === "parcelas") { location.hash = "#/mapa?alta=1"; return; }
    await load();
    if (params.nuevo) openHarvestForm({ parcel_id: params.parcela });
    else if (params.venta && BL.isAdmin()) BL.salesUI.openSaleForm();
    else if (params.lote) openPassport(params.lote);
    // Limpia los parámetros para que al volver no se reabra el formulario
    if (params.nuevo || params.lote || params.venta || params.tab) history.replaceState(null, "", "#/igp");
  }

  async function load() {
    if (!root.innerHTML) root.innerHTML = `<div class="p-4 md:p-6 max-w-6xl mx-auto space-y-4">${'<div class="skeleton h-28"></div>'.repeat(3)}</div>`;
    const [all, sales] = await Promise.all([BL.api.listHarvests(), BL.api.listSales().catch(() => ({ seasons: [] }))]);
    const cur = A.seasonOf(U.todayISODate());
    data.seasons = [...new Set([cur, ...all.seasons, ...(sales.seasons || [])])].sort().reverse();
    data.harvests = all.harvests;
    render();
  }

  function render() {
    if (!root) return;
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
        <div class="card p-4 space-y-3 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-award text-amber-400"></i> Cosecha y ventas</h1>
              <p class="text-xs text-slate-400 hidden sm:block">Recolección con trazabilidad IGP, ventas de trufa y estadísticas de cada campaña</p>
            </div>
            <select id="igp-season" class="select !w-auto !py-2 !text-sm flex-shrink-0 lg:hidden" aria-label="Campaña">${data.seasons.map((s) => `<option value="${s}" ${s === season ? "selected" : ""}>${s}</option>`).join("")}</select>
          </div>
          <div class="grid ${BL.isAdmin() ? "grid-cols-2" : "grid-cols-1"} gap-2 lg:flex lg:flex-shrink-0">
            <select id="igp-season-lg" class="select !w-auto hidden lg:block" aria-label="Campaña">${data.seasons.map((s) => `<option value="${s}" ${s === season ? "selected" : ""}>Campaña ${s}</option>`).join("")}</select>
            <button id="igp-new" class="btn btn-amber justify-center"><i class="fa-solid fa-plus"></i> <span class="sm:hidden">${BL.isAdmin() ? "Cosecha" : "Registrar cosecha"}</span><span class="hidden sm:inline">Registrar cosecha</span></button>
            <button id="igp-sale" class="btn btn-primary justify-center admin-only"><i class="fa-solid fa-plus"></i> <span class="sm:hidden">Venta</span><span class="hidden sm:inline">Registrar venta</span></button>
          </div>
        </div>

        <div class="tabs-seg" role="tablist" aria-label="Secciones de cosecha y ventas">
          ${tabs().map(([id, icon, label]) => `<button data-tab="${id}" role="tab" aria-selected="${tab === id}" class="${tab === id ? "active" : ""}"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`).join("")}
        </div>

        <div id="igp-tab" class="space-y-4"></div>

        <div class="text-[11px] text-slate-500 text-center">Las categorías, la campaña y los requisitos (canifado, tapado del hoyo) siguen el prototipo y deben validarse con el pliego de condiciones vigente de la IGP.</div>
      </div>`;

    ["#igp-season", "#igp-season-lg"].forEach((sel) => root.querySelector(sel).addEventListener("change", (e) => {
      season = e.target.value;
      ["#igp-season", "#igp-season-lg"].forEach((o) => { root.querySelector(o).value = season; });
      renderTab();
    }));
    root.querySelector("#igp-new").addEventListener("click", () => openHarvestForm());
    root.querySelector("#igp-sale").addEventListener("click", () => BL.salesUI.openSaleForm());
    root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
      tab = b.dataset.tab;
      root.querySelectorAll("[data-tab]").forEach((x) => { x.classList.toggle("active", x === b); x.setAttribute("aria-selected", x === b); });
      renderTab();
    }));
    renderTab();
  }

  function renderTab() {
    const host = root.querySelector("#igp-tab");
    BL.salesUI.destroyCharts();
    if (tab === "resumen") return BL.salesUI.renderSummary(host, season);
    if (tab === "ventas") return BL.salesUI.renderSales(host, season);
    return renderHarvests(host);
  }

  function renderHarvests(host) {
    const hs = data.harvests.filter((h) => h.season === season);
    const kg = hs.reduce((a, h) => a + h.weight_g, 0) / 1000;
    const pieces = hs.reduce((a, h) => a + (h.pieces || 1), 0);
    const byCat = A.HARVEST_CATEGORIES.map((c) => ({ ...c, kg: hs.filter((h) => h.category === c.id).reduce((a, h) => a + h.weight_g, 0) / 1000 }));
    const maxCat = Math.max(0.001, ...byCat.map((c) => c.kg));

    host.innerHTML = `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="card p-4"><div class="text-xs text-slate-400">Trufa recogida</div><div class="text-2xl font-extrabold text-white">${U.num(kg, 2)} <span class="text-sm text-slate-400">kg</span></div></div>
          <div class="card p-4"><div class="text-xs text-slate-400">Lotes</div><div class="text-2xl font-extrabold text-white">${hs.length}</div><div class="text-[11px] text-slate-500">${pieces} piezas</div></div>
          <div class="card p-4"><div class="text-xs text-slate-400">Peso medio por pieza</div><div class="text-2xl font-extrabold text-white">${pieces ? U.num((kg * 1000) / pieces) : "–"} <span class="text-sm text-slate-400">g</span></div></div>
          <div class="card p-4 flex flex-col justify-between"><div class="text-xs text-slate-400">Declaración anual</div><button id="igp-report" class="btn btn-secondary btn-sm mt-1"><i class="fa-solid fa-file-export"></i> Preparar</button></div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="card p-4 lg:col-span-2 space-y-3">
            <h2 class="font-bold text-white">Lotes de la campaña ${U.esc(season)}</h2>
            ${hs.length ? `
            <div class="hidden md:block overflow-x-auto">
              <table class="table">
                <thead><tr><th>Lote</th><th>Fecha</th><th>Parcela</th><th>Categoría</th><th class="text-right">Peso</th><th>Perro</th><th></th></tr></thead>
                <tbody>${hs.map((h) => `<tr>
                  <td class="font-mono font-bold text-amber-300 whitespace-nowrap">${U.esc(h.lot_code)}</td>
                  <td class="whitespace-nowrap">${U.fmtDate(h.date)}</td>
                  <td>${U.esc(parcelName(h.parcel_id))}${h.is_igp ? "" : ' <span class="chip border-slate-700 text-slate-400">No IGP</span>'}</td>
                  <td>${U.esc(A.categoryLabel(h.category))}<div class="text-[11px] text-slate-500">${h.pieces || 1} piezas</div></td>
                  <td class="text-right font-semibold text-white whitespace-nowrap">${U.num(h.weight_g, 0)} g</td>
                  <td>${U.esc(h.dog_name)}</td>
                  <td><button data-lot="${U.esc(h.lot_code)}" class="btn btn-sm btn-secondary"><i class="fa-solid fa-qrcode"></i> Pasaporte</button></td>
                </tr>`).join("")}</tbody>
              </table>
            </div>
            <div class="md:hidden space-y-2">${hs.map((h) => `<button data-lot="${U.esc(h.lot_code)}" class="w-full text-left list-card">
              <div class="flex justify-between items-start gap-2"><div class="font-mono font-bold text-amber-300 text-sm">${U.esc(h.lot_code)}</div><div class="font-bold text-white">${U.num(h.weight_g, 0)} g</div></div>
              <div class="text-sm text-slate-200">${U.esc(A.categoryLabel(h.category))} · ${h.pieces || 1} piezas</div>
              <div class="text-xs text-slate-400">${U.fmtDate(h.date)} · ${U.esc(parcelName(h.parcel_id))} · ${U.esc(h.dog_name)}</div>
            </button>`).join("")}</div>` : `<div class="text-center py-8 text-slate-400"><i class="fa-solid fa-basket-shopping text-3xl mb-2 text-slate-600"></i><div>Aún no hay lotes en esta campaña.</div><button class="btn btn-amber mt-3" data-new><i class="fa-solid fa-plus"></i> Registrar la primera cosecha</button></div>`}
          </div>

          <div class="card p-4 space-y-3">
            <h2 class="font-bold text-white">Por categoría</h2>
            ${byCat.map((c) => `<div>
              <div class="flex justify-between text-xs"><span class="text-slate-300">${U.esc(c.label)}</span><span class="text-white font-semibold">${U.num(c.kg, 2)} kg</span></div>
              <div class="h-2 rounded-full bg-slate-800 mt-1"><div class="h-2 rounded-full bg-amber-500" style="width:${(c.kg / maxCat) * 100}%"></div></div>
            </div>`).join("")}
          </div>
        </div>`;

    host.querySelector("#igp-report").addEventListener("click", () => openAnnualReport(season));
    host.querySelectorAll("[data-new]").forEach((b) => b.addEventListener("click", () => openHarvestForm()));
    host.querySelectorAll("[data-lot]").forEach((b) => b.addEventListener("click", () => openPassport(b.dataset.lot)));
  }

  function parcelName(id) {
    const p = S.parcel(id);
    return p ? `${p.name} (${p.municipality})` : id;
  }

  // =================================================================
  // Registro de cosecha
  // =================================================================
  function openHarvestForm(opts) {
    if (typeof opts === "string") opts = { parcel_id: opts };
    if (!opts || opts.type) opts = {}; // llamado desde un evento de clic
    const parcelId = opts.parcel_id;
    const date0 = opts.date || U.todayISODate();
    const parcels = S.state.parcels;
    if (!parcels.length) { U.toast("Primero da de alta una parcela", "warning"); return openParcelForm(); }
    const lastDog = (data.harvests[0] || {});
    U.openModal({
      title: "Registrar cosecha",
      icon: "fa-basket-shopping",
      size: "lg",
      body: `
        <form id="hv-form" class="grid grid-cols-1 sm:grid-cols-2 gap-3" novalidate>
          <div><label class="label" for="hv-date">Fecha de recolección</label><input id="hv-date" type="date" class="input" max="${U.todayISODate()}" value="${U.esc(date0)}" required></div>
          <div><label class="label" for="hv-parcel">Parcela</label>
            <select id="hv-parcel" class="select">${parcels.map((p) => `<option value="${U.esc(p.id)}" ${p.id === parcelId ? "selected" : ""}>${U.esc(p.name)} (${U.esc(p.municipality)})${p.is_igp ? " · IGP" : ""}</option>`).join("")}</select></div>
          <div class="sm:col-span-2"><label class="label" for="hv-cat">Categoría</label>
            <select id="hv-cat" class="select">${A.HARVEST_CATEGORIES.map((c) => `<option value="${c.id}">${U.esc(c.label)} — ${U.esc(c.hint)}</option>`).join("")}</select></div>
          <div><label class="label" for="hv-pieces">Nº de piezas</label><input id="hv-pieces" type="number" inputmode="numeric" min="1" step="1" class="input" value="1" required></div>
          <div><label class="label" for="hv-weight">Peso total (gramos)</label><input id="hv-weight" type="number" inputmode="decimal" min="1" step="1" class="input" placeholder="Ej: 450" required></div>
          <div><label class="label" for="hv-dog">Perro trufero</label><input id="hv-dog" class="input" list="hv-dogs" placeholder="Ej: Toby" value="${U.esc(lastDog.dog_name || "")}" autocomplete="off" required><datalist id="hv-dogs"></datalist></div>
          <div><label class="label" for="hv-chip">Microchip del perro <span class="text-slate-500 font-normal">(opcional)</span></label><input id="hv-chip" class="input" inputmode="numeric" placeholder="Ej: 981002" value="${U.esc(lastDog.dog_chip || "")}"></div>
          <div class="sm:col-span-2 space-y-2 list-card">
            <label class="flex items-start gap-3 cursor-pointer"><input id="hv-canifado" type="checkbox" class="mt-1 w-5 h-5 accent-emerald-600" checked><span class="text-sm">Canifado comprobado <span class="text-slate-400">(gleba pardo-negruzca)</span></span></label>
            <label class="flex items-start gap-3 cursor-pointer"><input id="hv-hole" type="checkbox" class="mt-1 w-5 h-5 accent-emerald-600" checked><span class="text-sm">Hoyo tapado tras la extracción</span></label>
          </div>
          <div class="sm:col-span-2"><label class="label" for="hv-notes">Observaciones <span class="text-slate-500 font-normal">(opcional)</span></label><textarea id="hv-notes" class="textarea" rows="2" placeholder="Ej: buena maduración, aroma intenso"></textarea></div>
          <div id="hv-feedback" class="sm:col-span-2 space-y-1"></div>
        </form>`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: '<i class="fa-solid fa-qrcode"></i> Generar lote', cls: "btn btn-amber", close: false, onClick: (m) => submitHarvest(m) },
      ],
      onOpen: (m) => {
        // Perros dados de alta: se eligen de la lista y se rellena su microchip
        BL.api.listDogs().then((r) => {
          const dl = m.querySelector("#hv-dogs");
          if (!dl) return;
          dl.innerHTML = r.dogs.map((d) => `<option value="${U.esc(d.name)}">${U.esc(d.breed || "")}</option>`).join("");
          const fill = () => { const d = r.dogs.find((x) => x.name.toLowerCase() === m.querySelector("#hv-dog").value.trim().toLowerCase()); if (d && d.chip) m.querySelector("#hv-chip").value = d.chip; };
          m.querySelector("#hv-dog").addEventListener("change", fill);
          fill();
        }).catch(() => {});
        const upd = () => harvestFeedback(m);
        ["#hv-date", "#hv-parcel", "#hv-cat", "#hv-pieces", "#hv-weight"].forEach((sel) => m.querySelector(sel).addEventListener("input", upd));
        upd();
      },
    });
  }

  function harvestFeedback(m) {
    const fb = m.querySelector("#hv-feedback");
    const p = S.parcel(m.querySelector("#hv-parcel").value);
    const date = m.querySelector("#hv-date").value;
    const w = Number(m.querySelector("#hv-weight").value);
    const n = Number(m.querySelector("#hv-pieces").value) || 1;
    const cat = m.querySelector("#hv-cat").value;
    const msgs = [];
    if (w) {
      const err = A.validateCategory(cat, w, n);
      msgs.push(err ? `<div class="field-error"><i class="fa-solid fa-circle-xmark mr-1"></i>${U.esc(err)}</div>` : `<div class="text-xs text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i>Peso medio ${U.num(w / n)} g por pieza: encaja en la categoría.</div>`);
    }
    if (p && !p.is_igp) msgs.push('<div class="text-xs text-amber-300"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Esta parcela no está inscrita en la IGP: el lote no llevará la marca IGP.</div>');
    if (date && !A.isInSeason(date)) msgs.push('<div class="text-xs text-amber-300"><i class="fa-solid fa-triangle-exclamation mr-1"></i>La fecha está fuera de la campaña configurada.</div>');
    fb.innerHTML = msgs.join("");
  }

  async function submitHarvest(m) {
    const v = (sel) => m.querySelector(sel).value.trim();
    const payload = {
      date: v("#hv-date"), parcel_id: v("#hv-parcel"), category: v("#hv-cat"),
      pieces: Number(v("#hv-pieces")) || 1, weight_g: Number(v("#hv-weight")),
      dog_name: v("#hv-dog"), dog_chip: v("#hv-chip"), notes: v("#hv-notes"),
      canifado_ok: m.querySelector("#hv-canifado").checked, hole_filled_ok: m.querySelector("#hv-hole").checked,
    };
    if (!payload.date || !payload.weight_g || !payload.dog_name) { U.toast("Rellena fecha, peso y perro", "warning"); return false; }
    if (!payload.canifado_ok || !payload.hole_filled_ok) { U.toast("Para la IGP hay que confirmar el canifado y el tapado del hoyo", "warning"); return false; }
    const catErr = A.validateCategory(payload.category, payload.weight_g, payload.pieces);
    if (catErr) { U.toast(catErr, "warning"); return false; }

    const btn = m.querySelector("[data-actions] .btn-amber");
    btn.disabled = true;
    try {
      const r = await BL.api.createHarvest(payload);
      U.closeModal();
      U.toast(`Lote ${r.harvest.lot_code} registrado (${U.num(r.harvest.weight_g, 0)} g)`, "success");
      (r.warnings || []).forEach((w) => U.toast(w, "warning", 6000));
      season = r.harvest.season;
      await S.refreshParcels();
      S.emit("harvests:changed");
      S.emit("notebook:changed");
      openPassport(r.harvest.lot_code);
    } catch (e) {
      U.toast(e.message, "error", 6000);
      btn.disabled = false;
    }
  }

  // =================================================================
  // Pasaporte digital con QR
  // =================================================================
  async function openPassport(lotCode) {
    let h;
    try { h = (await BL.api.getHarvest(lotCode)).harvest; } catch (e) { U.toast(e.message, "error"); return; }
    const p = S.parcel(h.parcel_id) || {};
    const url = `${BL.config.PASSPORT_VERIFY_URL}${encodeURIComponent(h.lot_code)}`;
    U.openModal({
      title: "Pasaporte de trazabilidad",
      icon: "fa-qrcode",
      size: "lg",
      body: `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="flex flex-col items-center gap-2">
            <div class="bg-[#ffffff] p-3 rounded-2xl border border-slate-800"><div id="qr-box" class="w-40 h-40"></div></div>
            <div class="font-mono text-sm font-bold text-amber-300">${U.esc(h.lot_code)}</div>
            ${h.is_igp ? '<span class="chip border-amber-700/70 bg-amber-950/70 text-amber-300"><i class="fa-solid fa-award"></i> Parcela IGP Teruel</span>' : '<span class="chip border-slate-700 text-slate-400">Parcela no IGP</span>'}
          </div>
          <div class="sm:col-span-2 grid grid-cols-2 gap-2 text-sm">
            ${row("Especie", "<i>Tuber melanosporum</i> Vittad.")}
            ${row("Campaña", U.esc(h.season))}
            ${row("Fecha de recolección", U.fmtDate(h.date, { day: "numeric", month: "long", year: "numeric" }))}
            ${row("Categoría", U.esc(A.categoryLabel(h.category)))}
            ${row("Peso / piezas", `${U.num(h.weight_g, 0)} g · ${h.pieces || 1} piezas`)}
            ${row("Perro trufero", `${U.esc(h.dog_name)}${h.dog_chip ? ` <span class="text-slate-500">#${U.esc(h.dog_chip)}</span>` : ""}`)}
            ${row("Parcela", `${U.esc(p.name || "")} · ${U.esc(p.municipality || "")}`)}
            ${row("SIGPAC", p.sigpac ? `Pol. ${p.sigpac.polygon} · Parc. ${p.sigpac.parcel}` : "–")}
            ${row("Buenas prácticas", `${h.canifado_ok ? "Canifado ✓" : ""} ${h.hole_filled_ok ? "· Hoyo tapado ✓" : ""}`)}
            ${row("Suelo en la recogida", h.soil_tension_kpa !== null ? `${U.num(h.soil_tension_kpa)} kPa` : "–")}
            ${h.notes ? `<div class="col-span-2">${row("Observaciones", U.esc(h.notes))}</div>` : ""}
          </div>
        </div>
        <div class="text-[11px] text-slate-500 mt-4">Documento de trazabilidad generado por BARTOLINK. No sustituye a la certificación ni a las etiquetas oficiales del órgano de control de la IGP.</div>`,
      actions: [
        { label: '<i class="fa-solid fa-link"></i> Copiar enlace', cls: "btn btn-secondary", close: false, onClick: () => { navigator.clipboard && navigator.clipboard.writeText(url).then(() => U.toast("Enlace copiado", "success")).catch(() => U.toast(url, "info", 8000)); return false; } },
        { label: '<i class="fa-solid fa-file-pdf"></i> PDF', cls: "btn btn-secondary", close: false, onClick: () => { passportPDF(h, p, url); return false; } },
        { label: '<i class="fa-solid fa-print"></i> Imprimir etiqueta', cls: "btn btn-amber", close: false, onClick: () => { printLabel(h, p, url); return false; } },
      ],
      onOpen: (m) => makeQR(m.querySelector("#qr-box"), url, 160),
    });
  }

  function row(label, value) {
    return `<div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">${label}</div><div class="text-white font-semibold">${value}</div></div>`;
  }

  function makeQR(el, text, size) {
    if (!el) return;
    el.innerHTML = "";
    if (typeof QRCode === "undefined") { el.innerHTML = '<div class="text-xs text-slate-600 p-2">QR no disponible sin conexión</div>'; return; }
    new QRCode(el, { text, width: size, height: size, colorDark: "#000000", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
  }

  function qrDataURL(text, size) {
    const tmp = document.createElement("div");
    makeQR(tmp, text, size);
    const c = tmp.querySelector("canvas");
    return c ? c.toDataURL("image/png") : "";
  }

  function labelHTML(h, p, url) {
    const qr = qrDataURL(url, 220);
    return `<div class="igp-label">
      <div style="display:flex;gap:4mm;align-items:center">
        ${qr ? `<img src="${qr}" style="width:28mm;height:28mm">` : ""}
        <div style="flex:1">
          <div style="font-weight:700;font-size:14px">Trufa negra · <i>Tuber melanosporum</i></div>
          <div style="font-size:11px">${U.esc(A.categoryLabel(h.category))} · ${U.num(h.weight_g, 0)} g</div>
          <div style="font-size:11px">${U.esc(p.municipality || "")} (Teruel) · ${U.fmtDate(h.date)}</div>
          <div class="lot" style="margin-top:2mm">${U.esc(h.lot_code)}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2mm">
        <div style="font-size:8px;color:#333">Escanea el código para ver la trazabilidad</div>
        <img src="img/logo-wordmark-dark.png" style="height:3.2mm">
      </div>
    </div>`;
  }

  function printLabel(h, p, url) {
    const area = document.getElementById("print-area");
    area.innerHTML = labelHTML(h, p, url);
    setTimeout(() => { window.print(); }, 150);
  }

  function passportPDF(h, p, url) {
    const qr = qrDataURL(url, 260);
    const html = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #2a221d;padding-bottom:8px">
        <div><h1>Pasaporte de trazabilidad · Lote ${U.esc(h.lot_code)}</h1><div class="muted">BARTOLINK · Trufa negra (<i>Tuber melanosporum</i> Vittad.) · Campaña ${U.esc(h.season)}</div></div>
        ${qr ? `<img src="${qr}" style="width:110px;height:110px">` : ""}
      </div>
      <table>
        <tr><th>Fecha de recolección</th><td>${U.fmtDate(h.date)}</td><th>Categoría</th><td>${U.esc(A.categoryLabel(h.category))}</td></tr>
        <tr><th>Peso total</th><td>${U.num(h.weight_g, 0)} g</td><th>Nº de piezas</th><td>${h.pieces || 1}</td></tr>
        <tr><th>Parcela</th><td>${U.esc(p.name || "")}</td><th>Municipio</th><td>${U.esc(p.municipality || "")} (Teruel)</td></tr>
        <tr><th>SIGPAC</th><td>${p.sigpac ? `Polígono ${p.sigpac.polygon} · Parcela ${p.sigpac.parcel}` : "–"}</td><th>Inscrita IGP</th><td>${h.is_igp ? "Sí" : "No"}</td></tr>
        <tr><th>Perro trufero</th><td>${U.esc(h.dog_name)} ${h.dog_chip ? "#" + U.esc(h.dog_chip) : ""}</td><th>Buenas prácticas</th><td>Canifado: ${h.canifado_ok ? "Sí" : "No"} · Hoyo tapado: ${h.hole_filled_ok ? "Sí" : "No"}</td></tr>
        <tr><th>Tensión del suelo</th><td>${h.soil_tension_kpa !== null ? U.num(h.soil_tension_kpa) + " kPa" : "–"}</td><th>Observaciones</th><td>${U.esc(h.notes || "–")}</td></tr>
      </table>
      <p class="muted" style="margin-top:12px">Verificación: ${U.esc(url)}<br>Documento generado el ${new Date().toLocaleString(BL.i18n.locale())}. No sustituye a la certificación ni a las etiquetas oficiales del órgano de control de la IGP.</p>`;
    U.exportPDF(html, `Pasaporte_${h.lot_code}.pdf`, "portrait");
  }

  // =================================================================
  // Alta de parcela: selección oficial SIGPAC (tocar o buscar) o dibujo manual
  // =================================================================
  // prefill: { recintos: [recinto SIGPAC normalizado] } para abrir con recintos ya elegidos
  function openParcelForm(prefill) {
    if (prefill && prefill.type) prefill = null; // llamado desde un evento de clic
    const st = {
      mode: "sigpac",            // "sigpac" | "buscar" | "dibujar"
      selected: [],              // recintos SIGPAC elegidos
      points: [],                // contorno manual
      map: null, wms: null, selLayer: null, drawLayer: null, hoverLayer: null, busy: false,
    };
    const minZoom = BL.config.SIGPAC_MIN_ZOOM;

    U.openModal({
      title: "Alta de parcela",
      icon: "fa-map-location-dot",
      size: "xl",
      body: `
        <form id="pa-form" class="grid grid-cols-1 lg:grid-cols-5 gap-4" novalidate>
          <!-- Mapa y selección -->
          <div class="lg:col-span-3 space-y-2 lg:order-2">
            <div class="seg w-full" id="pa-modes" role="tablist">
              <button type="button" data-mode="sigpac" class="active flex-1"><i class="fa-solid fa-hand-pointer mr-1"></i>Tocar en el mapa</button>
              <button type="button" data-mode="buscar" class="flex-1"><i class="fa-solid fa-magnifying-glass mr-1"></i>Buscar por referencia</button>
              <button type="button" data-mode="dibujar" class="flex-1"><i class="fa-solid fa-draw-polygon mr-1"></i>Dibujar</button>
            </div>

            <div id="pa-search" class="hidden list-card grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <div class="col-span-2"><label class="label" for="ps-mun">Municipio (Teruel)</label><select id="ps-mun" class="select"><option value="">Cargando municipios…</option></select></div>
              <div><label class="label" for="ps-pol">Polígono</label><input id="ps-pol" type="number" inputmode="numeric" min="1" class="input" placeholder="33"></div>
              <div><label class="label" for="ps-par">Parcela</label><input id="ps-par" type="number" inputmode="numeric" min="1" class="input" placeholder="234"></div>
              <button type="button" id="ps-go" class="btn btn-primary col-span-2 sm:col-span-4"><i class="fa-solid fa-magnifying-glass"></i> Buscar en SIGPAC</button>
            </div>

            <div class="relative">
              <div id="pa-map" class="w-full h-80 lg:h-[26rem] rounded-xl overflow-hidden border border-slate-700"></div>
              <div id="pa-map-hint" class="absolute top-2 left-2 right-2 z-[500] glass-card rounded-xl px-3 py-2 text-xs text-slate-200 pointer-events-none"></div>
              <div class="absolute bottom-2 left-2 z-[500] flex gap-1">
                <button type="button" id="pa-me" class="btn btn-sm btn-secondary" title="Ir a mi ubicación"><i class="fa-solid fa-location-crosshairs"></i><span class="hidden sm:inline">Mi ubicación</span></button>
                <button type="button" id="pa-undo" class="btn btn-sm btn-secondary hidden"><i class="fa-solid fa-rotate-left"></i> Deshacer</button>
                <button type="button" id="pa-clear" class="btn btn-sm btn-secondary hidden text-red-300"><i class="fa-solid fa-trash"></i></button>
              </div>
            </div>

            <div id="pa-selection" class="space-y-1.5"></div>
            <div class="text-[11px] text-slate-500">Recintos oficiales del SIGPAC (FEGA, campaña vigente). Datos abiertos CC BY 4.0.</div>
          </div>

          <!-- Datos de la parcela -->
          <div class="lg:col-span-2 grid grid-cols-2 gap-3 content-start lg:order-1">
            <div class="col-span-2"><label class="label" for="pa-name">Nombre de la parcela</label><input id="pa-name" class="input" placeholder="Ej: La Trufeda Norte" required></div>
            <div class="col-span-2"><label class="label" for="pa-mun">Municipio</label><input id="pa-mun" class="input" list="pa-mun-list" placeholder="Se rellena al elegir en el mapa" required>
              <datalist id="pa-mun-list">${MUNICIPALITIES.map((m) => `<option value="${U.esc(m)}">`).join("")}</datalist></div>
            <div><label class="label" for="pa-pol">Polígono SIGPAC</label><input id="pa-pol" type="number" inputmode="numeric" min="1" class="input" required></div>
            <div><label class="label" for="pa-par">Parcela SIGPAC</label><input id="pa-par" type="number" inputmode="numeric" min="1" class="input" required></div>
            <div><label class="label" for="pa-host">Árbol huésped</label><select id="pa-host" class="select">
              <option value="Quercus ilex">Encina / carrasca</option><option value="Quercus faginea">Quejigo</option>
              <option value="Quercus pubescens">Roble pubescente</option><option value="Corylus avellana">Avellano</option></select></div>
            <div><label class="label" for="pa-year">Año plantación</label><input id="pa-year" type="number" inputmode="numeric" min="1950" max="${new Date().getFullYear()}" class="input" placeholder="2016"></div>
            <div><label class="label" for="pa-trees">Nº de árboles</label><input id="pa-trees" type="number" inputmode="numeric" min="1" class="input" placeholder="450"></div>
            <div><label class="label" for="pa-irr">Riego</label><select id="pa-irr" class="select"><option>Microaspersión</option><option>Goteo</option><option>Aspersión</option><option>Secano</option></select></div>
            <label class="col-span-2 list-card flex items-start gap-3 cursor-pointer"><input id="pa-igp" type="checkbox" class="mt-1 w-5 h-5 accent-amber-500" checked><span class="text-sm"><b class="text-amber-300">Inscrita en la IGP Trufa Negra de Teruel</b><br><span class="text-slate-400 text-xs">Desmárcalo si solo quieres monitorizarla.</span></span></label>
          </div>
        </form>`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: '<i class="fa-solid fa-check"></i> Dar de alta', cls: "btn btn-primary", close: false, onClick: (m) => submitParcel(m, st) },
      ],
      onOpen: (m) => setupParcelMap(m, st, prefill),
    });
  }

  function setupParcelMap(m, st, prefill) {
    if (typeof L === "undefined") { U.toast("El mapa necesita conexión a internet", "error"); return; }
    const minZoom = BL.config.SIGPAC_MIN_ZOOM;
    const map = L.map(m.querySelector("#pa-map"), { fadeAnimation: false, zoomControl: false }).setView([40.13, -0.8], 12);
    L.control.zoom({ position: "bottomright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(map);
    st.map = map;
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 20, maxNativeZoom: 19, attribution: "&copy; Esri" }).addTo(map);
    st.wms = L.tileLayer.wms(BL.config.SIGPAC_WMS_URL, {
      layers: BL.config.SIGPAC_WMS_LAYER, format: "image/png", transparent: true, version: "1.3.0",
      minZoom: minZoom - 1, maxZoom: 20, attribution: "Recintos &copy; FEGA SIGPAC",
    }).addTo(map);
    // Parcelas ya registradas como referencia
    const existing = S.state.parcels.map((p) => L.polygon(p.coords, { color: "#F6F1E2", weight: 1.5, dashArray: "4 4", fillOpacity: 0.06, interactive: false }).addTo(map));
    if (existing.length) map.fitBounds(L.featureGroup(existing).getBounds(), { padding: [20, 20] });
    st.selLayer = L.layerGroup().addTo(map);
    st.drawLayer = L.layerGroup().addTo(map);
    [80, 300].forEach((ms) => setTimeout(() => map.invalidateSize(), ms));

    const hint = m.querySelector("#pa-map-hint");
    const updateHint = () => {
      const z = map.getZoom();
      if (st.mode === "dibujar") hint.innerHTML = `<i class="fa-solid fa-draw-polygon text-amber-400 mr-1"></i>Toca cada esquina de la parcela (${st.points.length}/3 puntos mínimo).`;
      else if (z < minZoom) hint.innerHTML = `<i class="fa-solid fa-magnifying-glass-plus text-cyan-300 mr-1"></i>Acércate a tu finca (o toca el mapa para acercarte) hasta ver las líneas de los recintos.`;
      else hint.innerHTML = `<i class="fa-solid fa-hand-pointer text-emerald-400 mr-1"></i>Toca dentro de tu recinto para seleccionarlo. Toca otro para añadirlo, o uno marcado para quitarlo.`;
    };
    map.on("zoomend", updateHint);

    // ---- Selección de modo ----
    m.querySelectorAll("#pa-modes [data-mode]").forEach((b) => b.addEventListener("click", () => {
      st.mode = b.dataset.mode;
      m.querySelectorAll("#pa-modes [data-mode]").forEach((x) => x.classList.toggle("active", x === b));
      m.querySelector("#pa-search").classList.toggle("hidden", st.mode !== "buscar");
      m.querySelector("#pa-undo").classList.toggle("hidden", st.mode !== "dibujar");
      m.querySelector("#pa-clear").classList.toggle("hidden", st.mode !== "dibujar");
      if (st.mode === "buscar") loadMunicipios(m);
      if (st.mode === "dibujar") { st.selected = []; } else { st.points = []; }
      renderSelection(m, st);
      updateHint();
    }));

    // ---- Clic en el mapa ----
    map.on("click", async (e) => {
      if (st.mode === "dibujar") {
        st.points.push([+e.latlng.lat.toFixed(7), +e.latlng.lng.toFixed(7)]);
        renderSelection(m, st);
        updateHint();
        return;
      }
      if (map.getZoom() < minZoom) { map.setView(e.latlng, minZoom + 1); return; }
      if (st.busy) return;
      st.busy = true;
      hint.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-emerald-400 mr-1"></i>Consultando el SIGPAC…';
      try {
        const r = await BL.api.sigpacRecintoAt(e.latlng.lat.toFixed(7), e.latlng.lng.toFixed(7));
        if (!r.recintos.length) U.toast("En ese punto no hay ningún recinto SIGPAC", "warning");
        r.recintos.forEach((rec) => toggleRecinto(m, st, rec));
      } catch (err) {
        U.toast(err.message, "error", 6000);
      } finally {
        st.busy = false;
        updateHint();
      }
    });

    m.querySelector("#pa-undo").addEventListener("click", () => { st.points.pop(); renderSelection(m, st); updateHint(); });
    m.querySelector("#pa-clear").addEventListener("click", () => { st.points = []; renderSelection(m, st); updateHint(); });
    m.querySelector("#pa-me").addEventListener("click", () => {
      if (!navigator.geolocation) return U.toast("Ubicación no disponible en este navegador", "warning");
      navigator.geolocation.getCurrentPosition((pos) => map.setView([pos.coords.latitude, pos.coords.longitude], 17), () => U.toast("No se pudo obtener la ubicación (revisa los permisos)", "warning"), { enableHighAccuracy: true, timeout: 10000 });
    });
    m.querySelector("#ps-go").addEventListener("click", () => searchByReference(m, st));
    ["#ps-pol", "#ps-par"].forEach((sel) => m.querySelector(sel).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); searchByReference(m, st); } }));

    if (prefill && prefill.recintos && prefill.recintos.length) {
      prefill.recintos.forEach((r) => toggleRecinto(m, st, r, true));
    }
    renderSelection(m, st);
    updateHint();
  }

  async function loadMunicipios(m) {
    const sel = m.querySelector("#ps-mun");
    if (sel.dataset.loaded) return;
    try {
      const r = await BL.api.sigpacMunicipios(BL.config.SIGPAC_DEFAULT_PROVINCE);
      const munis = r.municipios.map((x) => ({ codigo: x.codigo, nombre: matchMunicipality(x.nombre) })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      sel.innerHTML = '<option value="">Elige municipio…</option>' + munis.map((x) => `<option value="${x.codigo}">${U.esc(x.nombre)}</option>`).join("");
      sel.dataset.loaded = "1";
    } catch (e) {
      sel.innerHTML = '<option value="">No disponible sin conexión</option>';
      U.toast(e.message, "error");
    }
  }

  async function searchByReference(m, st) {
    const municipio = m.querySelector("#ps-mun").value;
    const poligono = m.querySelector("#ps-pol").value;
    const parcela = m.querySelector("#ps-par").value;
    if (!municipio || !poligono || !parcela) { U.toast("Elige municipio y escribe polígono y parcela", "warning"); return; }
    const btn = m.querySelector("#ps-go");
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Buscando…';
    try {
      const r = await BL.api.sigpacParcela({ provincia: BL.config.SIGPAC_DEFAULT_PROVINCE, municipio, poligono, parcela });
      if (!r.recintos.length) { U.toast("No existe esa parcela en el SIGPAC. Revisa municipio, polígono y parcela.", "warning", 6000); return; }
      st.selected = [];
      r.recintos.forEach((rec) => toggleRecinto(m, st, rec, true));
      U.toast(`Encontrada: ${r.recintos.length} recinto(s). Quita los que no formen parte de la plantación.`, "success", 5000);
    } catch (e) {
      U.toast(e.message, "error", 6000);
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Buscar en SIGPAC';
    }
  }

  function toggleRecinto(m, st, rec, forceAdd) {
    const idx = st.selected.findIndex((x) => x.ref === rec.ref);
    if (idx >= 0 && !forceAdd) st.selected.splice(idx, 1);
    else if (idx < 0) st.selected.push(rec);
    renderSelection(m, st, true);
  }

  function renderSelection(m, st, fit) {
    const host = m.querySelector("#pa-selection");
    st.selLayer.clearLayers();
    st.drawLayer.clearLayers();

    if (st.mode === "dibujar") {
      st.points.forEach((pt) => L.marker(pt, { icon: L.divIcon({ className: "", html: '<div class="draw-vertex"></div>', iconSize: [12, 12], iconAnchor: [6, 6] }) }).addTo(st.drawLayer));
      if (st.points.length >= 2) L.polygon(st.points, { color: "#d9a043", weight: 2, fillOpacity: 0.25 }).addTo(st.drawLayer);
      host.innerHTML = st.points.length >= 3
        ? `<div class="list-card text-sm"><i class="fa-solid fa-circle-check text-emerald-400 mr-1"></i>${st.points.length} puntos · superficie aproximada <b class="text-white">${U.num(U.polygonAreaHa(st.points), 2)} ha</b> <span class="text-slate-500 text-xs">(sin validar con SIGPAC)</span></div>`
        : "";
      return;
    }

    st.selected.forEach((r) => {
      L.polygon(r.coords, { color: "#a8d5c5", weight: 3, fillColor: "#a8d5c5", fillOpacity: 0.35 })
        .bindTooltip(`${r.poligono}:${r.parcela}:${r.recinto} · ${U.num(r.superficie_ha, 4)} ha`, { sticky: true })
        .addTo(st.selLayer);
    });
    if (fit && st.selected.length) st.map.fitBounds(L.featureGroup(st.selLayer.getLayers()).getBounds(), { padding: [40, 40], maxZoom: 18 });

    if (!st.selected.length) {
      host.innerHTML = `<div class="text-xs text-slate-400 list-card"><i class="fa-solid fa-circle-info text-cyan-300 mr-1"></i>Aún no has seleccionado ningún recinto.</div>`;
      return;
    }
    const total = st.selected.reduce((a, r) => a + (r.superficie_ha || 0), 0);
    host.innerHTML = `
      ${st.selected.map((r) => `<div class="list-card !p-2.5 flex items-center gap-3">
        <span class="w-3 h-3 rounded-sm bg-cyan-400 flex-shrink-0"></span>
        <div class="flex-1 min-w-0">
          <div class="text-sm font-semibold text-white font-mono truncate">${U.esc(r.ref)}</div>
          <div class="text-xs text-slate-400">${U.esc(r.municipio_nombre)} · Pol. ${r.poligono} · Parc. ${r.parcela} · Rec. ${r.recinto} · <b class="text-slate-200">${U.num(r.superficie_ha, 4)} ha</b>${r.uso_sigpac ? ` · <span title="${U.esc(r.uso_descripcion || "")}">${U.esc(r.uso_sigpac)} (${U.esc(r.uso_descripcion || "")})</span>` : ""}</div>
        </div>
        <button type="button" data-remove="${U.esc(r.ref)}" class="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-red-300" title="Quitar"><i class="fa-solid fa-xmark"></i></button>
      </div>`).join("")}
      <div class="text-sm text-slate-300 px-1">Superficie oficial SIGPAC: <b class="text-white">${U.num(total, 4)} ha</b> (${U.num(total * 10000, 0)} m²)</div>`;
    host.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
      st.selected = st.selected.filter((x) => x.ref !== b.dataset.remove);
      renderSelection(m, st);
    }));

    // Rellena los datos de la parcela con el primer recinto
    const first = st.selected[0];
    const set = (sel, val) => { const el = m.querySelector(sel); if (el) el.value = val; };
    set("#pa-mun", matchMunicipality(first.municipio_nombre));
    set("#pa-pol", first.poligono);
    set("#pa-par", first.parcela);
  }

  // Usa la grafía con tildes de nuestra lista si coincide (SIGPAC da "SARRION")
  function matchMunicipality(name) {
    const n = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    return MUNICIPALITIES.find((x) => n(x) === n(name)) || name;
  }

  async function submitParcel(m, st) {
    const v = (sel) => m.querySelector(sel).value.trim();
    const useSigpac = st.mode !== "dibujar";
    const payload = {
      name: v("#pa-name"), municipality: v("#pa-mun"),
      sigpac_polygon: v("#pa-pol"), sigpac_parcel: v("#pa-par"),
      sigpac_enclosure: useSigpac && st.selected[0] ? st.selected[0].recinto : 1,
      host_species: v("#pa-host"), planted_year: v("#pa-year") || null, trees: v("#pa-trees") || null,
      irrigation: v("#pa-irr"), is_igp: m.querySelector("#pa-igp").checked,
      coords: useSigpac ? (st.selected.length === 1 ? st.selected[0].coords : st.selected.map((r) => r.coords)) : st.points,
      sigpac_recintos: useSigpac ? st.selected : [],
    };
    if (useSigpac && !st.selected.length) { U.toast("Selecciona al menos un recinto en el mapa (o usa «Dibujar»)", "warning"); return false; }
    if (!useSigpac && st.points.length < 3) { U.toast("Dibuja el contorno de la parcela (mínimo 3 puntos)", "warning"); return false; }
    if (!payload.name) { U.toast("Ponle un nombre a la parcela", "warning"); m.querySelector("#pa-name").focus(); return false; }
    if (!payload.municipality || !payload.sigpac_polygon || !payload.sigpac_parcel) { U.toast("Faltan municipio, polígono o parcela", "warning"); return false; }
    const btn = m.querySelector("[data-actions] .btn-primary");
    btn.disabled = true;
    try {
      const r = await BL.api.createParcel(payload);
      U.closeModal();
      U.toast(`Parcela "${r.parcel.name}" dada de alta (${U.num(r.parcel.area_ha, 2)} ha). Ya aparece en el mapa y en el cuaderno.`, "success", 5000);
      await S.refreshParcels();
      if (root && !root.classList.contains("hidden")) render();
    } catch (e) {
      U.toast(e.message, "error", 6000);
      btn.disabled = false;
    }
  }

  // =================================================================
  // Editar los datos de una parcela ya dada de alta
  // =================================================================
  function openParcelEditForm(id) {
    const p = S.parcel(id);
    if (!p) return;
    const hosts = [["Quercus ilex", "Encina / carrasca"], ["Quercus faginea", "Quejigo"], ["Quercus pubescens", "Roble pubescente"], ["Corylus avellana", "Avellano"]];
    const irr = ["Microaspersión", "Goteo", "Aspersión", "Secano"];
    U.openModal({
      title: "Editar parcela",
      icon: "fa-pen-to-square",
      size: "lg",
      body: `
        <form id="pe-form" class="grid grid-cols-2 gap-3" novalidate>
          <div class="col-span-2"><label class="label" for="pe-name">Nombre de la parcela</label><input id="pe-name" class="input" value="${U.esc(p.name)}" required></div>
          <div class="col-span-2"><label class="label" for="pe-mun">Municipio</label><input id="pe-mun" class="input" list="pe-mun-list" value="${U.esc(p.municipality)}">
            <datalist id="pe-mun-list">${MUNICIPALITIES.map((m) => `<option value="${U.esc(m)}">`).join("")}</datalist></div>
          <div><label class="label" for="pe-host">Árbol huésped</label><select id="pe-host" class="select">
            ${hosts.map(([v, l]) => `<option value="${v}" ${p.host_species === v ? "selected" : ""}>${l}</option>`).join("")}
            ${hosts.some(([v]) => v === p.host_species) ? "" : `<option value="${U.esc(p.host_species)}" selected>${U.esc(p.host_species)}</option>`}</select></div>
          <div><label class="label" for="pe-irr">Riego</label><select id="pe-irr" class="select">
            ${irr.map((v) => `<option ${p.irrigation === v ? "selected" : ""}>${v}</option>`).join("")}
            ${!p.irrigation || irr.includes(p.irrigation) ? "" : `<option selected>${U.esc(p.irrigation)}</option>`}</select></div>
          <div><label class="label" for="pe-year">Año plantación</label><input id="pe-year" type="number" inputmode="numeric" min="1950" max="${new Date().getFullYear()}" class="input" value="${p.planted_year || ""}"></div>
          <div><label class="label" for="pe-trees">Nº de árboles</label><input id="pe-trees" type="number" inputmode="numeric" min="1" class="input" value="${p.trees || ""}"></div>
          <div class="col-span-2"><label class="label" for="pe-notes">Notas</label><textarea id="pe-notes" class="textarea" rows="2" placeholder="Accesos, llaves, particularidades…">${U.esc(p.notes || "")}</textarea></div>
          <label class="col-span-2 list-card flex items-start gap-3 cursor-pointer"><input id="pe-igp" type="checkbox" class="mt-1 w-5 h-5 accent-amber-500" ${p.is_igp ? "checked" : ""}><span class="text-sm"><b class="text-amber-300">Inscrita en la IGP Trufa Negra de Teruel</b><br><span class="text-slate-400 text-xs">Desmárcalo si solo quieres monitorizarla.</span></span></label>
          <div class="col-span-2 list-card text-xs text-slate-400">
            <div class="font-semibold text-slate-200 mb-0.5"><i class="fa-solid fa-vector-square text-cyan-300 mr-1"></i>Referencia SIGPAC</div>
            <div>Polígono ${p.sigpac.polygon} · Parcela ${p.sigpac.parcel} · ${U.num(p.area_ha, 2)} ha</div>
            <div>El contorno y los recintos no se cambian aquí: si la parcela ha cambiado, bórrala y vuelve a darla de alta desde el mapa.</div>
          </div>
        </form>`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: '<i class="fa-solid fa-check"></i> Guardar cambios', cls: "btn btn-primary", close: false, onClick: async (m) => {
          const v = (sel) => m.querySelector(sel).value.trim();
          if (!v("#pe-name")) { U.toast("Ponle un nombre a la parcela", "warning"); m.querySelector("#pe-name").focus(); return false; }
          const btn = m.querySelector("[data-actions] .btn-primary");
          btn.disabled = true;
          try {
            await BL.api.updateParcel(p.id, {
              name: v("#pe-name"), municipality: v("#pe-mun"), host_species: v("#pe-host"), irrigation: v("#pe-irr"),
              planted_year: v("#pe-year") || null, trees: v("#pe-trees") || null, notes: v("#pe-notes"),
              is_igp: m.querySelector("#pe-igp").checked,
            });
            U.closeModal();
            U.toast("Datos de la parcela guardados", "success");
            await S.refreshParcels();
          } catch (e) { U.toast(e.message, "error", 6000); btn.disabled = false; }
          return false;
        } },
      ],
    });
  }

  async function deleteParcel(id) {
    const p = S.parcel(id);
    if (!p) return;
    if (!(await U.confirmDialog(`¿Borrar la parcela "${p.name}"? Se eliminarán también sus anotaciones del cuaderno.`, { okLabel: "Borrar", danger: true }))) return;
    try {
      await BL.api.deleteParcel(id);
      U.toast("Parcela borrada", "success");
      await S.refreshParcels();
      if (visible()) render();
    } catch (e) { U.toast(e.message, "error", 6000); }
  }

  // =================================================================
  // Declaración anual de producción
  // =================================================================
  async function openAnnualReport(seasonSel) {
    let rep;
    try { rep = await BL.api.annualReport(seasonSel); } catch (e) { U.toast(e.message, "error"); return; }
    const cats = A.HARVEST_CATEGORIES;
    const body = `
      <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div class="text-sm text-slate-300">Campaña <b class="text-white">${U.esc(rep.season)}</b> · ${rep.total_lots} lotes · <b class="text-amber-300">${U.num(rep.total_kg, 3)} kg</b></div>
        <select id="rep-season" class="select !w-auto">${data.seasons.map((s) => `<option ${s === rep.season ? "selected" : ""}>${s}</option>`).join("")}</select>
      </div>
      ${rep.rows.length ? `<div class="overflow-x-auto"><table class="table">
        <thead><tr><th>Parcela</th><th>SIGPAC</th><th>IGP</th>${cats.map((c) => `<th class="text-right">${U.esc(c.label)}</th>`).join("")}<th class="text-right">Total kg</th></tr></thead>
        <tbody>${rep.rows.map((r) => `<tr><td><b class="text-white">${U.esc(r.parcel_name)}</b><div class="text-xs text-slate-400">${U.esc(r.municipality)}</div></td><td class="font-mono text-xs">${U.esc(r.sigpac)}</td><td>${r.is_igp ? "Sí" : "No"}</td>
          ${cats.map((c) => `<td class="text-right">${r.by_category[c.id] ? U.num(r.by_category[c.id], 3) : "–"}</td>`).join("")}<td class="text-right font-bold text-amber-300">${U.num(r.total_kg, 3)}</td></tr>`).join("")}
          <tr><td colspan="3" class="font-bold text-white">TOTAL</td>${cats.map((c) => `<td class="text-right font-semibold">${U.num(rep.rows.reduce((a, r) => a + (r.by_category[c.id] || 0), 0), 3)}</td>`).join("")}<td class="text-right font-extrabold text-amber-300">${U.num(rep.total_kg, 3)}</td></tr>
        </tbody></table></div>` : '<div class="text-slate-400 text-center py-6">No hay cosechas registradas en esta campaña.</div>'}
      <div class="text-[11px] text-slate-500 mt-3">Resumen para preparar la declaración. El formato oficial lo marca el órgano de gestión de la IGP.</div>`;

    U.openModal({
      title: "Declaración anual de producción",
      icon: "fa-file-export",
      size: "xl",
      body,
      actions: [
        { label: '<i class="fa-solid fa-file-csv"></i> Excel (CSV)', cls: "btn btn-secondary", close: false, onClick: () => { reportCSV(rep); return false; } },
        { label: '<i class="fa-solid fa-file-pdf"></i> PDF', cls: "btn btn-primary", close: false, onClick: () => { reportPDF(rep); return false; } },
      ],
      onOpen: (m) => m.querySelector("#rep-season").addEventListener("change", (e) => openAnnualReport(e.target.value)),
    });
  }

  function reportCSV(rep) {
    const rows = rep.rows.map((r) => {
      const o = { campana: rep.season, parcela: r.parcel_name, municipio: r.municipality, sigpac: r.sigpac, igp: r.is_igp ? "Sí" : "No", superficie_ha: r.area_ha, lotes: r.lots };
      A.HARVEST_CATEGORIES.forEach((c) => { o[`kg_${c.id.toLowerCase()}`] = (r.by_category[c.id] || 0).toString().replace(".", ","); });
      o.total_kg = r.total_kg.toString().replace(".", ",");
      return o;
    });
    U.downloadCSV(`Declaracion_produccion_${rep.season.replace("/", "-")}.csv`, rows);
  }

  function reportPDF(rep) {
    const cats = A.HARVEST_CATEGORIES;
    const html = `
      <h1>Declaración anual de producción · Campaña ${U.esc(rep.season)}</h1>
      <div class="muted">Trufa negra (<i>Tuber melanosporum</i>) · Provincia de Teruel · Generado por BARTOLINK el ${new Date().toLocaleString(BL.i18n.locale())}</div>
      <table>
        <tr><th>Parcela</th><th>Municipio</th><th>SIGPAC</th><th>IGP</th><th>Sup. (ha)</th>${cats.map((c) => `<th>${U.esc(c.label)} (kg)</th>`).join("")}<th>Total (kg)</th></tr>
        ${rep.rows.map((r) => `<tr><td>${U.esc(r.parcel_name)}</td><td>${U.esc(r.municipality)}</td><td>${U.esc(r.sigpac)}</td><td>${r.is_igp ? "Sí" : "No"}</td><td>${U.num(r.area_ha, 2)}</td>${cats.map((c) => `<td>${r.by_category[c.id] ? U.num(r.by_category[c.id], 3) : "–"}</td>`).join("")}<td><b>${U.num(r.total_kg, 3)}</b></td></tr>`).join("")}
        <tr class="total"><td colspan="5">TOTAL (${rep.total_lots} lotes)</td>${cats.map((c) => `<td>${U.num(rep.rows.reduce((a, r) => a + (r.by_category[c.id] || 0), 0), 3)}</td>`).join("")}<td>${U.num(rep.total_kg, 3)}</td></tr>
      </table>
      <p class="muted" style="margin-top:16px">Firma del titular: ______________________________ &nbsp;&nbsp; Fecha: ____ / ____ / ________</p>
      <p class="muted">Resumen de apoyo. El formato oficial de la declaración lo establece el órgano de gestión de la IGP.</p>`;
    U.exportPDF(html, `Declaracion_produccion_${rep.season.replace("/", "-")}.pdf`, "landscape");
  }

  return { init, show, openParcelForm, openParcelEditForm, openHarvestForm, deleteParcel, openAnnualReport };
})();
