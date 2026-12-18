/* BARTOLINK · Cuaderno de campo (registro de labores) */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.notebook = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  let root;
  let entries = [];
  const filters = { parcel: "", type: "", from: "", to: "", q: "" };

  const ORIGINS = {
    MANUAL: { label: "Manual", icon: "fa-hand", cls: "text-slate-400" },
    VOZ: { label: "Dictado", icon: "fa-microphone", cls: "text-amber-300" },
    ASISTENTE_IA: { label: "Asistente IA", icon: "fa-robot", cls: "text-violet-300" },
    SISTEMA: { label: "Automático", icon: "fa-gears", cls: "text-cyan-300" },
  };

  function init(el) { root = el; }

  async function show(params) {
    await S.ensureLoaded();
    if (params.parcela) filters.parcel = params.parcela;
    await load();
    if (params.nuevo) {
      openEntryForm({ parcel_id: params.parcela });
      history.replaceState(null, "", "#/cuaderno");
    } else if (params.lluvia) {
      openEntryForm({ parcel_id: params.parcela, type: "PLUVIOMETRIA", unit: "mm", detail: "Lectura de pluviómetro" });
      history.replaceState(null, "", "#/cuaderno");
    }
  }

  async function load() {
    if (!root.innerHTML) root.innerHTML = `<div class="p-4 md:p-6 max-w-6xl mx-auto space-y-4">${'<div class="skeleton h-24"></div>'.repeat(3)}</div>`;
    const r = await BL.api.listNotebook();
    entries = r.entries;
    render();
  }

  function filtered() {
    const q = filters.q.toLowerCase();
    return entries.filter((e) =>
      (!filters.parcel || e.parcel_id === filters.parcel) &&
      (!filters.type || e.type === filters.type) &&
      (!filters.from || e.date >= filters.from) &&
      (!filters.to || e.date <= filters.to) &&
      (!q || `${e.detail} ${e.product} ${e.parcel_name} ${e.operator}`.toLowerCase().includes(q)));
  }

  function render() {
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
        <div class="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-book text-cyan-400"></i> Cuaderno de campo</h1>
            <p class="text-xs text-slate-400 hidden sm:block">Todas las labores de tus parcelas: riegos, tratamientos, nidos, recolección…</p>
          </div>
          <div class="grid grid-cols-2 gap-2 md:flex">
            <button id="nb-new" class="btn btn-primary col-span-2 justify-center"><i class="fa-solid fa-plus"></i> Nueva anotación</button>
            <button id="nb-pdf" class="btn btn-secondary justify-center"><i class="fa-solid fa-file-pdf"></i> PDF</button>
            <button id="nb-csv" class="btn btn-secondary justify-center"><i class="fa-solid fa-file-csv"></i> Excel</button>
          </div>
        </div>

        <div class="card p-4 grid grid-cols-2 md:grid-cols-5 gap-2">
          <div class="col-span-2 md:col-span-1 flex items-end gap-2">
            <div class="flex-1"><label class="label">Buscar</label><input id="f-q" class="input" placeholder="Producto, detalle…" value="${U.esc(filters.q)}"></div>
            <button id="f-more" type="button" class="btn btn-secondary md:hidden flex-shrink-0" aria-expanded="false"><i class="fa-solid fa-sliders"></i> Filtros${filters.parcel || filters.type || filters.from || filters.to ? ' <span class="w-2 h-2 rounded-full bg-amber-500"></span>' : ""}</button>
          </div>
          <div class="nb-extra hidden md:block"><label class="label">Parcela</label><select id="f-parcel" class="select"><option value="">Todas</option>${S.state.parcels.map((p) => `<option value="${U.esc(p.id)}" ${filters.parcel === p.id ? "selected" : ""}>${U.esc(p.name)}</option>`).join("")}</select></div>
          <div class="nb-extra hidden md:block"><label class="label">Tipo de labor</label><select id="f-type" class="select"><option value="">Todas</option>${A.LABOR_TYPES.map((t) => `<option value="${t.id}" ${filters.type === t.id ? "selected" : ""}>${U.esc(t.label)}</option>`).join("")}</select></div>
          <div class="nb-extra hidden md:block"><label class="label">Desde</label><input id="f-from" type="date" class="input" value="${filters.from}"></div>
          <div class="nb-extra hidden md:block"><label class="label">Hasta</label><input id="f-to" type="date" class="input" value="${filters.to}"></div>
        </div>

        <div id="nb-list"></div>
      </div>`;

    root.querySelector("#nb-new").addEventListener("click", () => openEntryForm({ parcel_id: filters.parcel }));
    root.querySelector("#f-more").addEventListener("click", (e) => {
      const open = e.currentTarget.getAttribute("aria-expanded") !== "true";
      e.currentTarget.setAttribute("aria-expanded", open);
      root.querySelectorAll(".nb-extra").forEach((x) => x.classList.toggle("hidden", !open));
    });
    root.querySelector("#nb-pdf").addEventListener("click", exportPDF);
    root.querySelector("#nb-csv").addEventListener("click", exportCSV);
    const bind = (id, key, evt) => root.querySelector(id).addEventListener(evt || "change", (e) => { filters[key] = e.target.value; renderList(); });
    bind("#f-parcel", "parcel"); bind("#f-type", "type"); bind("#f-from", "from"); bind("#f-to", "to");
    root.querySelector("#f-q").addEventListener("input", U.debounce((e) => { filters.q = e.target.value; renderList(); }, 200));
    renderList();
  }

  function typeChip(type) {
    const t = A.laborType(type);
    return `<span class="chip border-${t.color}-700/60 bg-${t.color}-950/60 text-${t.color}-300"><i class="fa-solid ${t.icon}"></i>${U.esc(t.label)}</span>`;
  }

  function qty(e) { return e.quantity !== null && e.quantity !== undefined && e.quantity !== "" ? `${U.num(e.quantity, 2)} ${U.esc(e.unit || "")}` : ""; }

  function renderList() {
    const list = filtered();
    const host = root.querySelector("#nb-list");
    if (!list.length) {
      host.innerHTML = `<div class="card p-8 text-center text-slate-400"><i class="fa-solid fa-book-open text-3xl text-slate-600 mb-2"></i><div>No hay anotaciones con estos filtros.</div></div>`;
      return;
    }
    host.innerHTML = `
      <div class="text-xs text-slate-500 mb-2">${list.length} anotaciones</div>
      <div class="hidden md:block card overflow-x-auto">
        <table class="table">
          <thead><tr><th>Fecha</th><th>Parcela</th><th>Labor</th><th>Detalle</th><th>Producto / dosis</th><th class="text-right">Cantidad</th><th>Origen</th><th></th></tr></thead>
          <tbody>${list.map((e) => {
            const o = ORIGINS[e.origin] || ORIGINS.MANUAL;
            return `<tr>
              <td class="whitespace-nowrap font-mono text-xs">${U.fmtDate(e.date)}</td>
              <td><b class="text-white">${U.esc(e.parcel_name)}</b><div class="text-[11px] text-slate-500">${U.esc(e.municipality)} · ${U.esc(e.sigpac)}</div></td>
              <td>${typeChip(e.type)}</td>
              <td class="max-w-xs">${U.esc(e.detail)}${e.operator ? `<div class="text-[11px] text-slate-500">${U.esc(e.operator)}</div>` : ""}</td>
              <td class="text-xs">${U.esc(e.product || "–")}${e.dose ? `<div class="text-slate-500">${U.esc(e.dose)}</div>` : ""}</td>
              <td class="text-right whitespace-nowrap">${qty(e) || "–"}</td>
              <td class="whitespace-nowrap text-xs ${o.cls}"><i class="fa-solid ${o.icon} mr-1"></i>${o.label}</td>
              <td>${canDelete(e) ? `<button data-del="${U.esc(e.id)}" class="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-red-300" title="Borrar"><i class="fa-solid fa-trash"></i></button>` : ""}</td>
            </tr>`;
          }).join("")}</tbody>
        </table>
      </div>
      <div class="md:hidden space-y-2">${list.map((e) => {
        const o = ORIGINS[e.origin] || ORIGINS.MANUAL;
        return `<div class="list-card">
          <div class="flex items-center justify-between gap-2">${typeChip(e.type)}<span class="text-xs text-slate-400">${U.fmtDate(e.date)}</span></div>
          <div class="text-sm text-white font-semibold mt-2">${U.esc(e.detail)}</div>
          <div class="text-xs text-slate-400 mt-0.5">${U.esc(e.parcel_name)}${e.product ? ` · ${U.esc(e.product)}` : ""}${e.dose ? ` (${U.esc(e.dose)})` : ""}${qty(e) ? ` · ${qty(e)}` : ""}</div>
          <div class="flex items-center justify-between mt-1"><span class="text-[11px] ${o.cls}"><i class="fa-solid ${o.icon} mr-1"></i>${o.label}</span>
          ${canDelete(e) ? `<button data-del="${U.esc(e.id)}" class="text-xs text-slate-500 hover:text-red-300 p-1"><i class="fa-solid fa-trash"></i> Borrar</button>` : ""}</div>
        </div>`;
      }).join("")}</div>`;
    host.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => removeEntry(b.dataset.del)));
  }

  function canDelete(e) { return e.type !== "COSECHA" && e.type !== "ALTA_PARCELA"; }

  async function removeEntry(id) {
    if (!(await U.confirmDialog("¿Borrar esta anotación del cuaderno?", { okLabel: "Borrar", danger: true }))) return;
    try {
      await BL.api.deleteNotebookEntry(id);
      U.toast("Anotación borrada", "success");
      await load();
    } catch (e) { U.toast(e.message, "error"); }
  }

  // ---------------- Formulario ----------------
  function openEntryForm(prefill = {}) {
    const parcels = S.state.parcels;
    const p = prefill;
    U.openModal({
      title: p.type === "PLUVIOMETRIA" ? "Anotar lluvia del pluviómetro" : "Nueva anotación",
      icon: "fa-pen-to-square",
      size: "lg",
      body: `
        <form class="grid grid-cols-1 sm:grid-cols-2 gap-3" novalidate>
          <div><label class="label" for="nb-date">Fecha</label><input id="nb-date" type="date" class="input" max="${U.todayISODate()}" value="${U.esc(p.date || U.todayISODate())}"></div>
          <div><label class="label" for="nb-parcel">Parcela</label><select id="nb-parcel" class="select"><option value="">Elige parcela…</option>${parcels.map((x) => `<option value="${U.esc(x.id)}" ${x.id === p.parcel_id ? "selected" : ""}>${U.esc(x.name)} (${U.esc(x.municipality)})</option>`).join("")}</select></div>
          <div class="sm:col-span-2"><label class="label">Tipo de labor</label>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2" id="nb-types">
              ${A.LABOR_TYPES.filter((t) => t.id !== "COSECHA" && t.id !== "ALTA_PARCELA").map((t) => `<button type="button" data-type="${t.id}" class="list-card !p-2.5 text-left text-sm flex items-center gap-2 hover:border-${t.color}-600/70 ${t.id === (p.type || "RIEGO") ? `!border-${t.color}-500 !bg-${t.color}-950/60` : ""}"><i class="fa-solid ${t.icon} text-${t.color}-400 w-4"></i>${U.esc(t.label)}</button>`).join("")}
            </div>
            <div class="field-hint">Para registrar la recolección usa <a href="#/igp?nuevo=1" class="text-amber-300 underline">Registrar cosecha</a> (genera el lote IGP).</div>
          </div>
          <div class="sm:col-span-2"><label class="label" for="nb-detail">¿Qué se ha hecho?</label>
            <div class="flex gap-2"><textarea id="nb-detail" class="textarea flex-1" rows="2" placeholder="Ej: riego nocturno en el sector A2">${U.esc(p.detail || "")}</textarea>
            <button type="button" id="nb-mic" class="w-11 h-11 flex-shrink-0 rounded-xl bg-slate-900 border border-slate-800 text-amber-400 hover:bg-slate-800" title="Dictar"><i class="fa-solid fa-microphone"></i></button></div></div>
          <div><label class="label" for="nb-product">Producto <span class="text-slate-500 font-normal">(opcional)</span></label><input id="nb-product" class="input" placeholder="Ej: azufre mojable" value="${U.esc(p.product || "")}"></div>
          <div><label class="label" for="nb-dose">Dosis <span class="text-slate-500 font-normal">(opcional)</span></label><input id="nb-dose" class="input" placeholder="Ej: 0,2 %" value="${U.esc(p.dose || "")}"></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="label" for="nb-qty" id="nb-qty-label">Cantidad</label><input id="nb-qty" type="number" inputmode="decimal" step="any" min="0" class="input" value="${p.quantity !== null && p.quantity !== undefined ? U.esc(p.quantity) : ""}"></div>
            <div><label class="label" for="nb-unit">Unidad</label><input id="nb-unit" class="input" list="nb-units" placeholder="min, mm, kg…" value="${U.esc(p.unit || "")}"><datalist id="nb-units"><option value="min"><option value="h"><option value="mm"><option value="L"><option value="kg"><option value="ha"><option value="árboles"></datalist></div>
          </div>
          <div><label class="label" for="nb-operator">Persona que lo hizo <span class="text-slate-500 font-normal">(opcional)</span></label><input id="nb-operator" class="input" value="${U.esc(p.operator || "")}"></div>
        </form>`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: '<i class="fa-solid fa-check"></i> Guardar', cls: "btn btn-primary", close: false, onClick: (m) => submit(m, p.origin) },
      ],
      onOpen: (m) => {
        m.dataset.type = p.type || "RIEGO";
        // Lluvia de pluviómetro: cantidad en L/m² (= mm)
        const adaptRain = () => {
          const rain = m.dataset.type === "PLUVIOMETRIA";
          m.querySelector("#nb-qty-label").textContent = rain ? "Lluvia (L/m² = mm)" : "Cantidad";
          const unit = m.querySelector("#nb-unit");
          const det = m.querySelector("#nb-detail");
          if (rain) {
            unit.value = "mm";
            if (!det.value.trim()) det.value = "Lectura de pluviómetro";
            m.querySelector("#nb-qty").focus();
          } else if (unit.value === "mm" && det.value.trim() === "Lectura de pluviómetro") { unit.value = ""; det.value = ""; }
        };
        m.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => {
          m.dataset.type = b.dataset.type;
          m.querySelectorAll("[data-type]").forEach((x) => {
            const t = A.laborType(x.dataset.type);
            x.className = `list-card !p-2.5 text-left text-sm flex items-center gap-2 hover:border-${t.color}-600/70 ${x === b ? `!border-${t.color}-500 !bg-${t.color}-950/60` : ""}`;
          });
          adaptRain();
        }));
        if (m.dataset.type === "PLUVIOMETRIA") m.querySelector("#nb-qty-label").textContent = "Lluvia (L/m² = mm)";
        m.querySelector("#nb-mic").addEventListener("click", () => {
          BL.modules.assistant.listenOnce((text) => {
            const ta = m.querySelector("#nb-detail");
            ta.value = (ta.value ? ta.value + " " : "") + text;
          }, m.querySelector("#nb-detail"));
        });
      },
    });
  }

  async function submit(m, origin) {
    const v = (sel) => m.querySelector(sel).value.trim();
    const payload = {
      date: v("#nb-date"), parcel_id: v("#nb-parcel"), type: m.dataset.type || "OTRA", detail: v("#nb-detail"),
      product: v("#nb-product"), dose: v("#nb-dose"), quantity: v("#nb-qty") === "" ? null : Number(v("#nb-qty")),
      unit: v("#nb-unit"), operator: v("#nb-operator"), origin: origin || "MANUAL",
    };
    if (!payload.parcel_id) { U.toast("Elige la parcela", "warning"); return false; }
    if (payload.type === "PLUVIOMETRIA" && !(payload.quantity >= 0 && payload.quantity !== null)) { U.toast("Indica los litros por m² (mm) que marca el pluviómetro", "warning"); return false; }
    if (payload.type === "PLUVIOMETRIA") { payload.unit = "mm"; if (!payload.detail) payload.detail = "Lectura de pluviómetro"; }
    if (!payload.detail) { U.toast("Describe la labor realizada", "warning"); return false; }
    try {
      await BL.api.createNotebookEntry(payload);
      U.closeModal();
      U.toast("Anotación guardada en el cuaderno", "success");
      if (!root.classList.contains("hidden")) await load();
      S.emit("notebook:changed");
    } catch (e) { U.toast(e.message, "error"); return false; }
  }

  // ---------------- Exportación ----------------
  function exportCSV() {
    U.downloadCSV(`Cuaderno_campo_${U.todayISODate()}.csv`, filtered().map((e) => ({
      fecha: U.fmtDate(e.date), parcela: e.parcel_name, municipio: e.municipality, sigpac: e.sigpac,
      labor: A.laborType(e.type).label, detalle: e.detail, producto: e.product, dosis: e.dose,
      cantidad: e.quantity === null ? "" : String(e.quantity).replace(".", ","), unidad: e.unit, operario: e.operator,
      origen: (ORIGINS[e.origin] || ORIGINS.MANUAL).label,
    })));
  }

  function exportPDF() {
    const list = filtered();
    if (!list.length) { U.toast("No hay anotaciones que exportar", "warning"); return; }
    const p = filters.parcel ? S.parcel(filters.parcel) : null;
    const html = `
      <h1>Cuaderno de campo de la explotación</h1>
      <div class="muted">${p ? `Parcela: ${U.esc(p.name)} (${U.esc(p.municipality)}) · SIGPAC Pol. ${p.sigpac.polygon} - Parc. ${p.sigpac.parcel}` : "Todas las parcelas"}${filters.from || filters.to ? ` · Periodo: ${filters.from ? U.fmtDate(filters.from) : "inicio"} – ${filters.to ? U.fmtDate(filters.to) : "hoy"}` : ""} · Generado por BARTOLINK el ${new Date().toLocaleString(BL.i18n.locale())}</div>
      <table>
        <tr><th>Fecha</th><th>Parcela</th><th>SIGPAC</th><th>Labor</th><th>Detalle</th><th>Producto</th><th>Dosis</th><th>Cantidad</th><th>Operario</th></tr>
        ${list.map((e) => `<tr><td>${U.fmtDate(e.date)}</td><td>${U.esc(e.parcel_name)}<br><span class="muted">${U.esc(e.municipality)}</span></td><td>${U.esc(e.sigpac)}</td><td>${U.esc(A.laborType(e.type).label)}</td><td>${U.esc(e.detail)}</td><td>${U.esc(e.product || "")}</td><td>${U.esc(e.dose || "")}</td><td>${qty(e)}</td><td>${U.esc(e.operator || "")}</td></tr>`).join("")}
      </table>
      <p class="muted" style="margin-top:12px">Registro de apoyo. Para la presentación oficial del cuaderno digital (SIEX) se usará el formato que exija la administración.</p>`;
    U.exportPDF(html, `Cuaderno_campo_${U.todayISODate()}.pdf`, "landscape");
  }

  return { init, show, openEntryForm };
})();
