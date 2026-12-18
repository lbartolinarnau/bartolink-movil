/* BARTOLINK · Perros truferos: ficha, cartilla (vacunas, desparasitación, veterinario, incidencias, peso) y rendimiento */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.dogs = (function () {
  const U = BL.utils;
  const A = BL.agro;
  let root = null;
  let currentId = null;

  function init(el) { root = el; }

  async function show(params) {
    currentId = params.id || null;
    if (currentId) return renderDetail(currentId);
    return renderList();
  }

  const sexLabel = (s) => (s === "H" ? "Hembra" : "Macho");
  const ageLabel = (y) => (y === null || y === undefined ? "" : y < 1 ? `${Math.max(1, Math.round(y * 12))} meses` : `${Math.floor(y)} año${Math.floor(y) === 1 ? "" : "s"}`);

  function avatar(d, size) {
    const cls = size === "lg" ? "w-20 h-20 rounded-2xl text-3xl" : "w-14 h-14 rounded-xl text-2xl";
    return d.photo
      ? `<img src="${d.photo}" alt="" class="${cls} object-cover flex-shrink-0 border border-slate-800">`
      : `<div class="${cls} flex-shrink-0 bg-amber-950 border border-amber-800 flex items-center justify-center text-amber-400"><i class="fa-solid fa-dog"></i></div>`;
  }

  function whenText(r) {
    return r.status === "OVERDUE" ? `vencida hace ${Math.abs(r.days)} día${Math.abs(r.days) === 1 ? "" : "s"}` : r.days === 0 ? "toca hoy" : `toca en ${r.days} día${r.days === 1 ? "" : "s"}`;
  }
  // compact: solo el plazo (el nombre de la dosis ya se ve al lado)
  function reminderChip(r, compact) {
    const tone = r.status === "OVERDUE" ? "red" : r.status === "DUE_SOON" ? "amber" : "emerald";
    return `<span class="chip border-${tone}-700 bg-${tone}-950 text-${tone}-300 !whitespace-normal"><i class="fa-solid ${A.dogEventType(r.type).icon}"></i>${compact ? "" : U.esc(shortTitle(r)) + " · "}${whenText(r)}</span>`;
  }
  const shortTitle = (r) => (r.type === "VACUNA" ? `Vacuna ${r.title.split(" (")[0]}` : A.dogEventLabel(r.type));

  // ---------------- Lista ----------------
  async function renderList() {
    root.innerHTML = `<div class="p-4 md:p-6 max-w-5xl mx-auto space-y-4">${'<div class="skeleton h-28"></div>'.repeat(3)}</div>`;
    let dogs = [];
    try { dogs = (await BL.api.listDogs()).dogs; } catch (e) { root.innerHTML = `<div class="p-6"><div class="card p-6 text-red-300">${U.esc(e.message)}</div></div>`; return; }
    const due = dogs.flatMap((d) => d.reminders.filter((r) => r.status !== "OK"));
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
        <div class="card p-4 space-y-3 md:space-y-0 md:flex md:items-center md:justify-between md:gap-3">
          <div class="min-w-0">
            <h1 class="text-lg font-extrabold text-white flex items-center gap-2"><i class="fa-solid fa-dog text-amber-400"></i> Perros truferos</h1>
            <p class="text-xs text-slate-400">Ficha, cartilla sanitaria con avisos y lo que encuentra cada perro</p>
          </div>
          <button id="dg-new" class="btn btn-primary w-full md:w-auto justify-center"><i class="fa-solid fa-plus"></i> Añadir perro</button>
        </div>

        ${due.length ? `<div class="card p-4 border-amber-700/60 space-y-2">
          <div class="font-bold text-white flex items-center gap-2"><i class="fa-solid fa-bell text-amber-400"></i> Pendiente en la cartilla</div>
          ${due.map((r) => `<button data-dog="${U.esc(r.dog_id)}" class="w-full text-left list-card flex items-center justify-between gap-2">
            <span class="min-w-0"><b class="text-white">${U.esc(r.dog_name)}</b><span class="block text-sm text-slate-300">${U.esc(shortTitle(r))}</span></span>
            <span class="flex-shrink-0 text-right">${reminderChip(r, true)}</span></button>`).join("")}
        </div>` : ""}

        ${dogs.length ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${dogs.map(dogCard).join("")}</div>`
          : `<button id="dg-empty" class="w-full list-card border-dashed text-left p-5"><div class="font-bold text-white"><i class="fa-solid fa-dog text-amber-400 mr-1"></i> Da de alta a tu primer perro</div><div class="text-xs text-slate-400 mt-1">Llevarás sus vacunas y desparasitaciones con avisos, sus visitas al veterinario y cuántos kilos encuentra cada campaña.</div></button>`}
      </div>`;
    root.querySelector("#dg-new").addEventListener("click", () => openDogForm());
    const em = root.querySelector("#dg-empty");
    if (em) em.addEventListener("click", () => openDogForm());
    root.querySelectorAll("[data-dog]").forEach((b) => b.addEventListener("click", () => BL.navigate("perros", { id: b.dataset.dog })));
  }

  function dogCard(d) {
    const pend = d.reminders.filter((r) => r.status !== "OK");
    return `<button data-dog="${U.esc(d.id)}" class="card p-4 text-left hover:border-amber-700/60 transition w-full">
      <div class="flex items-start gap-3">
        ${avatar(d)}
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2"><span class="font-extrabold text-white text-lg truncate">${U.esc(d.name)}</span><i class="fa-solid fa-chevron-right text-slate-600"></i></div>
          <div class="text-xs text-slate-400">${U.esc([d.breed, sexLabel(d.sex), ageLabel(d.age_years)].filter(Boolean).join(" · "))}</div>
          ${d.chip ? `<div class="text-xs text-slate-500 font-mono">Chip ${U.esc(d.chip)}</div>` : ""}
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2 mt-3 text-center">
        <div class="list-card !p-2"><div class="text-[11px] text-slate-400">Esta campaña</div><div class="font-bold text-amber-300">${U.num(d.season.kg, 2)} kg</div></div>
        <div class="list-card !p-2"><div class="text-[11px] text-slate-400">Lotes</div><div class="font-bold text-white">${d.season.lots}</div></div>
        <div class="list-card !p-2"><div class="text-[11px] text-slate-400">Peso</div><div class="font-bold text-white">${d.last_weight_kg ? U.num(d.last_weight_kg, 1) + " kg" : "–"}</div></div>
      </div>
      <div class="flex flex-wrap gap-1.5 mt-3">${pend.length ? pend.map(reminderChip).join("") : '<span class="chip border-emerald-700 bg-emerald-950 text-emerald-300"><i class="fa-solid fa-circle-check"></i> Cartilla al día</span>'}</div>
    </button>`;
  }

  // ---------------- Ficha ----------------
  async function renderDetail(id) {
    root.innerHTML = `<div class="p-4 md:p-6 max-w-5xl mx-auto space-y-4">${'<div class="skeleton h-32"></div>'.repeat(3)}</div>`;
    let data;
    try { data = await BL.api.getDog(id); } catch (e) { root.innerHTML = `<div class="p-6"><div class="card p-6 text-red-300">${U.esc(e.message)}</div></div>`; return; }
    const d = data.dog;
    const events = data.events;
    root.innerHTML = `
      <div class="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
        <a href="#/perros" class="btn btn-sm btn-ghost -ml-2"><i class="fa-solid fa-arrow-left"></i> Todos los perros</a>

        <div class="card p-4">
          <div class="flex items-start gap-4">
            ${avatar(d, "lg")}
            <div class="min-w-0 flex-1">
              <div class="flex items-start justify-between gap-2">
                <h1 class="text-2xl font-extrabold text-white min-w-0">${U.esc(d.name)}</h1>
                <button id="dg-edit" class="btn btn-sm btn-secondary flex-shrink-0"><i class="fa-solid fa-pen-to-square"></i> Editar</button>
              </div>
              <div class="text-sm text-slate-400">${U.esc([d.breed, sexLabel(d.sex), ageLabel(d.age_years)].filter(Boolean).join(" · "))}</div>
            </div>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4 text-sm">
            ${info("Microchip", d.chip ? `<span class="font-mono">${U.esc(d.chip)}</span>` : "–")}
            ${info("Nacimiento", d.birth_date ? U.fmtDate(d.birth_date) : "–")}
            ${info("Último peso", d.last_weight_kg ? `${U.num(d.last_weight_kg, 1)} kg` : "–")}
            ${info("Capa / color", U.esc(d.color || "–"))}
            ${d.trainer ? `<div class="col-span-2">${info("Adiestrador", U.esc(d.trainer))}</div>` : ""}
            ${d.notes ? `<div class="col-span-2 md:col-span-4">${info("Notas", `<span class="font-normal">${U.esc(d.notes)}</span>`)}</div>` : ""}
          </div>
        </div>

        <div class="card p-4 space-y-3">
          <div class="flex items-center justify-between gap-2"><h2 class="font-bold text-white"><i class="fa-solid fa-bell text-amber-400 mr-1"></i> Próximas dosis</h2></div>
          ${d.reminders.length ? d.reminders.map((r) => `<div class="list-card flex items-center justify-between gap-2">
            <div class="min-w-0"><div class="font-semibold text-white">${U.esc(shortTitle(r))}</div><div class="text-xs text-slate-400">Última: ${U.fmtDate(r.last_date)} · Toca: <b>${U.fmtDate(r.due_date)}</b></div></div>
            <div class="flex flex-col items-end gap-1.5 flex-shrink-0">${reminderChip(r, true)}${r.status !== "OK" ? `<button data-renew="${U.esc(r.event_id)}" class="btn btn-sm btn-primary"><i class="fa-solid fa-check"></i> Hecho hoy</button>` : ""}</div>
          </div>`).join("") : '<div class="text-sm text-slate-400">Aún no hay vacunas ni desparasitaciones con próxima dosis. Añádelas abajo y BARTOLINK te avisará.</div>'}
        </div>

        <div class="card p-4 space-y-3">
          <h2 class="font-bold text-white"><i class="fa-solid fa-book-medical text-violet-400 mr-1"></i> Cartilla</h2>
          <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            ${A.DOG_EVENT_TYPES.map((t) => `<button data-add="${t.id}" class="list-card !p-2 flex flex-col items-center gap-1 text-center hover:border-${t.color}-600/70"><i class="fa-solid ${t.icon} text-${t.color}-400 text-lg"></i><span class="text-xs font-semibold text-slate-200 leading-tight">${U.esc(t.label)}</span></button>`).join("")}
          </div>
          <div class="space-y-2">
            ${events.length ? events.map(eventRow).join("") : '<div class="text-sm text-slate-400">La cartilla está vacía.</div>'}
          </div>
        </div>

        <div class="card p-4 space-y-3">
          <h2 class="font-bold text-white"><i class="fa-solid fa-basket-shopping text-amber-400 mr-1"></i> Rendimiento en la cosecha</h2>
          ${d.performance.length ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${d.performance.map((p) => `<div class="list-card">
            <div class="text-xs text-slate-400">Campaña ${U.esc(p.season)}</div>
            <div class="flex items-baseline gap-3 flex-wrap"><span class="text-xl font-extrabold text-amber-300">${U.num(p.kg, 2)} kg</span><span class="text-sm text-slate-300">${p.lots} lotes · ${p.pieces} piezas</span></div>
            ${p.extra_kg ? `<div class="text-xs text-slate-400">${U.num(p.extra_kg, 2)} kg de categoría Extra</div>` : ""}
          </div>`).join("")}</div>
          <div class="text-xs text-slate-400 font-semibold mt-2">Últimos lotes</div>
          <div class="space-y-1.5">${data.lots.slice(0, 8).map((h) => `<a href="#/igp?lote=${encodeURIComponent(h.lot_code)}" class="list-card !p-2.5 flex justify-between items-center gap-2">
            <span class="min-w-0"><span class="font-mono text-amber-300 text-xs">${U.esc(h.lot_code)}</span><span class="block text-xs text-slate-400">${U.fmtDate(h.date)} · ${U.esc(h.parcel_name)} · ${U.esc(A.categoryLabel(h.category))}</span></span>
            <b class="text-white whitespace-nowrap">${U.num(h.weight_g, 0)} g</b></a>`).join("")}</div>`
          : `<div class="text-sm text-slate-400">Todavía no hay lotes con ${U.esc(d.name)}. Al registrar una cosecha, elige este perro y aquí verás sus kilos por campaña.</div>`}
        </div>

        <div class="flex justify-end admin-only"><button id="dg-del" class="btn btn-sm btn-ghost text-red-300"><i class="fa-solid fa-trash"></i> Dar de baja a ${U.esc(d.name)}</button></div>
      </div>`;

    root.querySelector("#dg-edit").addEventListener("click", () => openDogForm(d));
    root.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => openEventForm(d, { type: b.dataset.add })));
    root.querySelectorAll("[data-renew]").forEach((b) => b.addEventListener("click", () => {
      const prev = events.find((e) => e.id === b.dataset.renew);
      if (prev) openEventForm(d, { type: prev.type, title: prev.title, vet: prev.vet });
    }));
    root.querySelectorAll("[data-delev]").forEach((b) => b.addEventListener("click", async () => {
      if (!(await U.confirmDialog("¿Borrar esta anotación de la cartilla?", { okLabel: "Borrar", danger: true }))) return;
      try { await BL.api.deleteDogEvent(d.id, b.dataset.delev); U.toast("Anotación borrada", "success"); renderDetail(d.id); } catch (e) { U.toast(e.message, "error"); }
    }));
    const del = root.querySelector("#dg-del");
    if (del) del.addEventListener("click", async () => {
      if (!(await U.confirmDialog(`¿Dar de baja a ${d.name}? Deja de aparecer en la lista, pero sus lotes de cosecha conservan la trazabilidad.`, { okLabel: "Dar de baja", danger: true }))) return;
      try { await BL.api.deleteDog(d.id); U.toast(`${d.name} dado de baja`, "success"); BL.navigate("perros"); } catch (e) { U.toast(e.message, "error"); }
    });
  }

  function info(label, value) {
    return `<div class="list-card !p-2.5"><div class="text-[11px] text-slate-400">${label}</div><div class="text-white font-semibold">${value}</div></div>`;
  }

  function eventRow(e) {
    const t = A.dogEventType(e.type);
    return `<div class="list-card flex items-start gap-3">
      <div class="w-9 h-9 rounded-lg bg-${t.color}-950 border border-${t.color}-800 flex items-center justify-center flex-shrink-0"><i class="fa-solid ${t.icon} text-${t.color}-400"></i></div>
      <div class="min-w-0 flex-1">
        <div class="flex justify-between gap-2"><b class="text-white">${U.esc(e.type === "PESO" ? `${U.num(e.weight_kg, 1)} kg` : e.title)}</b><span class="text-xs text-slate-400 whitespace-nowrap">${U.fmtDate(e.date)}</span></div>
        <div class="text-xs text-slate-400">${U.esc(t.label)}${e.vet ? ` · ${U.esc(e.vet)}` : ""}${e.next_due ? ` · próxima: <b class="text-slate-200">${U.fmtDate(e.next_due)}</b>` : ""}<span class="admin-only">${e.cost_eur ? ` · ${U.num(e.cost_eur, 2)} €` : ""}</span></div>
        ${e.detail ? `<div class="text-sm text-slate-300 mt-0.5">${U.esc(e.detail)}</div>` : ""}
        ${e.created_by_name ? `<div class="text-[11px] text-slate-500 mt-0.5">Anotado por ${U.esc(e.created_by_name)}</div>` : ""}
      </div>
      <button data-delev="${U.esc(e.id)}" class="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-500 flex-shrink-0" title="Borrar"><i class="fa-solid fa-trash"></i></button>
    </div>`;
  }

  // ---------------- Formularios ----------------
  function openDogForm(dog) {
    const d = dog || {};
    let photo = d.photo || null;
    U.openModal({
      title: dog ? `Editar a ${d.name}` : "Añadir perro",
      icon: "fa-dog",
      body: `
        <form class="grid grid-cols-2 gap-3" novalidate>
          <div class="col-span-2 flex items-center gap-3">
            <div id="dgf-photo-prev">${avatar({ photo }, "lg")}</div>
            <label class="btn btn-secondary cursor-pointer"><i class="fa-solid fa-camera"></i> ${photo ? "Cambiar foto" : "Añadir foto"}<input id="dgf-photo" type="file" accept="image/*" class="hidden"></label>
          </div>
          <div><label class="label" for="dgf-name">Nombre</label><input id="dgf-name" class="input" value="${U.esc(d.name || "")}" required></div>
          <div><label class="label" for="dgf-sex">Sexo</label><select id="dgf-sex" class="select"><option value="M" ${d.sex !== "H" ? "selected" : ""}>Macho</option><option value="H" ${d.sex === "H" ? "selected" : ""}>Hembra</option></select></div>
          <div><label class="label" for="dgf-breed">Raza</label><input id="dgf-breed" class="input" list="dgf-breeds" value="${U.esc(d.breed || "")}" placeholder="Ej: Lagotto Romagnolo">
            <datalist id="dgf-breeds">${["Lagotto Romagnolo", "Labrador retriever", "Pointer", "Springer spaniel", "Border collie", "Mestizo/a"].map((b) => `<option value="${b}">`).join("")}</datalist></div>
          <div><label class="label" for="dgf-birth">Nacimiento</label><input id="dgf-birth" type="date" class="input" value="${d.birth_date || ""}" max="${U.todayISODate()}"></div>
          <div><label class="label" for="dgf-chip">Microchip</label><input id="dgf-chip" class="input font-mono" inputmode="numeric" value="${U.esc(d.chip || "")}" placeholder="15 cifras"></div>
          <div><label class="label" for="dgf-color">Capa / color</label><input id="dgf-color" class="input" value="${U.esc(d.color || "")}"></div>
          <div class="col-span-2"><label class="label" for="dgf-trainer">Adiestrador</label><input id="dgf-trainer" class="input" value="${U.esc(d.trainer || "")}"></div>
          <div class="col-span-2"><label class="label" for="dgf-notes">Notas</label><textarea id="dgf-notes" class="textarea" rows="2">${U.esc(d.notes || "")}</textarea></div>
        </form>`,
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: `<i class="fa-solid fa-check"></i> ${dog ? "Guardar" : "Añadir perro"}`, cls: "btn btn-primary", close: false, onClick: async (m) => {
          const v = (sel) => m.querySelector(sel).value.trim();
          if (!v("#dgf-name")) { U.toast("Escribe el nombre del perro", "warning"); return false; }
          const payload = { name: v("#dgf-name"), sex: v("#dgf-sex"), breed: v("#dgf-breed"), birth_date: v("#dgf-birth") || null, chip: v("#dgf-chip"), color: v("#dgf-color"), trainer: v("#dgf-trainer"), notes: v("#dgf-notes"), photo };
          const btn = m.querySelector("[data-actions] .btn-primary");
          btn.disabled = true;
          try {
            const r = dog ? await BL.api.updateDog(dog.id, payload) : await BL.api.createDog(payload);
            U.closeModal();
            U.toast(dog ? "Ficha guardada" : `${r.dog.name} añadido`, "success");
            BL.navigate("perros", { id: r.dog.id });
          } catch (e) { U.toast(e.message, "error", 6000); btn.disabled = false; }
          return false;
        } },
      ],
      onOpen: (m) => {
        m.querySelector("#dgf-photo").addEventListener("change", async (ev) => {
          const f = ev.target.files && ev.target.files[0];
          if (!f) return;
          try { photo = await resizePhoto(f, 320); m.querySelector("#dgf-photo-prev").innerHTML = avatar({ photo }, "lg"); }
          catch (e) { U.toast("No se pudo leer la foto", "warning"); }
        });
      },
    });
  }

  function resizePhoto(file, max) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  function openEventForm(dog, preset) {
    const today = U.todayISODate();
    let type = preset.type || "VACUNA";
    const addDays = (iso, n) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const body = () => {
      const t = A.dogEventType(type);
      const titleField = type === "VACUNA"
        ? `<div class="col-span-2"><label class="label" for="dge-title">Vacuna</label><input id="dge-title" class="input" list="dge-vacc" value="${U.esc(preset.title || "")}" placeholder="Ej: Rabia"><datalist id="dge-vacc">${A.VACCINES.map((v) => `<option value="${U.esc(v)}">`).join("")}</datalist></div>`
        : type === "PESO" ? `<div class="col-span-2"><label class="label" for="dge-weight">Peso (kg)</label><input id="dge-weight" type="number" inputmode="decimal" step="0.1" min="1" class="input" placeholder="Ej: 15,5"></div>`
        : `<div class="col-span-2"><label class="label" for="dge-title">${type === "INCIDENCIA" ? "¿Qué le ha pasado?" : type.startsWith("DESPARASITACION") ? "Producto" : "Motivo"}</label><input id="dge-title" class="input" value="${U.esc(preset.title || "")}" placeholder="${type === "INCIDENCIA" ? "Ej: Corte en una almohadilla" : type.startsWith("DESPARASITACION") ? "Ej: Pipeta, collar, comprimido…" : ""}"></div>`;
      return `
        <form class="grid grid-cols-2 gap-3" novalidate>
          <div class="col-span-2"><label class="label">Tipo</label><select id="dge-type" class="select">${A.DOG_EVENT_TYPES.map((x) => `<option value="${x.id}" ${x.id === type ? "selected" : ""}>${U.esc(x.label)}</option>`).join("")}</select></div>
          ${titleField}
          <div><label class="label" for="dge-date">Fecha</label><input id="dge-date" type="date" class="input" value="${today}" max="${today}"></div>
          ${t.due ? `<div><label class="label" for="dge-next">Próxima dosis</label><input id="dge-next" type="date" class="input" value="${addDays(today, t.due)}"></div>
            <div class="col-span-2 flex flex-wrap gap-1.5">${[[30, "1 mes"], [90, "3 meses"], [180, "6 meses"], [365, "1 año"]].map(([n, l]) => `<button type="button" data-next="${n}" class="chip border-slate-700 bg-slate-900 text-slate-300">+${l}</button>`).join("")}</div>` : ""}
          ${type === "VETERINARIO" || type === "VACUNA" || type === "TRATAMIENTO" ? `<div class="col-span-2 ${BL.isAdmin() ? "" : ""}"><label class="label" for="dge-vet">Veterinario / clínica</label><input id="dge-vet" class="input" value="${U.esc(preset.vet || "")}"></div>` : ""}
          ${type === "VETERINARIO" || type === "TRATAMIENTO" ? `<div class="col-span-2 admin-only"><label class="label" for="dge-cost">Coste (€) <span class="text-slate-500 font-normal">(opcional)</span></label><input id="dge-cost" type="number" inputmode="decimal" step="0.01" min="0" class="input"></div>` : ""}
          ${type === "PESO" ? "" : `<div class="col-span-2"><label class="label" for="dge-detail">Observaciones</label><textarea id="dge-detail" class="textarea" rows="2"></textarea></div>`}
        </form>`;
    };
    const m = U.openModal({
      title: `${dog.name} · ${A.dogEventLabel(type)}`,
      icon: "fa-book-medical",
      body: body(),
      actions: [
        { label: "Cancelar", cls: "btn btn-secondary" },
        { label: '<i class="fa-solid fa-check"></i> Guardar en la cartilla', cls: "btn btn-primary", close: false, onClick: async (w) => {
          const v = (sel) => (w.querySelector(sel) ? w.querySelector(sel).value.trim() : "");
          const payload = { type, date: v("#dge-date"), title: v("#dge-title"), detail: v("#dge-detail"), next_due: v("#dge-next") || null, vet: v("#dge-vet"), cost_eur: v("#dge-cost"), weight_kg: v("#dge-weight") || null };
          if (type === "VACUNA" && !payload.title) { U.toast("Indica qué vacuna", "warning"); return false; }
          const btn = w.querySelector("[data-actions] .btn-primary");
          btn.disabled = true;
          try {
            await BL.api.addDogEvent(dog.id, payload);
            U.closeModal();
            U.toast("Guardado en la cartilla", "success");
            renderDetail(dog.id);
          } catch (e) { U.toast(e.message, "error", 6000); btn.disabled = false; }
          return false;
        } },
      ],
    });
    const wire = () => {
      const host = m.querySelector("[data-body]");
      host.querySelector("#dge-type").addEventListener("change", (e) => {
        type = e.target.value; preset = { ...preset, title: "" };
        m.querySelector("h3").lastChild.textContent = `${dog.name} · ${A.dogEventLabel(type)}`;
        host.innerHTML = body(); wire();
      });
      host.querySelectorAll("[data-next]").forEach((b) => b.addEventListener("click", () => { host.querySelector("#dge-next").value = addDays(host.querySelector("#dge-date").value || today, Number(b.dataset.next)); }));
      const date = host.querySelector("#dge-date");
      const t = A.dogEventType(type);
      if (date && t.due) date.addEventListener("change", () => { host.querySelector("#dge-next").value = addDays(date.value, t.due); });
    };
    wire();
  }

  return { init, show };
})();
