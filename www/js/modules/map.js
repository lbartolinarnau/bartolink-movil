/* BARTOLINK · Mapa GIS de parcelas y sensores */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.map = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;

  let root, map, panel;
  let baseSat, baseStreet, currentBase = "sat";
  const parcelLayers = {};
  const sensorMarkers = {};
  let filter = "ALL";
  let selected = null; // { type: 'parcel'|'sensor', id }
  let sparkChart = null;
  let meMarker = null;
  let sigpacLayer = null, sigpacOn = true, sigpacHighlight = null, sigpacBusy = false;

  function init(el) {
    root = el;
    root.innerHTML = `
      <div class="h-full flex flex-col md:flex-row">
        <div class="relative w-full md:flex-1 h-[52vh] md:h-full flex-shrink-0" style="min-height:320px">
          <div id="map" style="position:absolute;top:0;right:0;bottom:0;left:0;z-index:0;"></div>

          <div class="absolute top-3 left-3 right-3 z-[500] flex flex-wrap gap-2 pointer-events-none">
            <div class="glass-card rounded-xl p-1 flex gap-1 pointer-events-auto shadow-xl" role="group" aria-label="Filtrar parcelas">
              <button data-filter="ALL" class="btn btn-sm btn-ghost">Todas</button>
              <button data-filter="IGP" class="btn btn-sm btn-ghost"><span class="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>IGP</button>
              <button data-filter="NO_IGP" class="btn btn-sm btn-ghost"><span class="w-2.5 h-2.5 rounded-sm bg-cyan-400"></span>No IGP</button>
            </div>
            <div class="flex-1"></div>
            <div class="glass-card rounded-xl p-1 flex gap-1 pointer-events-auto shadow-xl">
              <button id="map-sigpac" class="btn btn-sm btn-ghost" title="Mostrar u ocultar los recintos SIGPAC"><i class="fa-solid fa-vector-square"></i><span class="hidden sm:inline">SIGPAC</span></button>
              <button id="map-base" class="btn btn-sm btn-ghost" title="Cambiar mapa de fondo"><i class="fa-solid fa-layer-group"></i><span class="hidden sm:inline">Satélite</span></button>
              <button id="map-me" class="btn btn-sm btn-ghost" title="Mi ubicación"><i class="fa-solid fa-location-crosshairs"></i></button>
              <button id="map-fit" class="btn btn-sm btn-ghost" title="Ver todas las parcelas"><i class="fa-solid fa-expand"></i></button>
            </div>
          </div>

          <div class="absolute bottom-3 left-3 z-[500] glass-card rounded-xl px-3 py-2 text-[11px] space-y-1 shadow-xl">
            ${["OPTIMAL", "WARNING", "CRITICAL", "OFFLINE"].map((k) => `<div class="flex items-center gap-2"><span class="w-3 h-3 rounded-full border-2 border-white" style="background:${A.STATUS[k].color}"></span><span class="simple-only">${A.STATUS[k].plain}</span><span class="tech-only">${A.STATUS[k].label}</span></div>`).join("")}
          </div>
        </div>

        <div id="map-panel" class="w-full md:w-[400px] lg:w-[440px] md:h-full md:overflow-y-auto border-t md:border-t-0 md:border-l border-slate-800 bg-slate-950 p-4 space-y-4"></div>
      </div>`;

    panel = root.querySelector("#map-panel");

    map = L.map(root.querySelector("#map"), { zoomControl: false, attributionControl: true, fadeAnimation: false }).setView([40.13, -0.8], 11);
    L.control.zoom({ position: "bottomright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(map);
    baseSat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19, attribution: "Imágenes &copy; Esri",
    }).addTo(map);
    baseStreet = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "&copy; OpenStreetMap",
    });

    sigpacLayer = L.tileLayer.wms(BL.config.SIGPAC_WMS_URL, {
      layers: BL.config.SIGPAC_WMS_LAYER, format: "image/png", transparent: true, version: "1.3.0",
      minZoom: BL.config.SIGPAC_MIN_ZOOM - 1, maxZoom: 20, attribution: "Recintos &copy; FEGA SIGPAC",
    }).addTo(map);
    root.querySelector("#map-sigpac").addEventListener("click", toggleSigpac);
    updateSigpacBtn();

    root.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.filter; applyFilter(); }));
    root.querySelector("#map-base").addEventListener("click", toggleBase);
    root.querySelector("#map-fit").addEventListener("click", fitAll);
    root.querySelector("#map-me").addEventListener("click", locateMe);
    map.on("click", (e) => {
      if (selected) { selected = null; renderPanel(); }
      if (sigpacOn && map.getZoom() >= BL.config.SIGPAC_MIN_ZOOM) querySigpac(e.latlng);
    });

    S.on("parcels:changed", () => { drawParcels(); if (isVisible()) renderPanel(); });
    S.on("sensors:changed", () => { drawSensors(); if (isVisible()) renderPanel(); });
    S.on("mode:changed", () => { drawSensors(); drawParcels(); if (isVisible()) renderPanel(); });

    drawParcels();
    drawSensors();
    applyFilter();
  }

  let firstShow = true;
  // Recalcula el tamaño cuando el contenedor ya es visible y tiene estilos aplicados
  function refreshSize() {
    map.invalidateSize();
    if (!firstShow || map.getSize().y === 0) return;
    firstShow = false;
    if (!selected) return fitAll();
    if (selected.type === "parcel" && parcelLayers[selected.id]) map.fitBounds(parcelLayers[selected.id].getBounds(), { padding: [50, 50], maxZoom: 17 });
    if (selected.type === "sensor") {
      const s = S.state.sensors.find((x) => x.sensor_id === selected.id);
      if (s) map.setView([s.location.lat, s.location.lng], 17);
    }
  }

  function isVisible() { return root && !root.classList.contains("hidden"); }

  async function show(params) {
    await S.ensureLoaded();
    [60, 300, 900].forEach((ms) => setTimeout(refreshSize, ms));
    if (params.sensor) selectSensor(params.sensor, true);
    else if (params.parcela) selectParcel(params.parcela, true);
    else renderPanel();
    if (params.alta) {
      history.replaceState(null, "", "#/mapa");
      BL.modules.igp.openParcelForm();
    }
  }

  // ---------------- Capas ----------------
  function drawParcels() {
    Object.values(parcelLayers).forEach((l) => map.removeLayer(l));
    Object.keys(parcelLayers).forEach((k) => delete parcelLayers[k]);
    S.state.parcels.forEach((p) => {
      const color = p.is_igp ? "#d9a043" : "#9bbcad";
      const layer = L.polygon(p.coords, { color, weight: 2.5, fillColor: color, fillOpacity: 0.18, dashArray: p.is_igp ? null : "6 4" });
      layer.bindTooltip(`<b>${U.esc(p.name)}</b><br>${U.esc(p.municipality)}`, { sticky: true, direction: "top" });
      layer.on("click", (e) => { L.DomEvent.stopPropagation(e); selectParcel(p.id); });
      layer.isIGP = p.is_igp;
      parcelLayers[p.id] = layer;
    });
    applyFilter();
  }

  function drawSensors() {
    Object.values(sensorMarkers).forEach((m) => map.removeLayer(m));
    Object.keys(sensorMarkers).forEach((k) => delete sensorMarkers[k]);
    S.state.sensors.forEach((s) => {
      const st = A.STATUS[s.status];
      const icon = L.divIcon({
        className: "",
        html: `<div class="sensor-pin ${s.status === "CRITICAL" ? "pulse" : ""}" style="background:${st.color}"></div>`,
        iconSize: [18, 18], iconAnchor: [9, 9],
      });
      const m = L.marker([s.location.lat, s.location.lng], { icon, zIndexOffset: 500 });
      m.bindTooltip(`${U.esc(s.parcel_name)} · ${U.esc(s.sector_id)}<br><b>${S.isSimple() ? st.plain : `${s.tensiometer_kpa} kPa`}</b>`, { direction: "top", offset: [0, -8] });
      m.on("click", (e) => { L.DomEvent.stopPropagation(e); selectSensor(s.sensor_id); });
      m.parcelId = s.parcel_id;
      sensorMarkers[s.sensor_id] = m;
    });
    applyFilter();
  }

  function applyFilter() {
    if (!root) return;
    root.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("!bg-emerald-600", b.dataset.filter === filter));
    root.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("!text-cream", b.dataset.filter === filter));
    const visibleParcel = (p) => filter === "ALL" || (filter === "IGP" && p.is_igp) || (filter === "NO_IGP" && !p.is_igp);
    S.state.parcels.forEach((p) => {
      const l = parcelLayers[p.id];
      if (!l) return;
      if (visibleParcel(p)) l.addTo(map); else map.removeLayer(l);
    });
    Object.values(sensorMarkers).forEach((m) => {
      const p = S.parcel(m.parcelId);
      if (p && visibleParcel(p)) m.addTo(map); else map.removeLayer(m);
    });
  }

  function fitAll() {
    const all = Object.values(parcelLayers).filter((l) => map.hasLayer(l));
    if (!all.length) return;
    const g = L.featureGroup(all);
    map.fitBounds(g.getBounds(), { padding: [40, 40], maxZoom: 15 });
  }

  // ---------------- SIGPAC ----------------
  function updateSigpacBtn() {
    const btn = root.querySelector("#map-sigpac");
    btn.classList.toggle("!bg-cyan-600", sigpacOn);
    btn.classList.toggle("!text-cream", sigpacOn);
  }

  function toggleSigpac() {
    sigpacOn = !sigpacOn;
    if (sigpacOn) {
      sigpacLayer.addTo(map);
      if (map.getZoom() < BL.config.SIGPAC_MIN_ZOOM) U.toast("Acércate al mapa para ver los recintos SIGPAC y tócalos para consultarlos", "info", 4000);
    } else {
      map.removeLayer(sigpacLayer);
      if (sigpacHighlight) { map.removeLayer(sigpacHighlight); sigpacHighlight = null; }
    }
    updateSigpacBtn();
  }

  async function querySigpac(latlng) {
    if (sigpacBusy) return;
    sigpacBusy = true;
    const popup = L.popup({ maxWidth: 300 }).setLatLng(latlng).setContent('<div class="text-sm"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Consultando SIGPAC…</div>').openOn(map);
    try {
      const r = await BL.api.sigpacRecintoAt(latlng.lat.toFixed(7), latlng.lng.toFixed(7));
      if (sigpacHighlight) { map.removeLayer(sigpacHighlight); sigpacHighlight = null; }
      if (!r.recintos.length) { popup.setContent('<div class="text-sm">Aquí no hay ningún recinto SIGPAC.</div>'); return; }
      const rec = r.recintos[0];
      sigpacHighlight = L.polygon(rec.coords, { color: "#a8d5c5", weight: 3, fillColor: "#a8d5c5", fillOpacity: 0.3, interactive: false }).addTo(map);
      const owner = S.state.parcels.find((p) => p.sigpac && (p.sigpac.recintos || []).some((x) => x.ref === rec.ref));
      const el = document.createElement("div");
      el.className = "text-xs space-y-1";
      el.innerHTML = `
        <div class="font-bold text-white text-sm">Recinto SIGPAC</div>
        <div class="font-mono text-cyan-300">${U.esc(rec.ref)}</div>
        <div><b>${U.esc(rec.municipio_nombre)}</b> · Pol. ${rec.poligono} · Parc. ${rec.parcela} · Rec. ${rec.recinto}</div>
        <div>Superficie: <b>${U.num(rec.superficie_ha, 4)} ha</b> (${U.num(rec.superficie_ha * 10000, 0)} m²)</div>
        ${rec.uso_sigpac ? `<div>Uso: <b>${U.esc(rec.uso_sigpac)}</b> · ${U.esc(rec.uso_descripcion || "")}</div>` : ""}
        <div class="tech-only text-slate-400">Pendiente ${rec.pendiente_media ?? "–"} % · Altitud ${rec.altitud ?? "–"} m · Regadío ${rec.coef_regadio ?? "–"} %</div>
        ${owner
          ? `<div class="pt-1 text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i>Ya registrada como <b>${U.esc(owner.name)}</b></div>`
          : BL.isAdmin() ? `<button data-alta class="btn btn-sm btn-primary w-full mt-2"><i class="fa-solid fa-plus"></i> Dar de alta esta parcela</button>` : ""}`;
      const b = el.querySelector("[data-alta]");
      if (b) b.addEventListener("click", () => { map.closePopup(); BL.modules.igp.openParcelForm({ recintos: [rec] }); });
      popup.setContent(el);
    } catch (e) {
      popup.setContent(`<div class="text-sm text-red-300">${U.esc(e.message)}</div>`);
    } finally {
      sigpacBusy = false;
    }
  }

  function toggleBase() {
    const btn = root.querySelector("#map-base span");
    if (currentBase === "sat") { map.removeLayer(baseSat); baseStreet.addTo(map); currentBase = "street"; if (btn) btn.textContent = "Mapa"; }
    else { map.removeLayer(baseStreet); baseSat.addTo(map); currentBase = "sat"; if (btn) btn.textContent = "Satélite"; }
  }

  function locateMe() {
    if (!navigator.geolocation) { U.toast("Tu navegador no permite obtener la ubicación", "warning"); return; }
    U.toast("Buscando tu ubicación…", "info", 2000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const ll = [pos.coords.latitude, pos.coords.longitude];
        if (meMarker) map.removeLayer(meMarker);
        meMarker = L.circleMarker(ll, { radius: 8, color: "#fff", weight: 3, fillColor: "#7d98ae", fillOpacity: 1 }).addTo(map).bindTooltip("Estás aquí");
        map.setView(ll, 16);
      },
      () => U.toast("No se pudo obtener la ubicación (revisa los permisos del navegador)", "warning"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  // ---------------- Selección ----------------
  function selectParcel(id, fly) {
    const p = S.parcel(id);
    if (!p) { U.toast("Parcela no encontrada", "warning"); return renderPanel(); }
    selected = { type: "parcel", id };
    if (fly && parcelLayers[id]) map.fitBounds(parcelLayers[id].getBounds(), { padding: [50, 50], maxZoom: 17 });
    renderPanel();
    scrollPanelIntoView();
  }

  function selectSensor(id, fly) {
    const s = S.state.sensors.find((x) => x.sensor_id === id);
    if (!s) { U.toast("Sensor no encontrado", "warning"); return renderPanel(); }
    selected = { type: "sensor", id };
    if (fly) map.setView([s.location.lat, s.location.lng], 17);
    renderPanel();
    scrollPanelIntoView();
  }

  function scrollPanelIntoView() {
    if (window.innerWidth < 768) setTimeout(() => U.scrollIntoWorkspace(panel), 80);
  }

  // ---------------- Panel lateral ----------------
  function renderPanel() {
    if (sparkChart) { sparkChart.destroy(); sparkChart = null; }
    if (!selected) return renderList();
    if (selected.type === "parcel") return renderParcel(S.parcel(selected.id));
    return renderSensor(S.state.sensors.find((x) => x.sensor_id === selected.id));
  }

  function statusChip(key) {
    if (!key) return `<span class="chip border-slate-700 bg-slate-900 text-slate-400">Sin sensores</span>`;
    const st = A.STATUS[key];
    return `<span class="chip border-${st.tw}-700/70 bg-${st.tw}-950/70 text-${st.tw}-300"><i class="fa-solid ${st.icon}"></i><span class="simple-only">${st.plain}</span><span class="tech-only">${st.label}</span></span>`;
  }

  function renderList() {
    const parcels = S.state.parcels;
    panel.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h2 class="font-bold text-white">Mis parcelas <span class="text-slate-500 font-normal text-sm">(${parcels.length})</span></h2>
          <div class="text-xs text-slate-400">${parcels.filter((p) => p.is_igp).length} inscrita(s) en la IGP Trufa Negra de Teruel</div>
        </div>
        <button data-addparcel class="btn btn-sm btn-primary flex-shrink-0 admin-only"><i class="fa-solid fa-plus"></i> Alta de parcela</button>
      </div>
      ${parcels.length ? `<div class="text-xs text-slate-400">Toca una parcela de la lista o del mapa para ver su detalle.</div>` : !BL.isAdmin() ? `<div class="list-card text-sm text-slate-400">Todavía no hay parcelas. Las da de alta el administrador de la explotación.</div>` : `<button data-addparcel class="w-full list-card text-left border-dashed !border-emerald-600/60">
        <div class="font-bold text-white"><i class="fa-solid fa-map-location-dot text-emerald-400 mr-1"></i> Da de alta tu primera parcela</div>
        <div class="text-xs text-slate-400 mt-1">Tócala en el mapa del SIGPAC, búscala por polígono y parcela o dibújala.</div>
      </button>`}
      <div class="space-y-2">
        ${parcels.map((p) => {
          const ss = S.sensorsOf(p.id);
          return `<button data-parcel="${U.esc(p.id)}" class="w-full text-left list-card hover:border-emerald-700/60 transition">
            <div class="flex items-center justify-between gap-2">
              <div class="font-bold text-white text-base min-w-0 truncate">${U.esc(p.name)}</div>
              ${p.is_igp ? '<span class="chip border-amber-700/70 bg-amber-950/70 text-amber-300 flex-shrink-0">IGP</span>' : '<span class="chip border-slate-700 text-slate-400 flex-shrink-0">No IGP</span>'}
            </div>
            <div class="text-xs text-slate-400">${U.esc(p.municipality)} · Polígono ${p.sigpac.polygon} · Parcela ${p.sigpac.parcel}</div>
            <div class="mt-2">${statusChip(p.status)}</div>
            <div class="flex gap-1.5 mt-2 flex-wrap">${ss.map((s) => `<span class="text-[11px] px-1.5 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300"><span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${A.STATUS[s.status].color}"></span>${U.esc(s.sector_id)}</span>`).join("") || '<span class="text-[11px] text-slate-500">Sin sensores instalados</span>'}</div>
            ${p.stats ? `<div class="tech-only mt-2 grid grid-cols-2 gap-2 text-[11px]">
              <div class="text-slate-400">Huella hídrica <b class="text-cyan-300 font-mono">${p.stats.water_footprint_l_per_kg} L/kg</b></div>
              <div class="text-slate-400 text-right">Ahorro de agua <b class="text-emerald-300 font-mono">${U.num(Math.abs(p.stats.water_saving_pct))} %</b></div>
            </div>` : ""}
          </button>`;
        }).join("")}
      </div>
      <div class="list-card text-xs text-slate-400 tech-only">
        <div class="font-semibold text-slate-200 mb-1"><i class="fa-solid fa-microscope text-violet-400 mr-1"></i> Criterio del agente hídrico</div>
        Óptimo de 0 a ${A.THRESHOLDS.psi_optimal_min} kPa · estrés moderado hasta ${A.THRESHOLDS.psi_critical_min} kPa · crítico por debajo.
        Temperatura de suelo a 10 cm &gt; ${A.THRESHOLDS.temp_soil_max_summer} °C y humedad a 20 cm &lt; ${A.THRESHOLDS.moisture_20cm_min} % generan aviso.
      </div>`;
    panel.querySelectorAll("[data-parcel]").forEach((b) => b.addEventListener("click", () => selectParcel(b.dataset.parcel, true)));
    panel.querySelectorAll("[data-addparcel]").forEach((b) => b.addEventListener("click", () => BL.modules.igp.openParcelForm()));
  }

  function backBtn() {
    return `<button data-back class="btn btn-sm btn-ghost -ml-2"><i class="fa-solid fa-arrow-left"></i> Todas las parcelas</button>`;
  }

  function renderParcel(p) {
    if (!p) return renderList();
    const ss = S.sensorsOf(p.id);
    panel.innerHTML = `
      ${backBtn()}
      <div>
        <div class="flex items-start justify-between gap-2">
          <h2 class="text-xl font-extrabold text-white min-w-0">${U.esc(p.name)}</h2>
          <button data-editparcel class="btn btn-sm btn-secondary flex-shrink-0 admin-only"><i class="fa-solid fa-pen-to-square"></i> Editar</button>
        </div>
        <div class="mt-1">${statusChip(p.status)}</div>
        <div class="text-sm text-slate-400">${U.esc(p.municipality)} (Teruel) ${p.is_igp ? '· <span class="text-amber-300 font-semibold">Inscrita en IGP</span>' : "· Monitorizada"}</div>
      </div>

      <div class="grid grid-cols-2 gap-2 text-sm">
        ${info("SIGPAC", `Pol. ${p.sigpac.polygon} · Parc. ${p.sigpac.parcel}`)}
        ${info("Superficie", `${U.num(p.area_ha, 2)} ha`)}
        ${info("Árbol huésped", `<i>${U.esc(p.host_species)}</i>`)}
        ${info("Plantación", p.planted_year ? `${p.planted_year}${p.trees ? ` · ${p.trees} árboles` : ""}` : "–")}
        ${info("Riego", U.esc(p.irrigation || "–"))}
        ${p.notes ? `<div class="col-span-2">${info("Notas", `<span class="font-normal text-sm">${U.esc(p.notes)}</span>`)}</div>` : ""}
        ${info("Campaña actual", `${U.num(p.season_kg, 2)} kg`)}
      </div>

      ${p.sigpac.recintos && p.sigpac.recintos.length ? `<div class="list-card space-y-1">
        <div class="text-xs text-slate-400 font-semibold"><i class="fa-solid fa-vector-square text-cyan-300 mr-1"></i>Recintos SIGPAC (${p.sigpac.recintos.length})</div>
        ${p.sigpac.recintos.map((r) => `<div class="text-xs flex justify-between gap-2"><span class="font-mono text-cyan-200">${U.esc(r.ref)}</span><span class="text-slate-300 whitespace-nowrap">${U.num(r.superficie_ha, 4)} ha${r.uso_sigpac ? ` · ${U.esc(r.uso_sigpac)}` : ""}</span></div>`).join("")}
      </div>` : ""}

      ${p.stats ? `<div class="list-card tech-only grid grid-cols-2 gap-2 text-sm">
        <div><div class="text-xs text-slate-400">Huella hídrica</div><div class="font-mono font-bold text-cyan-300">${p.stats.water_footprint_l_per_kg} L/kg trufa</div></div>
        <div><div class="text-xs text-slate-400">Ahorro frente a riego fijo</div><div class="font-mono font-bold text-emerald-300">${U.num(Math.abs(p.stats.water_saving_pct))} %</div></div>
      </div>` : ""}

      <div class="space-y-2">
        <h3 class="font-bold text-white text-sm">Sensores</h3>
        ${ss.length ? ss.map((s) => `<button data-sensor="${U.esc(s.sensor_id)}" class="w-full text-left list-card hover:border-emerald-700/60 transition flex items-center gap-3">
            <span class="w-3 h-3 rounded-full flex-shrink-0" style="background:${A.STATUS[s.status].color}"></span>
            <div class="flex-1">
              <div class="text-sm font-semibold text-white">Sector ${U.esc(s.sector_id)} <span class="tech-only text-xs text-slate-500 font-mono">${U.esc(s.sensor_id)}</span></div>
              <div class="text-xs text-slate-400"><span class="simple-only">${A.STATUS[s.status].plain}</span><span class="tech-only">ψm ${s.tensiometer_kpa} kPa · H20 ${s.moisture_20cm_pct} % · ${s.soil_temp_c} °C</span></div>
            </div>
            <i class="fa-solid fa-chevron-right text-slate-600"></i>
          </button>`).join("") : `<div class="list-card text-sm text-slate-400">Esta parcela aún no tiene sensores. <span class="text-slate-500">Al instalar un nodo LoRaWAN aparecerá aquí automáticamente.</span></div>`}
      </div>

      <div class="grid grid-cols-2 gap-2">
        <a href="#/igp?nuevo=1&parcela=${encodeURIComponent(p.id)}" class="btn btn-amber btn-sm"><i class="fa-solid fa-basket-shopping"></i> Registrar cosecha</a>
        <a href="#/cuaderno?nuevo=1&parcela=${encodeURIComponent(p.id)}" class="btn btn-secondary btn-sm"><i class="fa-solid fa-pen"></i> Anotar labor</a>
        <a href="#/clima?parcela=${encodeURIComponent(p.id)}" class="btn btn-secondary btn-sm"><i class="fa-solid fa-cloud-sun"></i> Tiempo aquí</a>
        <button data-ask class="btn btn-secondary btn-sm"><i class="fa-solid fa-wand-magic-sparkles text-emerald-400"></i> Preguntar</button>
      </div>
      <div class="flex justify-end pt-1">
        ${ss.length ? `<span class="text-xs text-slate-500">Para borrar esta parcela, retira antes sus sensores.</span>`
          : `<button data-delparcel class="btn btn-sm btn-ghost text-red-300 admin-only"><i class="fa-solid fa-trash"></i> Borrar parcela</button>`}
      </div>`;
    wirePanel();
    panel.querySelector("[data-editparcel]").addEventListener("click", () => BL.modules.igp.openParcelEditForm(p.id));
    const del = panel.querySelector("[data-delparcel]");
    if (del) del.addEventListener("click", async () => {
      await BL.modules.igp.deleteParcel(p.id);
      if (!S.parcel(p.id)) { selected = null; renderPanel(); }
    });
    panel.querySelector("[data-ask]").addEventListener("click", () => BL.modules.assistant.ask(`¿Cómo está ${p.name}? ¿Tengo que regar?`));
  }

  function info(label, value) {
    return `<div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">${label}</div><div class="text-white font-semibold">${value}</div></div>`;
  }

  async function renderSensor(s) {
    if (!s) return renderList();
    const st = A.STATUS[s.status];
    const simple = S.isSimple();
    panel.innerHTML = `
      ${backBtn()}
      <div>
        <div class="text-xs text-slate-400"><button data-goparcel class="hover:underline text-emerald-400">${U.esc(s.parcel_name)}</button> · ${U.esc(s.municipality)}</div>
        <div class="flex items-start justify-between gap-2">
          <h2 class="text-xl font-extrabold text-white">Sector ${U.esc(s.sector_id)}</h2>
          <span class="chip border-${st.tw}-700/70 bg-${st.tw}-950/70 text-${st.tw}-300"><i class="fa-solid ${st.icon}"></i>${simple ? st.plain : st.label}</span>
        </div>
        <div class="text-xs text-slate-500 font-mono tech-only">${U.esc(s.sensor_id)} · DevEUI ${U.esc(s.dev_eui)}</div>
      </div>

      <div class="card p-4 border-${st.tw}-800/60">
        <div class="text-sm text-white font-semibold">${simple ? st.advice : (s.alerts[0] ? U.esc(s.alerts[0].recommendation) : "Sin acciones necesarias.")}</div>
        ${s.alerts.length ? `<ul class="mt-2 space-y-1 text-xs text-slate-300">${s.alerts.map((a) => `<li><i class="fa-solid fa-angle-right text-slate-500 mr-1"></i>${U.esc(simple ? a.plain : a.message)}</li>`).join("")}</ul>` : ""}
      </div>

      <div class="grid grid-cols-2 gap-2 text-sm">
        ${info('<span class="simple-only">Sequedad del suelo</span><span class="tech-only">Tensión matricial ψm</span>', `${s.tensiometer_kpa} kPa`)}
        ${info("Temp. del suelo (10 cm)", `${s.soil_temp_c} °C`)}
        ${info("Humedad a 10 cm", `${s.moisture_10cm_pct} %`)}
        ${info("Humedad a 20 cm", `${s.moisture_20cm_pct} %`)}
        <div class="tech-only contents">${info("Humedad a 30 cm", `${s.moisture_30cm_pct} %`)}${info("Aire", `${s.ambient_temp_c} °C · ${s.ambient_humidity_pct} %`)}</div>
        ${info("Batería", `<span class="${s.battery_pct < A.THRESHOLDS.battery_low_pct ? "text-amber-300" : ""}">${s.battery_pct} %</span>`)}
        ${info("Última lectura", U.timeAgo(s.timestamp))}
      </div>

      <div class="list-card tech-only text-xs text-slate-400 grid grid-cols-3 gap-2">
        <div>RSSI <b class="text-slate-200 font-mono">${s.network.rssi} dBm</b></div>
        <div>SNR <b class="text-slate-200 font-mono">${s.network.snr} dB</b></div>
        <div>Gateway <b class="text-slate-200 font-mono">${U.esc(s.network.gateway)}</b></div>
      </div>

      <div class="card p-3">
        <div class="text-xs text-slate-400 mb-2 font-semibold"><span class="simple-only">Sequedad del suelo · últimas 24 h</span><span class="tech-only">ψm (kPa) · últimas 24 h</span></div>
        <div class="h-32 relative"><canvas id="spark"></canvas></div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <a href="#/historico?sensor=${encodeURIComponent(s.sensor_id)}" class="btn btn-secondary btn-sm"><i class="fa-solid fa-chart-line"></i> Ver histórico</a>
        <button data-ask class="btn btn-primary btn-sm"><i class="fa-solid fa-wand-magic-sparkles"></i> ¿Qué hago?</button>
      </div>`;
    wirePanel();
    panel.querySelector("[data-goparcel]").addEventListener("click", () => selectParcel(s.parcel_id, true));
    panel.querySelector("[data-ask]").addEventListener("click", () => BL.modules.assistant.ask(`¿Tengo que regar ${s.parcel_name}?`));

    try {
      const h = await BL.api.sensorHistory(s.sensor_id, "24h");
      const canvas = panel.querySelector("#spark");
      if (!canvas || typeof Chart === "undefined") return;
      sparkChart = new Chart(canvas.getContext("2d"), {
        type: "line",
        data: {
          labels: h.points.map((p) => new Date(p.timestamp).getHours() + "h"),
          datasets: [
            { data: h.points.map((p) => p.tensiometer_kpa), borderColor: st.color, backgroundColor: st.color + "22", fill: true, tension: 0.35, pointRadius: 0, borderWidth: 2 },
            { data: h.points.map(() => A.THRESHOLDS.psi_critical_min), borderColor: "#ef444488", borderDash: [4, 4], pointRadius: 0, borderWidth: 1 },
            { data: h.points.map(() => A.THRESHOLDS.psi_optimal_min), borderColor: "#f59e0b88", borderDash: [4, 4], pointRadius: 0, borderWidth: 1 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { enabled: true } },
          scales: { x: { ticks: { color: "#85735f", maxTicksLimit: 6, font: { size: 10 } }, grid: { display: false } }, y: { ticks: { color: "#85735f", font: { size: 10 } }, grid: { color: "#EDE3D3" } } },
        },
      });
    } catch (e) { /* sin histórico */ }
  }

  function wirePanel() {
    const back = panel.querySelector("[data-back]");
    if (back) back.addEventListener("click", () => { selected = null; renderPanel(); });
    panel.querySelectorAll("[data-sensor]").forEach((b) => b.addEventListener("click", () => selectSensor(b.dataset.sensor, true)));
  }

  return { init, show };
})();
