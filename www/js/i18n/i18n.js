/* =====================================================================
 * BARTOLINK · Idiomas (español, inglés, francés, italiano)
 * ---------------------------------------------------------------------
 * La interfaz está escrita en español. Este módulo traduce al vuelo todo
 * lo que se muestra (textos, botones, avisos, placeholders y títulos)
 * usando el diccionario js/i18n/dict.js. Admite textos con partes
 * variables ("Ver los {0} avisos") y traduce también esas partes si son
 * etiquetas conocidas. Lo que no está en el diccionario se queda en español.
 * ===================================================================== */
window.BL = window.BL || {};

BL.i18n = (function () {
  const LANGS = {
    es: { name: "Español", locale: "es-ES", speech: "es-ES" },
    en: { name: "English", locale: "en-GB", speech: "en-GB" },
    fr: { name: "Français", locale: "fr-FR", speech: "fr-FR" },
    it: { name: "Italiano", locale: "it-IT", speech: "it-IT" },
  };
  const KEY = "bartolink.lang";
  const COL = { en: 0, fr: 1, it: 2 };
  const ATTRS = ["placeholder", "title", "aria-label"];
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT"]);

  function detect() {
    try { const s = localStorage.getItem(KEY); if (s && LANGS[s]) return s; } catch (e) { /* nada */ }
    const nav = (navigator.language || "es").slice(0, 2).toLowerCase();
    return LANGS[nav] ? nav : "es";
  }

  let lang = detect();
  const exact = new Map();
  const patterns = [];
  const done = new WeakMap(); // nodo de texto -> valor ya traducido (para no repetir)
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function build() {
    exact.clear(); patterns.length = 0;
    if (lang === "es" || !BL.I18N_DICT) return;
    const col = COL[lang];
    Object.entries(BL.I18N_DICT).forEach(([es, arr]) => {
      const tr = arr[col];
      if (!tr) return;
      if (/\{\d+\}/.test(es)) {
        const parts = es.split(/\{(\d+)\}/);
        const order = [];
        let re = "^";
        parts.forEach((p, i) => {
          if (i % 2) { order.push(Number(p)); re += "\\s*([\\s\\S]+?)\\s*"; }
          else re += escRe(norm(p)).replace(/ /g, "\\s+");
        });
        const lit = parts.filter((p, i) => !(i % 2)).join("").replace(/\s+/g, "");
        if (lit.length < 2) return; // demasiado genérico
        patterns.push({ re: new RegExp(re + "$"), order, tr, lit: lit.length, first: norm(parts[0]).slice(0, 6) });
      } else {
        exact.set(norm(es), tr);
      }
    });
    patterns.sort((a, b) => b.lit - a.lit);
  }

  function translateValue(v, depth) {
    const r = lookup(v, depth);
    return r === null ? norm(v) : r;
  }

  // Traduce un texto. Devuelve null si no se conoce.
  function lookup(text, depth = 0) {
    const n = norm(text);
    if (!n || !/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(n)) return null;
    if (depth > 4) return exact.get(n) || null;
    // Primero el texto entero tal cual
    if (exact.has(n)) return exact.get(n);
    // Textos compuestos ("Nublado · Sarrión", "Extra · 9 piezas"): se traduce cada trozo
    const parts = n.split(/(\s+[·—]\s+|\s+·$|^·\s+)/);
    if (parts.length > 1) {
      let any = false;
      const outp = parts.map((p, i) => {
        if (i % 2) return p;
        const r = p.trim() ? lookup(p, depth + 1) : null;
        if (r !== null) { any = true; return r; }
        return p;
      });
      if (any) return outp.join("");
    }
    return lookupWhole(n, depth);
  }

  function lookupWhole(n, depth) {
    // Prueba quitando puntuación final (":", "·", "…") o inicial ("·")
    const m0 = n.match(/^([·\s]*)(.*?)([\s:·…*]*)$/);
    if (m0 && (m0[1] || m0[3]) && exact.has(m0[2])) return m0[1] + exact.get(m0[2]) + m0[3];
    const r = matchPatterns(n, depth);
    if (r !== null) return r;
    // Con puntuación final ("Última: 19/10 · Toca:")
    const m1 = n.match(/^(.*?)([\s:·…]+)$/);
    if (m1 && m1[1]) {
      const r1 = exact.get(m1[1]) || matchPatterns(m1[1], depth);
      if (r1) return r1 + m1[2];
    }
    return null;
  }

  function matchPatterns(n, depth) {
    for (const p of patterns) {
      if (p.first && !n.startsWith(p.first)) continue;
      const m = n.match(p.re);
      if (m) {
        const vals = {};
        p.order.forEach((k, i) => { vals[k] = translateValue(m[i + 1], depth + 1); });
        return p.tr.replace(/\{(\d+)\}/g, (_, k) => (vals[k] !== undefined ? vals[k] : ""));
      }
    }
    return null;
  }

  function t(text) {
    if (lang === "es" || text === null || text === undefined) return text;
    const r = lookup(String(text));
    return r === null ? text : r;
  }

  function skipEl(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SKIP.has(e.tagName) || e.hasAttribute("data-no-i18n") || e.isContentEditable) return true;
      if (e.classList && (e.classList.contains("leaflet-tile-container") || e.id === "assistant-messages")) return true;
    }
    return false;
  }

  function translateText(node) {
    const raw = node.nodeValue;
    if (!raw || done.get(node) === raw) return;
    if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(raw)) return;
    if (skipEl(node.parentElement)) return;
    const tr = lookup(raw);
    if (tr !== null) {
      const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
      const val = lead + tr + trail;
      done.set(node, val);
      if (val !== raw) node.nodeValue = val;
    } else {
      done.set(node, raw);
    }
  }

  function translateAttrs(el) {
    if (el.hasAttribute && el.hasAttribute("data-no-i18n")) return;
    if (el.parentElement && skipEl(el.parentElement)) return;
    ATTRS.forEach((a) => {
      const v = el.getAttribute && el.getAttribute(a);
      if (!v) return;
      const key = "i18n" + a;
      if (el[key] === v) return;
      const tr = lookup(v);
      const val = tr === null ? v : tr;
      el[key] = val;
      if (val !== v) el.setAttribute(a, val);
    });
    if (el.tagName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value) {
      const tr = lookup(el.value); if (tr !== null) el.value = tr;
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return translateText(root);
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) translateAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) { if (n.nodeType === 3) translateText(n); else translateAttrs(n); }
  }

  let observer = null;
  function start() {
    document.documentElement.lang = lang;
    if (lang === "es") return;
    build();
    walk(document.body);
    if (document.title) { const tt = lookup(document.title); if (tt) document.title = tt; }
    observer = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") translateText(m.target);
        else if (m.type === "attributes") translateAttrs(m.target);
        else m.addedNodes.forEach(walk);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function setLang(l, { reload = true } = {}) {
    if (!LANGS[l]) return;
    try { localStorage.setItem(KEY, l); } catch (e) { /* nada */ }
    if (reload) window.location.reload();
    else lang = l;
  }

  // Selector de idioma reutilizable (pantalla de acceso, cuenta, ajustes)
  function selectHTML(id) {
    return `<select id="${id}" class="select" aria-label="Idioma" data-no-i18n>${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === lang ? "selected" : ""}>${v.name}</option>`).join("")}</select>`;
  }

  return {
    LANGS, t, start, setLang, selectHTML,
    lang: () => lang,
    locale: () => LANGS[lang].locale,
    speechLang: () => LANGS[lang].speech,
  };
})();

BL.i18n.start();
