/* BARTOLINK · Arranque de la aplicación: rutas, navegación, cabecera y ajustes */
window.BL = window.BL || {};

(function () {
  const U = BL.utils;
  const S = BL.store;

  // Cada módulo expone { init(el), show(params) }
  const MODULES = {
    inicio: BL.modules.home,
    mapa: BL.modules.map,
    clima: BL.modules.climate,
    historico: BL.modules.history,
    calendario: BL.modules.calendar,
    igp: BL.modules.igp,
    cuaderno: BL.modules.notebook,
    perros: BL.modules.dogs,
    equipo: BL.modules.team,
  };

  // ---------------- Rol en la explotación ----------------
  BL.isAdmin = () => ((BL.auth.getUser() || {}).account_role || "ADMIN") === "ADMIN";
  function applyRole() {
    const admin = BL.isAdmin();
    document.body.classList.toggle("role-admin", admin);
    document.body.classList.toggle("role-worker", !admin);
  }

  function openChangePassword(forced) {
    U.openModal({
      title: forced ? "Pon tu propia contraseña" : "Cambiar contraseña",
      icon: "fa-key",
      size: "sm",
      body: `
        <form class="space-y-3" novalidate>
          ${forced ? `<div class="text-sm text-slate-300">Has entrado con una contraseña provisional. Elige ahora una contraseña tuya para seguir.</div>` : `<div><label class="label" for="cp-cur">Contraseña actual</label><input id="cp-cur" type="password" class="input" autocomplete="current-password"></div>`}
          <div><label class="label" for="cp-new">Contraseña nueva</label><input id="cp-new" type="password" class="input" autocomplete="new-password"></div>
          <div><label class="label" for="cp-new2">Repite la contraseña nueva</label><input id="cp-new2" type="password" class="input" autocomplete="new-password"></div>
          <div class="text-xs text-slate-500">Mínimo 8 caracteres, con letras y números.</div>
        </form>`,
      actions: [
        ...(forced ? [] : [{ label: "Cancelar", cls: "btn btn-secondary" }]),
        { label: '<i class="fa-solid fa-check"></i> Guardar contraseña', cls: "btn btn-primary", close: false, onClick: async (m) => {
          const nw = m.querySelector("#cp-new").value, nw2 = m.querySelector("#cp-new2").value;
          if (nw !== nw2) { U.toast("Las dos contraseñas no coinciden", "warning"); return false; }
          try {
            const r = await BL.api.changePassword(m.querySelector("#cp-cur") ? m.querySelector("#cp-cur").value : "", nw);
            BL.auth.setUser(r.user);
            U.closeModal();
            U.toast("Contraseña guardada", "success");
          } catch (e) { U.toast(e.message, "error", 6000); }
          return false;
        } },
      ],
    });
    if (forced) {
      const wrap = document.getElementById("bl-modal");
      const x = wrap && wrap.querySelector("[data-close]");
      if (x) x.remove();
      // No se puede cerrar tocando fuera: hay que poner la contraseña
      if (wrap) wrap.addEventListener("click", (e) => { if (e.target === wrap) e.stopImmediatePropagation(); }, true);
    }
  }
  const initialized = {};
  let current = null;

  // ---------------- Rutas (#/vista?param=valor) ----------------
  function parseHash() {
    const raw = (window.location.hash || "#/inicio").replace(/^#\/?/, "");
    const [view, qs] = raw.split("?");
    return { view: MODULES[view] ? view : "inicio", params: Object.fromEntries(new URLSearchParams(qs || "")) };
  }

  async function route() {
    const { view, params } = parseHash();
    document.querySelectorAll("section.view").forEach((s) => s.classList.toggle("hidden", s.dataset.view !== view));
    document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === view));
    document.querySelectorAll("[data-nav-group]").forEach((a) => a.classList.toggle("active", a.dataset.navGroup.split(" ").includes(view)));
    const el = document.querySelector(`section[data-view="${view}"]`);
    const mod = MODULES[view];
    try {
      if (!initialized[view]) { await mod.init(el); initialized[view] = true; }
      if (current !== view) document.getElementById("workspace").scrollTop = 0;
      current = view;
      await mod.show(params || {});
    } catch (e) {
      console.error(e);
      el.innerHTML = errorBox(e);
    }
  }

  function errorBox(e) {
    return `<div class="p-6 max-w-xl mx-auto"><div class="card p-6 text-center space-y-3">
      <i class="fa-solid fa-plug-circle-xmark text-3xl text-red-400"></i>
      <div class="font-bold text-white">No se han podido cargar los datos</div>
      <div class="text-sm text-slate-400">${U.esc(e.message || e)}</div>
      <button class="btn btn-secondary" onclick="location.reload()"><i class="fa-solid fa-rotate"></i> Reintentar</button></div></div>`;
  }

  // ---------------- Menú "Más" (móvil) ----------------
  function openMoreMenu() {
    const items = [
      ["calendario", "fa-calendar-days", "Agenda", "Calendario de labores, lluvia, cosechas y ventas", "text-blue-400"],
      ["cuaderno", "fa-book", "Cuaderno de campo", "Anota labores, riegos, tratamientos y lluvia", "text-emerald-400"],
      ["historico", "fa-chart-line", "Histórico de datos", "Cómo ha evolucionado el suelo en cada sensor", "text-cyan-400"],
      ["perros", "fa-dog", "Perros truferos", "Fichas, vacunas, veterinario y rendimiento", "text-amber-400"],
      ...(BL.isAdmin() ? [["equipo", "fa-people-group", "Equipo", "Da de alta a tus trabajadores y gestiona su acceso", "text-emerald-400"]] : []),
    ];
    const m = U.openModal({
      title: "Más opciones",
      icon: "fa-grip",
      body: `<div class="grid grid-cols-1 gap-2">
        ${items.map(([v, ic, t, d, c]) => `<a href="#/${v}" data-more class="list-card flex items-center gap-3 hover:border-emerald-700/60">
          <span class="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center flex-shrink-0"><i class="fa-solid ${ic} ${c} text-lg"></i></span>
          <span class="min-w-0 flex-1"><span class="block font-bold text-white">${t}</span><span class="block text-xs text-slate-400">${d}</span></span>
          <i class="fa-solid fa-chevron-right text-slate-600"></i></a>`).join("")}
        <button data-more-ai class="list-card flex items-center gap-3 text-left hover:border-emerald-700/60">
          <span class="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center flex-shrink-0"><i class="fa-solid fa-wand-magic-sparkles text-violet-400 text-lg"></i></span>
          <span class="min-w-0 flex-1"><span class="block font-bold text-white">Asistente IA</span><span class="block text-xs text-slate-400">Pregunta, dicta labores o manda una foto</span></span>
          <i class="fa-solid fa-chevron-right text-slate-600"></i></button>
        <button data-more-account class="list-card flex items-center gap-3 text-left hover:border-emerald-700/60">
          <span class="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center flex-shrink-0"><i class="fa-solid fa-user text-amber-400 text-lg"></i></span>
          <span class="min-w-0 flex-1"><span class="block font-bold text-white">Mi cuenta y ajustes</span><span class="block text-xs text-slate-400">Tus datos, la demo y cerrar sesión</span></span>
          <i class="fa-solid fa-chevron-right text-slate-600"></i></button>
      </div>`,
    });
    m.querySelectorAll("[data-more]").forEach((a) => a.addEventListener("click", () => U.closeModal()));
    m.querySelector("[data-more-ai]").addEventListener("click", () => { U.closeModal(); BL.modules.assistant.open && BL.modules.assistant.open(); });
    m.querySelector("[data-more-account]").addEventListener("click", () => { U.closeModal(); openAccount(); });
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#nav-more")) openMoreMenu(); });

  BL.navigate = function (view, params) {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    const target = `#/${view}${qs}`;
    if (window.location.hash === target) route();
    else window.location.hash = target;
  };

  // ---------------- Modo sencillo / técnico ----------------
  function applyMode(mode) {
    document.body.classList.toggle("mode-simple", mode !== "tech");
    document.body.classList.toggle("mode-tech", mode === "tech");
    document.querySelectorAll(".seg [data-mode]").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  }

  // ---------------- Cabecera ----------------
  async function refreshHeader() {
    try {
      const p = S.state.parcels[0];
      if (!p) return;
      const w = await S.weatherForParcel(p.id);
      document.getElementById("hdr-temp").textContent = `${U.num(w.current.temp_c)} °C`;
      document.getElementById("hdr-hum").textContent = `${Math.round(w.current.humidity_pct)} %`;
      document.getElementById("hdr-rain").textContent = `${U.num(w.current.precipitation_mm)} mm`;
      document.getElementById("hdr-weather").title = `Clima actual en ${p.municipality}${w.source === "simulated" ? " (simulado)" : " (Open-Meteo)"}`;
    } catch (e) { /* la cabecera no es crítica */ }
  }

  async function refreshHealth() {
    const dot = document.getElementById("hdr-net-dot");
    const txt = document.getElementById("hdr-net-text");
    try {
      const h = await BL.api.health();
      dot.className = "w-2 h-2 rounded-full bg-emerald-400 animate-pulse";
      txt.textContent = h.mode === "demo" ? "LoRaWAN · demo" : "LoRaWAN · en línea";
    } catch (e) {
      dot.className = "w-2 h-2 rounded-full bg-red-500";
      txt.textContent = "Sin conexión";
    }
  }

  // ---------------- Ajustes ----------------
  function openSettings() {
    const live = BL.config.API_MODE === "live";
    U.openModal({
      title: "Ajustes",
      icon: "fa-gear",
      body: `
        <div class="space-y-4">
          <div class="list-card">
            <div class="text-xs text-slate-400 mb-1">Origen de los datos</div>
            <div class="font-semibold text-white">${live ? "Servidor BARTOLINK (en vivo)" : "Demo con datos simulados"}</div>
            <div class="text-xs text-slate-500 mt-1 font-mono break-all">${live ? U.esc(BL.config.API_BASE_URL) : "Servidor simulado en el navegador · mismo contrato que la API real"}</div>
          </div>
          <div class="list-card text-xs text-slate-400 space-y-1">
            <div><b class="text-slate-200">Conectar al backend:</b> abre la web con <span class="font-mono text-emerald-300">?api=live</span> (y opcionalmente <span class="font-mono text-emerald-300">&amp;apiUrl=http://IP:8000</span>).</div>
            <div><b class="text-slate-200">Versión:</b> ${U.esc(BL.config.APP_VERSION)}</div>
          </div>
          <div class="list-card flex items-center justify-between gap-2">
            <div class="min-w-0"><div class="text-xs text-slate-400">Sesión iniciada como</div><div class="font-semibold text-white truncate">${U.esc((BL.auth.getUser() || {}).email || "")}</div></div>
            <button id="btn-logout" class="btn btn-secondary btn-sm"><i class="fa-solid fa-right-from-bracket"></i> Salir</button>
          </div>
          ${live || !BL.isAdmin() ? "" : `<div class="list-card">
            <div class="font-semibold text-white mb-1">Restablecer la demo</div>
            <div class="text-xs text-slate-400 mb-3">Borra las parcelas, cosechas, ventas y anotaciones de tu cuenta y vuelve a los datos de ejemplo.</div>
            <button id="btn-reset-demo" class="btn btn-danger btn-sm"><i class="fa-solid fa-rotate-left"></i> Restablecer datos de demo</button>
          </div>`}
        </div>`,
      onOpen: (m) => {
        const lo = m.querySelector("#btn-logout");
        if (lo) lo.addEventListener("click", logout);
        const b = m.querySelector("#btn-reset-demo");
        if (b) b.addEventListener("click", async () => {
          if (!(await U.confirmDialog("¿Seguro que quieres borrar todo lo creado y volver a los datos de ejemplo?", { okLabel: "Restablecer", danger: true }))) return;
          await BL.api.resetDemo();
          window.location.reload();
        });
      },
    });
  }

  // ---------------- Pantalla de carga ----------------
  const splashStart = Date.now();
  function hideSplash() {
    const el = document.getElementById("splash");
    if (!el || el.classList.contains("hide")) return;
    setTimeout(() => { el.classList.add("hide"); setTimeout(() => el.remove(), 600); }, Math.max(0, 700 - (Date.now() - splashStart)));
  }
  setTimeout(hideSplash, 5000); // por si algo tarda demasiado

  // ---------------- Usuario ----------------
  function setupUserUI() {
    const u = BL.auth.getUser();
    const btn = document.getElementById("user-btn");
    btn.classList.remove("hidden");
    btn.classList.add("flex");
    document.getElementById("user-avatar").textContent = BL.auth.initials();
    document.getElementById("user-name-hdr").textContent = BL.auth.firstName();
    btn.title = `${u.name} ${u.surname || ""} · ${u.email}`;
    btn.addEventListener("click", openAccount);
  }

  function openAccount() {
    const u = BL.auth.getUser();
    U.openModal({
      title: "Mi cuenta",
      icon: "fa-circle-user",
      size: "sm",
      body: `
        <div class="flex items-center gap-3 mb-4">
          <div class="avatar w-14 h-14 rounded-2xl flex items-center justify-center text-xl">${U.esc(BL.auth.initials())}</div>
          <div class="min-w-0">
            <div class="font-bold text-white text-lg truncate">${U.esc(`${u.name} ${u.surname || ""}`.trim())}</div>
            <div class="text-sm text-slate-400 truncate">${U.esc(u.email)}</div>
          </div>
        </div>
        <div class="grid grid-cols-1 gap-2">
          ${u.farm_name ? `<div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Explotación</div><div class="text-white font-semibold">${U.esc(u.farm_name)}</div></div>` : ""}
          <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Acceso</div><div class="text-white font-semibold">${BL.isAdmin() ? '<i class="fa-solid fa-crown text-amber-400 mr-1"></i>Administrador de la explotación' : `<i class="fa-solid fa-helmet-safety text-cyan-400 mr-1"></i>Trabajador${u.job ? " · " + U.esc(u.job) : ""}`}</div></div>
          ${BL.isAdmin() ? `<a href="#/equipo" data-acc-team class="list-card !p-2.5 flex items-center justify-between hover:border-emerald-700/60"><span class="text-white font-semibold"><i class="fa-solid fa-people-group text-emerald-400 mr-1"></i>Equipo y trabajadores</span><i class="fa-solid fa-chevron-right text-slate-600"></i></a>` : ""}
          <div class="list-card !p-2.5"><label class="text-[11px] text-slate-400 block mb-1" for="acc-lang"><i class="fa-solid fa-globe mr-1"></i>Idioma de la aplicación</label>${BL.i18n.selectHTML("acc-lang")}</div>
          <button data-acc-pwd class="list-card !p-2.5 flex items-center justify-between text-left hover:border-emerald-700/60"><span class="text-white font-semibold"><i class="fa-solid fa-key text-amber-400 mr-1"></i>Cambiar contraseña</span><i class="fa-solid fa-chevron-right text-slate-600"></i></button>
          <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Perfil</div><div class="text-white font-semibold">${u.role === "TECNICO" ? "Ingeniero/a o técnico/a" : "Truficultor/a"}</div></div>
          <div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">Cliente desde</div><div class="text-white font-semibold">${U.fmtDate(u.created_at, { day: "numeric", month: "long", year: "numeric" })}</div></div>
        </div>`,
      actions: [
        { label: '<i class="fa-solid fa-gear"></i> Ajustes', cls: "btn btn-secondary", onClick: () => setTimeout(openSettings, 50) },
        { label: '<i class="fa-solid fa-right-from-bracket"></i> Cerrar sesión', cls: "btn btn-danger", onClick: logout },
      ],
      onOpen: (m) => {
        const t = m.querySelector("[data-acc-team]");
        if (t) t.addEventListener("click", () => U.closeModal());
        m.querySelector("[data-acc-pwd]").addEventListener("click", () => { U.closeModal(); setTimeout(() => openChangePassword(false), 50); });
        m.querySelector("#acc-lang").addEventListener("change", async (e) => {
          const l = e.target.value;
          try { await BL.api.updateMe({ language: l }); } catch (err) { /* se guarda solo en este dispositivo */ }
          BL.i18n.setLang(l);
        });
      },
    });
  }

  async function logout() {
    try { await BL.api.logout(); } catch (e) { /* aunque falle, se cierra en este dispositivo */ }
    BL.auth.clear();
    try { sessionStorage.removeItem("bartolink.chat.v1"); } catch (e) { /* ignorar */ }
    window.location.hash = "#/inicio";
    window.location.reload();
  }

  // ---------------- Arranque ----------------
  async function boot() {
    document.getElementById("app-version").textContent = `v${BL.config.APP_VERSION}`;
    const badge = document.getElementById("api-mode-badge");
    if (BL.config.API_MODE === "live") {
      badge.textContent = "EN VIVO";
      badge.className = "chip border-emerald-700 bg-emerald-950/70 text-emerald-300 text-[10px]";
    }

    applyMode(S.state.prefs.mode);
    document.querySelectorAll(".seg [data-mode]").forEach((b) => b.addEventListener("click", () => {
      S.setMode(b.dataset.mode);
      applyMode(b.dataset.mode);
      U.toast(b.dataset.mode === "tech" ? "Modo técnico: se muestran todos los datos" : "Modo sencillo: lo esencial y en lenguaje claro", "info", 2500);
    }));

    document.getElementById("btn-settings").addEventListener("click", openSettings);

    // ---- Sesión: sin usuario identificado se muestra la pantalla de acceso ----
    BL.onUnauthorized = () => {
      if (document.getElementById("auth-screen")) return;
      U.closeModal();
      BL.modules.auth.show("login");
      U.toast("Tu sesión ha caducado. Vuelve a iniciar sesión.", "warning", 6000);
    };
    if (!BL.auth.getToken()) { hideSplash(); BL.modules.auth.show("login"); return; }
    try {
      const me = await BL.api.me();
      BL.auth.setUser(me.user);
      S.state.user = me.user;
      try {
        if (me.user.language && !localStorage.getItem("bartolink.lang") && me.user.language !== BL.i18n.lang()) { BL.i18n.setLang(me.user.language); return; }
      } catch (e) { /* nada */ }
    } catch (e) {
      hideSplash();
      if (e.status !== 401) U.toast(e.message, "error", 8000);
      BL.modules.auth.show("login");
      return;
    }
    setupUserUI();
    applyRole();

    try {
      await S.ensureLoaded();
    } catch (e) {
      U.toast(e.message, "error", 8000);
    }

    BL.modules.assistant.init();
    window.addEventListener("hashchange", route);
    await route();
    hideSplash();

    refreshHeader();
    refreshHealth();
    if ((BL.auth.getUser() || {}).must_change_password) openChangePassword(true);

    // Refresco periódico de sensores (en producción llegan por LoRaWAN cada ~15 min)
    setInterval(async () => {
      try { await S.refreshSensors(); } catch (e) { /* silencioso */ }
      refreshHealth();
    }, 60000);
  }

  document.addEventListener("DOMContentLoaded", () => {
    boot().catch((e) => {
      console.error(e);
      const sp = document.getElementById("splash");
      if (sp) sp.innerHTML = `<img src="img/logo-full.png" alt="BARTOLINK">
        <div style="color:#F6F1E2;text-align:center;max-width:320px;font-size:14px">No se ha podido cargar la aplicación completa.<br>Comprueba la conexión y vuelve a intentarlo.</div>
        <button onclick="location.reload()" style="background:#66792d;color:#F6F1E2;border-radius:12px;padding:10px 18px;font-weight:600">Reintentar</button>`;
    });
  });
})();
