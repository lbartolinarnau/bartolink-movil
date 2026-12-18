/* BARTOLINK · Clima, evapotranspiración y balance de riego */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.climate = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  let root, chart = null, parcelId = null;

  function init(el) {
    root = el;
    S.on("mode:changed", () => { if (!root.classList.contains("hidden")) render(); });
    S.on("notebook:changed", () => { if (!root.classList.contains("hidden")) renderRain(); });
  }

  async function show(params) {
    await S.ensureLoaded();
    parcelId = params.parcela || parcelId || (S.state.parcels[0] && S.state.parcels[0].id);
    await render();
  }

  async function render(force) {
    const parcels = S.state.parcels;
    const p = S.parcel(parcelId) || parcels[0];
    if (!p) { root.innerHTML = '<div class="p-6 text-slate-400">No hay parcelas.</div>'; return; }

    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
        <div class="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-cloud-sun-rain text-sky-400"></i> Clima y riego</h1>
            <p class="text-xs text-slate-400">Previsión a 7 días y cuánta agua necesitará el suelo</p>
          </div>
          <div class="flex items-center gap-2">
            <select id="clima-parcel" class="select sm:w-64" aria-label="Parcela">
              ${parcels.map((x) => `<option value="${U.esc(x.id)}" ${x.id === p.id ? "selected" : ""}>${U.esc(x.name)} (${U.esc(x.municipality)})</option>`).join("")}
            </select>
            <button id="clima-refresh" class="btn btn-secondary" title="Actualizar"><i class="fa-solid fa-rotate"></i></button>
          </div>
        </div>
        <div id="clima-body" class="space-y-4">${'<div class="skeleton h-28"></div>'.repeat(3)}</div>
      </div>`;

    root.querySelector("#clima-parcel").addEventListener("change", (e) => { parcelId = e.target.value; render(); });
    root.querySelector("#clima-refresh").addEventListener("click", () => render(true));

    let w;
    try {
      w = await S.weatherForParcel(p.id, force);
    } catch (e) {
      root.querySelector("#clima-body").innerHTML = `<div class="card p-6 text-center text-slate-400"><i class="fa-solid fa-cloud-bolt text-2xl text-red-400 mb-2"></i><div>${U.esc(e.message)}</div></div>`;
      return;
    }
    renderBody(p, w);
    renderRain();
  }

  function renderBody(p, w) {
    const body = root.querySelector("#clima-body");
    if (!body) return;
    const cfg = BL.config;
    const today = w.daily[0];
    const wi = A.weatherInfo(w.current.weather_code);

    // Balance hídrico de la semana
    const etc = w.daily.reduce((a, d) => a + d.et0_mm * cfg.CROP_COEFFICIENT_KC, 0);
    const rainEff = w.daily.reduce((a, d) => a + d.precip_mm * cfg.EFFECTIVE_RAIN_FACTOR, 0);
    const rainTotal = w.daily.reduce((a, d) => a + d.precip_mm, 0);
    const deficit = Math.max(0, etc - rainEff);
    const minutes = Math.round((deficit / cfg.IRRIGATION_RATE_MM_H) * 60);
    const sensors = S.sensorsOf(p.id).filter((s) => s.status !== "OFFLINE");
    const pStatus = A.parcelStatus(S.sensorsOf(p.id));
    const frost = w.daily.filter((d) => d.t_min <= 0);

    let advice, tone;
    if (pStatus === "CRITICAL") {
      tone = "red";
      advice = deficit >= 3
        ? `Hay sensores con el suelo muy seco: <b>riega hoy</b> (riego de socorro, 15-20 mm) y después repón unos <b>${U.num(deficit)} mm</b> repartidos en la semana.`
        : `Hay sensores con el suelo muy seco: <b>riega hoy</b> (riego de socorro, 15-20 mm). La lluvia prevista cubrirá el resto de la semana.`;
    }
    else if (deficit < 3) { tone = "emerald"; advice = "La lluvia prevista cubre lo que pierde el suelo. <b>No hace falta regar esta semana</b> salvo que los sensores avisen."; }
    else if (pStatus === "OPTIMAL") { tone = "sky"; advice = `El suelo está bien ahora, pero esta semana perderá unos <b>${U.num(deficit)} mm</b>. Vigila los sensores; si bajan, riega unos <b>${minutes} min</b> en total.`; }
    else { tone = "amber"; advice = `Esta semana harán falta unos <b>${U.num(deficit)} mm</b> de riego (≈ <b>${minutes} min</b> de microaspersión en total, mejor por la noche).`; }

    body.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div class="card p-4 col-span-2 lg:col-span-1 flex items-center gap-3">
          <i class="fa-solid ${wi.icon} ${wi.cls} text-4xl"></i>
          <div><div class="text-3xl font-extrabold text-white">${U.num(w.current.temp_c)}°</div><div class="text-xs text-slate-400">${U.esc(wi.label)}</div></div>
        </div>
        ${kpi("fa-droplet", "text-cyan-400", "Humedad del aire", `${Math.round(w.current.humidity_pct)} %`)}
        ${kpi("fa-cloud-showers-heavy", "text-blue-400", "Lluvia hoy", `${U.num(today.precip_mm)} mm`)}
        ${kpi("fa-sun-plant-wilt", "text-emerald-400", '<span class="simple-only">Agua que pierde el suelo hoy</span><span class="tech-only">ET₀ hoy</span>', `${U.num(today.et0_mm)} mm`)}
        ${kpi("fa-wind", "text-slate-300", "Viento", `${Math.round(w.current.wind_kmh)} km/h`)}
      </div>

      <div class="card p-5 border-${tone}-700/50 bg-gradient-to-br from-${tone}-950/50 to-slate-950/30">
        <div class="flex items-start gap-4">
          <div class="w-12 h-12 rounded-2xl bg-${tone}-500/15 border border-${tone}-500/40 flex items-center justify-center flex-shrink-0"><i class="fa-solid fa-faucet-drip text-${tone}-400 text-xl"></i></div>
          <div class="flex-1">
            <div class="text-xs uppercase tracking-wider text-slate-400 font-semibold">Riego recomendado esta semana · ${U.esc(p.name)}</div>
            <div class="text-sm text-slate-200 mt-1">${advice}</div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
              <div class="list-card !p-2"><div class="text-slate-400">Pérdida del suelo<span class="tech-only"> (ETc)</span></div><div class="font-bold text-white">${U.num(etc)} mm</div></div>
              <div class="list-card !p-2"><div class="text-slate-400">Lluvia prevista</div><div class="font-bold text-white">${U.num(rainTotal)} mm</div></div>
              <div class="list-card !p-2"><div class="text-slate-400">A reponer</div><div class="font-bold text-${tone}-300">${U.num(deficit)} mm</div></div>
              <div class="list-card !p-2"><div class="text-slate-400">Sensores con señal</div><div class="font-bold text-white">${sensors.length}</div></div>
            </div>
            <div class="tech-only text-[11px] text-slate-500 mt-2">ETc = ET₀ × Kc (${cfg.CROP_COEFFICIENT_KC}); lluvia efectiva = ${cfg.EFFECTIVE_RAIN_FACTOR * 100} %; pluviometría ${cfg.IRRIGATION_RATE_MM_H} mm/h. Valores orientativos: el criterio final lo marcan los tensiómetros.</div>
          </div>
        </div>
      </div>

      <div id="clima-rain"></div>

      ${frost.length ? `<div class="card p-4 border-cyan-700/50 flex items-start gap-3"><i class="fa-solid fa-snowflake text-cyan-300 text-xl mt-0.5"></i><div class="text-sm text-slate-200"><b>Riesgo de helada</b> el ${frost.map((d) => U.esc(U.fmtDate(d.date, { weekday: "long", day: "numeric" }))).join(", ")}. <span class="text-slate-400">Las trufas superficiales pueden dañarse: valora acolchar los quemados.</span></div></div>` : ""}

      <div class="card p-4">
        <h2 class="font-bold text-white mb-3">Próximos 7 días</h2>
        <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2">
          ${w.daily.map((d, i) => {
            const di = A.weatherInfo(d.weather_code);
            return `<div class="list-card text-center !p-2.5">
              <div class="text-xs font-bold text-slate-300">${i === 0 ? "Hoy" : i === 1 ? "Mañana" : U.esc(U.fmtDate(d.date, { weekday: "short", day: "numeric" }))}</div>
              <i class="fa-solid ${di.icon} ${di.cls} text-xl my-2"></i>
              <div class="text-sm font-bold text-white">${Math.round(d.t_max)}° <span class="text-slate-500 font-normal">${Math.round(d.t_min)}°</span></div>
              <div class="text-[11px] text-blue-300 mt-1">${d.precip_mm ? `${U.num(d.precip_mm)} mm` : "—"}${d.precip_prob !== null && d.precip_prob !== undefined ? ` <span class="text-slate-500">${d.precip_prob}%</span>` : ""}</div>
              <div class="text-[11px] text-emerald-300"><span class="tech-only">ET₀ </span>${U.num(d.et0_mm)} mm</div>
            </div>`;
          }).join("")}
        </div>
      </div>

      <div class="card p-4">
        <h2 class="font-bold text-white mb-3">Lluvia frente a agua perdida por el suelo</h2>
        <div class="h-64 relative"><canvas id="clima-chart"></canvas></div>
      </div>

      <div class="text-[11px] text-slate-500 text-center">${w.source === "open-meteo" ? `Datos meteorológicos: Open-Meteo · actualizado ${U.fmtDateTime(w.fetched_at)}` : "Previsión simulada (no hay conexión con el servicio meteorológico)"}</div>`;

    if (chart) chart.destroy();
    const ctx = body.querySelector("#clima-chart");
    if (ctx && typeof Chart !== "undefined") {
      chart = new Chart(ctx.getContext("2d"), {
        data: {
          labels: w.daily.map((d, i) => (i === 0 ? "Hoy" : U.fmtDate(d.date, { weekday: "short", day: "numeric" }))),
          datasets: [
            { type: "bar", label: BL.i18n.t("Lluvia (mm)"), data: w.daily.map((d) => d.precip_mm), backgroundColor: "#7d98ae", borderRadius: 6, yAxisID: "y" },
            { type: "bar", label: BL.i18n.t("ET₀ (mm)"), data: w.daily.map((d) => d.et0_mm), backgroundColor: "#8aa14a", borderRadius: 6, yAxisID: "y" },
            { type: "line", label: BL.i18n.t("Máx. (°C)"), data: w.daily.map((d) => d.t_max), borderColor: "#cf7457", tension: 0.35, yAxisID: "y1", pointRadius: 3 },
            { type: "line", label: BL.i18n.t("Mín. (°C)"), data: w.daily.map((d) => d.t_min), borderColor: "#a2b6c7", tension: 0.35, yAxisID: "y1", pointRadius: 3 },
          ],
        },
        options: chartOptions({ y: "mm", y1: "°C" }),
      });
    }
  }

  // Lecturas del pluviómetro de la parcela (registradas a mano o por el asistente)
  async function renderRain() {
    const host = root.querySelector("#clima-rain");
    if (!host) return;
    const p = S.parcel(parcelId) || S.state.parcels[0];
    let list = [];
    try { list = (await BL.api.listNotebook({ parcel_id: p.id, type: "PLUVIOMETRIA" })).entries; } catch (e) { /* sin datos */ }
    const since = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const sum = (days) => list.filter((e) => e.date >= since(days)).reduce((a, e) => a + (Number(e.quantity) || 0), 0);
    host.innerHTML = `
      <div class="card p-4">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 class="font-bold text-white flex items-center gap-2"><i class="fa-solid fa-cloud-rain text-blue-400"></i> Pluviómetro de ${U.esc(p.name)}</h2>
          <button id="rain-add" class="btn btn-sm btn-primary"><i class="fa-solid fa-plus"></i> Anotar lluvia</button>
        </div>
        ${list.length ? `
        <div class="grid grid-cols-3 gap-2 mb-3">
          <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Últimos 7 días</div><div class="text-lg font-extrabold text-blue-300">${U.num(sum(7))} mm</div></div>
          <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Últimos 30 días</div><div class="text-lg font-extrabold text-blue-300">${U.num(sum(30))} mm</div></div>
          <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Última lectura</div><div class="text-lg font-extrabold text-white">${U.esc(U.fmtDate(list[0].date, { day: "numeric", month: "short" }))}</div></div>
        </div>
        <div class="flex flex-wrap gap-1.5">${list.slice(0, 8).map((e) => `<span class="chip border-blue-800/60 bg-blue-950/50 text-blue-200">${U.esc(U.fmtDate(e.date, { day: "numeric", month: "short" }))} · ${U.num(e.quantity)} mm</span>`).join("")}</div>`
        : `<div class="text-sm text-slate-400">Aún no hay lecturas de pluviómetro en esta parcela. Si tienes uno, anota aquí los litros que marca tras cada lluvia (también puedes decírselo al asistente: <i>"han caído 12 litros en ${U.esc(p.name)}"</i>).</div>`}
      </div>`;
    host.querySelector("#rain-add").addEventListener("click", () => BL.modules.notebook.openEntryForm({ parcel_id: p.id, type: "PLUVIOMETRIA", unit: "mm", detail: "Lectura de pluviómetro" }));
  }

  function kpi(icon, cls, label, value) {
    return `<div class="card p-4"><i class="fa-solid ${icon} ${cls}"></i><div class="text-xs text-slate-400 mt-1">${label}</div><div class="text-xl font-extrabold text-white">${value}</div></div>`;
  }

  function chartOptions(units) {
    return {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: "#4F4238", boxWidth: 12, font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: "#6A5A4A" }, grid: { display: false } },
        y: { position: "left", title: { display: true, text: units.y, color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { color: "#EDE3D3" }, beginAtZero: true },
        y1: { position: "right", title: { display: true, text: units.y1, color: "#85735f" }, ticks: { color: "#6A5A4A" }, grid: { display: false } },
      },
    };
  }

  return { init, show };
})();
