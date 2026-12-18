/* BARTOLINK · utilidades comunes (formato, seguridad, avisos, modales, descargas) */
window.BL = window.BL || {};

BL.utils = (function () {
  // ---------- Seguridad: escapar texto antes de meterlo en HTML ----------
  function esc(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Markdown mínimo y seguro para respuestas del asistente: **negrita**, *cursiva*, listas y saltos
  function miniMarkdown(text) {
    const safe = esc(text);
    const lines = safe.split(/\n/);
    let html = "";
    let inList = false;
    lines.forEach((line) => {
      const li = line.match(/^\s*[-•]\s+(.*)$/);
      if (li) {
        if (!inList) { html += '<ul class="list-disc pl-4 space-y-0.5">'; inList = true; }
        html += `<li>${li[1]}</li>`;
      } else {
        if (inList) { html += "</ul>"; inList = false; }
        html += line.trim() === "" ? '<div class="h-1.5"></div>' : `<p>${line}</p>`;
      }
    });
    if (inList) html += "</ul>";
    return html
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
  }

  // ---------- Formato ----------
  const nf1 = new Intl.NumberFormat(BL.i18n.locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat(BL.i18n.locale(), { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat(BL.i18n.locale(), { maximumFractionDigits: 2 });

  function num(v, decimals = 1) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "–";
    if (decimals === 0) return nf0.format(v);
    if (decimals === 1) return nf1.format(v);
    if (decimals === 2) return nf2.format(v);
    return new Intl.NumberFormat(BL.i18n.locale(), { maximumFractionDigits: decimals }).format(v);
  }

  function fmtDate(iso, opts) {
    if (!iso) return "–";
    const d = new Date(iso);
    return d.toLocaleDateString(BL.i18n.locale(), opts || { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function fmtDateTime(iso) {
    if (!iso) return "–";
    const d = new Date(iso);
    return d.toLocaleString(BL.i18n.locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  function timeAgo(iso) {
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 60) return "hace unos segundos";
    if (diff < 3600) return `hace ${Math.round(diff / 60)} min`;
    if (diff < 86400) return `hace ${Math.round(diff / 3600)} h`;
    return `hace ${Math.round(diff / 86400)} días`;
  }

  function todayISODate() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }

  function uid(prefix) {
    return `${prefix || "id"}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  // Aleatorio con semilla (para que los datos simulados sean estables entre recargas)
  function seededRandom(seed) {
    let s = 0;
    for (let i = 0; i < String(seed).length; i++) s = (s * 31 + String(seed).charCodeAt(i)) >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Geometría (área de polígono en ha y centroide) ----------
  // Una parcela puede tener un contorno ([[lat,lng],...]) o varios (recintos SIGPAC: [[[lat,lng],...], ...])
  function rings(coords) {
    if (!coords || !coords.length) return [];
    return typeof coords[0][0] === "number" ? [coords] : coords;
  }

  function ringAreaHa(ring) {
    if (!ring || ring.length < 3) return 0;
    const R = 6378137;
    const toRad = (d) => (d * Math.PI) / 180;
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const [lat1, lng1] = ring[i];
      const [lat2, lng2] = ring[(i + 1) % ring.length];
      area += toRad(lng2 - lng1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
    }
    return Math.abs((area * R * R) / 2) / 10000;
  }

  function polygonAreaHa(coords) {
    return rings(coords).reduce((a, r) => a + ringAreaHa(r), 0);
  }

  function centroid(coords) {
    const pts = rings(coords).flat();
    const n = pts.length || 1;
    const s = pts.reduce((acc, [la, ln]) => [acc[0] + la, acc[1] + ln], [0, 0]);
    return [s[0] / n, s[1] / n];
  }

  // "MORA DE RUBIELOS" -> "Mora de Rubielos"
  function titleCase(str) {
    const small = ["de", "del", "la", "las", "los", "el", "y"];
    return String(str || "").toLowerCase().split(/\s+/).map((w, i) => (i > 0 && small.includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
  }

  // ---------- Avisos (toasts) ----------
  function toast(message, type = "info", timeout = 3800) {
    const host = document.getElementById("toast-host");
    if (!host) return;
    const styles = {
      info: "border-cyan-700/60 text-cyan-100",
      success: "border-emerald-600/60 text-emerald-100",
      warning: "border-amber-600/60 text-amber-100",
      error: "border-red-600/60 text-red-100",
    };
    const icons = { info: "fa-circle-info text-cyan-400", success: "fa-circle-check text-emerald-400", warning: "fa-triangle-exclamation text-amber-400", error: "fa-circle-xmark text-red-400" };
    const el = document.createElement("div");
    el.className = `toast glass-card ${styles[type] || styles.info} px-4 py-3 rounded-xl shadow-2xl text-sm flex items-start gap-3`;
    el.setAttribute("role", "status");
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info} mt-0.5"></i><div class="flex-1">${esc(message)}</div>`;
    host.appendChild(el);
    setTimeout(() => { el.classList.add("toast-out"); setTimeout(() => el.remove(), 300); }, timeout);
  }

  // ---------- Modal genérico ----------
  // openModal({ title, icon, body (html), size: 'md'|'lg'|'xl', actions: [{label, cls, onClick, close}] })
  function openModal({ title, icon, body, size = "md", actions = [], onOpen }) {
    closeModal();
    const sizes = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
    const wrap = document.createElement("div");
    wrap.id = "bl-modal";
    wrap.className = "fixed inset-0 z-[2000] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4 modal-in";
    wrap.innerHTML = `
      <div class="glass-card w-full ${sizes[size] || sizes.md} rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh]" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 class="text-base font-bold text-white flex items-center gap-2">${icon ? `<i class="fa-solid ${icon} text-emerald-400"></i>` : ""}${esc(title)}</h3>
          <button data-close class="w-9 h-9 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="px-5 py-4 overflow-y-auto text-sm text-slate-300" data-body>${body || ""}</div>
        ${actions.length ? `<div class="px-5 py-4 border-t border-slate-800 flex flex-wrap justify-end gap-2" data-actions></div>` : ""}
      </div>`;
    document.body.appendChild(wrap);

    const actionsHost = wrap.querySelector("[data-actions]");
    actions.forEach((a) => {
      const b = document.createElement("button");
      b.className = a.cls || "btn btn-secondary";
      b.innerHTML = a.label;
      b.addEventListener("click", async () => {
        if (a.onClick) {
          const r = await a.onClick(wrap);
          if (r === false) return;
        }
        if (a.close !== false) closeModal();
      });
      actionsHost.appendChild(b);
    });

    wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest("[data-close]")) closeModal(); });
    document.addEventListener("keydown", escClose);
    if (onOpen) onOpen(wrap);
    const first = wrap.querySelector("input,select,textarea");
    if (first && window.innerWidth >= 768) setTimeout(() => first.focus(), 50);
    return wrap;
  }

  function escClose(e) { if (e.key === "Escape") closeModal(); }

  function closeModal() {
    const m = document.getElementById("bl-modal");
    if (m) m.remove();
    document.removeEventListener("keydown", escClose);
  }

  function confirmDialog(message, { okLabel = "Confirmar", danger = false } = {}) {
    return new Promise((resolve) => {
      openModal({
        title: "Confirmar",
        icon: "fa-circle-question",
        size: "sm",
        body: `<p>${esc(message)}</p>`,
        actions: [
          { label: "Cancelar", cls: "btn btn-secondary", onClick: () => resolve(false) },
          { label: okLabel, cls: danger ? "btn btn-danger" : "btn btn-primary", onClick: () => resolve(true) },
        ],
      });
    });
  }

  // ---------- Descargas ----------
  function downloadCSV(filename, rows) {
    if (!rows.length) { toast("No hay datos que exportar", "warning"); return; }
    const headers = Object.keys(rows[0]);
    const cell = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // Separador ';' y BOM para que Excel en español lo abra bien
    const csv = "\ufeff" + [headers.join(";"), ...rows.map((r) => headers.map((h) => cell(r[h])).join(";"))].join("\r\n");
    saveFile(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
  }

  // ---------------- Guardar / compartir archivos (ordenador, iPhone, Android) ----------------
  const isNativeApp = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const isTouchDevice = () => window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1]);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  function browserDownload(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  // En el APK se guarda en el móvil y se abre el menú "Compartir" (guardar en Archivos, WhatsApp, correo…).
  // En el móvil (iPhone/Android en el navegador) se ofrece el menú Compartir del sistema.
  // En el ordenador se descarga como siempre.
  async function saveFile(blob, filename) {
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (isNativeApp() && P && P.Filesystem && P.Share) {
      try {
        const data = await blobToBase64(blob);
        const res = await P.Filesystem.writeFile({ path: filename, data, directory: "CACHE" });
        await P.Share.share({ title: filename, url: res.uri, dialogTitle: "Guardar o enviar " + filename });
      } catch (e) {
        if (!/cancel/i.test(String(e && (e.message || e)))) toast("No se pudo guardar el archivo: " + (e.message || e), "error", 6000);
      }
      return;
    }
    const file = typeof File === "function" ? new File([blob], filename, { type: blob.type }) : null;
    if (isTouchDevice() && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      // El menú Compartir necesita que el usuario toque un botón justo antes: se lo pedimos en una ventana
      const isPdf = /\.pdf$/i.test(filename);
      const m = openModal({
        title: isPdf ? "PDF listo" : "Archivo listo",
        icon: isPdf ? "fa-file-pdf" : "fa-file-csv",
        size: "sm",
        body: `<div class="text-center space-y-2">
          <i class="fa-solid ${isPdf ? "fa-file-pdf text-red-400" : "fa-file-csv text-emerald-400"} text-4xl"></i>
          <div class="font-semibold text-white break-all">${esc(filename)}</div>
          <div class="text-xs text-slate-400">Guárdalo en Archivos o envíalo por WhatsApp, correo…</div>
        </div>`,
        actions: [
          { label: '<i class="fa-solid fa-download"></i> Descargar', cls: "btn btn-secondary", onClick: () => browserDownload(blob, filename) },
          { label: '<i class="fa-solid fa-share-from-square"></i> Guardar o enviar', cls: "btn btn-primary", close: false, onClick: async () => {
            try { await navigator.share({ files: [file], title: filename }); closeModal(); }
            catch (e) { if (e && e.name !== "AbortError") { browserDownload(blob, filename); closeModal(); } }
            return false;
          } },
        ],
      });
      return m;
    }
    browserDownload(blob, filename);
  }


  // Exporta un fragmento HTML (ya construido, fondo blanco) a PDF con html2pdf
  async function exportPDF(html, filename, orientation = "landscape") {
    if (typeof html2pdf === "undefined") { toast("No se pudo cargar el generador de PDF", "error"); return; }
    toast("Preparando el PDF…", "info", 2500);
    // La hoja se coloca en la esquina superior izquierda, detrás de la app (z-index negativo):
    // si se coloca fuera de la pantalla el generador la captura en blanco.
    // Ancho útil de un A4 con márgenes de 10 mm a 96 ppp (277 mm o 190 mm). El generador mete la hoja
    // en una caja de ese ancho: la hoja no debe tener ancho fijo propio o se desplaza y se corta un lado.
    const width = orientation === "portrait" ? 718 : 1047;
    const stage = document.createElement("div");
    stage.setAttribute("aria-hidden", "true");
    stage.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:0;overflow:visible;z-index:-1;pointer-events:none;`;
    const holder = document.createElement("div");
    holder.className = "pdf-sheet";
    holder.style.cssText = "position:static;left:auto;width:auto;";
    holder.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #3f312b;padding-bottom:8px;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:10px">
          <img src="img/logo-mark-dark.png" style="height:40px">
          <img src="img/logo-wordmark-dark.png" style="height:20px">
        </div>
        <div style="font-size:9px;color:#6a5a4a;text-align:right">Truficultura de precisión · IoT + IA<br>bartolink.io</div>
      </div>` + html;
    stage.appendChild(holder);
    document.body.appendChild(stage);
    try {
      await Promise.all([...holder.querySelectorAll("img")].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
      const blob = await html2pdf()
        .set({
          margin: 10,
          filename,
          image: { type: "jpeg", quality: 0.92 },
          html2canvas: { scale: isTouchDevice() ? 1.5 : 2, backgroundColor: "#ffffff", scrollX: 0, scrollY: 0, useCORS: true },
          jsPDF: { unit: "mm", format: "a4", orientation },
          pagebreak: { mode: ["css", "legacy"], avoid: ["tr"] },
        })
        .from(holder)
        .outputPdf("blob");
      await saveFile(blob, filename);
    } catch (e) {
      console.error(e);
      toast("Error generando el PDF", "error");
    } finally {
      stage.remove();
    }
  }

  // Redimensiona una imagen a base64 (JPEG) para enviarla a la API sin pesar demasiado
  function imageFileToBase64(file, maxSide = 1024) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function debounce(fn, ms = 250) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  // Desplaza solo el área de contenido (nunca la página entera: en el iPhone
  // eso subía la cabecera por debajo de la barra de estado).
  function scrollIntoWorkspace(el) {
    const ws = document.getElementById("workspace");
    if (!ws || !el) return;
    const top = el.getBoundingClientRect().top - ws.getBoundingClientRect().top + ws.scrollTop - 8;
    ws.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  return {
    esc, miniMarkdown, num, fmtDate, fmtDateTime, timeAgo, todayISODate, uid, seededRandom,
    rings, polygonAreaHa, centroid, titleCase, toast, openModal, closeModal, confirmDialog, downloadCSV, exportPDF,
    imageFileToBase64, debounce, scrollIntoWorkspace, saveFile, isNativeApp,
  };
})();
