/* BARTOLINK · Equipo de la explotación: el administrador da de alta y gestiona a sus trabajadores */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.team = (function () {
  const U = BL.utils;
  let root = null;

  const JOBS = ["Encargado/a", "Peón / operario", "Buscador/a con perro", "Técnico/a de campo", "Administración"];

  function init(el) { root = el; }

  async function show() {
    if (!BL.isAdmin()) { location.hash = "#/inicio"; return; }
    root.innerHTML = `<div class="p-4 md:p-6 max-w-4xl mx-auto space-y-4">${'<div class="skeleton h-24"></div>'.repeat(3)}</div>`;
    let members = [];
    try { members = (await BL.api.listTeam()).members; } catch (e) { root.innerHTML = `<div class="p-6"><div class="card p-6 text-red-300">${U.esc(e.message)}</div></div>`; return; }
    const me = BL.auth.getUser();
    const workers = members.filter((m) => m.account_role === "WORKER");
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
        <div class="card p-4 space-y-3 md:space-y-0 md:flex md:items-center md:justify-between md:gap-3">
          <div class="min-w-0">
            <h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-people-group text-emerald-400"></i> Equipo</h1>
            <p class="text-xs text-slate-400">${U.esc(me.farm_name || "Tu explotación")} · ${workers.length} trabajador(es)</p>
          </div>
          <button id="tm-new" class="btn btn-primary w-full md:w-auto justify-center"><i class="fa-solid fa-user-plus"></i> Añadir trabajador</button>
        </div>

        <div class="list-card text-sm text-slate-300 flex gap-3">
          <i class="fa-solid fa-circle-info text-dustblue-400 mt-0.5 text-blue-400"></i>
          <div>Tus trabajadores entran con su email y una <b>contraseña provisional</b> que les das tú (la cambian al entrar la primera vez).
          Pueden <b>anotar labores, lluvia y cosechas</b> y ver el mapa, los sensores y el clima. <b>No ven ventas, precios ni ingresos</b>,
          ni pueden dar de alta, editar o borrar parcelas.</div>
        </div>

        <div class="space-y-2">
          ${members.map((m) => memberCard(m, me)).join("")}
          ${workers.length ? "" : `<button id="tm-empty" class="w-full list-card border-dashed text-left"><div class="font-bold text-white"><i class="fa-solid fa-user-plus text-emerald-400 mr-1"></i> Da de alta a tu primer trabajador</div><div class="text-xs text-slate-400 mt-1">Encargados, peones o buscadores con perro: cada uno con su propio acceso.</div></button>`}
        </div>
      </div>`;
    root.querySelector("#tm-new").addEventListener("click", () => openWorkerForm());
    const empty = root.querySelector("#tm-empty");
    if (empty) empty.addEventListener("click", () => openWorkerForm());
    root.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => toggleActive(members.find((x) => x.id === b.dataset.toggle))));
    root.querySelectorAll("[data-reset]").forEach((b) => b.addEventListener("click", () => resetPassword(members.find((x) => x.id === b.dataset.reset))));
    root.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => removeMember(members.find((x) => x.id === b.dataset.remove))));
    root.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openWorkerForm(members.find((x) => x.id === b.dataset.edit))));
  }

  function initials(m) { return ((m.name || "?")[0] + ((m.surname || "")[0] || "")).toUpperCase(); }

  function memberCard(m, me) {
    const admin = m.account_role === "ADMIN";
    return `<div class="list-card ${m.active ? "" : "opacity-70"}">
      <div class="flex items-start gap-3">
        <div class="avatar w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${admin ? "" : "!bg-[#9bbcad]"}">${U.esc(initials(m))}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-white">${U.esc(`${m.name} ${m.surname || ""}`.trim())}</span>
            ${admin ? '<span class="chip border-amber-700/70 bg-amber-950/70 text-amber-300"><i class="fa-solid fa-crown"></i> Administrador</span>' : '<span class="chip border-cyan-700/70 bg-cyan-950/70 text-cyan-300"><i class="fa-solid fa-helmet-safety"></i> Trabajador</span>'}
            ${m.active ? "" : '<span class="chip border-red-700 bg-red-950 text-red-300">Acceso desactivado</span>'}
          </div>
          <div class="text-xs text-slate-400 break-all">${U.esc(m.email)}${m.job ? ` · ${U.esc(m.job)}` : ""}</div>
          <div class="text-xs text-slate-500 mt-0.5">${m.last_login_at ? `Último acceso: ${U.fmtDateTime(m.last_login_at)}` : "Todavía no ha entrado"}${m.must_change_password && !admin ? " · pendiente de cambiar la contraseña provisional" : ""}</div>
        </div>
      </div>
      ${admin ? "" : `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mt-3">
        <button data-edit="${U.esc(m.id)}" class="btn btn-sm btn-secondary justify-center"><i class="fa-solid fa-pen"></i> Editar</button>
        <button data-reset="${U.esc(m.id)}" class="btn btn-sm btn-secondary justify-center"><i class="fa-solid fa-key"></i> Nueva contraseña</button>
        <button data-toggle="${U.esc(m.id)}" class="btn btn-sm btn-secondary justify-center">${m.active ? '<i class="fa-solid fa-user-lock"></i> Desactivar' : '<i class="fa-solid fa-user-check"></i> Activar'}</button>
        <button data-remove="${U.esc(m.id)}" class="btn btn-sm btn-ghost text-red-300 justify-center"><i class="fa-solid fa-trash"></i> Quitar</button>
      </div>`}
    </div>`;
  }

  function tempPassword() {
    const words = ["Trufa", "Encina", "Perro", "Carrasca", "Gudar", "Sarrion", "Rubielos", "Nido"];
    return words[Math.floor(Math.random() * words.length)] + (1000 + Math.floor(Math.random() * 9000));
  }

  function openWorkerForm(member) {
    const editing = !!member;
    const m0 = member || {};
    U.openModal({
      title: editing ? "Editar trabajador" : "Añadir trabajador",
      icon: editing ? "fa-user-pen" : "fa-user-plus",
      body: `
        <form class="grid grid-cols-2 gap-3" novalidate>
          <div><label class="label" for="tw-name">Nombre</label><input id="tw-name" class="input" value="${U.esc(m0.name || "")}" autocomplete="off" required></div>
          <div><label class="label" for="tw-surname">Apellidos</label><input id="tw-surname" class="input" value="${U.esc(m0.surname || "")}" autocomplete="off"></div>
          <div class="col-span-2"><label class="label" for="tw-email">Email</label><input id="tw-email" type="email" class="input" value="${U.esc(m0.email || "")}" ${editing ? "disabled" : ""} autocomplete="off" inputmode="email" required></div>
          <div class="col-span-2"><label class="label" for="tw-job">Puesto</label><input id="tw-job" class="input" list="tw-jobs" value="${U.esc(m0.job || "")}" placeholder="Ej: Encargado/a"><datalist id="tw-jobs">${JOBS.map((j) => `<option value="${U.esc(j)}">`).join("")}</datalist></div>
          ${editing ? "" : `<div class="col-span-2"><label class="label" for="tw-pwd">Contraseña provisional</label>
            <div class="flex gap-2"><input id="tw-pwd" class="input font-mono" value="${tempPassword()}" autocomplete="off"><button type="button" id="tw-gen" class="btn btn-secondary flex-shrink-0" title="Generar otra"><i class="fa-solid fa-rotate"></i></button></div>
            <div class="text-xs text-slate-500 mt-1">Mínimo 8 caracteres con letras y números. Se la tendrás que dar al trabajador; la cambiará al entrar.</div></div>`}
        </form>`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: editing ? '<i class="fa-solid fa-check"></i> Guardar' : '<i class="fa-solid fa-user-plus"></i> Dar de alta', cls: "btn btn-primary", close: false, onClick: (m) => submitWorker(m, member) },
      ],
      onOpen: (m) => {
        const g = m.querySelector("#tw-gen");
        if (g) g.addEventListener("click", () => { m.querySelector("#tw-pwd").value = tempPassword(); });
      },
    });
  }

  async function submitWorker(m, member) {
    const v = (sel) => (m.querySelector(sel) ? m.querySelector(sel).value.trim() : "");
    const btn = m.querySelector("[data-actions] .btn-primary");
    btn.disabled = true;
    try {
      if (member) {
        await BL.api.updateMember(member.id, { name: v("#tw-name"), surname: v("#tw-surname"), job: v("#tw-job") });
        U.closeModal();
        U.toast("Datos del trabajador guardados", "success");
      } else {
        const pwd = v("#tw-pwd");
        const r = await BL.api.createWorker({ name: v("#tw-name"), surname: v("#tw-surname"), email: v("#tw-email"), job: v("#tw-job"), password: pwd });
        U.closeModal();
        showCredentials(r.member, pwd, true);
      }
      show();
    } catch (e) {
      U.toast(e.message, "error", 6000);
      btn.disabled = false;
    }
    return false;
  }

  function showCredentials(member, pwd, isNew) {
    const url = location.origin + location.pathname;
    const farm = (BL.auth.getUser() || {}).farm_name || "la explotación";
    const text = `Hola ${member.name}, ya tienes acceso a BARTOLINK (${farm}).\n\nEntra en: ${url}\nEmail: ${member.email}\nContraseña provisional: ${pwd}\n\nAl entrar te pedirá que pongas una contraseña tuya.`;
    U.openModal({
      title: isNew ? "Trabajador dado de alta" : "Nueva contraseña provisional",
      icon: "fa-key",
      size: "sm",
      body: `
        <div class="space-y-3">
          <div class="text-sm text-slate-300">Pásale estos datos a <b>${U.esc(member.name)}</b>. Por seguridad, la contraseña <b>no se volverá a mostrar</b>.</div>
          <div class="list-card space-y-1 text-sm">
            <div><span class="text-slate-400">Email:</span> <b class="text-white break-all">${U.esc(member.email)}</b></div>
            <div><span class="text-slate-400">Contraseña provisional:</span> <b class="text-white font-mono">${U.esc(pwd)}</b></div>
          </div>
        </div>`,
      actions: [
        { label: '<i class="fa-solid fa-copy"></i> Copiar', cls: "btn btn-secondary", close: false, onClick: () => { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => U.toast("Copiado", "success")).catch(() => U.toast("No se pudo copiar", "warning")); return false; } },
        { label: '<i class="fa-brands fa-whatsapp"></i> WhatsApp', cls: "btn btn-primary", onClick: () => { window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank"); } },
      ],
    });
  }

  async function toggleActive(m) {
    if (!m) return;
    if (m.active && !(await U.confirmDialog(`¿Desactivar el acceso de ${m.name}? No podrá entrar hasta que lo vuelvas a activar. Sus anotaciones se conservan.`, { okLabel: "Desactivar", danger: true }))) return;
    try { await BL.api.updateMember(m.id, { active: !m.active }); U.toast(m.active ? "Acceso desactivado" : "Acceso activado", "success"); show(); }
    catch (e) { U.toast(e.message, "error", 6000); }
  }

  async function resetPassword(m) {
    if (!m) return;
    if (!(await U.confirmDialog(`¿Crear una contraseña provisional nueva para ${m.name}? La actual dejará de valer.`, { okLabel: "Crear nueva" }))) return;
    const pwd = tempPassword();
    try { await BL.api.updateMember(m.id, { password: pwd }); showCredentials(m, pwd, false); show(); }
    catch (e) { U.toast(e.message, "error", 6000); }
  }

  async function removeMember(m) {
    if (!m) return;
    if (!(await U.confirmDialog(`¿Quitar a ${m.name} de la explotación? Perderá el acceso. Sus anotaciones en el cuaderno se conservan.`, { okLabel: "Quitar", danger: true }))) return;
    try { await BL.api.removeMember(m.id); U.toast("Trabajador quitado de la explotación", "success"); show(); }
    catch (e) { U.toast(e.message, "error", 6000); }
  }

  return { init, show };
})();
