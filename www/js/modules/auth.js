/* BARTOLINK · Pantalla de acceso: iniciar sesión y registrarse */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.auth = (function () {
  const U = BL.utils;
  let tab = "login";

  function show(initialTab) {
    if (initialTab) tab = initialTab;
    let el = document.getElementById("auth-screen");
    if (!el) {
      el = document.createElement("div");
      el.id = "auth-screen";
      document.body.appendChild(el);
    }
    el.innerHTML = `
      <div class="min-h-full flex items-center justify-center p-4 sm:p-8">
        <div class="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden shadow-2xl border border-slate-800 bg-[#FFFCF6]">
          <!-- Marca -->
          <div class="auth-brand relative p-8 lg:p-10 flex flex-col justify-between gap-8 text-cream">
            <div>
              <img src="img/logo-full.png" alt="BARTOLINK" class="w-48 lg:w-60 h-auto mx-auto lg:mx-0">
            </div>
            <div class="hidden lg:block space-y-5">
              <h2 class="text-2xl font-extrabold leading-tight">Tu plantación trufera,<br>bajo control desde el móvil.</h2>
              ${[
                ["fa-droplet", "Sabe cuándo regar", "Sensores en el suelo y previsión del tiempo te dicen si hay que regar hoy."],
                ["fa-award", "Trazabilidad IGP", "Registra cada cosecha con su lote, su QR y la declaración anual lista."],
                ["fa-wand-magic-sparkles", "Asistente con IA", "Pregunta, dicta labores o envía fotos de tus carrascas."],
              ].map(([i, t, d]) => `<div class="flex gap-3"><div class="w-10 h-10 rounded-xl bg-[#d9a043]/20 text-[#e3ba66] flex items-center justify-center flex-shrink-0"><i class="fa-solid ${i}"></i></div><div><div class="font-bold">${t}</div><div class="text-sm text-[#F6F1E2]/70">${d}</div></div></div>`).join("")}
            </div>
            <div class="hidden lg:block text-xs text-[#F6F1E2]/50">© BARTOLINK · Truficultura de precisión · IoT + IA</div>
          </div>

          <!-- Formularios -->
          <div class="p-6 sm:p-10">
            <div class="flex justify-end -mt-2 mb-3"><label class="flex items-center gap-2 text-sm text-slate-400"><i class="fa-solid fa-globe"></i><span class="sr-only">Idioma</span>${BL.i18n.selectHTML("auth-lang").replace('class="select"', 'class="select !w-auto !py-1.5 !text-sm"')}</label></div>
            <div class="flex gap-2 border-b border-slate-800 mb-6" role="tablist">
              <button data-authtab="login" class="auth-tab ${tab === "login" ? "active" : ""}">Iniciar sesión</button>
              <button data-authtab="register" class="auth-tab ${tab === "register" ? "active" : ""}">Regístrate</button>
            </div>
            <div id="auth-form-host">${tab === "login" ? loginHTML() : registerHTML()}</div>
          </div>
        </div>
      </div>`;
    el.querySelectorAll("[data-authtab]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.authtab; show(); }));
    el.querySelector("#auth-lang").addEventListener("change", (e) => BL.i18n.setLang(e.target.value));
    if (tab === "login") wireLogin(el); else wireRegister(el);
  }

  function pwdField(id, label, autocomplete, hint) {
    return `<div><label class="label" for="${id}">${label}</label>
      <div class="relative"><input id="${id}" type="password" class="input pr-11" autocomplete="${autocomplete}" required>
      <button type="button" data-eye="${id}" class="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg text-slate-500 hover:text-slate-200" aria-label="Mostrar contraseña"><i class="fa-solid fa-eye"></i></button></div>
      ${hint ? `<div class="field-hint">${hint}</div>` : ""}</div>`;
  }

  function wireEyes(el) {
    el.querySelectorAll("[data-eye]").forEach((b) => b.addEventListener("click", () => {
      const i = el.querySelector("#" + b.dataset.eye);
      i.type = i.type === "password" ? "text" : "password";
      b.innerHTML = `<i class="fa-solid ${i.type === "password" ? "fa-eye" : "fa-eye-slash"}"></i>`;
    }));
  }

  function errorBox(el, msg) {
    const box = el.querySelector("#auth-error");
    box.innerHTML = msg ? `<div class="list-card !border-red-700 !bg-red-950/60 text-red-300 text-sm"><i class="fa-solid fa-circle-exclamation mr-1"></i>${U.esc(msg)}</div>` : "";
  }

  // ---------------- Iniciar sesión ----------------
  function loginHTML() {
    return `
      <form id="login-form" class="space-y-4" novalidate>
        <div>
          <h1 class="text-2xl font-extrabold text-white">¡Hola de nuevo!</h1>
          <p class="text-sm text-slate-400">Entra para ver cómo están tus parcelas hoy.</p>
        </div>
        <div><label class="label" for="lg-email">Email</label><input id="lg-email" type="email" class="input" autocomplete="email" inputmode="email" placeholder="tu@email.com" required></div>
        ${pwdField("lg-pwd", "Contraseña", "current-password")}
        <div class="flex items-center justify-between text-sm">
          <label class="flex items-center gap-2 cursor-pointer text-slate-300"><input id="lg-remember" type="checkbox" class="w-4 h-4 accent-emerald-600" checked> Recordarme</label>
          <button type="button" id="lg-forgot" class="text-emerald-400 font-semibold hover:underline">¿Olvidaste tu contraseña?</button>
        </div>
        <div id="auth-error"></div>
        <button type="submit" class="btn btn-primary w-full !min-h-[48px] text-base"><i class="fa-solid fa-right-to-bracket"></i> Entrar</button>
        <p class="text-sm text-center text-slate-400">¿Aún no tienes cuenta? <button type="button" data-goto="register" class="text-emerald-400 font-semibold hover:underline">Regístrate gratis</button></p>
      </form>`;
  }

  function wireLogin(el) {
    wireEyes(el);
    el.querySelector("[data-goto]").addEventListener("click", () => { tab = "register"; show(); });
    el.querySelector("#lg-forgot").addEventListener("click", () => forgot(el.querySelector("#lg-email").value));
    const f = el.querySelector("#login-form");
    setTimeout(() => el.querySelector("#lg-email").focus(), 50);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = el.querySelector("#lg-email").value.trim();
      const pwd = el.querySelector("#lg-pwd").value;
      if (!email || !pwd) return errorBox(el, "Escribe tu email y tu contraseña");
      const btn = f.querySelector("button[type=submit]");
      btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Entrando…';
      try {
        const r = await BL.api.login(email, pwd);
        BL.auth.setSession(r.token, el.querySelector("#lg-remember").checked);
        enterApp();
      } catch (err) {
        errorBox(el, err.message);
        btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Entrar';
      }
    });
  }

  function forgot(email) {
    U.openModal({
      title: "Recuperar contraseña",
      icon: "fa-key",
      size: "sm",
      body: `<p class="mb-3">Escribe tu email y te enviaremos un enlace para crear una contraseña nueva.</p>
        <input id="fg-email" type="email" class="input" value="${U.esc(email || "")}" placeholder="tu@email.com">
        ${BL.config.API_MODE === "demo" ? '<p class="field-hint mt-2">En la demo no se envían correos.</p>' : ""}`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: "Enviar enlace", cls: "btn btn-primary", onClick: async (m) => {
          const v = m.querySelector("#fg-email").value.trim();
          if (!v) { U.toast("Escribe tu email", "warning"); return false; }
          try { const r = await BL.api.forgotPassword(v); U.toast(r.message, "success", 6000); } catch (e) { U.toast(e.message, "error"); return false; }
        } },
      ],
    });
  }

  // ---------------- Registro ----------------
  function registerHTML() {
    return `
      <form id="reg-form" class="space-y-4" novalidate>
        <div>
          <h1 class="text-2xl font-extrabold text-white">Crea tu cuenta</h1>
          <p class="text-sm text-slate-400">En un minuto tendrás tu explotación en BARTOLINK.</p>
          <div class="list-card !p-2.5 text-xs text-slate-400 mt-2"><i class="fa-solid fa-helmet-safety text-cyan-400 mr-1"></i>¿Trabajas para un truficultor? No te registres: pide a tu responsable que te dé de alta en su explotación y entra con el email y la contraseña que te dé.</div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="label" for="rg-name">Nombre *</label><input id="rg-name" class="input" autocomplete="given-name" placeholder="Pedro" required></div>
          <div><label class="label" for="rg-surname">Apellidos</label><input id="rg-surname" class="input" autocomplete="family-name" placeholder="García López"></div>
        </div>
        <div><label class="label" for="rg-email">Email *</label><input id="rg-email" type="email" class="input" autocomplete="email" inputmode="email" placeholder="tu@email.com" required></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${pwdField("rg-pwd", "Contraseña *", "new-password", "Mínimo 8 caracteres, con letras y números")}
          ${pwdField("rg-pwd2", "Repite la contraseña *", "new-password")}
        </div>
        <div><label class="label" for="rg-farm">Nombre de tu explotación <span class="text-slate-500 font-normal">(opcional)</span></label><input id="rg-farm" class="input" autocomplete="organization" placeholder="Ej: Trufas del Pinar"></div>
        <div>
          <div class="label">¿Cómo vas a usar BARTOLINK?</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${roleCard("TRUFICULTOR", "fa-seedling", "Soy truficultor/a", "Lo esencial, en lenguaje claro", true)}
            ${roleCard("TECNICO", "fa-flask", "Soy ingeniero/a o técnico/a", "Todos los datos técnicos", false)}
          </div>
          <div class="field-hint">Podrás cambiarlo cuando quieras con el botón Sencillo / Técnico.</div>
        </div>
        <label class="flex items-start gap-3 cursor-pointer text-sm text-slate-300"><input id="rg-demo" type="checkbox" class="mt-0.5 w-4 h-4 accent-emerald-600" checked> Empezar con datos de ejemplo (parcelas, sensores y cosechas) para probar la aplicación</label>
        <label class="flex items-start gap-3 cursor-pointer text-sm text-slate-300"><input id="rg-terms" type="checkbox" class="mt-0.5 w-4 h-4 accent-emerald-600"> <span>He leído y acepto las <button type="button" data-legal="terms" class="text-emerald-400 font-semibold hover:underline">condiciones de uso</button> y la <button type="button" data-legal="privacy" class="text-emerald-400 font-semibold hover:underline">política de privacidad</button> *</span></label>
        <div id="auth-error"></div>
        <button type="submit" class="btn btn-primary w-full !min-h-[48px] text-base"><i class="fa-solid fa-user-plus"></i> Crear cuenta</button>
        <p class="text-sm text-center text-slate-400">¿Ya tienes cuenta? <button type="button" data-goto="login" class="text-emerald-400 font-semibold hover:underline">Inicia sesión</button></p>
      </form>`;
  }

  function roleCard(value, icon, title, sub, checked) {
    return `<label class="list-card cursor-pointer flex items-start gap-3 has-[:checked]:!border-emerald-500 has-[:checked]:!bg-emerald-950/60">
      <input type="radio" name="rg-role" value="${value}" class="mt-1 accent-emerald-600" ${checked ? "checked" : ""}>
      <div><div class="font-semibold text-white text-sm"><i class="fa-solid ${icon} text-emerald-400 mr-1"></i>${title}</div><div class="text-xs text-slate-400">${sub}</div></div>
    </label>`;
  }

  function wireRegister(el) {
    wireEyes(el);
    el.querySelector("[data-goto]").addEventListener("click", () => { tab = "login"; show(); });
    el.querySelectorAll("[data-legal]").forEach((b) => b.addEventListener("click", () => legal(b.dataset.legal)));
    setTimeout(() => el.querySelector("#rg-name").focus(), 50);
    const f = el.querySelector("#reg-form");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = (id) => el.querySelector(id).value.trim();
      const payload = {
        name: v("#rg-name"), surname: v("#rg-surname"), email: v("#rg-email"),
        password: el.querySelector("#rg-pwd").value, farm_name: v("#rg-farm"),
        role: (el.querySelector("input[name=rg-role]:checked") || {}).value || "TRUFICULTOR",
        demo_data: el.querySelector("#rg-demo").checked, language: BL.i18n.lang(), accept_terms: el.querySelector("#rg-terms").checked,
      };
      if (!payload.name) return errorBox(el, "Escribe tu nombre");
      if (payload.password !== el.querySelector("#rg-pwd2").value) return errorBox(el, "Las contraseñas no coinciden");
      const btn = f.querySelector("button[type=submit]");
      btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creando tu cuenta…';
      try {
        const r = await BL.api.register(payload);
        BL.auth.setSession(r.token, true);
        BL.store.setMode(payload.role === "TECNICO" ? "tech" : "simple");
        enterApp();
      } catch (err) {
        errorBox(el, err.message);
        btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Crear cuenta';
      }
    });
  }

  function legal(which) {
    U.openModal({
      title: which === "terms" ? "Condiciones de uso" : "Política de privacidad",
      icon: "fa-scale-balanced",
      body: `<div class="space-y-2">
        <p><b>Texto pendiente de redactar por la asesoría legal de BARTOLINK.</b></p>
        <p class="text-slate-400">Antes de comercializar la aplicación hay que incluir aquí el texto definitivo (RGPD y LOPDGDD): responsable del tratamiento, finalidades, base legal, conservación, derechos de acceso, rectificación, supresión y portabilidad, y datos de contacto.</p>
      </div>`,
      actions: [{ label: "Cerrar", cls: "btn btn-primary" }],
    });
  }

  function enterApp() {
    window.location.hash = "#/inicio";
    window.location.reload();
  }

  return { show };
})();
