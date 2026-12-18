/* BARTOLINK · Calendario de la explotación: labores, lluvia, cosechas y ventas
 * BL.calendarWidget.create(host, opts) crea un calendario dentro de cualquier contenedor
 * (se usa en la sección Calendario y en la pantalla de Inicio).
 */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.calendarWidget = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;

  const KIND = {
    LABOR: { label: "Labores", color: "cyan", icon: "fa-person-digging" },
    LLUVIA: { label: "Lluvia", color: "blue", icon: "fa-cloud-rain" },
    COSECHA: { label: "Cosechas", color: "violet", icon: "fa-basket-shopping" },
    VENTA: { label: "Ventas", color: "emerald", icon: "fa-receipt" },
    PERRO: { label: "Perros", color: "orange", icon: "fa-dog" },
  };
  const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

  function create(root, opts = {}) {
  let month = null;        // "YYYY-MM"
  let selected = null;     // "YYYY-MM-DD"
  let parcelFilter = "";
  const kinds = { LABOR: true, LLUVIA: true, COSECHA: true, VENTA: true, PERRO: true };
  let events = [];
  let loading = true;

  const visible = () => root && root.isConnected && root.offsetParent !== null;
  const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };

  function eventStyle(e) {
    if (e.kind === "LABOR") { const lt = A.laborType(e.type); return { color: lt.color, icon: lt.icon }; }
    return KIND[e.kind];
  }

  ["notebook:changed", "sales:changed", "harvests:changed"].forEach((evt) => S.on(evt, () => { if (visible()) load(); }));
  S.on("parcels:changed", () => { if (visible()) { renderShell(); load(); } });

  async function show(params = {}) {
    await S.ensureLoaded();
    const today = U.todayISODate();
    if (params.fecha) { selected = params.fecha; month = params.fecha.slice(0, 7); }
    if (!month) month = today.slice(0, 7);
    if (!selected) selected = today;
    if (params.parcela) parcelFilter = params.parcela;
    renderShell();
    await load();
  }

  function gridRange() {
    const first = new Date(month + "-01T12:00:00");
    const start = new Date(first);
    start.setDate(1 - ((first.getDay() + 6) % 7)); // lunes anterior
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    const end = new Date(last);
    end.setDate(last.getDate() + (6 - ((last.getDay() + 6) % 7))); // domingo posterior
    return { start, end };
  }

  function renderShell() {
    const t0 = new Date(month + "-15T12:00:00").toLocaleDateString(BL.i18n.locale(), { month: "long", year: "numeric" });
    const title = t0.charAt(0).toUpperCase() + t0.slice(1);
    root.innerHTML = `
      <div class="${opts.compact ? "space-y-3" : "p-4 md:p-6 max-w-7xl mx-auto flex flex-col gap-4"}">
        <div class="${opts.compact ? "" : "card p-4 "}flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            ${opts.compact ? `<h2 class="text-base font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-calendar-days text-emerald-400"></i> ${U.esc(opts.title || "Calendario")}</h2>` : `<h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-calendar-days text-emerald-400"></i> Calendario</h1>`}
            <div class="flex items-center gap-1">
              <button data-nav="-1" class="w-9 h-9 rounded-xl hover:bg-slate-800 text-slate-300" aria-label="Mes anterior"><i class="fa-solid fa-chevron-left"></i></button>
              <div class="font-bold text-white min-w-[9.5rem] text-center">${U.esc(title)}</div>
              <button data-nav="1" class="w-9 h-9 rounded-xl hover:bg-slate-800 text-slate-300" aria-label="Mes siguiente"><i class="fa-solid fa-chevron-right"></i></button>
              <button data-today class="btn btn-sm btn-secondary ml-1">Hoy</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <select id="cal-parcel" class="select !w-auto" aria-label="Parcela"><option value="">Todas las parcelas</option>${S.state.parcels.map((p) => `<option value="${U.esc(p.id)}" ${p.id === parcelFilter ? "selected" : ""}>${U.esc(p.name)}</option>`).join("")}</select>
            <div class="flex flex-wrap gap-1">${Object.entries(KIND).filter(([k]) => k !== "VENTA" || BL.isAdmin()).map(([k, v]) => `<button data-kind="${k}" class="chip !py-1.5 !px-3 ${kinds[k] ? `border-${v.color}-600 bg-${v.color}-950/70 text-${v.color}-300` : "border-slate-700 bg-slate-900 text-slate-500 line-through"}"><i class="fa-solid ${v.icon}"></i>${v.label}</button>`).join("")}</div>
          </div>
        </div>

        ${opts.compact ? '<div id="cal-summary" class="hidden"></div>' : '<div id="cal-summary" class="grid grid-cols-2 md:grid-cols-4 gap-3 order-last md:order-none"></div>'}

        <div class="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div class="xl:col-span-2 ${opts.compact ? "rounded-2xl border border-slate-800 bg-[#FBF7F0]" : "card"} p-2 sm:p-3">
            <div class="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500 uppercase pb-2">${WEEKDAYS.map((d) => `<div>${d}</div>`).join("")}</div>
            <div id="cal-grid" class="grid grid-cols-7 gap-1"></div>
          </div>
          <div id="cal-day" class="${opts.compact ? "rounded-2xl border border-slate-800 bg-[#FBF7F0]" : "card"} p-4 space-y-3 self-start"></div>
        </div>
      </div>`;

    root.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => {
      const d = new Date(month + "-15T12:00:00");
      d.setMonth(d.getMonth() + Number(b.dataset.nav));
      month = iso(d).slice(0, 7);
      selected = month === U.todayISODate().slice(0, 7) ? U.todayISODate() : month + "-01";
      renderShell();
      load();
    }));
    root.querySelector("[data-today]").addEventListener("click", () => { month = U.todayISODate().slice(0, 7); selected = U.todayISODate(); renderShell(); load(); });
    root.querySelector("#cal-parcel").addEventListener("change", (e) => { parcelFilter = e.target.value; load(); });
    root.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => { kinds[b.dataset.kind] = !kinds[b.dataset.kind]; renderShell(); renderAll(); }));
    renderAll();
  }

  async function load() {
    const { start, end } = gridRange();
    loading = true;
    try {
      const r = await BL.api.calendar(iso(start), iso(end), parcelFilter || undefined);
      events = r.events;
    } catch (e) {
      U.toast(e.message, "error");
      events = [];
    }
    loading = false;
    if (visible()) renderAll();
  }

  function filtered() { return events.filter((e) => kinds[e.kind]); }

  function renderAll() {
    if (!root.querySelector("#cal-grid")) return;
    renderSummary();
    renderGrid();
    renderDay();
  }

  function renderSummary() {
    if (opts.compact) return;
    if (loading) { root.querySelector("#cal-summary").innerHTML = '<div class="skeleton h-[4.5rem]"></div>'.repeat(4); return; }
    const inMonth = filtered().filter((e) => e.date.startsWith(month));
    const labors = inMonth.filter((e) => e.kind === "LABOR").length;
    const rain = inMonth.filter((e) => e.kind === "LLUVIA");
    const rainMm = rain.reduce((a, e) => a + (Number(e.quantity) || 0), 0);
    const harvestKg = inMonth.filter((e) => e.kind === "COSECHA").reduce((a, e) => a + (Number(e.quantity) || 0), 0) / 1000;
    const sales = inMonth.filter((e) => e.kind === "VENTA");
    const salesEur = sales.reduce((a, e) => a + (e.total_eur || 0), 0);
    const parcelsWithRain = new Set(rain.map((e) => e.parcel_id)).size || 1;
    root.querySelector("#cal-summary").innerHTML = `
      <div class="card p-3"><div class="text-xs text-slate-400"><i class="fa-solid fa-person-digging text-cyan-400 mr-1"></i>Labores del mes</div><div class="text-xl font-extrabold text-white">${labors}</div></div>
      <div class="card p-3"><div class="text-xs text-slate-400"><i class="fa-solid fa-cloud-rain text-blue-400 mr-1"></i>Lluvia registrada</div><div class="text-xl font-extrabold text-white">${U.num(rainMm / parcelsWithRain)} <span class="text-sm text-slate-400">mm</span></div><div class="text-[11px] text-slate-500">${parcelFilter ? "en la parcela" : "media por parcela con pluviómetro"}</div></div>
      <div class="card p-3"><div class="text-xs text-slate-400"><i class="fa-solid fa-basket-shopping text-violet-400 mr-1"></i>Trufa recogida</div><div class="text-xl font-extrabold text-white">${U.num(harvestKg, 2)} <span class="text-sm text-slate-400">kg</span></div></div>
      <div class="card p-3 admin-only"><div class="text-xs text-slate-400"><i class="fa-solid fa-receipt text-emerald-400 mr-1"></i>Ventas del mes</div><div class="text-xl font-extrabold text-emerald-300">${U.num(salesEur, 0)} €</div><div class="text-[11px] text-slate-500">${sales.length} ventas</div></div>`;
  }

  function renderGrid() {
    const { start, end } = gridRange();
    const today = U.todayISODate();
    const evs = filtered();
    const byDay = {};
    evs.forEach((e) => (byDay[e.date] = byDay[e.date] || []).push(e));
    let html = "";
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = iso(d);
      const list = byDay[key] || [];
      const out = !key.startsWith(month);
      const isSel = key === selected;
      const isToday = key === today;
      const rain = list.filter((e) => e.kind === "LLUVIA").reduce((a, e) => a + (Number(e.quantity) || 0), 0);
      html += `<button data-day="${key}" class="text-left rounded-xl border p-1 sm:p-1.5 min-h-[3.4rem] sm:min-h-[6.5rem] flex flex-col gap-0.5 transition
          ${isSel ? "border-emerald-500 bg-emerald-950/40" : "border-slate-800 hover:border-slate-600 bg-slate-950/40"} ${out ? "opacity-40" : ""}">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold ${isToday ? "bg-emerald-600 text-cream rounded-full w-6 h-6 flex items-center justify-center" : "text-slate-300"}">${d.getDate()}</span>
          ${rain ? `<span class="text-[10px] text-blue-300 font-semibold hidden sm:inline"><i class="fa-solid fa-droplet"></i> ${U.num(rain)}</span>` : ""}
        </div>
        <div class="hidden sm:flex flex-col gap-0.5">
          ${list.slice(0, 3).map((e) => { const st = eventStyle(e); return `<div class="truncate text-[10.5px] leading-tight rounded-md px-1.5 py-0.5 bg-${st.color}-950/80 text-${st.color}-200 border border-${st.color}-800/50"><i class="fa-solid ${st.icon} mr-0.5"></i>${U.esc(e.title)}</div>`; }).join("")}
          ${list.length > 3 ? `<div class="text-[10px] text-slate-400 px-1">+${list.length - 3} más</div>` : ""}
        </div>
        <div class="flex sm:hidden flex-wrap gap-0.5 mt-auto">
          ${[...new Set(list.map((e) => eventStyle(e).color))].slice(0, 4).map((c) => `<span class="w-1.5 h-1.5 rounded-full bg-${c}-400"></span>`).join("")}
        </div>
      </button>`;
    }
    const grid = root.querySelector("#cal-grid");
    grid.innerHTML = html;
    grid.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => {
      selected = b.dataset.day;
      if (!selected.startsWith(month)) { month = selected.slice(0, 7); renderShell(); load(); return; }
      renderGrid();
      renderDay();
      if (window.innerWidth < 1280) setTimeout(() => U.scrollIntoWorkspace(root.querySelector("#cal-day")), 50);
    }));
  }

  function renderDay() {
    const host = root.querySelector("#cal-day");
    const list = filtered().filter((e) => e.date === selected);
    const future = selected > U.todayISODate();
    const parcelQ = parcelFilter ? { parcel_id: parcelFilter } : {};
    host.innerHTML = `
      <div>
        <div class="text-xs text-slate-400 uppercase font-semibold tracking-wider">Día seleccionado</div>
        <div class="text-lg font-extrabold text-white">${U.esc((() => { const d = new Date(selected + "T12:00:00").toLocaleDateString(BL.i18n.locale(), { weekday: "long", day: "numeric", month: "long" }); return d.charAt(0).toUpperCase() + d.slice(1); })())}</div>
      </div>
      ${list.length ? `<div class="space-y-2">${list.map((e) => {
        const st = eventStyle(e);
        return `<button data-event="${U.esc(e.id)}" class="w-full text-left list-card hover:border-${st.color}-600/60 transition flex items-start gap-3">
          <div class="w-9 h-9 rounded-xl bg-${st.color}-500/15 text-${st.color}-400 flex items-center justify-center flex-shrink-0"><i class="fa-solid ${st.icon}"></i></div>
          <div class="flex-1 min-w-0">
            <div class="text-sm font-semibold text-white">${U.esc(e.kind === "LABOR" ? A.laborType(e.type).label : e.title)}${e.parcel_name ? ` <span class="text-slate-400 font-normal">· ${U.esc(e.parcel_name)}</span>` : ""}</div>
            <div class="text-xs text-slate-400 line-clamp-2">${U.esc(e.detail || "")}</div>
          </div>
        </button>`;
      }).join("")}</div>` : `<div class="text-sm text-slate-400">${future ? "Día futuro: aún no hay nada que registrar." : "No hay nada registrado este día."}</div>`}
      ${future ? "" : `<div>
        <div class="text-xs text-slate-400 font-semibold mb-2">Añadir en este día</div>
        <div class="grid grid-cols-2 gap-2">
          <button data-add="labor" class="btn btn-secondary btn-sm"><i class="fa-solid fa-pen text-cyan-400"></i> Labor</button>
          <button data-add="lluvia" class="btn btn-secondary btn-sm"><i class="fa-solid fa-cloud-rain text-blue-400"></i> Lluvia</button>
          <button data-add="cosecha" class="btn btn-secondary btn-sm"><i class="fa-solid fa-basket-shopping text-violet-400"></i> Cosecha</button>
          <button data-add="venta" class="btn btn-secondary btn-sm admin-only"><i class="fa-solid fa-receipt text-emerald-400"></i> Venta</button>
        </div>
      </div>`}`;

    host.querySelectorAll("[data-event]").forEach((b) => b.addEventListener("click", () => openEvent(list.find((e) => e.id === b.dataset.event))));
    const add = {
      labor: () => BL.modules.notebook.openEntryForm({ date: selected, ...parcelQ }),
      lluvia: () => BL.modules.notebook.openEntryForm({ date: selected, type: "PLUVIOMETRIA", unit: "mm", detail: "Lectura de pluviómetro", ...parcelQ }),
      cosecha: () => BL.modules.igp.openHarvestForm({ date: selected, ...parcelQ }),
      venta: () => BL.salesUI.openSaleForm({ date: selected }),
    };
    host.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", add[b.dataset.add]));
  }

  function openEvent(e) {
    if (!e) return;
    const st = eventStyle(e);
    const rows = [
      ["Fecha", U.fmtDate(e.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })],
      e.parcel_name ? ["Parcela", U.esc(e.parcel_name)] : null,
      e.kind === "LABOR" ? ["Labor", U.esc(A.laborType(e.type).label)] : null,
      e.kind === "PERRO" ? ["Perro", U.esc(e.dog_name)] : null,
      e.kind === "VENTA" ? ["Comprador", U.esc(e.buyer_name)] : null,
      e.kind === "VENTA" ? ["Importe", `${U.num(e.total_eur, 2)} € · ${e.paid ? "cobrada" : '<span class="text-red-300">pendiente de cobro</span>'}`] : null,
      e.quantity !== null && e.quantity !== undefined && e.kind !== "VENTA" ? ["Cantidad", `${U.num(e.quantity, 2)} ${U.esc(e.unit || "")}`] : null,
      e.product ? ["Producto", U.esc(e.product) + (e.dose ? ` · ${U.esc(e.dose)}` : "")] : null,
      e.operator ? ["Realizado por", U.esc(e.operator)] : null,
      ["Detalle", U.esc(e.detail || "–")],
    ].filter(Boolean);
    const actions = [];
    if (e.kind === "COSECHA") {
      const lot = (e.detail || "").match(/TRUF-\d{4}-[A-Z]+-\d{4}/);
      if (lot) actions.push({ label: '<i class="fa-solid fa-qrcode"></i> Ver pasaporte', cls: "btn btn-secondary", onClick: () => { setTimeout(() => BL.navigate("igp", { lote: lot[0] }), 50); } });
    }
    if (e.kind === "PERRO") actions.push({ label: '<i class="fa-solid fa-dog"></i> Ver la cartilla', cls: "btn btn-secondary", onClick: () => { setTimeout(() => BL.navigate("perros", { id: e.dog_id }), 50); } });
    if (e.kind === "VENTA") actions.push({ label: '<i class="fa-solid fa-chart-column"></i> Ver en Cosecha y ventas', cls: "btn btn-secondary", onClick: () => { setTimeout(() => BL.navigate("igp", { tab: "ventas" }), 50); } });
    if (e.deletable) actions.push({ label: '<i class="fa-solid fa-trash"></i> Borrar', cls: "btn btn-danger", close: false, onClick: async () => {
      if (!(await U.confirmDialog("¿Borrar este registro?", { okLabel: "Borrar", danger: true }))) return false;
      try {
        if (e.kind === "VENTA") { await BL.api.deleteSale(e.id); S.emit("sales:changed"); }
        else { await BL.api.deleteNotebookEntry(e.id); S.emit("notebook:changed"); }
        U.toast("Registro borrado", "success");
      } catch (err) { U.toast(err.message, "error"); }
    } });
    actions.push({ label: "Cerrar", cls: "btn btn-primary" });
    U.openModal({
      title: e.kind === "LABOR" ? A.laborType(e.type).label : e.title,
      icon: st.icon,
      size: "md",
      body: `<div class="grid grid-cols-1 gap-2">${rows.map(([k, v]) => `<div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">${k}</div><div class="text-white text-sm">${v}</div></div>`).join("")}</div>`,
      actions,
    });
  }

  return { show, reload: load };
  }

  return { create };
})();

// Sección "Calendario" del menú
BL.modules.calendar = (function () {
  let widget = null;
  return {
    init(el) { widget = BL.calendarWidget.create(el); },
    show(params) { return widget.show(params); },
  };
})();
