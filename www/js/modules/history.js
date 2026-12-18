/* BARTOLINK · Histórico de suelo y clima por sensor */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.history = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  let root;
  let sensorId = null;
  let range = "7d";
  let charts = [];
  let lastData = null;

  function init(el) {
    root = el;
    S.on("mode:changed", () => { if (!root.classList.contains("hidden") && lastData) renderCharts(lastData); });
  }

  async function show(params) {
    await S.ensureLoaded();
    if (params.sensor) sensorId = params.sensor;
    if (params.rango) range = params.rango;
    if (!sensorId || !S.state.sensors.some((s) => s.sensor_id === sensorId)) sensorId = S.state.sensors[0] && S.state.sensors[0].sensor_id;
    renderShell();
    await load();
  }

  function renderShell() {
    const sensors = S.state.sensors;
    const current = sensors.find((s) => s.sensor_id === sensorId);
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
        <div class="card p-4 space-y-3">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-chart-line text-violet-400"></i> Histórico</h1>
              <p class="text-xs text-slate-400 hidden sm:block">Cómo ha evolucionado el suelo en cada punto de medida</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <select id="hist-sensor" class="select w-full sm:w-72" aria-label="Sensor">
                ${S.state.parcels.map((p) => {
                  const ss = sensors.filter((s) => s.parcel_id === p.id);
                  if (!ss.length) return "";
                  return `<optgroup label="${U.esc(p.name)} (${U.esc(p.municipality)})">${ss.map((s) => `<option value="${U.esc(s.sensor_id)}" ${s.sensor_id === sensorId ? "selected" : ""}>Sector ${U.esc(s.sector_id)} · ${U.esc(s.sensor_id)}</option>`).join("")}</optgroup>`;
                }).join("")}
              </select>
              <div class="seg" id="hist-range">
                ${[["24h", "24 h"], ["7d", "7 días"], ["30d", "30 días"]].map(([v, l]) => `<button data-range="${v}" class="${v === range ? "active" : ""}">${l}</button>`).join("")}
              </div>
              <button id="hist-csv" class="btn btn-secondary btn-sm" title="Descargar datos (Excel/CSV)"><i class="fa-solid fa-file-csv"></i><span class="hidden sm:inline">CSV</span></button>
            </div>
          </div>
          ${current ? `<div class="text-xs text-slate-400"><i class="fa-solid fa-location-dot text-emerald-400 mr-1"></i>${U.esc(current.parcel_name)} · sector ${U.esc(current.sector_id)} · ${U.esc(current.municipality)}</div>` : ""}
        </div>
        <div id="hist-summary" class="grid grid-cols-2 md:grid-cols-4 gap-3">${'<div class="skeleton h-20"></div>'.repeat(4)}</div>
        <div id="hist-charts" class="grid grid-cols-1 lg:grid-cols-2 gap-4">${'<div class="skeleton h-72"></div>'.repeat(2)}</div>
      </div>`;

    root.querySelector("#hist-sensor").addEventListener("change", (e) => { sensorId = e.target.value; renderShell(); load(); });
    root.querySelectorAll("[data-range]").forEach((b) => b.addEventListener("click", () => {
      range = b.dataset.range;
      root.querySelectorAll("[data-range]").forEach((x) => x.classList.toggle("active", x === b));
      load();
    }));
    root.querySelector("#hist-csv").addEventListener("click", exportCSV);
  }

  async function load() {
    if (!sensorId) { root.querySelector("#hist-charts").innerHTML = '<div class="card p-6 text-slate-400">No hay sensores instalados.</div>'; root.querySelector("#hist-summary").innerHTML = ""; return; }
    try {
      lastData = await BL.api.sensorHistory(sensorId, range);
      renderSummary(lastData);
      renderCharts(lastData);
    } catch (e) {
      root.querySelector("#hist-charts").innerHTML = `<div class="card p-6 text-red-300">${U.esc(e.message)}</div>`;
    }
  }

  function renderSummary(d) {
    const T = d.thresholds || A.THRESHOLDS;
    const vals = d.points.map((p) => p.tensiometer_kpa);
    const n = vals.length || 1;
    const opt = vals.filter((v) => v >= T.psi_optimal_min).length / n * 100;
    const crit = vals.filter((v) => v < T.psi_critical_min).length / n * 100;
    const warn = 100 - opt - crit;
    const rain = d.points.reduce((a, p) => a + p.rain_mm, 0);
    const avg = vals.reduce((a, v) => a + v, 0) / n;
    root.querySelector("#hist-summary").innerHTML = `
      <div class="card p-4"><div class="text-xs text-slate-400">Tiempo con el suelo en su punto</div><div class="text-2xl font-extrabold text-emerald-300">${Math.round(opt)} %</div></div>
      <div class="card p-4"><div class="text-xs text-slate-400">Tiempo seco</div><div class="text-2xl font-extrabold whitespace-nowrap"><span class="text-amber-300">${Math.round(warn)} %</span> <span class="text-slate-600 text-lg">/</span> <span class="text-red-300">${Math.round(crit)} %</span></div><div class="text-[11px] text-slate-500">algo seco / muy seco</div></div>
      <div class="card p-4"><div class="text-xs text-slate-400"><span class="simple-only">Sequedad media</span><span class="tech-only">ψm media · mín · máx</span></div><div class="text-2xl font-extrabold text-white">${U.num(avg)} <span class="text-sm text-slate-400">kPa</span></div><div class="text-[11px] text-slate-500 tech-only">${U.num(Math.min(...vals))} · ${U.num(Math.max(...vals))} kPa</div></div>
      <div class="card p-4"><div class="text-xs text-slate-400">Lluvia en el periodo</div><div class="text-2xl font-extrabold text-blue-300">${U.num(rain)} <span class="text-sm text-slate-400">mm</span></div></div>`;
  }

  function label(ts) {
    const d = new Date(ts);
    if (range === "24h") return d.toLocaleTimeString(BL.i18n.locale(), { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString(BL.i18n.locale(), { day: "2-digit", month: "2-digit" }) + " " + String(d.getHours()).padStart(2, "0") + "h";
  }

  function renderCharts(d) {
    charts.forEach((c) => c.destroy());
    charts = [];
    const host = root.querySelector("#hist-charts");
    if (!host) return;
    const T = d.thresholds || A.THRESHOLDS;
    const labels = d.points.map((p) => label(p.timestamp));
    const line = (lbl, data, color, extra) => Object.assign({ label: lbl, data, borderColor: color, backgroundColor: color + "22", tension: 0.3, pointRadius: 0, borderWidth: 2 }, extra || {});
    const thr = (lbl, val, color) => ({ label: lbl, data: labels.map(() => val), borderColor: color, borderDash: [6, 4], pointRadius: 0, borderWidth: 1.2, fill: false });

    host.innerHTML = `
      ${box("chart-t", '<i class="fa-solid fa-gauge-high text-amber-300 mr-2"></i><span class="simple-only">Sequedad del suelo</span><span class="tech-only">Tensión matricial ψm (kPa)</span>', '<span class="simple-only">Cuanto más abajo, más seco. Por debajo de la línea roja hay que regar.</span>')}
      ${box("chart-m", '<i class="fa-solid fa-water text-cyan-300 mr-2"></i>Humedad del suelo (%)', "A 10, 20 y 30 cm de profundidad")}
      <div class="tech-only contents">
        ${box("chart-temp", '<i class="fa-solid fa-temperature-half text-rose-300 mr-2"></i>Temperatura suelo / aire (°C) y humedad relativa', "")}
        ${box("chart-w", '<i class="fa-solid fa-cloud-sun-rain text-blue-300 mr-2"></i>Lluvia y ET₀ (mm)', "")}
      </div>`;

    const opts = (yTitle, extra) => Object.assign({
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: "#4F4238", boxWidth: 12, font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: "#85735f", maxTicksLimit: 8, maxRotation: 0, font: { size: 10 } }, grid: { display: false } },
        y: { title: { display: !!yTitle, text: yTitle, color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { color: "#EDE3D3" } },
      },
    }, extra || {});

    if (typeof Chart === "undefined") return;
    const mk = (id, cfg) => { const c = host.querySelector("#" + id); if (c) charts.push(new Chart(c.getContext("2d"), cfg)); };

    mk("chart-t", {
      type: "line",
      data: { labels, datasets: [
        line("ψm (kPa)", d.points.map((p) => p.tensiometer_kpa), "#d9a043", { fill: true }),
        thr("Límite óptimo", T.psi_optimal_min, "#e3ba66"),
        thr("Límite crítico", T.psi_critical_min, "#c2502f"),
      ] },
      options: opts("kPa"),
    });
    mk("chart-m", {
      type: "line",
      data: { labels, datasets: [
        line("10 cm", d.points.map((p) => p.moisture_10cm_pct), "#a2b6c7"),
        line("20 cm", d.points.map((p) => p.moisture_20cm_pct), "#b5c878"),
        line("30 cm", d.points.map((p) => p.moisture_30cm_pct), "#a77f9f"),
        thr("Mínimo a 20 cm", T.moisture_20cm_min, "#c2502f"),
      ] },
      options: opts("%"),
    });
    mk("chart-temp", {
      type: "line",
      data: { labels, datasets: [
        line("Suelo 10 cm (°C)", d.points.map((p) => p.soil_temp_c), "#df9c86"),
        line("Aire (°C)", d.points.map((p) => p.ambient_temp_c), "#e3ba66"),
        line("HR aire (%)", d.points.map((p) => p.ambient_humidity_pct), "#627e96", { yAxisID: "y1", borderDash: [3, 3] }),
      ] },
      options: opts("°C", { scales: {
        x: { ticks: { color: "#85735f", maxTicksLimit: 8, maxRotation: 0, font: { size: 10 } }, grid: { display: false } },
        y: { title: { display: true, text: "°C", color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { color: "#EDE3D3" } },
        y1: { position: "right", title: { display: true, text: "%", color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { display: false }, min: 0, max: 100 },
      } }),
    });
    mk("chart-w", {
      type: "bar",
      data: { labels, datasets: [
        { label: BL.i18n.t("Lluvia (mm)"), data: d.points.map((p) => p.rain_mm), backgroundColor: "#7d98ae" },
        { label: BL.i18n.t("ET₀ (mm)"), data: d.points.map((p) => p.et0_mm), backgroundColor: "#8aa14a" },
      ] },
      options: opts("mm"),
    });
  }

  function box(id, title, sub) {
    return `<div class="card p-4"><h3 class="text-sm font-bold text-white">${title}</h3>${sub ? `<div class="text-xs text-slate-400 mb-2">${sub}</div>` : '<div class="mb-2"></div>'}<div class="h-64 relative"><canvas id="${id}"></canvas></div></div>`;
  }

  function exportCSV() {
    if (!lastData) return;
    const s = S.state.sensors.find((x) => x.sensor_id === sensorId) || {};
    U.downloadCSV(`historico_${sensorId}_${range}_${U.todayISODate()}.csv`, lastData.points.map((p) => ({
      fecha_hora: new Date(p.timestamp).toLocaleString("es-ES"),
      parcela: s.parcel_name, sector: s.sector_id, sensor: sensorId,
      tension_kpa: p.tensiometer_kpa, humedad_10cm_pct: p.moisture_10cm_pct, humedad_20cm_pct: p.moisture_20cm_pct, humedad_30cm_pct: p.moisture_30cm_pct,
      temp_suelo_c: p.soil_temp_c, temp_aire_c: p.ambient_temp_c, hr_aire_pct: p.ambient_humidity_pct, lluvia_mm: p.rain_mm, et0_mm: p.et0_mm,
    })));
  }

  return { init, show };
})();
