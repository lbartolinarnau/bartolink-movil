/* BARTOLINK · Ventas de trufa y resumen de campaña (gráficas y estadísticas)
 * Lo usa la sección "Cosecha y ventas" (igp.js), el calendario y el asistente.
 */
window.BL = window.BL || {};

BL.salesUI = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  let charts = [];

  const CAT_COLORS = { EXTRA: "#d9a043", PRIMERA_MAS20: "#8aa14a", PRIMERA_MENOS20: "#a8d5c5", PEQUENA: "#a77f9f", TROZOS: "#c3a3bd" };
  const eur = (v, d = 2) => `${U.num(v, d)} €`;

  function destroyCharts() { charts.forEach((c) => c.destroy()); charts = []; }

  function chartOpts(extra) {
    return Object.assign({
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: "#4F4238", boxWidth: 12, font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: "#6A5A4A", font: { size: 10 } }, grid: { display: false } },
        y: { ticks: { color: "#6A5A4A" }, grid: { color: "#EDE3D3" }, beginAtZero: true },
      },
    }, extra || {});
  }

  function kpi(label, value, sub, cls) {
    return `<div class="card p-4"><div class="text-xs text-slate-400">${label}</div><div class="text-2xl font-extrabold ${cls || "text-white"}">${value}</div>${sub ? `<div class="text-[11px] text-slate-500">${sub}</div>` : ""}</div>`;
  }

  // =================================================================
  // Resumen de campaña
  // =================================================================
  async function renderSummary(host, season) {
    destroyCharts();
    host.innerHTML = `<div class="grid grid-cols-2 lg:grid-cols-3 gap-3">${'<div class="skeleton h-24"></div>'.repeat(6)}</div>`;
    let r;
    try { r = await BL.api.seasonSummary(season); } catch (e) { host.innerHTML = `<div class="card p-6 text-red-300">${U.esc(e.message)}</div>`; return; }

    if (r.money_hidden) return renderProductionSummary(host, r);
    const empty = !r.lots && !r.sales_count;
    host.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-6 gap-3">
        ${kpi("Trufa recogida", `${U.num(r.harvested_kg, 2)} <span class="text-sm text-slate-400">kg</span>`, `${r.lots} lotes`)}
        ${kpi("Trufa vendida", `${U.num(r.sold_kg, 2)} <span class="text-sm text-slate-400">kg</span>`, `${r.sales_count} ventas`)}
        ${kpi("En stock", `${U.num(r.stock_kg, 2)} <span class="text-sm text-slate-400">kg</span>`, "recogida sin vender", r.stock_kg > 0 ? "text-amber-300" : "text-white")}
        ${kpi("Ingresos", eur(r.revenue_eur, 0), "", "text-emerald-300")}
        ${kpi("Precio medio", r.avg_price_eur_kg ? `${U.num(r.avg_price_eur_kg, 0)} <span class="text-sm text-slate-400">€/kg</span>` : "–", "")}
        ${kpi("Pendiente de cobro", eur(r.pending_eur, 0), "", r.pending_eur > 0 ? "text-red-300" : "text-white")}
      </div>
      ${empty ? `<div class="card p-8 text-center text-slate-400"><i class="fa-solid fa-chart-column text-3xl text-slate-600 mb-2"></i><div>Todavía no hay cosechas ni ventas en la campaña ${U.esc(season)}.</div></div>` : `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="card p-4"><h3 class="font-bold text-white text-sm mb-1">Recolección por semana</h3><div class="text-xs text-slate-400 mb-2">Kilos recogidos cada semana de la campaña</div><div class="h-56 md:h-64 relative"><canvas id="ch-weekly"></canvas></div></div>
        <div class="card p-4"><h3 class="font-bold text-white text-sm mb-1">Ventas por mes</h3><div class="text-xs text-slate-400 mb-2">Ingresos (barras) y kilos vendidos (línea)</div><div class="h-56 md:h-64 relative"><canvas id="ch-monthly"></canvas></div></div>
        <div class="card p-4"><h3 class="font-bold text-white text-sm mb-1">Cosechado, vendido y en stock por categoría</h3><div class="text-xs text-slate-400 mb-2">Kilos</div><div class="h-56 md:h-64 relative"><canvas id="ch-cat"></canvas></div></div>
        <div class="card p-4"><h3 class="font-bold text-white text-sm mb-1">Precio medio de venta por categoría</h3><div class="text-xs text-slate-400 mb-2">€/kg</div><div class="h-56 md:h-64 relative"><canvas id="ch-price"></canvas></div></div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="card p-4 space-y-2">
          <h3 class="font-bold text-white text-sm">Compradores</h3>
          ${r.buyers.length ? `<div class="md:hidden space-y-2">${r.buyers.map((b) => `<div class="list-card">
              <div class="flex justify-between items-start gap-2"><b class="text-white">${U.esc(b.buyer_name)}</b><b class="text-emerald-300 whitespace-nowrap">${eur(b.revenue_eur, 0)}</b></div>
              <div class="text-xs text-slate-400">${U.esc(A.buyerTypeLabel(b.buyer_type))} · ${b.sales} ventas · ${U.num(b.kg, 2)} kg · ${U.num(b.revenue_eur / b.kg, 0)} €/kg</div>
              ${b.pending_eur ? `<div class="text-xs text-red-300 font-semibold mt-0.5">Pendiente de cobro: ${eur(b.pending_eur, 0)}</div>` : ""}
            </div>`).join("")}</div>
          <div class="hidden md:block overflow-x-auto"><table class="table"><thead><tr><th>Comprador</th><th class="text-right">Kg</th><th class="text-right">Ingresos</th><th class="text-right">€/kg</th><th class="text-right">Pendiente</th></tr></thead><tbody>
            ${r.buyers.map((b) => `<tr><td><b class="text-white">${U.esc(b.buyer_name)}</b><div class="text-[11px] text-slate-500">${U.esc(A.buyerTypeLabel(b.buyer_type))} · ${b.sales} ventas</div></td><td class="text-right">${U.num(b.kg, 2)}</td><td class="text-right font-semibold text-emerald-300">${eur(b.revenue_eur, 0)}</td><td class="text-right">${U.num(b.revenue_eur / b.kg, 0)}</td><td class="text-right ${b.pending_eur ? "text-red-300" : "text-slate-500"}">${b.pending_eur ? eur(b.pending_eur, 0) : "—"}</td></tr>`).join("")}
          </tbody></table></div>` : '<div class="text-sm text-slate-400">Sin ventas en esta campaña.</div>'}
        </div>
        <div class="card p-4 space-y-2">
          <h3 class="font-bold text-white text-sm">Producción por parcela</h3>
          ${r.by_parcel.length ? `<div class="md:hidden space-y-2">${r.by_parcel.map((p) => `<div class="list-card flex justify-between items-center gap-2">
              <div class="min-w-0"><b class="text-white">${U.esc(p.parcel_name)}</b><div class="text-xs text-slate-400">${U.num(p.kg, 2)} kg · ${U.num(p.area_ha, 2)} ha</div></div>
              <div class="text-right flex-shrink-0"><div class="font-bold text-amber-300">${p.kg_per_ha !== null ? U.num(p.kg_per_ha, 2) : "–"}</div><div class="text-xs text-slate-400">kg/ha</div></div>
            </div>`).join("")}</div>
          <div class="hidden md:block overflow-x-auto"><table class="table"><thead><tr><th>Parcela</th><th class="text-right">Kg</th><th class="text-right">Superficie</th><th class="text-right">Kg/ha</th></tr></thead><tbody>
            ${r.by_parcel.map((p) => `<tr><td><b class="text-white">${U.esc(p.parcel_name)}</b></td><td class="text-right">${U.num(p.kg, 2)}</td><td class="text-right">${U.num(p.area_ha, 2)} ha</td><td class="text-right font-semibold text-amber-300">${p.kg_per_ha !== null ? U.num(p.kg_per_ha, 2) : "–"}</td></tr>`).join("")}
          </tbody></table></div>` : '<div class="text-sm text-slate-400">Sin cosechas en esta campaña.</div>'}
        </div>
      </div>`}`;

    if (empty || typeof Chart === "undefined") return;
    const mk = (id, cfg) => { const c = host.querySelector("#" + id); if (c) charts.push(new Chart(c.getContext("2d"), cfg)); };
    const cats = r.by_category;

    mk("ch-weekly", {
      type: "bar",
      data: { labels: r.weekly_harvest.map((w) => U.fmtDate(w.week_start, { day: "numeric", month: "short" })), datasets: [{ label: BL.i18n.t("Kg recogidos"), data: r.weekly_harvest.map((w) => w.kg), backgroundColor: "#d9a043", borderRadius: 6 }] },
      options: chartOpts({ plugins: { legend: { display: false } } }),
    });
    mk("ch-monthly", {
      data: {
        labels: r.monthly_sales.map((x) => new Date(x.month + "-15").toLocaleDateString(BL.i18n.locale(), { month: "short", year: "2-digit" })),
        datasets: [
          { type: "bar", label: BL.i18n.t("Ingresos (€)"), data: r.monthly_sales.map((x) => x.revenue_eur), backgroundColor: "#8aa14a", borderRadius: 6, yAxisID: "y" },
          { type: "line", label: BL.i18n.t("Kg vendidos"), data: r.monthly_sales.map((x) => x.kg), borderColor: "#d9a043", backgroundColor: "#d9a043", tension: 0.3, yAxisID: "y1" },
        ],
      },
      options: chartOpts({ scales: {
        x: { ticks: { color: "#6A5A4A" }, grid: { display: false } },
        y: { position: "left", beginAtZero: true, title: { display: true, text: "€", color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { color: "#EDE3D3" } },
        y1: { position: "right", beginAtZero: true, title: { display: true, text: "kg", color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { display: false } },
      } }),
    });
    mk("ch-cat", {
      type: "bar",
      data: { labels: cats.map((c) => c.label), datasets: [
        { label: BL.i18n.t("Cosechado"), data: cats.map((c) => c.harvested_kg), backgroundColor: "#d9a043", borderRadius: 4 },
        { label: BL.i18n.t("Vendido"), data: cats.map((c) => c.sold_kg), backgroundColor: "#8aa14a", borderRadius: 4 },
        { label: BL.i18n.t("En stock"), data: cats.map((c) => c.stock_kg), backgroundColor: "#85735f", borderRadius: 4 },
      ] },
      options: chartOpts(),
    });
    mk("ch-price", {
      type: "bar",
      data: { labels: cats.map((c) => c.label), datasets: [{ label: BL.i18n.t("€/kg"), data: cats.map((c) => c.avg_price_eur_kg || 0), backgroundColor: cats.map((c) => CAT_COLORS[c.category]), borderRadius: 6 }] },
      options: chartOpts({ plugins: { legend: { display: false } } }),
    });
  }

  // Resumen para trabajadores: solo producción (sin ventas, precios ni ingresos)
  function renderProductionSummary(host, r) {
    const pieces = null;
    host.innerHTML = `
      <div class="grid grid-cols-2 gap-3">
        ${kpi("Trufa recogida", `${U.num(r.harvested_kg, 2)} <span class="text-sm text-slate-400">kg</span>`, `${r.lots} lotes`)}
        ${kpi("Lotes registrados", `${r.lots}`, `campaña ${U.esc(r.season)}`)}
      </div>
      ${!r.lots ? `<div class="card p-8 text-center text-slate-400"><i class="fa-solid fa-basket-shopping text-3xl text-slate-600 mb-2"></i><div>Todavía no hay cosechas en la campaña ${U.esc(r.season)}.</div></div>` : `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="card p-4"><h3 class="font-bold text-white text-sm mb-1">Recolección por semana</h3><div class="text-xs text-slate-400 mb-2">Kilos recogidos cada semana de la campaña</div><div class="h-56 md:h-64 relative"><canvas id="ch-weekly"></canvas></div></div>
        <div class="card p-4"><h3 class="font-bold text-white text-sm mb-1">Recogido por categoría</h3><div class="text-xs text-slate-400 mb-2">Kilos</div><div class="h-56 md:h-64 relative"><canvas id="ch-cat"></canvas></div></div>
      </div>
      <div class="card p-4 space-y-2">
        <h3 class="font-bold text-white text-sm">Producción por parcela</h3>
        ${r.by_parcel.map((p) => `<div class="list-card flex justify-between items-center gap-2">
          <div class="min-w-0"><b class="text-white">${U.esc(p.parcel_name)}</b><div class="text-xs text-slate-400">${U.num(p.area_ha, 2)} ha</div></div>
          <div class="text-right flex-shrink-0"><div class="font-bold text-amber-300">${U.num(p.kg, 2)} kg</div><div class="text-xs text-slate-400">${p.kg_per_ha !== null ? U.num(p.kg_per_ha, 2) + " kg/ha" : ""}</div></div>
        </div>`).join("")}
      </div>`}`;
    if (!r.lots || typeof Chart === "undefined") return;
    const mk = (id, cfg) => { const c = host.querySelector("#" + id); if (c) charts.push(new Chart(c.getContext("2d"), cfg)); };
    mk("ch-weekly", {
      type: "bar",
      data: { labels: r.weekly_harvest.map((w) => U.fmtDate(w.week_start, { day: "numeric", month: "short" })), datasets: [{ label: BL.i18n.t("Kg recogidos"), data: r.weekly_harvest.map((w) => w.kg), backgroundColor: "#d9a043", borderRadius: 6 }] },
      options: chartOpts({ plugins: { legend: { display: false } } }),
    });
    mk("ch-cat", {
      type: "bar",
      data: { labels: r.by_category.map((c) => c.label), datasets: [{ label: BL.i18n.t("Kg"), data: r.by_category.map((c) => c.harvested_kg), backgroundColor: r.by_category.map((c) => CAT_COLORS[c.category]), borderRadius: 6 }] },
      options: chartOpts({ plugins: { legend: { display: false } } }),
    });
  }

  // =================================================================
  // Listado de ventas
  // =================================================================
  const filters = { q: "", status: "" };

  async function renderSales(host, season) {
    destroyCharts();
    host.innerHTML = `<div class="skeleton h-40"></div>`;
    let list;
    try { list = (await BL.api.listSales({ season })).sales; } catch (e) { host.innerHTML = `<div class="card p-6 text-red-300">${U.esc(e.message)}</div>`; return; }

    const apply = () => list.filter((x) =>
      (!filters.q || `${x.buyer_name} ${x.invoice_ref} ${x.notes}`.toLowerCase().includes(filters.q.toLowerCase())) &&
      (!filters.status || (filters.status === "PAGADA" ? x.paid : !x.paid)));

    const draw = () => {
      const rows = apply();
      const tkg = rows.reduce((a, x) => a + x.weight_g, 0) / 1000;
      const teur = rows.reduce((a, x) => a + x.total_eur, 0);
      host.querySelector("#sl-list").innerHTML = rows.length ? `
        <div class="hidden md:block card overflow-x-auto">
          <table class="table">
            <thead><tr><th>Fecha</th><th>Comprador</th><th>Categoría</th><th class="text-right">Kg</th><th class="text-right">€/kg</th><th class="text-right">Total</th><th>Cobro</th><th></th></tr></thead>
            <tbody>${rows.map((x) => `<tr>
              <td class="whitespace-nowrap font-mono text-xs">${U.fmtDate(x.date)}</td>
              <td><b class="text-white">${U.esc(x.buyer_name)}</b><div class="text-[11px] text-slate-500">${U.esc(A.buyerTypeLabel(x.buyer_type))}${x.buyer_tax_id ? ` · ${U.esc(x.buyer_tax_id)}` : ""}${x.invoice_ref ? ` · Fra. ${U.esc(x.invoice_ref)}` : ""}</div>${x.lot_codes && x.lot_codes.length ? `<div class="text-[11px] text-amber-300/80 font-mono">${x.lot_codes.map(U.esc).join(", ")}</div>` : ""}</td>
              <td><span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${CAT_COLORS[x.category]}"></span>${U.esc(A.categoryLabel(x.category))}</td>
              <td class="text-right">${U.num(x.weight_g / 1000, 3)}</td>
              <td class="text-right">${U.num(x.price_eur_kg, 0)}</td>
              <td class="text-right font-semibold text-emerald-300 whitespace-nowrap">${eur(x.total_eur)}</td>
              <td>${x.paid ? '<span class="chip border-emerald-700/60 bg-emerald-950/60 text-emerald-300">Cobrada</span>' : '<span class="chip border-red-700/60 bg-red-950/60 text-red-300">Pendiente</span>'}</td>
              <td><button data-del="${U.esc(x.id)}" class="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-red-300" title="Borrar"><i class="fa-solid fa-trash"></i></button></td>
            </tr>`).join("")}
            <tr><td colspan="3" class="font-bold text-white">TOTAL</td><td class="text-right font-bold">${U.num(tkg, 3)}</td><td class="text-right">${tkg ? U.num(teur / tkg, 0) : "–"}</td><td class="text-right font-extrabold text-emerald-300">${eur(teur)}</td><td colspan="2"></td></tr>
            </tbody>
          </table>
        </div>
        <div class="md:hidden space-y-2">
          <div class="list-card flex justify-between text-sm"><span class="text-slate-400">${rows.length} ventas · ${U.num(tkg, 2)} kg</span><b class="text-emerald-300">${eur(teur, 0)}</b></div>
          ${rows.map((x) => `<div class="list-card">
            <div class="flex justify-between items-start gap-2"><b class="text-white">${U.esc(x.buyer_name)}</b><b class="text-emerald-300 whitespace-nowrap">${eur(x.total_eur)}</b></div>
            <div class="text-sm text-slate-300">${U.esc(A.categoryLabel(x.category))} · ${U.num(x.weight_g / 1000, 3)} kg · ${U.num(x.price_eur_kg, 0)} €/kg</div>
            <div class="flex justify-between items-center mt-1"><span class="text-xs text-slate-400">${U.fmtDate(x.date)} · ${x.paid ? '<span class="text-emerald-300">Cobrada</span>' : '<span class="text-red-300">Pendiente</span>'}</span>
            <button data-del="${U.esc(x.id)}" class="text-xs text-slate-500 hover:text-red-300 p-1"><i class="fa-solid fa-trash"></i></button></div>
          </div>`).join("")}
        </div>` : `<div class="card p-8 text-center text-slate-400"><i class="fa-solid fa-receipt text-3xl text-slate-600 mb-2"></i><div>No hay ventas${filters.q || filters.status ? " con estos filtros" : ` en la campaña ${U.esc(season)}`}.</div><button class="btn btn-primary mt-3" data-newsale><i class="fa-solid fa-plus"></i> Registrar venta</button></div>`;
      host.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => removeSale(b.dataset.del)));
      host.querySelectorAll("[data-newsale]").forEach((b) => b.addEventListener("click", () => openSaleForm()));
    };

    host.innerHTML = `
      <div class="card p-4 grid grid-cols-2 gap-2 md:flex md:flex-row md:items-end">
        <div class="col-span-2 md:flex-1"><label class="label">Buscar</label><input id="sl-q" class="input" placeholder="Comprador, factura…" value="${U.esc(filters.q)}"></div>
        <div class="min-w-0"><label class="label">Cobro</label><select id="sl-status" class="select"><option value="">Todas</option><option value="PAGADA" ${filters.status === "PAGADA" ? "selected" : ""}>Cobradas</option><option value="PENDIENTE" ${filters.status === "PENDIENTE" ? "selected" : ""}>Pendientes</option></select></div>
        <div class="flex gap-2 self-end min-w-0">
          <button id="sl-csv" class="btn btn-secondary flex-1 justify-center !px-2" title="Descargar en Excel"><i class="fa-solid fa-file-csv"></i> <span class="xs-hide">Excel</span></button>
          <button id="sl-pdf" class="btn btn-secondary flex-1 justify-center !px-2" title="Descargar en PDF"><i class="fa-solid fa-file-pdf"></i> <span class="xs-hide">PDF</span></button>
        </div>
      </div>
      <div id="sl-list"></div>`;
    host.querySelector("#sl-q").addEventListener("input", U.debounce((e) => { filters.q = e.target.value; draw(); }, 200));
    host.querySelector("#sl-status").addEventListener("change", (e) => { filters.status = e.target.value; draw(); });
    host.querySelector("#sl-csv").addEventListener("click", () => exportCSV(apply(), season));
    host.querySelector("#sl-pdf").addEventListener("click", () => exportPDF(apply(), season));
    draw();
  }

  async function removeSale(id) {
    if (!(await U.confirmDialog("¿Borrar esta venta?", { okLabel: "Borrar", danger: true }))) return;
    try {
      await BL.api.deleteSale(id);
      U.toast("Venta borrada", "success");
      S.emit("sales:changed");
    } catch (e) { U.toast(e.message, "error"); }
  }

  function exportCSV(rows, season) {
    U.downloadCSV(`Ventas_trufa_${season.replace("/", "-")}.csv`, rows.map((x) => ({
      fecha: U.fmtDate(x.date), comprador: x.buyer_name, tipo: A.buyerTypeLabel(x.buyer_type), nif_cif: x.buyer_tax_id,
      categoria: A.categoryLabel(x.category), kg: String(x.weight_g / 1000).replace(".", ","), precio_eur_kg: String(x.price_eur_kg).replace(".", ","),
      total_eur: String(x.total_eur).replace(".", ","), cobrada: x.paid ? "Sí" : "No", factura: x.invoice_ref, lotes: (x.lot_codes || []).join(" "), notas: x.notes,
    })));
  }

  function exportPDF(rows, season) {
    if (!rows.length) { U.toast("No hay ventas que exportar", "warning"); return; }
    const tkg = rows.reduce((a, x) => a + x.weight_g, 0) / 1000;
    const teur = rows.reduce((a, x) => a + x.total_eur, 0);
    const html = `
      <h1>Registro de ventas de trufa · Campaña ${U.esc(season)}</h1>
      <div class="muted">Generado por BARTOLINK el ${new Date().toLocaleString(BL.i18n.locale())}</div>
      <table>
        <tr><th>Fecha</th><th>Comprador</th><th>NIF/CIF</th><th>Categoría</th><th>Kg</th><th>€/kg</th><th>Total €</th><th>Cobrada</th><th>Factura</th><th>Lotes</th></tr>
        ${rows.map((x) => `<tr><td>${U.fmtDate(x.date)}</td><td>${U.esc(x.buyer_name)}</td><td>${U.esc(x.buyer_tax_id || "")}</td><td>${U.esc(A.categoryLabel(x.category))}</td><td>${U.num(x.weight_g / 1000, 3)}</td><td>${U.num(x.price_eur_kg, 2)}</td><td>${U.num(x.total_eur, 2)}</td><td>${x.paid ? "Sí" : "No"}</td><td>${U.esc(x.invoice_ref || "")}</td><td>${(x.lot_codes || []).map(U.esc).join(", ")}</td></tr>`).join("")}
        <tr class="total"><td colspan="4">TOTAL (${rows.length} ventas)</td><td>${U.num(tkg, 3)}</td><td>${U.num(teur / tkg, 2)}</td><td>${U.num(teur, 2)}</td><td colspan="3"></td></tr>
      </table>`;
    U.exportPDF(html, `Ventas_trufa_${season.replace("/", "-")}.pdf`, "landscape");
  }

  // =================================================================
  // Formulario de venta
  // =================================================================
  async function openSaleForm(prefill = {}) {
    const date0 = prefill.date || U.todayISODate();
    let sales = [], harvests = [], summary = null;
    try {
      [sales, harvests, summary] = await Promise.all([
        BL.api.listSales().then((r) => r.sales),
        BL.api.listHarvests({ season: A.seasonOf(date0) }).then((r) => r.harvests),
        BL.api.seasonSummary(A.seasonOf(date0)),
      ]);
    } catch (e) { /* el formulario funciona igualmente */ }
    const buyers = [];
    sales.forEach((x) => { if (!buyers.some((b) => b.buyer_name === x.buyer_name)) buyers.push({ buyer_name: x.buyer_name, buyer_type: x.buyer_type, buyer_tax_id: x.buyer_tax_id }); });

    U.openModal({
      title: "Registrar venta de trufa",
      icon: "fa-receipt",
      size: "lg",
      body: `
        <form class="grid grid-cols-1 sm:grid-cols-2 gap-3" novalidate>
          <div><label class="label" for="sv-date">Fecha de venta</label><input id="sv-date" type="date" class="input" max="${U.todayISODate()}" value="${U.esc(date0)}"></div>
          <div><label class="label" for="sv-cat">Categoría</label><select id="sv-cat" class="select">${A.HARVEST_CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === (prefill.category || "EXTRA") ? "selected" : ""}>${U.esc(c.label)}</option>`).join("")}</select></div>
          <div class="sm:col-span-2"><label class="label" for="sv-buyer">Comprador (empresa o persona)</label><input id="sv-buyer" class="input" list="sv-buyers" placeholder="Ej: Trufas Demo S.L." value="${U.esc(prefill.buyer_name || "")}">
            <datalist id="sv-buyers">${buyers.map((b) => `<option value="${U.esc(b.buyer_name)}">`).join("")}</datalist></div>
          <div><label class="label" for="sv-btype">Tipo de comprador</label><select id="sv-btype" class="select">${A.BUYER_TYPES.map((b) => `<option value="${b.id}" ${b.id === (prefill.buyer_type || "EMPRESA") ? "selected" : ""}>${U.esc(b.label)}</option>`).join("")}</select></div>
          <div><label class="label" for="sv-nif">NIF / CIF <span class="text-slate-500 font-normal">(opcional)</span></label><input id="sv-nif" class="input" value="${U.esc(prefill.buyer_tax_id || "")}"></div>
          <div><label class="label" for="sv-kg">Cantidad (kg)</label><input id="sv-kg" type="number" inputmode="decimal" step="0.001" min="0" class="input" placeholder="Ej: 1,250" value="${prefill.weight_g ? prefill.weight_g / 1000 : ""}"></div>
          <div><label class="label" for="sv-price">Precio (€/kg)</label><input id="sv-price" type="number" inputmode="decimal" step="0.01" min="0" class="input" placeholder="Ej: 900" value="${prefill.price_eur_kg || ""}"></div>
          <div class="sm:col-span-2 list-card flex flex-wrap items-center justify-between gap-2">
            <div class="text-sm text-slate-300">Total: <b id="sv-total" class="text-emerald-300 text-lg">0,00 €</b></div>
            <div class="text-xs text-slate-400" id="sv-stock"></div>
          </div>
          <div class="sm:col-span-2"><label class="label">Lotes vendidos <span class="text-slate-500 font-normal">(opcional, para la trazabilidad)</span></label><div id="sv-lots" class="flex flex-wrap gap-1.5"></div></div>
          <div><label class="label" for="sv-inv">Nº de factura / albarán <span class="text-slate-500 font-normal">(opcional)</span></label><input id="sv-inv" class="input"></div>
          <label class="list-card flex items-center gap-3 cursor-pointer self-end"><input id="sv-paid" type="checkbox" class="w-5 h-5 accent-emerald-600" ${prefill.paid ? "checked" : ""}><span class="text-sm">Ya está cobrada</span></label>
          <div class="sm:col-span-2"><label class="label" for="sv-notes">Notas <span class="text-slate-500 font-normal">(opcional)</span></label><textarea id="sv-notes" class="textarea" rows="2"></textarea></div>
        </form>`,
      actions: [
        { label: BL.i18n.t("Cancelar"), cls: "btn btn-secondary" },
        { label: BL.i18n.t('<i class="fa-solid fa-check"></i> Guardar venta'), cls: "btn btn-primary", close: false, onClick: (m) => submitSale(m, prefill.origin) },
      ],
      onOpen: (m) => {
        const upd = () => {
          const kg = Number(m.querySelector("#sv-kg").value) || 0;
          const pr = Number(m.querySelector("#sv-price").value) || 0;
          m.querySelector("#sv-total").textContent = eur(kg * pr);
          const cat = m.querySelector("#sv-cat").value;
          const c = summary && summary.by_category.find((x) => x.category === cat);
          m.querySelector("#sv-stock").innerHTML = c ? `Stock de ${U.esc(c.label)} esta campaña: <b class="${kg > c.stock_kg ? "text-amber-300" : "text-slate-200"}">${U.num(c.stock_kg, 3)} kg</b>${c.avg_price_eur_kg ? ` · precio medio ${U.num(c.avg_price_eur_kg, 0)} €/kg` : ""}` : "";
          const lots = harvests.filter((h) => h.category === cat);
          const lotsHost = m.querySelector("#sv-lots");
          const checked = new Set([...lotsHost.querySelectorAll("input:checked")].map((i) => i.value));
          lotsHost.innerHTML = lots.length ? lots.map((h) => `<label class="chip border-slate-700 bg-slate-900 text-slate-300 cursor-pointer !py-1"><input type="checkbox" value="${U.esc(h.lot_code)}" class="accent-amber-500" ${checked.has(h.lot_code) ? "checked" : ""}> <span class="font-mono">${U.esc(h.lot_code)}</span> · ${U.num(h.weight_g, 0)} g</label>`).join("") : '<span class="text-xs text-slate-500">No hay lotes de esta categoría en la campaña.</span>';
        };
        ["#sv-kg", "#sv-price"].forEach((s) => m.querySelector(s).addEventListener("input", upd));
        m.querySelector("#sv-cat").addEventListener("change", upd);
        m.querySelector("#sv-buyer").addEventListener("change", (e) => {
          const b = buyers.find((x) => x.buyer_name === e.target.value);
          if (b) { m.querySelector("#sv-btype").value = b.buyer_type; m.querySelector("#sv-nif").value = b.buyer_tax_id || ""; }
        });
        upd();
      },
    });
  }

  async function submitSale(m, origin) {
    const v = (sel) => m.querySelector(sel).value.trim();
    const payload = {
      date: v("#sv-date"), category: v("#sv-cat"), buyer_name: v("#sv-buyer"), buyer_type: v("#sv-btype"), buyer_tax_id: v("#sv-nif"),
      weight_g: Math.round((Number(v("#sv-kg")) || 0) * 1000), price_eur_kg: Number(v("#sv-price")) || 0,
      lot_codes: [...m.querySelectorAll("#sv-lots input:checked")].map((i) => i.value),
      invoice_ref: v("#sv-inv"), paid: m.querySelector("#sv-paid").checked, notes: v("#sv-notes"), origin: origin || "MANUAL",
    };
    if (!payload.buyer_name) { U.toast("Indica quién compra la trufa", "warning"); return false; }
    if (!payload.weight_g) { U.toast("Indica la cantidad vendida en kg", "warning"); return false; }
    if (!payload.price_eur_kg) { U.toast("Indica el precio por kilo", "warning"); return false; }
    const btn = m.querySelector("[data-actions] .btn-primary");
    btn.disabled = true;
    try {
      const r = await BL.api.createSale(payload);
      U.closeModal();
      U.toast(`Venta guardada: ${U.num(r.sale.weight_g / 1000, 3)} kg a ${r.sale.buyer_name} por ${eur(r.sale.total_eur)}`, "success", 5000);
      (r.warnings || []).forEach((w) => U.toast(w, "warning", 8000));
      S.emit("sales:changed");
    } catch (e) {
      U.toast(e.message, "error", 6000);
      btn.disabled = false;
      return false;
    }
  }

  return { renderSummary, renderSales, openSaleForm, destroyCharts };
})();
