/* BARTOLINK · Inicio: saludo personal, avisos y riego, el tiempo y el calendario de anotaciones */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.home = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  let root, top, calendar;

  function greeting() {
    const h = new Date().getHours();
    return h >= 6 && h < 14 ? "Buenos días" : h >= 14 && h < 21 ? "Buenas tardes" : "Buenas noches";
  }

  const visible = () => root && !root.classList.contains("hidden");

  function init(el) {
    root = el;
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
        <div id="home-top"></div>
        <div class="card p-4 md:p-5"><div id="home-cal"></div></div>
      </div>`;
    top = root.querySelector("#home-top");
    calendar = BL.calendarWidget.create(root.querySelector("#home-cal"), { compact: true, title: "Mis anotaciones" });
    ["sensors:changed", "parcels:changed", "mode:changed", "notebook:changed"].forEach((e) => S.on(e, () => { if (visible()) renderTop(); }));
  }

  async function show() {
    if (!top.innerHTML) top.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-5 gap-4"><div class="skeleton h-72 lg:col-span-3"></div><div class="skeleton h-72 lg:col-span-2"></div></div>`;
    await S.ensureLoaded();
    await Promise.all([renderTop(), calendar.show()]);
  }

  async function renderTop() {
    const parcels = S.state.parcels;
    const sensors = S.state.sensors;
    const simple = S.isSimple();
    const user = BL.auth.getUser() || {};
    const name = BL.auth.firstName();

    const [alertsRes, weather, rainRes, dogRes] = await Promise.all([
      BL.api.listAlerts().catch(() => ({ alerts: [] })),
      parcels[0] ? S.weatherForParcel(parcels[0].id).catch(() => null) : null,
      BL.api.listNotebook({ type: "PLUVIOMETRIA" }).catch(() => ({ entries: [] })),
      BL.api.dogReminders().catch(() => ({ reminders: [] })),
    ]);
    const dogDue = dogRes.reminders || [];

    // ---------------- ¿Hay que regar hoy? ----------------
    const crit = sensors.filter((s) => s.status === "CRITICAL");
    const warn = sensors.filter((s) => s.status === "WARNING" && s.alerts.some((a) => a.code.startsWith("ALERT_PSI")));
    let irrigTitle, irrigText, tone, icon;
    if (!parcels.length) {
      tone = "slate"; icon = "fa-map-location-dot";
      irrigTitle = "Da de alta tu primera parcela";
      irrigText = "Selecciónala en el mapa del SIGPAC y BARTOLINK empezará a avisarte de cuándo regar.";
    } else if (!sensors.length) {
      tone = "slate"; icon = "fa-tower-broadcast";
      irrigTitle = "Aún no hay sensores instalados";
      irrigText = "Cuando instales los sensores de humedad en tus parcelas, aquí verás cada día si hay que regar.";
    } else if (crit.length) {
      tone = "red"; icon = "fa-droplet";
      irrigTitle = "Sí, hoy hay que regar";
      irrigText = crit.map((s) => `<b>${U.esc(s.parcel_name)}</b> (sector ${U.esc(s.sector_id)})`).join(", ") + " tiene el suelo muy seco. Riega mejor por la noche.";
    } else if (warn.length) {
      tone = "amber"; icon = "fa-droplet";
      irrigTitle = "Pronto: regar en 1-2 días";
      irrigText = warn.map((s) => `<b>${U.esc(s.parcel_name)}</b> (sector ${U.esc(s.sector_id)})`).join(", ") + " empieza a secarse.";
    } else {
      tone = "emerald"; icon = "fa-circle-check";
      irrigTitle = "No hace falta regar";
      irrigText = "Todas las parcelas tienen el suelo en su punto.";
    }
    const rain3 = weather ? weather.daily.slice(0, 3).reduce((a, d) => a + d.precip_mm, 0) : 0;
    if (weather && rain3 >= 5 && (tone === "red" || tone === "amber")) irrigText += ` Se esperan <b>${U.num(rain3)} mm</b> de lluvia en 3 días: ajusta la dosis.`;

    const alerts = alertsRes.alerts;
    const nHigh = alerts.filter((a) => a.severity === "high").length;
    const nMed = alerts.filter((a) => a.severity === "medium").length;
    const nLow = alerts.filter((a) => a.severity === "low").length;

    top.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-1 mb-4">
        <div>
          <div class="text-sm text-slate-400">${U.esc(cap(new Date().toLocaleDateString(BL.i18n.locale(), { weekday: "long", day: "numeric", month: "long" })))}${user.farm_name ? ` · ${U.esc(user.farm_name)}` : ""}</div>
          <h1 class="text-2xl md:text-3xl font-extrabold text-white">${greeting()}${name ? `, ${U.esc(name)}` : ""} 👋</h1>
        </div>
        <div class="text-xs text-slate-500 tech-only">Última lectura de sensores: ${S.state.lastSensorsAt ? U.fmtDateTime(S.state.lastSensorsAt) : "–"}</div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <!-- ============ AVISOS Y RIEGO ============ -->
        <section class="lg:col-span-3 card overflow-hidden flex flex-col" aria-label="Avisos y alertas de riego">
          <div class="p-5 md:p-6 bg-gradient-to-br from-${tone}-950 to-transparent border-b border-slate-800">
            <div class="flex items-start gap-4">
              <div class="w-12 h-12 md:w-16 md:h-16 rounded-2xl bg-${tone}-600 text-cream flex items-center justify-center flex-shrink-0 shadow-lg"><i class="fa-solid ${icon} text-2xl md:text-3xl"></i></div>
              <div class="flex-1 min-w-0">
                <div class="text-xs uppercase tracking-wider text-slate-400 font-bold">¿Hay que regar hoy?</div>
                <div class="text-[1.4rem] md:text-3xl font-extrabold text-white leading-tight">${irrigTitle}</div>
                <div class="text-sm md:text-base text-slate-300 mt-1">${irrigText}</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 mt-4 sm:flex sm:flex-wrap">
              ${parcels.length ? `<a href="#/mapa" class="btn btn-secondary btn-sm justify-center"><i class="fa-solid fa-map"></i> Ver mapa</a>
              <a href="#/clima" class="btn btn-secondary btn-sm justify-center"><i class="fa-solid fa-faucet-drip"></i> Riego semanal</a>
              <button class="btn btn-primary btn-sm justify-center col-span-2" data-ask="¿Tengo que regar hoy?"><i class="fa-solid fa-wand-magic-sparkles"></i> Preguntar al asistente</button>`
              : `<a href="#/mapa?alta=1" class="btn btn-primary col-span-2 justify-center"><i class="fa-solid fa-plus"></i> Dar de alta mi primera parcela</a>`}
            </div>
          </div>

          <div class="p-5 md:p-6 flex-1 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <h2 class="font-extrabold text-white text-lg flex items-center gap-2"><i class="fa-solid fa-bell text-amber-400"></i> Avisos</h2>
              <div class="flex gap-1.5 flex-wrap">
                ${nHigh ? `<span class="chip border-red-700 bg-red-950 text-red-300">${nHigh} urgente${nHigh > 1 ? "s" : ""}</span>` : ""}
                ${nMed ? `<span class="chip border-amber-700 bg-amber-950 text-amber-300">${nMed} a vigilar</span>` : ""}
                ${nLow ? `<span class="chip border-slate-700 bg-slate-900 text-slate-300">${nLow} de mantenimiento</span>` : ""}
              </div>
            </div>
            ${alerts.length
              ? `<div class="space-y-2 md:max-h-[26rem] md:overflow-y-auto md:pr-1">${alerts.map((a, i) => i < 3 ? alertRow(a, simple) : `<div class="more-alert hidden md:block">${alertRow(a, simple)}</div>`).join("")}</div>
                 ${alerts.length > 3 ? `<button data-more-alerts class="btn btn-secondary w-full justify-center md:hidden"><i class="fa-solid fa-chevron-down"></i> Ver los ${alerts.length} avisos</button>` : ""}`
              : `<div class="list-card flex items-center gap-3 text-slate-300"><i class="fa-solid fa-circle-check text-emerald-400 text-xl"></i> Todo en orden. No hay avisos.</div>`}
            ${dogDue.length ? `<a href="#/perros" class="rounded-xl border border-orange-800 bg-orange-950/60 hover:border-orange-600 transition p-3 flex items-start gap-3">
              <div class="w-9 h-9 rounded-lg bg-orange-600 text-cream flex items-center justify-center flex-shrink-0"><i class="fa-solid fa-dog"></i></div>
              <div class="flex-1 min-w-0">
                <div class="text-sm font-bold text-white">Cartilla de los perros</div>
                ${dogDue.slice(0, 3).map((r) => `<div class="text-sm text-slate-300">${U.esc(r.dog_name)}: ${U.esc(r.type === "VACUNA" ? "vacuna " + r.title.split(" (")[0] : BL.agro.dogEventLabel(r.type).toLowerCase())} · <b class="${r.status === "OVERDUE" ? "text-red-300" : "text-amber-300"}">${r.status === "OVERDUE" ? "vencida" : r.days === 0 ? "hoy" : `en ${r.days} días`}</b></div>`).join("")}
                ${dogDue.length > 3 ? `<div class="text-xs text-slate-400">y ${dogDue.length - 3} más</div>` : ""}
              </div>
              <i class="fa-solid fa-chevron-right text-slate-600 mt-2"></i>
            </a>` : ""}
          </div>
        </section>

        <!-- ============ EL TIEMPO ============ -->
        <section class="lg:col-span-2 card p-5 md:p-6 flex flex-col gap-4" aria-label="El tiempo">
          <div class="flex items-center justify-between">
            <h2 class="font-extrabold text-white text-lg flex items-center gap-2"><i class="fa-solid fa-cloud-sun text-amber-400"></i> El tiempo</h2>
            ${parcels.length ? `<a href="#/clima" class="text-sm text-emerald-400 font-semibold hover:underline">Ver detalle</a>` : ""}
          </div>
          ${weather ? weatherBlock(weather, parcels[0], rainRes.entries) : `<div class="text-sm text-slate-400">${parcels.length ? "Sin datos de clima en este momento." : "Da de alta una parcela para ver el tiempo de tu finca."}</div>`}
        </section>
      </div>`;

    top.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => BL.modules.assistant.ask(b.dataset.ask)));
    top.querySelectorAll("[data-alert-sensor]").forEach((b) => b.addEventListener("click", () => BL.navigate("mapa", { sensor: b.dataset.alertSensor })));
    const more = top.querySelector("[data-more-alerts]");
    if (more) more.addEventListener("click", () => { top.querySelectorAll(".more-alert").forEach((x) => x.classList.remove("hidden")); more.remove(); });
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function weatherBlock(w, p, rainEntries) {
    const wi = A.weatherInfo(w.current.weather_code);
    const today = w.daily[0];
    const frost = w.daily.filter((d) => d.t_min <= 0);
    const since7 = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const gauge7 = rainEntries.filter((e) => e.parcel_id === p.id && e.date >= since7).reduce((a, e) => a + (Number(e.quantity) || 0), 0);
    const hasGauge = rainEntries.some((e) => e.parcel_id === p.id);
    return `
      <div class="flex items-center gap-5">
        <i class="fa-solid ${wi.icon} ${wi.cls} text-6xl"></i>
        <div>
          <div class="text-5xl font-extrabold text-white leading-none">${U.num(w.current.temp_c)}°</div>
          <div class="text-sm text-slate-400 mt-1">${U.esc(wi.label)} · ${U.esc(p.municipality)}</div>
          <div class="text-sm text-slate-300">Máx. ${Math.round(today.t_max)}° · Mín. ${Math.round(today.t_min)}°</div>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2 text-sm">
        <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400"><i class="fa-solid fa-droplet text-cyan-400 mr-1"></i>Humedad</div><div class="font-bold text-white">${Math.round(w.current.humidity_pct)} %</div></div>
        <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400"><i class="fa-solid fa-wind text-slate-500 mr-1"></i>Viento</div><div class="font-bold text-white">${Math.round(w.current.wind_kmh)} km/h</div></div>
        <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400"><i class="fa-solid fa-cloud-rain text-blue-400 mr-1"></i>Lluvia hoy</div><div class="font-bold text-white">${U.num(today.precip_mm)} mm</div></div>
        <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400"><i class="fa-solid fa-sun-plant-wilt text-emerald-400 mr-1"></i><span class="simple-only">Pierde el suelo</span><span class="tech-only">ET₀ hoy</span></div><div class="font-bold text-white">${U.num(today.et0_mm)} mm</div></div>
      </div>
      ${hasGauge ? `<div class="list-card !p-2.5 flex items-center justify-between text-sm"><span class="text-slate-400"><i class="fa-solid fa-cloud-rain text-blue-400 mr-1"></i>Tu pluviómetro (7 días)</span><b class="text-blue-300">${U.num(gauge7)} mm</b></div>` : ""}
      ${frost.length ? `<div class="list-card !p-2.5 !border-cyan-700 text-sm text-cyan-300"><i class="fa-solid fa-snowflake mr-1"></i><b>Riesgo de helada</b> el ${frost.slice(0, 3).map((d) => U.esc(U.fmtDate(d.date, { weekday: "long" }))).join(", ")}</div>` : ""}
      <div class="grid grid-cols-7 gap-1">
        ${w.daily.map((d, i) => {
          const di = A.weatherInfo(d.weather_code);
          return `<div class="text-center rounded-xl py-2 ${i === 0 ? "bg-emerald-950 border border-emerald-800" : ""}">
            <div class="text-[10px] font-bold text-slate-400 uppercase">${i === 0 ? "Hoy" : U.esc(U.fmtDate(d.date, { weekday: "short" }).replace(".", ""))}</div>
            <i class="fa-solid ${di.icon} ${di.cls} my-1"></i>
            <div class="text-xs font-bold text-white">${Math.round(d.t_max)}°</div>
            <div class="text-[10px] text-slate-500">${Math.round(d.t_min)}°</div>
            <div class="text-[10px] ${d.precip_mm ? "text-blue-300 font-semibold" : "text-slate-600"}">${d.precip_mm ? U.num(d.precip_mm) : "–"}</div>
          </div>`;
        }).join("")}
      </div>
      <div class="text-[11px] text-slate-500 mt-auto">${w.source === "simulated" ? "Previsión simulada (sin conexión con el servicio meteorológico)" : "Fuente: Open-Meteo"} · lluvia en mm</div>`;
  }

  function alertRow(a, simple) {
    const tone = a.severity === "high" ? "red" : a.severity === "medium" ? "amber" : "slate";
    const icon = a.severity === "high" ? "fa-circle-exclamation" : a.severity === "medium" ? "fa-triangle-exclamation" : a.code === "ALERT_OFFLINE" ? "fa-plug-circle-xmark" : "fa-battery-quarter";
    return `<button data-alert-sensor="${U.esc(a.sensor_id)}" class="w-full text-left rounded-xl border border-${tone}-800 bg-${tone}-950/60 hover:border-${tone}-600 transition p-3 flex items-start gap-3">
      <div class="w-9 h-9 rounded-lg bg-${tone}-600 text-cream flex items-center justify-center flex-shrink-0"><i class="fa-solid ${icon}"></i></div>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-bold text-white">${U.esc(a.parcel_name)} · sector ${U.esc(a.sector_id)} <span class="tech-only text-xs text-slate-500 font-mono font-normal">(${U.esc(a.sensor_id)})</span></div>
        <div class="text-sm text-slate-300">${U.esc(simple ? a.plain : a.message)}</div>
        <div class="text-sm text-${tone}-300 font-semibold mt-0.5"><i class="fa-solid fa-hand-point-right mr-1"></i>${U.esc(a.recommendation)}</div>
      </div>
      <i class="fa-solid fa-chevron-right text-slate-600 mt-2"></i>
    </button>`;
  }

  return { init, show };
})();
