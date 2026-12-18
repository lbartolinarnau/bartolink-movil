/* BARTOLINK · Asistente IA (chat, voz, fotos y dictado al cuaderno) */
window.BL = window.BL || {};
BL.modules = BL.modules || {};

BL.modules.assistant = (function () {
  const U = BL.utils;
  const S = BL.store;
  const A = BL.agro;
  const HIST_KEY = "bartolink.chat.v1";

  let panel, list, input, sendBtn, fab;
  let attachment = null; // { dataUrl, name }
  let busy = false;
  let recognition = null;
  let listening = false;
  let messages = [];

  const SUGGESTIONS = [
    "¿Tengo que regar hoy?",
    "¿Cómo están mis parcelas?",
    "¿Va a llover esta semana?",
    "¿Cuántos kilos llevo esta campaña?",
    "Anota riego de 30 minutos en La Trufeda",
    "Han caído 12 litros en el pluviómetro de El Encinar",
    "Vendí 1,5 kg de extra a Trufas Demo a 900 euros el kilo",
    "¿Cuánto he vendido esta campaña?",
    "¿Qué enfermedades vigilo ahora?",
  ];

  function init() {
    panel = document.getElementById("assistant-panel");
    list = document.getElementById("assistant-messages");
    input = document.getElementById("assistant-input");
    sendBtn = document.getElementById("assistant-send");
    fab = document.getElementById("assistant-fab");

    fab.addEventListener("click", open);
    document.getElementById("btn-open-assistant-side").addEventListener("click", open);
    document.getElementById("assistant-close").addEventListener("click", close);
    document.getElementById("assistant-clear").addEventListener("click", clearChat);
    document.getElementById("assistant-form").addEventListener("submit", (e) => { e.preventDefault(); send(); });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    input.addEventListener("input", autosize);
    document.getElementById("assistant-file").addEventListener("change", onFile);
    document.getElementById("assistant-attachment-remove").addEventListener("click", clearAttachment);
    document.getElementById("assistant-mic").addEventListener("click", toggleMic);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.classList.contains("closed") && !document.getElementById("bl-modal")) close(); });

    if (BL.config.API_MODE === "demo") document.getElementById("assistant-engine").textContent = "Demo · respuestas con tus datos simulados";

    setupSpeech();
    restore();
    renderSuggestions();
  }

  // ---------------- Panel ----------------
  function open() {
    panel.classList.remove("closed");
    fab.classList.add("hidden");
    if (!messages.length) welcome();
    setTimeout(() => { if (window.innerWidth >= 768) input.focus(); list.scrollTop = list.scrollHeight; }, 260);
  }

  function close() {
    panel.classList.add("closed");
    fab.classList.remove("hidden");
    stopMic();
  }

  function ask(text) {
    open();
    input.value = text;
    send();
  }

  function welcome() {
    const name = BL.auth && BL.auth.firstName();
    pushBot({ reply: `¡Hola${name ? ", " + name : ""}! Soy tu asistente trufícola. Conozco tus parcelas, los sensores y el tiempo previsto.\n\nPregúntame lo que quieras, **dicta** una labor para el cuaderno con el micrófono o **manda una foto** de una hoja o una trufa.` });
  }

  function clearChat() {
    messages = [];
    persist();
    list.innerHTML = "";
    welcome();
    suggestionsOpen = true;
    renderSuggestions();
  }

  // Las preguntas de ejemplo se muestran al empezar; en cuanto se pregunta algo se pliegan
  // para que la respuesta se vea entera, y se pueden volver a abrir con un botón.
  let suggestionsOpen = null;

  function renderSuggestions() {
    const host = document.getElementById("assistant-suggestions");
    if (suggestionsOpen === null) suggestionsOpen = messages.filter((m) => m.role === "user").length === 0;
    host.classList.toggle("is-open", suggestionsOpen);
    if (!suggestionsOpen) {
      host.innerHTML = `<button data-sug-toggle class="sug-toggle"><i class="fa-regular fa-lightbulb"></i> Ver preguntas de ejemplo</button>`;
    } else {
      host.innerHTML = `<div class="flex items-center justify-between w-full mb-1">
          <span class="text-xs font-semibold text-slate-400"><i class="fa-regular fa-lightbulb mr-1"></i>Toca una pregunta para enviarla</span>
          ${messages.some((m) => m.role === "user") ? `<button data-sug-toggle class="text-xs font-semibold text-emerald-400 px-2 py-1"><i class="fa-solid fa-chevron-down mr-1"></i>Ocultar</button>` : ""}
        </div>
        ${SUGGESTIONS.map((t, i) => BL.isAdmin && !BL.isAdmin() && /vend/i.test(t) ? "" : `<button data-sug="${i}" class="sug-chip">${U.esc(t)}</button>`).join("")}`;
    }
    host.querySelectorAll("[data-sug]").forEach((b) => b.addEventListener("click", () => { input.value = SUGGESTIONS[Number(b.dataset.sug)]; send(); }));
    const tg = host.querySelector("[data-sug-toggle]");
    if (tg) tg.addEventListener("click", () => { suggestionsOpen = !suggestionsOpen; renderSuggestions(); if (suggestionsOpen) list.scrollTop = list.scrollHeight; });
  }

  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(128, input.scrollHeight) + "px";
  }

  // ---------------- Mensajes ----------------
  function pushUser(text, image) {
    const m = { role: "user", text, image: image ? image.dataUrl : null, at: new Date().toISOString() };
    messages.push(m);
    renderMessage(m);
    persist();
  }

  function pushBot(res) {
    const m = { role: "bot", res, at: new Date().toISOString() };
    messages.push(m);
    renderMessage(m);
    persist();
  }

  function renderMessage(m) {
    const div = document.createElement("div");
    if (m.role === "user") {
      div.className = "flex justify-end";
      div.innerHTML = `<div class="msg-user rounded-2xl rounded-br-md px-3.5 py-2.5 max-w-[85%] text-slate-100">
        ${m.image ? `<img src="${m.image}" class="rounded-xl mb-2 max-h-48 object-cover" alt="Foto enviada">` : ""}
        ${m.text ? `<div class="whitespace-pre-wrap">${U.esc(m.text)}</div>` : ""}</div>`;
    } else {
      const r = m.res || {};
      div.className = "flex justify-start";
      div.innerHTML = `<div class="msg-bot rounded-2xl rounded-bl-md px-3.5 py-2.5 max-w-[92%] text-slate-200 space-y-2">
        ${r.detected_pathology ? `<span class="chip border-violet-700/70 bg-violet-950/60 text-violet-300"><i class="fa-solid fa-microscope"></i>${U.esc(r.detected_pathology)}</span>` : ""}
        <div class="space-y-1 leading-relaxed">${U.miniMarkdown(r.reply || "")}</div>
        ${r.recommended_actions && r.recommended_actions.length ? `<div class="border-t border-slate-800 pt-2 space-y-1">
          <div class="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Qué te recomiendo</div>
          ${r.recommended_actions.map((a) => `<div class="flex items-start gap-2 text-sm"><i class="fa-solid fa-circle-check text-emerald-400 mt-1 text-xs"></i><span>${U.esc(a)}</span></div>`).join("")}
        </div>` : ""}
        ${r.proposed_entry ? `<div class="flex flex-wrap gap-2 pt-1">
          <button data-save class="btn btn-primary btn-sm"><i class="fa-solid fa-floppy-disk"></i> Guardar en el cuaderno</button>
          <button data-edit class="btn btn-secondary btn-sm"><i class="fa-solid fa-pen"></i> Revisar</button>
        </div>` : ""}
        ${r.proposed_sale ? `<div class="flex flex-wrap gap-2 pt-1">
          <button data-savesale class="btn btn-primary btn-sm"><i class="fa-solid fa-floppy-disk"></i> Guardar venta</button>
          <button data-editsale class="btn btn-secondary btn-sm"><i class="fa-solid fa-pen"></i> Revisar</button>
        </div>` : ""}
        ${r.error ? `<button data-retry class="btn btn-secondary btn-sm"><i class="fa-solid fa-rotate"></i> Reintentar</button>` : ""}
      </div>`;
      if (r.proposed_entry) {
        div.querySelector("[data-save]").addEventListener("click", (e) => saveProposed(r.proposed_entry, e.currentTarget));
        div.querySelector("[data-edit]").addEventListener("click", () => BL.modules.notebook.openEntryForm({ ...r.proposed_entry }));
      }
      if (r.proposed_sale) {
        div.querySelector("[data-savesale]").addEventListener("click", (e) => saveProposedSale(r.proposed_sale, e.currentTarget));
        div.querySelector("[data-editsale]").addEventListener("click", () => BL.salesUI.openSaleForm({ ...r.proposed_sale }));
      }
      if (r.error) div.querySelector("[data-retry]").addEventListener("click", () => { input.value = r.retryText || ""; send(); });
    }
    list.appendChild(div);
    list.scrollTop = list.scrollHeight;
  }

  async function saveProposed(entry, btn) {
    if (!entry.parcel_id) {
      BL.modules.notebook.openEntryForm({ ...entry });
      U.toast("Elige la parcela y guarda", "info");
      return;
    }
    btn.disabled = true;
    try {
      await BL.api.createNotebookEntry(entry);
      btn.innerHTML = '<i class="fa-solid fa-check"></i> Guardado';
      btn.nextElementSibling && btn.nextElementSibling.remove();
      U.toast("Anotación guardada en el cuaderno", "success");
      S.emit("notebook:changed");
    } catch (e) {
      btn.disabled = false;
      U.toast(e.message, "error");
    }
  }

  async function saveProposedSale(sale, btn) {
    if (!sale.buyer_name || !sale.category || !sale.weight_g || !sale.price_eur_kg) {
      BL.salesUI.openSaleForm({ ...sale });
      U.toast("Completa los datos que faltan y guarda la venta", "info");
      return;
    }
    btn.disabled = true;
    try {
      const r = await BL.api.createSale(sale);
      btn.innerHTML = '<i class="fa-solid fa-check"></i> Guardada';
      btn.nextElementSibling && btn.nextElementSibling.remove();
      U.toast(`Venta guardada: ${U.num(r.sale.total_eur, 2)} €`, "success");
      (r.warnings || []).forEach((w) => U.toast(w, "warning", 8000));
      S.emit("sales:changed");
    } catch (e) {
      btn.disabled = false;
      U.toast(e.message, "error");
    }
  }

  function typing(on) {
    let t = document.getElementById("assistant-typing");
    if (on && !t) {
      t = document.createElement("div");
      t.id = "assistant-typing";
      t.className = "flex justify-start";
      t.innerHTML = '<div class="msg-bot rounded-2xl px-4 py-3 typing"><span></span><span></span><span></span></div>';
      list.appendChild(t);
      list.scrollTop = list.scrollHeight;
    } else if (!on && t) t.remove();
  }

  async function send() {
    const text = input.value.trim();
    if (busy || (!text && !attachment)) return;
    busy = true;
    sendBtn.disabled = true;
    if (suggestionsOpen) { suggestionsOpen = false; renderSuggestions(); }
    const img = attachment;
    pushUser(text, img);
    input.value = "";
    autosize();
    clearAttachment();
    typing(true);
    try {
      const res = await BL.api.chat({
        message: text,
        image_base64: img ? img.dataUrl : undefined,
        level: S.isSimple() ? "sencillo" : "tecnico",
        history: messages.slice(-8).map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.role === "user" ? m.text : (m.res && m.res.reply) || "" })),
      });
      typing(false);
      pushBot(res);
    } catch (e) {
      typing(false);
      pushBot({ reply: `No he podido responder: ${e.message}`, error: true, retryText: text });
    } finally {
      busy = false;
      sendBtn.disabled = false;
    }
  }

  // ---------------- Fotos ----------------
  async function onFile(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) { U.toast("Solo se admiten imágenes", "warning"); return; }
    try {
      const dataUrl = await U.imageFileToBase64(f, 1024);
      attachment = { dataUrl, name: f.name };
      document.getElementById("assistant-attachment").classList.remove("hidden");
      document.getElementById("assistant-attachment-img").src = dataUrl;
      document.getElementById("assistant-attachment-name").textContent = f.name;
      if (!input.value) input.placeholder = "Añade una pregunta sobre la foto (opcional)…";
    } catch (err) {
      U.toast("No se pudo leer la imagen", "error");
    }
  }

  function clearAttachment() {
    attachment = null;
    document.getElementById("assistant-attachment").classList.add("hidden");
    input.placeholder = "Escribe o dicta tu pregunta…";
  }

  // ---------------- Voz ----------------
  function setupSpeech() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    recognition = new SR();
    recognition.lang = "es-ES";
    recognition.continuous = false;
    recognition.interimResults = false;
  }

  function setListeningUI(on) {
    listening = on;
    document.getElementById("assistant-listening").classList.toggle("hidden", !on);
    const mic = document.getElementById("assistant-mic");
    mic.innerHTML = on ? '<i class="fa-solid fa-stop text-red-400"></i>' : '<i class="fa-solid fa-microphone"></i>';
  }

  // ---------------- Dictado por voz ----------------
  // · App Android (APK): reconocimiento de voz nativo de Android (ventana de Google).
  // · iPhone / iPad: el dictado del navegador se queda colgado en las apps instaladas, así que
  //   se usa el micrófono del propio teclado del iPhone, que funciona siempre.
  // · Ordenador y Android en navegador: dictado del navegador, con límite de tiempo para no
  //   quedarse nunca "escuchando" indefinidamente.
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const speechLang = () => (BL.i18n && BL.i18n.speechLang ? BL.i18n.speechLang() : "es-ES");
  let watchdog = null;

  async function listenOnce(onText, focusEl) {
    if (listening) { stopMic(); return; }
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (U.isNativeApp && U.isNativeApp() && P && P.SpeechRecognition) return nativeListen(P.SpeechRecognition, onText);
    if (isIOS()) return iosKeyboardDictation(focusEl);
    if (!recognition) { U.toast("Este navegador no permite dictar por voz. Escribe tu mensaje o prueba con Chrome.", "warning", 5000); return; }

    let gotAudio = false;
    recognition.lang = speechLang();
    recognition.onaudiostart = () => { gotAudio = true; };
    recognition.onresult = (ev) => { const t = ev.results[0][0].transcript; if (t) onText(t); };
    recognition.onerror = (ev) => {
      setListeningUI(false);
      const msg = { "not-allowed": "Permite el uso del micrófono para dictar", "service-not-allowed": "Permite el uso del micrófono para dictar", "no-speech": "No te he oído. Vuelve a intentarlo.", "audio-capture": "No se encuentra ningún micrófono", network: "El dictado necesita conexión a internet" }[ev.error];
      if (msg) U.toast(msg, "warning", 4500);
    };
    recognition.onend = () => setListeningUI(false);
    try {
      recognition.start();
      setListeningUI(true);
    } catch (e) { setListeningUI(false); return; }
    clearTimeout(watchdog);
    // Si en 5 s no ha empezado a oír, o pasan 15 s, se corta: nunca se queda bloqueado
    watchdog = setTimeout(() => {
      if (!listening) return;
      if (!gotAudio) { try { recognition.abort(); } catch (e) { /* nada */ } setListeningUI(false); U.toast("El dictado por voz no está disponible ahora mismo. Escribe tu mensaje.", "warning", 5000); }
      else watchdog = setTimeout(() => stopMic(), 10000);
    }, 5000);
  }

  async function nativeListen(SR, onText) {
    try {
      const av = await SR.available();
      if (!av || !av.available) { U.toast("Este teléfono no tiene el reconocimiento de voz de Google activado", "warning", 5000); return; }
      let perm = await SR.checkPermissions();
      if (!perm || perm.speechRecognition !== "granted") perm = await SR.requestPermissions();
      if (!perm || perm.speechRecognition !== "granted") { U.toast("Permite el uso del micrófono a BARTOLINK en los ajustes del teléfono", "warning", 5000); return; }
      setListeningUI(true);
      const res = await Promise.race([
        SR.start({ language: speechLang(), maxResults: 1, prompt: "Habla ahora", partialResults: false, popup: true }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 30000)),
      ]);
      const t = res && res.matches && res.matches[0];
      if (t) onText(t);
    } catch (e) {
      const m = String(e && (e.message || e));
      if (!/cancel|no match|didn't understand|No speech/i.test(m)) U.toast("No se pudo usar el micrófono: " + m, "warning", 5000);
    } finally {
      setListeningUI(false);
      try { SR.stop(); } catch (e) { /* nada */ }
    }
  }

  function iosKeyboardDictation(focusEl) {
    const el = focusEl || input;
    el.focus();
    U.openModal({
      title: "Dictar con el iPhone",
      icon: "fa-microphone",
      size: "sm",
      body: `<div class="space-y-3 text-center">
        <div class="w-16 h-16 mx-auto rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center"><i class="fa-solid fa-microphone text-3xl text-amber-400"></i></div>
        <div class="text-white font-semibold">Toca el micrófono del teclado del iPhone</div>
        <div class="text-sm text-slate-400">Está abajo a la derecha del teclado. Habla, vuelve a tocarlo para terminar y pulsa <b>Enviar</b>.</div>
      </div>`,
      actions: [{ label: "Entendido", cls: "btn btn-primary", onClick: () => setTimeout(() => el.focus(), 50) }],
    });
  }

  function toggleMic() {
    listenOnce((t) => { input.value = t; autosize(); send(); }, input);
  }

  function stopMic() {
    clearTimeout(watchdog);
    if (recognition && listening) { try { recognition.stop(); } catch (e) { /* nada */ } }
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (listening && P && P.SpeechRecognition) { try { P.SpeechRecognition.stop(); } catch (e) { /* nada */ } }
    setListeningUI(false);
  }

  // ---------------- Persistencia de la conversación (solo esta sesión) ----------------
  function persist() {
    try { sessionStorage.setItem(HIST_KEY, JSON.stringify(messages.slice(-40).map((m) => ({ ...m, image: null })))); } catch (e) { /* ignorar */ }
  }

  function restore() {
    try {
      messages = JSON.parse(sessionStorage.getItem(HIST_KEY) || "[]");
      messages.forEach(renderMessage);
    } catch (e) { messages = []; }
  }

  return { init, open, close, ask, listenOnce };
})();
