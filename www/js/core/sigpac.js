/* =====================================================================
 * BARTOLINK · Cliente de los servicios públicos SIGPAC del FEGA
 * (Nube SIGPAC · https://sigpac-hubcloud.es · datos abiertos CC BY 4.0)
 * ---------------------------------------------------------------------
 * En modo demo lo usa el servidor simulado del navegador. En producción
 * estas mismas consultas las hará el backend (con caché) y la web solo
 * llamará a /api/v1/sigpac/... (ver docs/API_CONTRACT.md).
 * ===================================================================== */
window.BL = window.BL || {};

BL.sigpac = (function () {
  const BASE = () => BL.config.SIGPAC_BASE_URL;
  const cache = { municipios: {}, usos: null };

  async function getJSON(url, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: controller.signal });
      if (!r.ok) throw new Error(`SIGPAC respondió ${r.status}`);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- Listas de códigos ----------
  async function municipios(provincia) {
    const pr = Number(provincia);
    if (!cache.municipios[pr]) {
      const j = await getJSON(`${BASE()}/codigossigpac/municipio${pr}.json`);
      cache.municipios[pr] = j.codigos.map((c) => ({ codigo: c.codigo, nombre: BL.utils.titleCase(c.descripcion) }));
    }
    return cache.municipios[pr];
  }

  async function usos() {
    if (!cache.usos) {
      const j = await getJSON(`${BASE()}/codigossigpac/cod_uso_sigpac.json`);
      cache.usos = Object.fromEntries(j.codigos.map((c) => [c.codigo, BL.utils.titleCase(c.descripcion)]));
    }
    return cache.usos;
  }

  // ---------- Geometrías ----------
  // WKT POLYGON / MULTIPOLYGON (lng lat) -> anillo exterior más grande en [lat, lng]
  function wktToRing(wkt) {
    if (!wkt) return [];
    const rings = wkt.match(/\(\s*(-?\d[^()]*)\)/g) || [];
    let best = [];
    rings.forEach((r) => {
      const pts = r.replace(/[()]/g, "").split(",").map((pair) => {
        const [x, y] = pair.trim().split(/\s+/).map(Number);
        return [+y.toFixed(7), +x.toFixed(7)];
      });
      if (pts.length > best.length) best = pts;
    });
    return best;
  }

  function geojsonToRing(geom) {
    if (!geom) return [];
    let polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
    let best = [];
    polys.forEach((p) => { if (p[0] && p[0].length > best.length) best = p[0]; });
    return best.map(([x, y]) => [+y.toFixed(7), +x.toFixed(7)]);
  }

  async function normalize(r, ring) {
    const [munis, usosMap] = await Promise.all([municipios(r.provincia).catch(() => []), usos().catch(() => ({}))]);
    const m = munis.find((x) => x.codigo === r.municipio);
    return {
      ref: [r.provincia, r.municipio, r.agregado, r.zona, r.poligono, r.parcela, r.recinto].join(":"),
      provincia: r.provincia,
      municipio: r.municipio,
      municipio_nombre: m ? m.nombre : `Municipio ${r.municipio}`,
      agregado: r.agregado,
      zona: r.zona,
      poligono: r.poligono,
      parcela: r.parcela,
      recinto: r.recinto,
      superficie_ha: r.superficie !== undefined && r.superficie !== null ? Number(r.superficie) : null,
      uso_sigpac: r.uso_sigpac || null,
      uso_descripcion: r.uso_sigpac ? usosMap[r.uso_sigpac] || r.uso_sigpac : null,
      pendiente_media: r.pendiente_media !== undefined ? r.pendiente_media : null,
      coef_regadio: r.coef_regadio !== undefined ? r.coef_regadio : null,
      altitud: r.altitud !== undefined ? r.altitud : null,
      coords: ring,
    };
  }

  // ---------- Consultas ----------
  /** Recinto(s) que contienen el punto (lat, lng) */
  async function recintoAt(lat, lng) {
    const url = `${BASE()}/servicioconsultassigpac/query/recinfobypoint/4258/${Number(lng).toFixed(7)}/${Number(lat).toFixed(7)}.json`;
    const arr = await getJSON(url);
    return Promise.all((arr || []).map((r) => normalize(r, wktToRing(r.wkt))));
  }

  /** Todos los recintos de una parcela SIGPAC (municipio + polígono + parcela) */
  async function recintosOfParcel({ provincia, municipio, poligono, parcela, agregado = 0, zona = 0 }) {
    const qs = new URLSearchParams({ provincia, municipio, poligono, parcela, f: "json", limit: "100" });
    if (agregado) qs.set("agregado", agregado);
    if (zona) qs.set("zona", zona);
    const fc = await getJSON(`${BASE()}/ogcapi/collections/recintos/items?${qs}`);
    const feats = (fc.features || []).sort((a, b) => a.properties.recinto - b.properties.recinto);
    // Completa superficie y uso oficiales con la consulta por código (en paralelo)
    return Promise.all(feats.map(async (f) => {
      const p = f.properties;
      let info = null;
      try {
        const arr = await getJSON(`${BASE()}/servicioconsultassigpac/query/recinfo/${p.provincia}/${p.municipio}/${p.agregado}/${p.zona}/${p.poligono}/${p.parcela}/${p.recinto}.json`);
        info = arr && arr[0];
      } catch (e) { /* se usa lo que haya */ }
      const ring = info && info.wkt ? wktToRing(info.wkt) : geojsonToRing(f.geometry);
      return normalize(Object.assign({}, p, info || {}), ring);
    }));
  }

  return { municipios, usos, recintoAt, recintosOfParcel, wktToRing };
})();
