/* =====================================================================
 * BARTOLINK · Servidor simulado (solo modo demo)
 * ---------------------------------------------------------------------
 * Implementa en el navegador el MISMO contrato REST que tendrá el backend
 * (docs/API_CONTRACT.md). Así la interfaz ya funciona "por red" y, al
 * cambiar API_MODE a "live", no hay que tocar ninguna pantalla.
 *  - Datos persistentes en localStorage (se pueden restablecer).
 *  - Telemetría generada con modelos deterministas (estables entre recargas).
 *  - Clima: intenta Open-Meteo real; si no hay red, lo simula.
 * ===================================================================== */
window.BL = window.BL || {};

BL.mockServer = (function () {
  const U = BL.utils;
  const DAY = 86400000;
  const HOUR = 3600000;

  // ------------------------------------------------------------------
  // Datos de partida
  // ------------------------------------------------------------------
  // Polígono a partir de un centro y desplazamientos en metros [norte, este]
  function poly(center, offsetsM) {
    const [lat, lng] = center;
    const mPerDegLat = 111320;
    const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
    return offsetsM.map(([n, e]) => [+(lat + n / mPerDegLat).toFixed(6), +(lng + e / mPerDegLng).toFixed(6)]);
  }

  function seedParcels() {
    const list = [
      {
        id: "PAR-001", name: "La Trufeda", municipality: "Sarrión", province: "Teruel",
        sigpac: { polygon: 12, parcel: 104, enclosure: 1 }, host_species: "Quercus ilex", is_igp: true,
        planted_year: 2014, trees: 620, irrigation: "Microaspersión",
        coords: poly([40.129, -0.824], [[-110, -140], [95, -160], [120, 60], [40, 150], [-100, 120]]),
        stats: { water_footprint_l_per_kg: 142, water_saving_pct: -38.5 },
      },
      {
        id: "PAR-002", name: "El Encinar", municipality: "Mora de Rubielos", province: "Teruel",
        sigpac: { polygon: 5, parcel: 88, enclosure: 2 }, host_species: "Quercus ilex", is_igp: true,
        planted_year: 2016, trees: 450, irrigation: "Microaspersión",
        coords: poly([40.2425, -0.76], [[-90, -120], [80, -110], [100, 90], [-70, 110]]),
        stats: { water_footprint_l_per_kg: 165, water_saving_pct: -31.0 },
      },
      {
        id: "PAR-003", name: "Los Carrazcos", municipality: "Manzanera", province: "Teruel",
        sigpac: { polygon: 8, parcel: 210, enclosure: 1 }, host_species: "Quercus faginea", is_igp: false,
        planted_year: 2018, trees: 380, irrigation: "Goteo",
        coords: poly([40.0545, -0.838], [[-80, -100], [70, -130], [90, 70], [-60, 100]]),
        stats: { water_footprint_l_per_kg: 158, water_saving_pct: -33.2 },
      },
    ];
    list.forEach((p) => { p.area_ha = +U.polygonAreaHa(p.coords).toFixed(2); p.created_at = new Date(Date.now() - 400 * DAY).toISOString(); });
    return list;
  }

  // Definición de sensores (en el backend real vendrán de la red LoRaWAN / ChirpStack)
  const SENSOR_DEFS = [
    { id: "BT-TRUF-01", dev_eui: "70B3D57ED0051A01", parcel_id: "PAR-001", sector: "A1", at: [40.1292, -0.8248], target: -22.5, dry: 3.2, cycle: 9, batt: 94, tOff: 0.2 },
    { id: "BT-TRUF-02", dev_eui: "70B3D57ED0051A02", parcel_id: "PAR-001", sector: "A2", at: [40.1283, -0.8228], target: -85, dry: 9.5, cycle: 12, batt: 88, tOff: 1.1 },
    { id: "BT-TRUF-03", dev_eui: "70B3D57ED0051B01", parcel_id: "PAR-002", sector: "B1", at: [40.2428, -0.7606], target: -42, dry: 5.0, cycle: 10, batt: 98, tOff: -0.3 },
    { id: "BT-TRUF-04", dev_eui: "70B3D57ED0051B02", parcel_id: "PAR-002", sector: "B2", at: [40.2420, -0.7592], target: -18, dry: 2.6, cycle: 8, batt: 76, tOff: 0.0 },
    { id: "BT-TRUF-05", dev_eui: "70B3D57ED0051C01", parcel_id: "PAR-003", sector: "C1", at: [40.0547, -0.8386], target: -26, dry: 3.0, cycle: 11, batt: 15, tOff: 0.6 },
    { id: "BT-TRUF-06", dev_eui: "70B3D57ED0051C02", parcel_id: "PAR-003", sector: "C2", at: [40.0541, -0.8372], target: -31, dry: 3.5, cycle: 11, batt: 9, tOff: 0.4, offlineHours: 5 },
  ];

  function seedNotebook(parcels) {
    const d = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
    const rows = [
      { date: d(1), parcel_id: "PAR-001", type: "RIEGO", detail: "Riego de socorro en sector A2 por tensión crítica", product: "", dose: "", quantity: 18, unit: "mm", operator: "Agente hídrico", origin: "ASISTENTE_IA" },
      { date: d(3), parcel_id: "PAR-002", type: "NIDOS", detail: "Aporte de sustrato esporulado y turba negra", product: "Sustrato inoculado T. melanosporum", dose: "", quantity: 20, unit: "kg", operator: "Luis", origin: "VOZ" },
      { date: d(9), parcel_id: "PAR-003", type: "FITOSANITARIO", detail: "Tratamiento contra oídio en carrascas", product: "Azufre mojable", dose: "0,2 %", quantity: 150, unit: "L caldo", operator: "Luis", origin: "MANUAL" },
      { date: d(14), parcel_id: "PAR-001", type: "LABOREO", detail: "Pase de grada superficial en calles", product: "", dose: "", quantity: 2.1, unit: "ha", operator: "Luis", origin: "MANUAL" },
      { date: d(21), parcel_id: "PAR-002", type: "ACOLCHADO", detail: "Reposición de acolchado en quemados", product: "Paja de cereal", dose: "", quantity: 12, unit: "pacas", operator: "Luis", origin: "MANUAL" },
    ];
    return rows.map((r, i) => ({ id: `NB-${String(i + 1).padStart(4, "0")}`, created_at: new Date(r.date + "T09:00:00").toISOString(), ...r }));
  }

  function seedHarvests() {
    const rnd = U.seededRandom("harvest-seed");
    const dogs = [["Toby", "981002"], ["Rocco", "981087"], ["Nela", "981145"]];
    const cats = ["EXTRA", "PRIMERA_MAS20", "PRIMERA_MENOS20", "PEQUENA", "TROZOS"];
    const avgFor = (c) => ({ EXTRA: 40 + rnd() * 50, PRIMERA_MAS20: 25 + rnd() * 30, PRIMERA_MENOS20: 11 + rnd() * 8, PEQUENA: 5.5 + rnd() * 4, TROZOS: 12 + rnd() * 20 }[c]);
    const lot = (c) => { const pieces = 4 + Math.floor(rnd() * 30); return { pieces, weight_g: Math.round(pieces * avgFor(c)) }; };
    const out = [];
    const today = new Date();
    const thisSeasonStart = BL.agro.seasonOf(U.todayISODate()).slice(0, 4);

    // Campaña anterior: lotes repartidos entre diciembre y febrero
    const prevStart = Number(thisSeasonStart) - 1;
    for (let i = 0; i < 18; i++) {
      const day = new Date(Date.UTC(prevStart, 11, 1 + Math.floor(rnd() * 85), 12));
      const c = cats[Math.floor(rnd() * cats.length)];
      const dog = dogs[Math.floor(rnd() * dogs.length)];
      out.push({ date: day.toISOString().slice(0, 10), parcel_id: rnd() < 0.55 ? "PAR-001" : "PAR-002", category: c, ...lot(c), dog_name: dog[0], dog_chip: dog[1] });
    }
    // Campaña actual: un par de lotes recientes
    const recent = (n) => new Date(today.getTime() - n * DAY).toISOString().slice(0, 10);
    out.push({ date: recent(1), parcel_id: "PAR-002", category: "PRIMERA_MAS20", pieces: 14, weight_g: 486, dog_name: "Rocco", dog_chip: "981087" });
    out.push({ date: recent(0), parcel_id: "PAR-001", category: "EXTRA", pieces: 9, weight_g: 612, dog_name: "Toby", dog_chip: "981002" });

    out.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  }

  // Lecturas de pluviómetro de ejemplo (últimos ~40 días)
  function seedRain() {
    const rnd = U.seededRandom("rain-seed");
    const out = [];
    [["PAR-001", "Luis"], ["PAR-002", "Luis"], ["PAR-003", "Luis"]].forEach(([pid, op], k) => {
      for (let d = 40; d >= 1; d--) {
        if (rnd() > 0.82) {
          const mm = +(1 + rnd() * 18).toFixed(1);
          out.push({ date: new Date(Date.now() - (d + k) * DAY).toISOString().slice(0, 10), parcel_id: pid, type: "PLUVIOMETRIA", detail: "Lectura de pluviómetro", quantity: mm, unit: "mm", operator: op, origin: "MANUAL" });
        }
      }
    });
    return out;
  }

  // Ventas de ejemplo coherentes con las cosechas (compradores ficticios)
  const DEMO_BUYERS = [
    ["Trufas Demo S.L.", "EMPRESA", "B00000001"],
    ["Conservas Ejemplo S.A.", "EMPRESA", "A00000002"],
    ["Restaurante La Encina (demo)", "RESTAURANTE", ""],
    ["Mercado de la trufa (demo)", "MERCADO", ""],
    ["Cliente particular", "PARTICULAR", ""],
  ];
  const PRICE_RANGE = { EXTRA: [850, 1050], PRIMERA_MAS20: [650, 820], PRIMERA_MENOS20: [500, 650], PEQUENA: [300, 420], TROZOS: [250, 380] };

  function seedSales(harvests) {
    const rnd = U.seededRandom("sales-seed");
    const out = [];
    const today = U.todayISODate();
    const cur = BL.agro.seasonOf(today);
    // Agrupa lo cosechado por campaña y categoría y vende ~85 % (la campaña actual, una parte)
    const groups = {};
    harvests.forEach((h) => { const k = `${h.season}|${h.category}`; (groups[k] = groups[k] || []).push(h); });
    Object.entries(groups).forEach(([k, hs]) => {
      const [season, cat] = k.split("|");
      const total = hs.reduce((a, h) => a + h.weight_g, 0);
      const share = season === cur ? 0.5 : 0.85;
      let remaining = Math.round(total * share);
      const n = season === cur ? 1 : 1 + Math.floor(rnd() * 3);
      hs.sort((a, b) => a.date.localeCompare(b.date));
      for (let i = 0; i < n && remaining > 50; i++) {
        const w = i === n - 1 ? remaining : Math.round(remaining * (0.3 + rnd() * 0.4));
        remaining -= w;
        const base = hs[Math.min(hs.length - 1, Math.floor((i + 1) * hs.length / (n + 1)))];
        let date = new Date(new Date(base.date + "T12:00:00").getTime() + (1 + Math.floor(rnd() * 4)) * DAY).toISOString().slice(0, 10);
        if (date > today) date = today;
        const buyer = DEMO_BUYERS[Math.floor(rnd() * DEMO_BUYERS.length)];
        const [lo, hi] = PRICE_RANGE[cat];
        const price = Math.round((lo + rnd() * (hi - lo)) / 10) * 10;
        out.push({ date, buyer_name: buyer[0], buyer_type: buyer[1], buyer_tax_id: buyer[2], category: cat, weight_g: w, price_eur_kg: price, paid: season !== cur || rnd() > 0.5, invoice_ref: "", notes: "" });
      }
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  function insertSale(sv) {
    state.sale_counter = (state.sale_counter || 0) + 1;
    const rec = {
      id: `SALE-${String(state.sale_counter).padStart(4, "0")}`,
      season: BL.agro.seasonOf(sv.date),
      date: sv.date,
      buyer_name: String(sv.buyer_name).trim(),
      buyer_type: sv.buyer_type || "EMPRESA",
      buyer_tax_id: sv.buyer_tax_id || "",
      category: sv.category,
      weight_g: Math.round(Number(sv.weight_g)),
      price_eur_kg: +Number(sv.price_eur_kg).toFixed(2),
      total_eur: +((Number(sv.weight_g) / 1000) * Number(sv.price_eur_kg)).toFixed(2),
      lot_codes: Array.isArray(sv.lot_codes) ? sv.lot_codes : [],
      invoice_ref: sv.invoice_ref || "",
      paid: !!sv.paid,
      notes: sv.notes || "",
      origin: sv.origin || "MANUAL",
      created_at: new Date().toISOString(),
    };
    state.sales.push(rec);
    return rec;
  }

  // ------------------------------------------------------------------
  // Estado persistente
  // ------------------------------------------------------------------
  let state = null;

  // ------------------------------------------------------------------
  // Usuarios y sesiones (solo demo: en producción los gestiona el backend)
  // ------------------------------------------------------------------
  const USERS_KEY = "bartolink.demo.users.v1";
  const SESSIONS_KEY = "bartolink.demo.sessions.v1";
  const SESSION_DAYS = 30;
  let currentUserId = null;
  let actor = null; // usuario que hace la petición en curso (para firmar anotaciones)

  const readJSON = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignorar */ } };
  const users = () => readJSON(USERS_KEY, []);
  const sessions = () => readJSON(SESSIONS_KEY, {});
  const dataKey = (uid) => `${BL.config.STORAGE_KEY}:${uid}`;
  const hashPwd = (salt, pwd) => BL.auth.sha256(`${salt}:${pwd}`);

  // Cada explotación (org) tiene un ADMINISTRADOR (quien se registra) y TRABAJADORES que él da de alta.
  // Todos comparten los datos de la explotación; el trabajador no ve dinero ni gestiona usuarios.
  const orgOf = (u) => u.org_id || u.id;
  const accountRole = (u) => u.account_role || "ADMIN";
  const isAdmin = (u) => accountRole(u) === "ADMIN";
  const fullName = (u) => `${u.name}${u.surname ? " " + u.surname : ""}`;

  function publicUser(u) {
    const owner = users().find((x) => x.id === orgOf(u)) || u;
    return {
      id: u.id, name: u.name, surname: u.surname || "", email: u.email,
      farm_name: owner.farm_name || u.farm_name || "", role: u.role || "TRUFICULTOR",
      account_role: accountRole(u), org_id: orgOf(u), job: u.job || "", active: u.active !== false,
      must_change_password: !!u.must_change_password, created_at: u.created_at, last_login_at: u.last_login_at || null,
      language: u.language || null,
    };
  }

  function validPassword(pwd) {
    return pwd.length >= 8 && /[A-Za-zÀ-ÿ]/.test(pwd) && /\d/.test(pwd);
  }

  function userFromToken(token) {
    if (!token) return null;
    const sess = sessions()[BL.auth.sha256(token)];
    if (!sess || sess.expires < Date.now()) return null;
    return users().find((u) => u.id === sess.user_id) || null;
  }

  function createSession(userId) {
    const token = BL.auth.randomHex(24);
    const all = sessions();
    // Limpia sesiones caducadas
    Object.keys(all).forEach((k) => { if (all[k].expires < Date.now()) delete all[k]; });
    all[BL.auth.sha256(token)] = { user_id: userId, created: Date.now(), expires: Date.now() + SESSION_DAYS * DAY };
    writeJSON(SESSIONS_KEY, all);
    return token;
  }

  function dropSessionsOf(userId) {
    const all = sessions();
    Object.keys(all).forEach((k) => { if (all[k].user_id === userId) delete all[k]; });
    writeJSON(SESSIONS_KEY, all);
  }

  function useUser(uid) {
    if (currentUserId !== uid) { currentUserId = uid; state = null; }
  }

  function emptyState() {
    return { version: 4, parcels: [], notebook: [], harvests: [], lot_counters: {}, nb_counter: 0, sales: [], sale_counter: 0, rain_seeded: true, dogs: [], dog_events: [], dog_counter: 0, dog_event_counter: 0 };
  }

  function load() {
    try {
      const raw = localStorage.getItem(dataKey(currentUserId));
      if (raw) { state = JSON.parse(raw); migrate(); return; }
    } catch (e) { /* almacenamiento no disponible: se usa memoria */ }
    reset();
  }

  // Añade lo nuevo de la v3 (ventas y pluviómetro) sin tocar lo que el usuario ya ha creado
  // ------------------------------------------------------------------
  // Perros truferos: ficha, cartilla sanitaria y rendimiento
  // ------------------------------------------------------------------
  const DOG_EVENT_TYPES = ["VACUNA", "DESPARASITACION_INT", "DESPARASITACION_EXT", "VETERINARIO", "INCIDENCIA", "TRATAMIENTO", "PESO"];
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

  function seedDogs() {
    const t = U.todayISODate();
    const dogs = [
      { id: "DOG-001", name: "Toby", breed: "Lagotto Romagnolo", sex: "M", birth_date: "2019-04-12", chip: "941000024511230", color: "Marrón", trainer: "Escuela canina Sarrión", notes: "Muy bueno en carrascas jóvenes." },
      { id: "DOG-002", name: "Rocco", breed: "Labrador retriever", sex: "M", birth_date: "2017-02-03", chip: "941000019870087", color: "Negro", trainer: "", notes: "Se cansa antes en días de calor." },
      { id: "DOG-003", name: "Nela", breed: "Mestiza de pointer", sex: "H", birth_date: "2021-09-20", chip: "941000031451455", color: "Blanca y canela", trainer: "Escuela canina Sarrión", notes: "En formación: buena nariz, aún se distrae." },
    ].map((d) => ({ ...d, photo: null, active: true, created_at: new Date().toISOString() }));
    const ev = [];
    const e = (dog_id, type, daysAgo, title, detail, nextIn, extra) => ev.push({ dog_id, type, date: addDays(t, -daysAgo), title, detail: detail || "", next_due: nextIn === null || nextIn === undefined ? null : addDays(t, -daysAgo + nextIn), ...(extra || {}) });
    // Toby: todo al día salvo la desparasitación externa, que vence pronto
    e("DOG-001", "VACUNA", 120, "Rabia", "Clínica veterinaria Mora", 365, { vet: "Clínica veterinaria Mora" });
    e("DOG-001", "VACUNA", 120, "Polivalente (moquillo, parvovirus, hepatitis, leptospira)", "", 365, { vet: "Clínica veterinaria Mora" });
    e("DOG-001", "DESPARASITACION_INT", 40, "Comprimido antiparasitario interno", "", 90);
    e("DOG-001", "DESPARASITACION_EXT", 170, "Collar antiparasitario", "Pulgas, garrapatas y flebotomos", 180);
    e("DOG-001", "PESO", 40, "Control de peso", "", null, { weight_kg: 14.2 });
    // Rocco: vacuna de la rabia vencida y una incidencia
    e("DOG-002", "VACUNA", 380, "Rabia", "", 365, { vet: "Clínica veterinaria Mora" });
    e("DOG-002", "VACUNA", 200, "Leishmaniosis", "", 365);
    e("DOG-002", "DESPARASITACION_INT", 60, "Comprimido antiparasitario interno", "", 90);
    e("DOG-002", "INCIDENCIA", 25, "Corte en almohadilla", "Se cortó con una piedra en El Encinar. Cura con betadine y 3 días de reposo.", null);
    e("DOG-002", "VETERINARIO", 24, "Revisión de la almohadilla", "Cicatriza bien. Puede volver a buscar.", null, { vet: "Clínica veterinaria Mora", cost_eur: 35 });
    e("DOG-002", "PESO", 24, "Control de peso", "", null, { weight_kg: 31.5 });
    // Nela: desparasitación interna vencida
    e("DOG-003", "VACUNA", 300, "Rabia", "", 365);
    e("DOG-003", "VACUNA", 300, "Polivalente (moquillo, parvovirus, hepatitis, leptospira)", "", 365);
    e("DOG-003", "DESPARASITACION_INT", 100, "Comprimido antiparasitario interno", "", 90);
    e("DOG-003", "PESO", 70, "Control de peso", "", null, { weight_kg: 19.8 });
    return { dogs, events: ev.map((x, i) => ({ id: `DEV-${String(i + 1).padStart(4, "0")}`, created_at: new Date().toISOString(), vet: "", cost_eur: null, weight_kg: null, ...x })) };
  }

  function ensureDogs() {
    if (Array.isArray(state.dogs)) return false;
    const demo = state.harvests.some((h) => ["Toby", "Rocco", "Nela"].includes(h.dog_name));
    const seeded = demo ? seedDogs() : { dogs: [], events: [] };
    state.dogs = seeded.dogs;
    state.dog_events = seeded.events;
    state.dog_counter = seeded.dogs.length;
    state.dog_event_counter = seeded.events.length;
    return true;
  }

  function dogReminders(dog) {
    const today = U.todayISODate();
    const soon = addDays(today, 15);
    const latest = {};
    state.dog_events.filter((x) => x.dog_id === dog.id && x.next_due).forEach((x) => {
      const key = x.type === "VACUNA" ? `VACUNA:${norm(x.title)}` : x.type;
      if (!latest[key] || latest[key].date < x.date) latest[key] = x;
    });
    return Object.values(latest).map((x) => ({
      dog_id: dog.id, dog_name: dog.name, event_id: x.id, type: x.type, title: x.title, last_date: x.date, due_date: x.next_due,
      status: x.next_due < today ? "OVERDUE" : x.next_due <= soon ? "DUE_SOON" : "OK",
      days: Math.round((new Date(x.next_due + "T12:00:00") - new Date(today + "T12:00:00")) / DAY),
    })).sort((a, b) => a.due_date.localeCompare(b.due_date));
  }

  function dogPerformance(dog) {
    const mine = state.harvests.filter((h) => norm(h.dog_name || "") === norm(dog.name));
    const bySeason = {};
    mine.forEach((h) => {
      const b = (bySeason[h.season] = bySeason[h.season] || { season: h.season, kg: 0, lots: 0, pieces: 0, extra_kg: 0 });
      b.kg += h.weight_g / 1000; b.lots += 1; b.pieces += Number(h.pieces || 1);
      if (h.category === "EXTRA") b.extra_kg += h.weight_g / 1000;
    });
    return Object.values(bySeason).map((b) => ({ ...b, kg: +b.kg.toFixed(3), extra_kg: +b.extra_kg.toFixed(3) })).sort((a, b) => b.season.localeCompare(a.season));
  }

  function enrichDog(d) {
    const today = U.todayISODate();
    const season = BL.agro.seasonOf(today);
    const perf = dogPerformance(d);
    const weights = state.dog_events.filter((x) => x.dog_id === d.id && x.weight_kg).sort((a, b) => b.date.localeCompare(a.date));
    const reminders = dogReminders(d);
    const age = d.birth_date ? (Date.now() - new Date(d.birth_date + "T12:00:00")) / (365.25 * DAY) : null;
    return {
      ...d, age_years: age === null ? null : +age.toFixed(1),
      last_weight_kg: weights[0] ? weights[0].weight_kg : null,
      reminders, alerts: reminders.filter((r) => r.status !== "OK").length,
      season: perf.find((p) => p.season === season) || { season, kg: 0, lots: 0, pieces: 0, extra_kg: 0 },
      performance: perf,
    };
  }

  function migrate() {
    let changed = false;
    if (!Array.isArray(state.sales)) {
      state.sales = [];
      state.sale_counter = 0;
      seedSales(state.harvests).forEach(insertSale);
      changed = true;
    }
    if (!state.rain_seeded) {
      seedRain().forEach((r) => { if (state.parcels.some((p) => p.id === r.parcel_id)) addNotebook(r); });
      state.rain_seeded = true;
      changed = true;
    }
    if (ensureDogs()) changed = true;
    if (changed) { state.version = 4; save(); }
  }

  function save() {
    try { localStorage.setItem(dataKey(currentUserId), JSON.stringify(state)); } catch (e) { /* ignorar */ }
  }

  function reset() {
    const parcels = seedParcels();
    state = { version: 3, parcels, notebook: seedNotebook(parcels), harvests: [], lot_counters: {}, nb_counter: 5, sales: [], sale_counter: 0, rain_seeded: true };
    seedHarvests().forEach((h) => insertHarvest(h, { silent: true, origin: "MANUAL" }));
    seedRain().forEach((r) => addNotebook(r));
    seedSales(state.harvests).forEach(insertSale);
    ensureDogs();
    save();
  }

  // ------------------------------------------------------------------
  // Modelos de telemetría (deterministas en función del tiempo)
  // ------------------------------------------------------------------
  function dayOfYear(t) {
    const d = new Date(t);
    return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / DAY);
  }

  function noise(key, amp) {
    return (U.seededRandom(key)() - 0.5) * 2 * amp;
  }

  // Valor del modelo para un sensor en el instante t (ms)
  function modelReading(def, t) {
    const now = Date.now();
    const hourIdx = Math.floor(t / HOUR);
    const hourOfDay = new Date(t).getHours() + new Date(t).getMinutes() / 60;
    const diurnal = Math.sin(((hourOfDay - 9) / 24) * 2 * Math.PI); // máx. ~15h

    // Tensión: diente de sierra (secado progresivo y riego/lluvia que lo recupera)
    const phaseNow = Math.min(def.cycle - 0.01, Math.max(0, (-8 - def.target) / def.dry));
    const days = (t - now) / DAY + phaseNow;
    const inCycle = ((days % def.cycle) + def.cycle) % def.cycle;
    let tension = -8 - def.dry * inCycle - 1.2 * diurnal + noise(def.id + "t" + hourIdx, 0.8);
    tension = Math.max(-120, Math.min(-2, tension));

    // Humedades correlacionadas con la tensión
    const h20 = 33 + tension * 0.2 + noise(def.id + "h20" + hourIdx, 0.4);
    const h10 = h20 - 4 - 1.5 * diurnal + noise(def.id + "h10" + hourIdx, 0.6);
    const h30 = h20 + 3.5 + noise(def.id + "h30" + hourIdx, 0.3);

    // Temperaturas estacionales + ciclo diario
    const season = Math.cos((2 * Math.PI * (dayOfYear(t) - 205)) / 365);
    const soilT = 12 + 9 * season + 1.3 * diurnal + def.tOff + noise(def.id + "st" + hourIdx, 0.2);
    const airT = 12 + 10 * season + 6 * diurnal + noise("air" + hourIdx, 0.8);
    const rh = Math.max(20, Math.min(98, 62 - 22 * diurnal - 8 * season + noise("rh" + hourIdx, 4)));

    // Lluvia ocasional (mismos eventos para todos los sensores)
    const rainSeed = U.seededRandom("rain" + Math.floor(t / (6 * HOUR)))();
    const rain = rainSeed > 0.93 ? +(rainSeed * 3).toFixed(1) : 0;

    // ET0 horaria aproximada (reparto diurno de un valor diario estacional)
    const et0Day = 3.4 + 2.6 * season;
    const et0 = Math.max(0, diurnal + 0.2) * et0Day / 7;

    return {
      timestamp: new Date(t).toISOString(),
      tensiometer_kpa: +tension.toFixed(1),
      moisture_10cm_pct: +h10.toFixed(1),
      moisture_20cm_pct: +h20.toFixed(1),
      moisture_30cm_pct: +h30.toFixed(1),
      soil_temp_c: +soilT.toFixed(1),
      ambient_temp_c: +airT.toFixed(1),
      ambient_humidity_pct: Math.round(rh),
      rain_mm: rain,
      et0_mm: +et0.toFixed(2),
    };
  }

  function currentSensor(def) {
    const step = 15 * 60000;
    let t = Math.floor(Date.now() / step) * step;
    if (def.offlineHours) t -= def.offlineHours * HOUR;
    const r = modelReading(def, t);
    // La lectura actual cumple exactamente el valor objetivo del escenario de demo
    if (!def.offlineHours) r.tensiometer_kpa = def.target;
    const parcel = state.parcels.find((p) => p.id === def.parcel_id);
    const reading = { ...r, battery_pct: def.batt };
    const evalRes = BL.agro.evaluate(reading);
    return {
      sensor_id: def.id,
      dev_eui: def.dev_eui,
      parcel_id: def.parcel_id,
      parcel_name: parcel ? parcel.name : "–",
      municipality: parcel ? parcel.municipality : "–",
      sector_id: def.sector,
      location: { lat: def.at[0], lng: def.at[1] },
      network: { rssi: -92 - Math.round(U.seededRandom(def.id)() * 20), snr: +(4 + U.seededRandom(def.id + "s")() * 6).toFixed(1), gateway: "GW-SARRION-01" },
      ...reading,
      status: evalRes.status,
      alerts: evalRes.alerts,
    };
  }

  function sensorsForParcel(parcelId) {
    return SENSOR_DEFS.filter((d) => d.parcel_id === parcelId && state.parcels.some((p) => p.id === d.parcel_id)).map(currentSensor);
  }

  // ------------------------------------------------------------------
  // Clima
  // ------------------------------------------------------------------
  const weatherCache = {};

  async function weather(lat, lng) {
    const key = `${(+lat).toFixed(2)},${(+lng).toFixed(2)}`;
    const cached = weatherCache[key];
    if (cached && Date.now() - cached.at < 15 * 60000) return cached.data;

    let data = null;
    if (BL.config.WEATHER_USE_OPEN_METEO_IN_DEMO) {
      try { data = await openMeteo(lat, lng); } catch (e) { data = null; }
    }
    if (!data) data = simulatedWeather(lat, lng);
    weatherCache[key] = { at: Date.now(), data };
    return data;
  }

  async function openMeteo(lat, lng) {
    const params = new URLSearchParams({
      latitude: lat, longitude: lng, timezone: "Europe/Madrid", forecast_days: "7",
      current: "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration",
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(`${BL.config.OPEN_METEO_URL}?${params}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) throw new Error("open-meteo");
    const j = await resp.json();
    return {
      source: "open-meteo",
      location: { lat: +lat, lng: +lng },
      current: {
        temp_c: j.current.temperature_2m,
        humidity_pct: j.current.relative_humidity_2m,
        precipitation_mm: j.current.precipitation,
        wind_kmh: j.current.wind_speed_10m,
        weather_code: j.current.weather_code,
      },
      daily: j.daily.time.map((date, i) => ({
        date,
        t_max: j.daily.temperature_2m_max[i],
        t_min: j.daily.temperature_2m_min[i],
        precip_mm: j.daily.precipitation_sum[i] || 0,
        precip_prob: j.daily.precipitation_probability_max ? j.daily.precipitation_probability_max[i] : null,
        et0_mm: j.daily.et0_fao_evapotranspiration[i] || 0,
        weather_code: j.daily.weather_code[i],
      })),
      fetched_at: new Date().toISOString(),
    };
  }

  function simulatedWeather(lat, lng) {
    const today = new Date();
    const season = Math.cos((2 * Math.PI * (dayOfYear(today) - 205)) / 365);
    const daily = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(today.getTime() + i * DAY).toISOString().slice(0, 10);
      const r = U.seededRandom(`${date}${(+lat).toFixed(1)}${(+lng).toFixed(1)}`);
      const rainy = r() > 0.72;
      const tmax = 17 + 11 * season + (r() - 0.5) * 5;
      daily.push({
        date,
        t_max: +tmax.toFixed(1),
        t_min: +(tmax - 10 - r() * 4).toFixed(1),
        precip_mm: rainy ? +(r() * 9).toFixed(1) : 0,
        precip_prob: rainy ? Math.round(55 + r() * 40) : Math.round(r() * 25),
        et0_mm: +Math.max(0.4, 3.4 + 2.6 * season + (r() - 0.5)).toFixed(1),
        weather_code: rainy ? 61 : [0, 1, 2, 3][Math.floor(r() * 4)],
      });
    }
    const def = SENSOR_DEFS[0];
    const now = modelReading(def, Date.now());
    return {
      source: "simulated",
      location: { lat: +lat, lng: +lng },
      current: { temp_c: now.ambient_temp_c, humidity_pct: now.ambient_humidity_pct, precipitation_mm: now.rain_mm, wind_kmh: 9, weather_code: daily[0].weather_code },
      daily,
      fetched_at: new Date().toISOString(),
    };
  }

  // ------------------------------------------------------------------
  // Lógica de negocio
  // ------------------------------------------------------------------
  function parcelLabel(p) {
    return `${p.name} (${p.municipality} · Pol. ${p.sigpac.polygon} - Parc. ${p.sigpac.parcel})`;
  }

  function enrichParcel(p) {
    const sensors = sensorsForParcel(p.id);
    const season = BL.agro.seasonOf(U.todayISODate());
    const seasonKg = state.harvests.filter((h) => h.parcel_id === p.id && h.season === season).reduce((s, h) => s + h.weight_g, 0) / 1000;
    return {
      ...p,
      label: parcelLabel(p),
      centroid: U.centroid(p.coords),
      sensor_count: sensors.length,
      status: BL.agro.parcelStatus(sensors),
      season_kg: +seasonKg.toFixed(3),
    };
  }

  function nextLotCode(season) {
    const start = season.slice(0, 4);
    state.lot_counters[start] = (state.lot_counters[start] || 0) + 1;
    return `${BL.config.LOT_PREFIX}-${start}-${BL.config.LOT_REGION}-${String(state.lot_counters[start]).padStart(4, "0")}`;
  }

  function addNotebook(entry) {
    state.nb_counter = (state.nb_counter || 0) + 1;
    const row = { id: `NB-${String(state.nb_counter).padStart(4, "0")}`, created_at: new Date().toISOString(), product: "", dose: "", quantity: null, unit: "", operator: "", origin: "MANUAL", ...entry };
    if (actor && entry.origin !== "SISTEMA") {
      row.created_by = actor.id;
      row.created_by_name = fullName(actor);
      if (!row.operator) row.operator = fullName(actor);
    }
    state.notebook.push(row);
    return row;
  }

  function avgParcelTension(parcelId) {
    const s = sensorsForParcel(parcelId).filter((x) => x.status !== "OFFLINE");
    if (!s.length) return null;
    return +(s.reduce((a, b) => a + b.tensiometer_kpa, 0) / s.length).toFixed(1);
  }

  function insertHarvest(h, { silent, origin } = {}) {
    const season = BL.agro.seasonOf(h.date);
    const lot = nextLotCode(season);
    const parcel = state.parcels.find((p) => p.id === h.parcel_id);
    const record = {
      lot_code: lot,
      season,
      date: h.date,
      parcel_id: h.parcel_id,
      parcel_label: parcel ? parcelLabel(parcel) : h.parcel_id,
      category: h.category,
      weight_g: Number(h.weight_g),
      pieces: Number(h.pieces || 1),
      dog_name: h.dog_name,
      dog_chip: h.dog_chip || "",
      canifado_ok: h.canifado_ok !== false,
      hole_filled_ok: h.hole_filled_ok !== false,
      soil_tension_kpa: avgParcelTension(h.parcel_id),
      water_saving_pct: parcel && parcel.stats ? parcel.stats.water_saving_pct : null,
      is_igp: parcel ? parcel.is_igp : false,
      notes: h.notes || "",
      in_season: BL.agro.isInSeason(h.date),
      created_at: new Date().toISOString(),
    };
    state.harvests.push(record);
    addNotebook({
      date: h.date, parcel_id: h.parcel_id, type: "COSECHA",
      detail: `Lote ${lot} · ${BL.agro.categoryLabel(h.category)} · ${Number(h.pieces || 1)} piezas · perro ${h.dog_name}`,
      quantity: Number(h.weight_g), unit: "g", origin: origin || "MANUAL", operator: h.operator || "",
    });
    if (!silent) save();
    return record;
  }

  // ------------------------------------------------------------------
  // Asistente (reglas de demo; en "live" lo hará un modelo de IA en el backend)
  // ------------------------------------------------------------------
  function norm(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function findParcelInText(text) {
    const t = norm(text);
    return state.parcels.find((p) => t.includes(norm(p.name)) || t.includes(norm(p.municipality)));
  }

  function parseDictation(text) {
    const t = norm(text);
    const parcel = findParcelInText(text);
    const types = [
      ["PLUVIOMETRIA", /(pluviometro|llovid|lluvia|ha caido|han caido|l\/m2|litros por metro)/],
      ["RIEGO", /(riego|regad|regue|regar|microaspersion|goteo)/],
      ["FITOSANITARIO", /(azufre|tratamiento|fitosanitario|fungicida|oidio|sulfat)/],
      ["NIDOS", /(nido|espora|inocul)/],
      ["LABOREO", /(grada|labr|labor de suelo|cultivador|pase)/],
      ["PODA", /(poda|pode)/],
      ["ACOLCHADO", /(acolchad|mulch|paja|sombre)/],
    ];
    const type = (types.find(([, re]) => re.test(t)) || ["OTRA"])[0];
    const qty = t.match(/(\d+(?:[.,]\d+)?)\s*(minutos|min|mm|kg|litros|l\/m2|l|horas|h|g|gramos)(?![a-z])/);
    let quantity = null, unit = "";
    if (qty) {
      quantity = Number(qty[1].replace(",", "."));
      unit = { minutos: "min", min: "min", mm: "mm", kg: "kg", litros: "L", "l/m2": "mm", l: "L", horas: "h", h: "h", g: "g", gramos: "g" }[qty[2]];
    }
    if (type === "PLUVIOMETRIA") {
      // En un pluviómetro 1 litro por m² = 1 mm
      if (!qty) { const n = t.match(/(\d+(?:[.,]\d+)?)/); if (n) quantity = Number(n[1].replace(",", ".")); }
      unit = "mm";
      const p = findParcelInText(text);
      return { date: U.todayISODate(), parcel_id: p ? p.id : null, type, detail: `Lectura de pluviómetro${quantity !== null ? `: ${String(quantity).replace(".", ",")} mm` : ""}`, product: "", dose: "", quantity, unit, origin: "VOZ" };
    }
    const detail = text.replace(/^\s*(anota|apunta|registra|apuntar|anotar)\s*(que)?\s*:?\s*/i, "").trim();
    const doseM = text.match(/(\d+(?:[.,]\d+)?)\s*(%|g\/l|ml\/l|kg\/ha|l\/ha)/i);
    const products = [["azufre", "Azufre"], ["cobre", "Cobre"], ["turba", "Turba"], ["sustrato", "Sustrato inoculado"], ["espora", "Esporas de T. melanosporum"], ["paja", "Paja de cereal"]];
    const prod = products.find(([k]) => t.includes(k));
    return {
      date: U.todayISODate(), parcel_id: parcel ? parcel.id : null, type,
      detail: detail.charAt(0).toUpperCase() + detail.slice(1),
      product: prod ? prod[1] : "", dose: doseM ? `${doseM[1]} ${doseM[2]}`.replace(" %", " %") : "",
      quantity, unit, origin: "VOZ",
    };
  }

  function parseSale(text) {
    const t = norm(text);
    const cats = [["PEQUENA", /pequen/], ["TROZOS", /trozo/], ["PRIMERA_MENOS20", /primera.*(menor|menos|10|pequena)/], ["PRIMERA_MAS20", /primera/], ["EXTRA", /extra/]];
    const cat = (cats.find(([, re]) => re.test(t)) || [null])[0];
    let weight_g = null;
    const w = t.match(/(\d+(?:[.,]\d+)?)\s*(kg|kilos?|kilogramos?|gramos?|gr|g)(?![a-z])/);
    if (w) weight_g = Math.round(Number(w[1].replace(",", ".")) * (/^k/.test(w[2]) ? 1000 : 1));
    let price = null;
    const pk = t.match(/(\d+(?:[.,]\d+)?)\s*(?:€|euros?)\s*(?:el|por|al|\/)\s*(?:kg|kilo)/);
    if (pk) price = Number(pk[1].replace(",", "."));
    else {
      const tot = t.match(/(?:por|total(?: de)?)\s*(\d+(?:[.,]\d+)?)\s*(?:€|euros?)/) || t.match(/(\d+(?:[.,]\d+)?)\s*(?:€|euros?)/);
      if (tot && weight_g) price = +(Number(tot[1].replace(",", ".")) / (weight_g / 1000)).toFixed(2);
    }
    let buyer = "";
    const b = text.match(/\b(?:a|para)\s+([A-ZÁÉÍÓÚÑ][^\s,]*(?:\s+(?:de|del|la|las|los|el|y|[A-ZÁÉÍÓÚÑ0-9][^\s,]*))*)/);
    if (b) buyer = b[1].replace(/\s+(de|del|la|las|los|el|y)$/i, "").trim();
    const known = (state.sales || []).find((x) => buyer && norm(x.buyer_name).startsWith(norm(buyer)));
    return {
      date: U.todayISODate(), buyer_name: known ? known.buyer_name : buyer, buyer_type: known ? known.buyer_type : (/(restaurante|bar|hotel)/.test(norm(buyer)) ? "RESTAURANTE" : "EMPRESA"),
      buyer_tax_id: known ? known.buyer_tax_id : "", category: cat, weight_g, price_eur_kg: price, paid: /(cobrad|pagad|al contado)/.test(t), origin: "ASISTENTE_IA",
    };
  }

  async function assistant(payload, ctx = {}) {
    const msg = payload.message || "";
    const t = norm(msg);
    const simple = payload.level !== "tecnico";
    const parcels = state.parcels;
    const allSensors = SENSOR_DEFS.filter((d) => parcels.some((p) => p.id === d.parcel_id)).map(currentSensor);
    const focusParcel = findParcelInText(msg);
    const res = { reply: "", recommended_actions: [], detected_pathology: null, proposed_entry: null, engine: "demo-rules", timestamp: new Date().toISOString() };

    // 1) Imagen adjunta
    if (payload.image_base64) {
      res.detected_pathology = "Compatible con oídio (Erysiphe alphitoides)";
      res.reply = simple
        ? "**Resultado de la foto (DEMO · simulado):** las hojas muestran un polvillo blanco que parece **oídio**, un hongo habitual en carrascas.\n\nNo es grave para la trufa si se controla a tiempo."
        : "**Análisis de imagen (DEMO · resultado simulado):** micelio blanquecino pulverulento en haz/envés foliar, compatible con *Erysiphe alphitoides* (oídio). No se aprecian chancros en corteza ni síntomas de asfixia radicular.\n\nEn producción, este diagnóstico lo hará el modelo de visión del backend y deberá confirmarlo un técnico.";
      res.recommended_actions = ["Tratar con azufre al atardecer, a dosis baja", "Mejorar la aireación de la copa con poda ligera", "Anotar el tratamiento en el cuaderno"];
      return res;
    }

    // 2a) Venta de trufa (solo el administrador gestiona ventas)
    if (!ctx.admin && /(vend[ií]|vendid|venta|precio|ingres|cobr|factur)/.test(t)) {
      res.reply = "Las **ventas, precios e ingresos** solo los gestiona el administrador de la explotación. Yo te puedo ayudar con el riego, el tiempo, las labores y la cosecha.";
      return res;
    }
    if (/(vend[ií]|vendid|venta|he vendido)/.test(t) && /\d/.test(t)) {
      const sale = parseSale(msg);
      res.proposed_sale = sale;
      const total = sale.weight_g && sale.price_eur_kg ? (sale.weight_g / 1000) * sale.price_eur_kg : null;
      res.reply = `He preparado esta venta:\n- **Comprador:** ${sale.buyer_name || "(indica el comprador)"}\n- **Categoría:** ${sale.category ? BL.agro.categoryLabel(sale.category) : "(elige la categoría)"}\n- **Cantidad:** ${sale.weight_g ? U.num(sale.weight_g / 1000, 3) + " kg" : "(indica los kilos)"}\n- **Precio:** ${sale.price_eur_kg ? U.num(sale.price_eur_kg, 2) + " €/kg" : "(indica el precio)"}${total ? `\n- **Total:** ${U.num(total, 2)} €` : ""}\n\nRevísala y pulsa **Guardar venta**.`;
      return res;
    }

    // 2b) Lectura de pluviómetro ("han caído 12 litros en Sarrión", "anota 8 mm en el pluviómetro de La Trufeda")
    if (/(pluviometro|han caido|ha caido|ha llovido|han llovido|l\/m2|litros por metro)/.test(t) && /\d/.test(t)) {
      const entry = parseDictation(msg.replace(/^\s*(anota|apunta|registra)\s*/i, "anota pluviómetro "));
      entry.type = "PLUVIOMETRIA";
      res.proposed_entry = entry;
      const p = parcels.find((x) => x.id === entry.parcel_id);
      res.reply = `Apunto esta **lectura del pluviómetro**:\n- **Parcela:** ${p ? p.name : "(elige la parcela)"}\n- **Lluvia:** ${entry.quantity !== null ? U.num(entry.quantity) + " mm (L/m²)" : "(indica los litros)"}\n- **Fecha:** hoy\n\nPulsa **Guardar en el cuaderno** y aparecerá en el calendario y en Clima.`;
      return res;
    }

    // 2) Dictado al cuaderno
    if (/^\s*(anota|apunta|registra|anotar|apuntar)\b/.test(t)) {
      const entry = parseDictation(msg);
      res.proposed_entry = entry;
      const p = parcels.find((x) => x.id === entry.parcel_id);
      const lt = BL.agro.laborType(entry.type);
      res.reply = `He preparado esta anotación para el cuaderno:\n- **Labor:** ${lt.label}\n- **Parcela:** ${p ? p.name : "(elige la parcela)"}\n- **Detalle:** ${entry.detail}${entry.product ? `\n- **Producto:** ${entry.product}` : ""}${entry.dose ? `\n- **Dosis:** ${entry.dose}` : ""}${entry.quantity ? `\n- **Cantidad:** ${entry.quantity} ${entry.unit}` : ""}\n\nRevísala y pulsa **Guardar en el cuaderno**.`;
      return res;
    }

    // 3) Riego / estado hídrico
    if (/(riego|regar|riega|agua|seco|sequia|tension|estres|humedad)/.test(t)) {
      const scope = focusParcel ? allSensors.filter((s) => s.parcel_id === focusParcel.id) : allSensors;
      const crit = scope.filter((s) => s.status === "CRITICAL");
      const warn = scope.filter((s) => s.status === "WARNING");
      let rainNext = 0;
      try {
        const p0 = focusParcel || parcels[0];
        const c = U.centroid(p0.coords);
        const w = await weather(c[0], c[1]);
        rainNext = w.daily.slice(0, 3).reduce((a, d) => a + d.precip_mm, 0);
      } catch (e) { /* sin clima */ }

      const lines = [];
      if (!crit.length && !warn.length) {
        lines.push(simple ? "**No hace falta regar ahora.** Todos los sensores dicen que el suelo está en su punto." : "Todos los sensores están en rango óptimo (0 a -30 kPa). No se requiere riego.");
      } else {
        crit.forEach((s) => lines.push(simple
          ? `- **${s.parcel_name}, sector ${s.sector_id}: regar hoy.** El suelo está muy seco.`
          : `- **${s.parcel_name} · ${s.sector_id}** (${s.sensor_id}): ${s.tensiometer_kpa} kPa < -80 kPa → riego de socorro 15-20 mm nocturno.`));
        warn.forEach((s) => lines.push(simple
          ? `- **${s.parcel_name}, sector ${s.sector_id}:** regar en 1-2 días.`
          : `- **${s.parcel_name} · ${s.sector_id}** (${s.sensor_id}): ${s.tensiometer_kpa} kPa, estrés moderado → turno de riego en 24 h.`));
      }
      if (rainNext >= 5) lines.push(`\nSe esperan unos **${U.num(rainNext)} mm de lluvia** en los próximos 3 días: puedes reducir el riego.`);
      else lines.push(`\nNo se espera lluvia relevante en los próximos 3 días (${U.num(rainNext)} mm).`);
      res.reply = lines.join("\n");
      crit.forEach((s) => res.recommended_actions.push(`Regar ${s.parcel_name} (${s.sector_id}) esta noche, 45 min por microaspersión`));
      warn.forEach((s) => res.recommended_actions.push(`Programar riego en ${s.parcel_name} (${s.sector_id}) en 24 h`));
      return res;
    }

    // 4) Clima
    if (/(clima|tiempo|llover|lluvia|llueve|helada|temperatura|calor|frio|viento|prevision)/.test(t)) {
      const p0 = focusParcel || parcels[0];
      const c = U.centroid(p0.coords);
      const w = await weather(c[0], c[1]);
      const rain = w.daily.reduce((a, d) => a + d.precip_mm, 0);
      const et0 = w.daily.reduce((a, d) => a + d.et0_mm, 0);
      const frost = w.daily.filter((d) => d.t_min <= 0);
      res.reply = `**Previsión para ${p0.municipality} (7 días)${w.source === "simulated" ? " · simulada" : ""}:**\n- Ahora: ${U.num(w.current.temp_c)} ºC y ${Math.round(w.current.humidity_pct)} % de humedad.\n- Lluvia total prevista: **${U.num(rain)} mm**.\n- Evaporación del suelo (ET₀): **${U.num(et0)} mm**.\n${frost.length ? `- Posibles **heladas** el ${frost.map((d) => U.fmtDate(d.date, { weekday: "long" })).join(", ")}.` : "- Sin heladas previstas."}\n\n${rain >= et0 ? "La lluvia cubrirá lo que pierde el suelo." : `Faltarán unos **${U.num(et0 - rain)} mm** de agua: vigila los sensores.`}`;
      return res;
    }

    // 5) Cosecha / producción
    if (/(cosecha|kilos|kg|produccion|recolec|lote|trufas? cogid|cuanto he)/.test(t)) {
      const season = BL.agro.seasonOf(U.todayISODate());
      const hs = state.harvests.filter((h) => h.season === season);
      const kg = hs.reduce((a, h) => a + h.weight_g, 0) / 1000;
      const byParcel = {};
      hs.forEach((h) => { byParcel[h.parcel_id] = (byParcel[h.parcel_id] || 0) + h.weight_g; });
      res.reply = `**Campaña ${season}:** llevas **${U.num(kg, 2)} kg** en ${hs.length} lotes registrados.\n` +
        Object.entries(byParcel).map(([pid, g]) => `- ${(parcels.find((p) => p.id === pid) || {}).name || pid}: ${U.num(g / 1000, 2)} kg`).join("\n");
      const ss = ctx.admin ? (state.sales || []).filter((x) => x.season === season) : [];
      if (ss.length) {
        const skg = ss.reduce((a, x) => a + x.weight_g, 0) / 1000;
        const rev = ss.reduce((a, x) => a + x.total_eur, 0);
        res.reply += `\n\n**Ventas:** ${U.num(skg, 2)} kg por **${U.num(rev, 2)} €** (${U.num(rev / skg, 0)} €/kg de media). Te quedan unos **${U.num(Math.max(0, kg - skg), 2)} kg** sin vender.`;
      }
      res.recommended_actions = ["Ver gráficas en Cosecha y ventas", "Preparar la declaración anual de producción"];
      return res;
    }

    // 6) Enfermedades
    if (/(enfermedad|plaga|oidio|hongo|hoja|blanco|bicho|insecto|mosca|escarabajo|jabali)/.test(t)) {
      res.reply = simple
        ? "Lo más habitual en carrascas truferas:\n- **Oídio:** polvillo blanco en las hojas. Se trata con azufre.\n- **Mosca de la trufa / escarabajos:** dañan la trufa madura.\n- **Jabalíes:** levantan la tierra buscando trufa.\n\nSi me mandas **una foto** de la hoja o del árbol te digo qué parece."
        : "Principales problemas sanitarios en plantación trufera:\n- *Erysiphe alphitoides* (oídio) en *Quercus*: favorecido por HR > 75 %.\n- *Suillia* spp. (mosca de la trufa) y *Leiodes cinnamomeus* (escarabajo): daño en ascocarpos.\n- Competencia de hongos no deseados en el quemado.\n\nAdjunta una imagen para un prediagnóstico.";
      return res;
    }

    // 7) Resumen general / estado
    if (/(como esta|como van|estado|resumen|parcela|sensor|alerta|que tal)/.test(t)) {
      const scope = focusParcel ? [focusParcel] : parcels;
      const lines = scope.map((p) => {
        const ss = allSensors.filter((s) => s.parcel_id === p.id);
        if (!ss.length) return `- **${p.name}:** sin sensores instalados.`;
        const st = BL.agro.STATUS[BL.agro.parcelStatus(ss)];
        return `- **${p.name}** (${p.municipality}): ${simple ? st.plain : st.label} · ${ss.length} sensores`;
      });
      const offline = allSensors.filter((s) => s.status === "OFFLINE");
      const lowBatt = allSensors.filter((s) => s.battery_pct < BL.agro.THRESHOLDS.battery_low_pct);
      if (offline.length) lines.push(`\n⚠️ Sin señal: ${offline.map((s) => s.sensor_id).join(", ")}.`);
      if (lowBatt.length) lines.push(`🔋 Batería baja: ${lowBatt.map((s) => s.sensor_id).join(", ")}.`);
      res.reply = `**Estado de tus parcelas:**\n${lines.join("\n")}`;
      return res;
    }

    // 8) Ayuda
    res.reply = "Puedo ayudarte con:\n- **Riego:** \"¿Tengo que regar hoy?\"\n- **Clima:** \"¿Va a llover esta semana en Sarrión?\"\n- **Estado:** \"¿Cómo están mis parcelas?\"\n- **Cosecha:** \"¿Cuántos kilos llevo esta campaña?\"\n- **Cuaderno:** \"Anota riego de 30 minutos en La Trufeda\"\n- **Lluvia:** \"Han caído 12 litros en el pluviómetro de El Encinar\"\n- **Ventas:** \"Vendí 1,5 kg de extra a Trufas Demo a 900 euros el kilo\"\n- **Fotos:** adjunta una foto de hojas o trufas para un prediagnóstico.";
    return res;
  }

  // ------------------------------------------------------------------
  // Enrutador REST
  // ------------------------------------------------------------------
  const ok = (body, status = 200) => ({ status, body });
  const fail = (status, error, extra) => ({ status, body: { error, ...(extra || {}) } });

  function required(body, fields) {
    const missing = fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === "");
    return missing.length ? fail(422, `Faltan campos obligatorios: ${missing.join(", ")}`, { fields: missing }) : null;
  }

  const routes = [
    // ---------------- Cuenta de usuario ----------------
    ["POST", /^\/auth\/register$/, (m, q, body) => {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const pwd = String(body.password || "");
      if (!name) return fail(422, "Escribe tu nombre", { field: "name" });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(422, "El email no es válido", { field: "email" });
      if (pwd.length < 8 || !/[A-Za-zÀ-ÿ]/.test(pwd) || !/\d/.test(pwd)) return fail(422, "La contraseña debe tener al menos 8 caracteres, con letras y números", { field: "password" });
      if (!body.accept_terms) return fail(422, "Debes aceptar las condiciones de uso y la política de privacidad", { field: "accept_terms" });
      const list = users();
      if (list.some((u) => u.email === email)) return fail(409, "Ya existe una cuenta con ese email. Inicia sesión.", { field: "email" });
      const salt = BL.auth.randomHex(12);
      const u = {
        id: `USR-${BL.auth.randomHex(5)}`, name, surname: String(body.surname || "").trim(), email,
        farm_name: String(body.farm_name || "").trim(), role: body.role === "TECNICO" ? "TECNICO" : "TRUFICULTOR",
        account_role: "ADMIN", active: true, language: body.language || null,
        salt, password_hash: hashPwd(salt, pwd), created_at: new Date().toISOString(), last_login_at: new Date().toISOString(),
      };
      u.org_id = u.id;
      // Datos de la explotación del nuevo usuario
      let initial = null;
      try {
        const legacy = localStorage.getItem(BL.config.STORAGE_KEY);
        if (!list.length && legacy) { initial = legacy; localStorage.removeItem(BL.config.STORAGE_KEY); } // conserva la demo anterior para el primer usuario
      } catch (e) { /* ignorar */ }
      list.push(u);
      writeJSON(USERS_KEY, list);
      useUser(u.id);
      if (initial) { try { localStorage.setItem(dataKey(u.id), initial); } catch (e) { /* ignorar */ } state = null; load(); }
      else if (body.demo_data === false) { state = emptyState(); save(); }
      else { reset(); }
      return ok({ token: createSession(u.id), user: publicUser(u) }, 201);
    }],

    ["POST", /^\/auth\/login$/, (m, q, body) => {
      const email = String(body.email || "").trim().toLowerCase();
      const u = users().find((x) => x.email === email);
      if (!u || hashPwd(u.salt, String(body.password || "")) !== u.password_hash) return fail(401, "Email o contraseña incorrectos");
      if (u.active === false) return fail(403, "Tu acceso a esta explotación está desactivado. Habla con el administrador.");
      const list = users();
      const me = list.find((x) => x.id === u.id);
      me.last_login_at = new Date().toISOString();
      writeJSON(USERS_KEY, list);
      useUser(orgOf(u));
      return ok({ token: createSession(u.id), user: publicUser(me) });
    }],

    ["POST", /^\/auth\/forgot-password$/, () => ok({ sent: true, message: "Si el email está registrado, recibirás un enlace para crear una contraseña nueva." }, 202)],

    ["GET", /^\/auth\/me$/, (m, q, b, ctx) => ok({ user: publicUser(ctx.user) })],

    ["PATCH", /^\/auth\/me$/, (m, q, body, ctx) => {
      const list = users();
      const me = list.find((x) => x.id === ctx.user.id);
      if (body.language !== undefined) me.language = ["es", "en", "fr", "it"].includes(body.language) ? body.language : null;
      writeJSON(USERS_KEY, list);
      return ok({ user: publicUser(me) });
    }],

    ["POST", /^\/auth\/change-password$/, (m, q, body, ctx) => {
      const list = users();
      const me = list.find((x) => x.id === ctx.user.id);
      if (!me.must_change_password && hashPwd(me.salt, String(body.current_password || "")) !== me.password_hash) return fail(401, "La contraseña actual no es correcta", { field: "current_password" });
      const pwd = String(body.new_password || "");
      if (!validPassword(pwd)) return fail(422, "La contraseña debe tener al menos 8 caracteres, con letras y números", { field: "new_password" });
      me.salt = BL.auth.randomHex(12);
      me.password_hash = hashPwd(me.salt, pwd);
      me.must_change_password = false;
      writeJSON(USERS_KEY, list);
      return ok({ user: publicUser(me) });
    }],

    // ---------------- Equipo de la explotación (solo administrador) ----------------
    ["GET", /^\/team$/, (m, q, b, ctx) => {
      const org = orgOf(ctx.user);
      const members = users().filter((u) => orgOf(u) === org).map(publicUser)
        .sort((a, b) => (a.account_role === "ADMIN" ? -1 : 1) - (b.account_role === "ADMIN" ? -1 : 1) || a.name.localeCompare(b.name));
      return ok({ members });
    }],

    ["POST", /^\/team$/, (m, q, body, ctx) => {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const pwd = String(body.password || "");
      if (!name) return fail(422, "Escribe el nombre del trabajador", { field: "name" });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(422, "El email no es válido", { field: "email" });
      if (!validPassword(pwd)) return fail(422, "La contraseña provisional debe tener al menos 8 caracteres, con letras y números", { field: "password" });
      const list = users();
      if (list.some((u) => u.email === email)) return fail(409, "Ya existe una cuenta con ese email", { field: "email" });
      const salt = BL.auth.randomHex(12);
      const w = {
        id: `USR-${BL.auth.randomHex(5)}`, name, surname: String(body.surname || "").trim(), email,
        role: "TRUFICULTOR", account_role: "WORKER", org_id: orgOf(ctx.user), job: String(body.job || "").trim(),
        active: true, must_change_password: true, created_by: ctx.user.id,
        salt, password_hash: hashPwd(salt, pwd), created_at: new Date().toISOString(), last_login_at: null,
      };
      list.push(w);
      writeJSON(USERS_KEY, list);
      return ok({ member: publicUser(w) }, 201);
    }],

    ["PATCH", /^\/team\/([^/]+)$/, (m, q, body, ctx) => {
      const id = decodeURIComponent(m[1]);
      const list = users();
      const w = list.find((u) => u.id === id && orgOf(u) === orgOf(ctx.user));
      if (!w) return fail(404, "Esa persona no pertenece a tu explotación");
      if (w.id === ctx.user.id && body.active === false) return fail(409, "No puedes desactivar tu propia cuenta");
      if (body.name !== undefined && String(body.name).trim()) w.name = String(body.name).trim();
      if (body.surname !== undefined) w.surname = String(body.surname || "").trim();
      if (body.job !== undefined) w.job = String(body.job || "").trim();
      if (body.active !== undefined && accountRole(w) === "WORKER") w.active = !!body.active;
      if (body.password !== undefined) {
        const pwd = String(body.password || "");
        if (!validPassword(pwd)) return fail(422, "La contraseña provisional debe tener al menos 8 caracteres, con letras y números", { field: "password" });
        w.salt = BL.auth.randomHex(12);
        w.password_hash = hashPwd(w.salt, pwd);
        w.must_change_password = true;
      }
      writeJSON(USERS_KEY, list);
      if (w.active === false || body.password !== undefined) dropSessionsOf(w.id);
      return ok({ member: publicUser(w) });
    }],

    ["DELETE", /^\/team\/([^/]+)$/, (m, q, b, ctx) => {
      const id = decodeURIComponent(m[1]);
      const list = users();
      const w = list.find((u) => u.id === id && orgOf(u) === orgOf(ctx.user));
      if (!w) return fail(404, "Esa persona no pertenece a tu explotación");
      if (accountRole(w) === "ADMIN") return fail(409, "No se puede quitar al administrador de la explotación");
      writeJSON(USERS_KEY, list.filter((u) => u.id !== id));
      dropSessionsOf(id);
      return ok(null, 204);
    }],

    ["POST", /^\/auth\/logout$/, (m, q, b, ctx) => {
      const all = sessions();
      delete all[BL.auth.sha256(ctx.token)];
      writeJSON(SESSIONS_KEY, all);
      return ok(null, 204);
    }],

    ["GET", /^\/health$/, () => ok({ status: "ok", mode: "demo", version: BL.config.APP_VERSION, lorawan: { network_server: "ChirpStack (simulado)", gateways_online: 1 }, time: new Date().toISOString() })],

    ["GET", /^\/parcels$/, () => ok({ parcels: state.parcels.map(enrichParcel) })],

    ["POST", /^\/parcels$/, (m, q, body) => {
      const err = required(body, ["name", "municipality", "sigpac_polygon", "sigpac_parcel", "coords"]);
      if (err) return err;
      const rings = U.rings(body.coords);
      if (!rings.length || rings.some((r) => !Array.isArray(r) || r.length < 3)) return fail(422, "El contorno de la parcela necesita al menos 3 puntos");
      const recintos = Array.isArray(body.sigpac_recintos) ? body.sigpac_recintos : [];
      if (recintos.length) {
        const used = state.parcels.find((p) => p.sigpac && (p.sigpac.recintos || []).some((r) => recintos.some((x) => x.ref === r.ref)));
        if (used) return fail(409, `Alguno de esos recintos SIGPAC ya está dado de alta en la parcela "${used.name}"`);
      } else {
        const dup = state.parcels.find((p) => norm(p.municipality) === norm(body.municipality) && p.sigpac.polygon === Number(body.sigpac_polygon) && p.sigpac.parcel === Number(body.sigpac_parcel) && !(p.sigpac.recintos || []).length);
        if (dup) return fail(409, `Ya existe una parcela con ese polígono y parcela SIGPAC en ${body.municipality} (${dup.name})`);
      }
      const id = `PAR-${String(state.parcels.length + 1).padStart(3, "0")}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
      const officialHa = recintos.reduce((a, r) => a + (Number(r.superficie_ha) || 0), 0);
      const p = {
        id, name: body.name.trim(), municipality: body.municipality.trim(), province: "Teruel",
        sigpac: {
          polygon: Number(body.sigpac_polygon), parcel: Number(body.sigpac_parcel), enclosure: Number(body.sigpac_enclosure || 1),
          provincia: recintos[0] ? recintos[0].provincia : null, municipio_code: recintos[0] ? recintos[0].municipio : null,
          source: recintos.length ? "SIGPAC" : "MANUAL",
          recintos: recintos.map((r) => ({ ref: r.ref, poligono: r.poligono, parcela: r.parcela, recinto: r.recinto, superficie_ha: r.superficie_ha, uso_sigpac: r.uso_sigpac, uso_descripcion: r.uso_descripcion, pendiente_media: r.pendiente_media, coef_regadio: r.coef_regadio, altitud: r.altitud })),
        },
        host_species: body.host_species || "Quercus ilex", is_igp: body.is_igp !== false,
        planted_year: body.planted_year ? Number(body.planted_year) : null, trees: body.trees ? Number(body.trees) : null,
        irrigation: body.irrigation || "",
        coords: rings.length === 1 ? rings[0] : rings,
        area_ha: +(officialHa || U.polygonAreaHa(rings)).toFixed(4), stats: null, created_at: new Date().toISOString(),
      };
      state.parcels.push(p);
      addNotebook({ date: U.todayISODate(), parcel_id: id, type: "ALTA_PARCELA", detail: `Alta de parcela ${p.is_igp ? "inscrita en IGP" : "monitorizada"} · ${U.num(p.area_ha, 2)} ha · ${p.host_species}${recintos.length ? ` · ${recintos.length} recinto(s) SIGPAC` : ""}`, origin: "SISTEMA" });
      save();
      return ok({ parcel: enrichParcel(p) }, 201);
    }],

    ["PATCH", /^\/parcels\/([^/]+)$/, (m, q, body) => {
      const id = decodeURIComponent(m[1]);
      const p = state.parcels.find((x) => x.id === id);
      if (!p) return fail(404, "Parcela no encontrada");
      body = body || {};
      if (body.name !== undefined) {
        if (!String(body.name).trim()) return fail(422, "El nombre de la parcela no puede quedar vacío", { fields: ["name"] });
        p.name = String(body.name).trim();
      }
      if (body.municipality !== undefined && String(body.municipality).trim()) p.municipality = String(body.municipality).trim();
      if (body.host_species !== undefined) p.host_species = body.host_species || p.host_species;
      if (body.planted_year !== undefined) p.planted_year = body.planted_year ? Number(body.planted_year) : null;
      if (body.trees !== undefined) p.trees = body.trees ? Number(body.trees) : null;
      if (body.irrigation !== undefined) p.irrigation = body.irrigation || "";
      if (body.is_igp !== undefined) p.is_igp = !!body.is_igp;
      if (body.notes !== undefined) p.notes = String(body.notes || "").trim();
      p.updated_at = new Date().toISOString();
      save();
      return ok({ parcel: enrichParcel(p) });
    }],

    ["DELETE", /^\/parcels\/([^/]+)$/, (m) => {
      const id = decodeURIComponent(m[1]);
      const p = state.parcels.find((x) => x.id === id);
      if (!p) return fail(404, "Parcela no encontrada");
      if (state.harvests.some((h) => h.parcel_id === id)) return fail(409, "No se puede borrar: la parcela tiene lotes de cosecha registrados");
      if (SENSOR_DEFS.some((d) => d.parcel_id === id)) return fail(409, "No se puede borrar: la parcela tiene sensores instalados");
      state.parcels = state.parcels.filter((x) => x.id !== id);
      state.notebook = state.notebook.filter((n) => n.parcel_id !== id);
      save();
      return ok(null, 204);
    }],

    ["GET", /^\/sensors$/, (m, q) => {
      let list = SENSOR_DEFS.filter((d) => state.parcels.some((p) => p.id === d.parcel_id)).map(currentSensor);
      if (q.parcel_id) list = list.filter((s) => s.parcel_id === q.parcel_id);
      return ok({ sensors: list, thresholds: BL.agro.THRESHOLDS });
    }],

    ["GET", /^\/sensors\/([^/]+)\/history$/, (m, q) => {
      const def = SENSOR_DEFS.find((d) => d.id === decodeURIComponent(m[1]));
      if (!def) return fail(404, "Sensor no encontrado");
      const ranges = { "24h": [24, 1], "7d": [7 * 24, 2], "30d": [30 * 24, 6] };
      const [hours, step] = ranges[q.range] || ranges["7d"];
      const end = Math.floor(Date.now() / HOUR) * HOUR - (def.offlineHours || 0) * HOUR;
      const points = [];
      for (let h = hours; h >= 0; h -= step) points.push(modelReading(def, end - h * HOUR));
      if (!def.offlineHours) points[points.length - 1].tensiometer_kpa = def.target;
      return ok({ sensor_id: def.id, range: q.range || "7d", step_hours: step, points, thresholds: BL.agro.THRESHOLDS });
    }],

    ["GET", /^\/alerts$/, () => {
      const alerts = [];
      SENSOR_DEFS.filter((d) => state.parcels.some((p) => p.id === d.parcel_id)).map(currentSensor).forEach((s) => {
        s.alerts.forEach((a) => alerts.push({ ...a, sensor_id: s.sensor_id, parcel_id: s.parcel_id, parcel_name: s.parcel_name, sector_id: s.sector_id, timestamp: s.timestamp }));
      });
      const order = { high: 0, medium: 1, low: 2 };
      alerts.sort((a, b) => order[a.severity] - order[b.severity]);
      return ok({ alerts });
    }],

    ["GET", /^\/weather$/, async (m, q) => {
      if (!q.lat || !q.lng) return fail(422, "Parámetros lat y lng obligatorios");
      return ok(await weather(q.lat, q.lng));
    }],

    ["GET", /^\/harvests$/, (m, q) => {
      let list = state.harvests.slice();
      if (q.season) list = list.filter((h) => h.season === q.season);
      if (q.parcel_id) list = list.filter((h) => h.parcel_id === q.parcel_id);
      list.sort((a, b) => b.date.localeCompare(a.date) || b.lot_code.localeCompare(a.lot_code));
      const seasons = [...new Set(state.harvests.map((h) => h.season))].sort().reverse();
      return ok({ harvests: list, seasons });
    }],

    ["GET", /^\/harvests\/([^/]+)$/, (m) => {
      const h = state.harvests.find((x) => x.lot_code === decodeURIComponent(m[1]));
      return h ? ok({ harvest: h }) : fail(404, "Lote no encontrado");
    }],

    ["POST", /^\/harvests$/, (m, q, body) => {
      const err = required(body, ["date", "parcel_id", "category", "weight_g", "dog_name"]);
      if (err) return err;
      const parcel = state.parcels.find((p) => p.id === body.parcel_id);
      if (!parcel) return fail(404, "Parcela no encontrada");
      if (!body.canifado_ok || !body.hole_filled_ok) return fail(422, "Para la IGP es obligatorio confirmar el canifado y el tapado del hoyo");
      const catErr = BL.agro.validateCategory(body.category, Number(body.weight_g), Number(body.pieces || 1));
      if (catErr) return fail(422, catErr);
      if (body.date > U.todayISODate()) return fail(422, "La fecha de recolección no puede ser futura");
      const rec = insertHarvest(body, { origin: body.origin });
      return ok({ harvest: rec, warnings: [!parcel.is_igp ? "La parcela no está inscrita en la IGP: el lote no podrá llevar la marca IGP." : null, !rec.in_season ? "Fecha fuera de la campaña configurada: revisa el pliego." : null].filter(Boolean) }, 201);
    }],

    ["GET", /^\/reports\/annual-production$/, (m, q) => {
      const season = q.season || BL.agro.seasonOf(U.todayISODate());
      const hs = state.harvests.filter((h) => h.season === season);
      const rows = {};
      hs.forEach((h) => {
        const k = h.parcel_id;
        if (!rows[k]) {
          const p = state.parcels.find((x) => x.id === k) || {};
          rows[k] = { parcel_id: k, parcel_name: p.name, municipality: p.municipality, sigpac: p.sigpac ? `Pol. ${p.sigpac.polygon} - Parc. ${p.sigpac.parcel}` : "", is_igp: p.is_igp, area_ha: p.area_ha, by_category: {}, lots: 0, total_kg: 0 };
        }
        const r = rows[k];
        r.by_category[h.category] = +((r.by_category[h.category] || 0) + h.weight_g / 1000).toFixed(3);
        r.lots += 1;
        r.total_kg = +(r.total_kg + h.weight_g / 1000).toFixed(3);
      });
      const list = Object.values(rows);
      return ok({ season, generated_at: new Date().toISOString(), rows: list, total_kg: +list.reduce((a, r) => a + r.total_kg, 0).toFixed(3), total_lots: hs.length });
    }],

    // ---------------- Ventas ----------------
    ["GET", /^\/sales$/, (m, q) => {
      let list = state.sales.slice();
      if (q.season) list = list.filter((x) => x.season === q.season);
      list.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
      const seasons = [...new Set([...state.sales.map((x) => x.season), ...state.harvests.map((h) => h.season)])].sort().reverse();
      return ok({ sales: list, seasons });
    }],

    ["POST", /^\/sales$/, (m, q, body) => {
      const err = required(body, ["date", "buyer_name", "category", "weight_g", "price_eur_kg"]);
      if (err) return err;
      if (!BL.agro.HARVEST_CATEGORIES.some((c) => c.id === body.category)) return fail(422, "Categoría no válida");
      if (!(Number(body.weight_g) > 0)) return fail(422, "La cantidad vendida debe ser mayor que 0");
      if (!(Number(body.price_eur_kg) > 0)) return fail(422, "El precio debe ser mayor que 0");
      if (body.date > U.todayISODate()) return fail(422, "La fecha de venta no puede ser futura");
      const season = BL.agro.seasonOf(body.date);
      const harvested = state.harvests.filter((h) => h.season === season && h.category === body.category).reduce((a, h) => a + h.weight_g, 0);
      const sold = state.sales.filter((x) => x.season === season && x.category === body.category).reduce((a, x) => a + x.weight_g, 0);
      const rec = insertSale(body);
      save();
      const warnings = [];
      if (sold + rec.weight_g > harvested) warnings.push(`Has vendido más ${BL.agro.categoryLabel(body.category)} (${U.num((sold + rec.weight_g) / 1000, 3)} kg) de la que tienes registrada como cosechada esta campaña (${U.num(harvested / 1000, 3)} kg). Revisa si falta registrar alguna cosecha.`);
      return ok({ sale: rec, warnings }, 201);
    }],

    ["DELETE", /^\/sales\/([^/]+)$/, (m) => {
      const id = decodeURIComponent(m[1]);
      if (!state.sales.some((x) => x.id === id)) return fail(404, "Venta no encontrada");
      state.sales = state.sales.filter((x) => x.id !== id);
      save();
      return ok(null, 204);
    }],

    ["GET", /^\/reports\/season-summary$/, (m, q, b, ctx) => {
      const season = q.season || BL.agro.seasonOf(U.todayISODate());
      const hs = state.harvests.filter((h) => h.season === season);
      const ss = state.sales.filter((x) => x.season === season);
      const kg = (g) => +(g / 1000).toFixed(3);
      const by_category = BL.agro.HARVEST_CATEGORIES.map((c) => {
        const hg = hs.filter((h) => h.category === c.id).reduce((a, h) => a + h.weight_g, 0);
        const sg = ss.filter((x) => x.category === c.id).reduce((a, x) => a + x.weight_g, 0);
        const rev = ss.filter((x) => x.category === c.id).reduce((a, x) => a + x.total_eur, 0);
        return { category: c.id, label: c.label, harvested_kg: kg(hg), sold_kg: kg(sg), stock_kg: kg(Math.max(0, hg - sg)), revenue_eur: +rev.toFixed(2), avg_price_eur_kg: sg ? +(rev / (sg / 1000)).toFixed(2) : null };
      });
      // Recolección por semanas (lunes)
      const monday = (d) => { const x = new Date(d + "T12:00:00"); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x.toISOString().slice(0, 10); };
      const weeks = {};
      hs.forEach((h) => { const w = monday(h.date); weeks[w] = (weeks[w] || 0) + h.weight_g; });
      const wkeys = Object.keys(weeks).sort();
      const weekly_harvest = [];
      if (wkeys.length) {
        for (let d = new Date(wkeys[0] + "T12:00:00"); d.toISOString().slice(0, 10) <= wkeys[wkeys.length - 1]; d.setDate(d.getDate() + 7)) {
          const k = d.toISOString().slice(0, 10);
          weekly_harvest.push({ week_start: k, kg: kg(weeks[k] || 0) });
        }
      }
      // Ventas por mes
      const months = {};
      ss.forEach((x) => { const k = x.date.slice(0, 7); months[k] = months[k] || { kg: 0, revenue_eur: 0 }; months[k].kg += x.weight_g / 1000; months[k].revenue_eur += x.total_eur; });
      hs.forEach((h) => { const k = h.date.slice(0, 7); months[k] = months[k] || { kg: 0, revenue_eur: 0 }; });
      const monthly_sales = Object.keys(months).sort().map((k) => ({ month: k, kg: +months[k].kg.toFixed(3), revenue_eur: +months[k].revenue_eur.toFixed(2) }));
      // Compradores
      const buyers = {};
      ss.forEach((x) => { const b = (buyers[x.buyer_name] = buyers[x.buyer_name] || { buyer_name: x.buyer_name, buyer_type: x.buyer_type, kg: 0, revenue_eur: 0, sales: 0, pending_eur: 0 }); b.kg += x.weight_g / 1000; b.revenue_eur += x.total_eur; b.sales += 1; if (!x.paid) b.pending_eur += x.total_eur; });
      const buyerList = Object.values(buyers).map((b) => ({ ...b, kg: +b.kg.toFixed(3), revenue_eur: +b.revenue_eur.toFixed(2), pending_eur: +b.pending_eur.toFixed(2) })).sort((a, b) => b.revenue_eur - a.revenue_eur);
      // Producción por parcela
      const by_parcel = state.parcels.map((p) => ({ parcel_id: p.id, parcel_name: p.name, kg: kg(hs.filter((h) => h.parcel_id === p.id).reduce((a, h) => a + h.weight_g, 0)), area_ha: p.area_ha })).filter((x) => x.kg > 0).map((x) => ({ ...x, kg_per_ha: x.area_ha ? +(x.kg / x.area_ha).toFixed(2) : null }));
      const harvested_kg = kg(hs.reduce((a, h) => a + h.weight_g, 0));
      const sold_kg = kg(ss.reduce((a, x) => a + x.weight_g, 0));
      const revenue = ss.reduce((a, x) => a + x.total_eur, 0);
      if (!ctx.admin) {
        // El trabajador ve la producción, pero no ventas, precios ni ingresos
        return ok({
          season, harvested_kg, lots: hs.length, money_hidden: true,
          by_category: by_category.map((c) => ({ category: c.category, label: c.label, harvested_kg: c.harvested_kg })),
          weekly_harvest, by_parcel,
        });
      }
      return ok({
        season, harvested_kg, sold_kg, stock_kg: +Math.max(0, harvested_kg - sold_kg).toFixed(3), lots: hs.length, sales_count: ss.length,
        revenue_eur: +revenue.toFixed(2), pending_eur: +ss.filter((x) => !x.paid).reduce((a, x) => a + x.total_eur, 0).toFixed(2),
        avg_price_eur_kg: sold_kg ? +(revenue / sold_kg).toFixed(2) : null,
        by_category, weekly_harvest, monthly_sales, buyers: buyerList, by_parcel,
      });
    }],

    // ---------------- Calendario ----------------
    ["GET", /^\/calendar$/, (m, q, b, ctx) => {
      const err = required(q, ["from", "to"]);
      if (err) return err;
      const inRange = (d) => d >= q.from && d <= q.to;
      const events = [];
      state.notebook.filter((n) => inRange(n.date) && (!q.parcel_id || n.parcel_id === q.parcel_id)).forEach((n) => {
        const p = state.parcels.find((x) => x.id === n.parcel_id);
        const lt = BL.agro.laborType(n.type);
        let title = lt.label;
        if (n.type === "PLUVIOMETRIA") title = `Lluvia ${U.num(n.quantity)} mm`;
        if (n.type === "COSECHA") title = `Cosecha ${U.num(n.quantity, 0)} g`;
        events.push({
          id: n.id, kind: n.type === "COSECHA" ? "COSECHA" : n.type === "PLUVIOMETRIA" ? "LLUVIA" : "LABOR", type: n.type,
          date: n.date, title, detail: n.detail, parcel_id: n.parcel_id, parcel_name: p ? p.name : "–",
          quantity: n.quantity, unit: n.unit, product: n.product, dose: n.dose, operator: n.operator, origin: n.origin,
          deletable: n.type !== "COSECHA" && n.type !== "ALTA_PARCELA",
        });
      });
      if (!q.parcel_id && ctx.admin) {
        state.sales.filter((x) => inRange(x.date)).forEach((x) => events.push({
          id: x.id, kind: "VENTA", type: "VENTA", date: x.date, title: `Venta ${U.num(x.weight_g / 1000, 2)} kg`,
          detail: `${x.buyer_name} · ${BL.agro.categoryLabel(x.category)} · ${U.num(x.price_eur_kg, 0)} €/kg · ${U.num(x.total_eur, 2)} €${x.paid ? "" : " · pendiente de cobro"}`,
          parcel_id: null, parcel_name: null, quantity: x.weight_g, unit: "g", total_eur: x.total_eur, buyer_name: x.buyer_name, paid: x.paid, deletable: true,
        }));
      }
      if (!q.parcel_id && Array.isArray(state.dogs)) {
        const active = state.dogs.filter((d) => d.active !== false);
        state.dog_events.filter((x) => inRange(x.date) && x.type !== "PESO").forEach((x) => {
          const d = active.find((y) => y.id === x.dog_id);
          if (!d) return;
          events.push({ id: x.id, kind: "PERRO", type: x.type, date: x.date, title: `${d.name}: ${x.title}`, detail: x.detail, dog_id: d.id, dog_name: d.name, parcel_id: null, parcel_name: null, deletable: false });
        });
        active.flatMap(dogReminders).filter((r) => inRange(r.due_date)).forEach((r) => {
          events.push({ id: `DUE-${r.event_id}`, kind: "PERRO", type: "AVISO", date: r.due_date, title: `${r.dog_name}: toca ${r.title}`, detail: r.status === "OVERDUE" ? "Vencida" : "Próxima dosis", dog_id: r.dog_id, dog_name: r.dog_name, due: true, parcel_id: null, parcel_name: null, deletable: false });
        });
      }
      events.sort((a, b) => a.date.localeCompare(b.date));
      return ok({ from: q.from, to: q.to, events });
    }],

    ["GET", /^\/notebook$/, (m, q) => {
      let list = state.notebook.slice();
      if (q.parcel_id) list = list.filter((n) => n.parcel_id === q.parcel_id);
      if (q.type) list = list.filter((n) => n.type === q.type);
      list = list.map((n) => {
        const p = state.parcels.find((x) => x.id === n.parcel_id);
        return { ...n, parcel_name: p ? p.name : "–", municipality: p ? p.municipality : "–", sigpac: p ? `Pol. ${p.sigpac.polygon} - Parc. ${p.sigpac.parcel}` : "–" };
      });
      list.sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
      return ok({ entries: list });
    }],

    ["POST", /^\/notebook$/, (m, q, body) => {
      const err = required(body, ["date", "parcel_id", "type", "detail"]);
      if (err) return err;
      if (!state.parcels.some((p) => p.id === body.parcel_id)) return fail(404, "Parcela no encontrada");
      const row = addNotebook({ date: body.date, parcel_id: body.parcel_id, type: body.type, detail: body.detail, product: body.product || "", dose: body.dose || "", quantity: body.quantity === "" || body.quantity === undefined ? null : Number(body.quantity), unit: body.unit || "", operator: body.operator || "", origin: body.origin || "MANUAL" });
      save();
      return ok({ entry: row }, 201);
    }],

    ["DELETE", /^\/notebook\/([^/]+)$/, (m) => {
      const id = decodeURIComponent(m[1]);
      const e = state.notebook.find((n) => n.id === id);
      if (!e) return fail(404, "Anotación no encontrada");
      if (e.type === "COSECHA" || e.type === "ALTA_PARCELA") return fail(409, "Esta anotación la genera el sistema y no se puede borrar");
      state.notebook = state.notebook.filter((n) => n.id !== id);
      save();
      return ok(null, 204);
    }],

    ["POST", /^\/assistant\/chat$/, async (m, q, body, ctx) => {
      if (!body || (!body.message && !body.image_base64)) return fail(422, "Mensaje vacío");
      return ok(await assistant(body, ctx));
    }],

    ["GET", /^\/sigpac\/recinto$/, async (m, q) => {
      if (!q.lat || !q.lng) return fail(422, "Parámetros lat y lng obligatorios");
      try { return ok({ recintos: await BL.sigpac.recintoAt(q.lat, q.lng), source: "FEGA · Nube SIGPAC" }); }
      catch (e) { return fail(502, "No se ha podido consultar el SIGPAC. Revisa la conexión a internet."); }
    }],

    ["GET", /^\/sigpac\/parcela$/, async (m, q) => {
      const err = required(q, ["municipio", "poligono", "parcela"]);
      if (err) return err;
      try {
        const list = await BL.sigpac.recintosOfParcel({ provincia: q.provincia || BL.config.SIGPAC_DEFAULT_PROVINCE, municipio: q.municipio, poligono: q.poligono, parcela: q.parcela, agregado: q.agregado || 0, zona: q.zona || 0 });
        return ok({ recintos: list, source: "FEGA · Nube SIGPAC" });
      } catch (e) { return fail(502, "No se ha podido consultar el SIGPAC. Revisa la conexión a internet."); }
    }],

    ["GET", /^\/sigpac\/municipios$/, async (m, q) => {
      try { return ok({ provincia: Number(q.provincia || BL.config.SIGPAC_DEFAULT_PROVINCE), municipios: await BL.sigpac.municipios(q.provincia || BL.config.SIGPAC_DEFAULT_PROVINCE) }); }
      catch (e) { return fail(502, "No se ha podido obtener la lista de municipios del SIGPAC"); }
    }],

    // ---------------- Perros truferos ----------------
    ["GET", /^\/dogs$/, () => ok({ dogs: state.dogs.filter((d) => d.active !== false).map(enrichDog).sort((a, b) => a.name.localeCompare(b.name)) })],

    ["GET", /^\/dogs\/reminders$/, () => ok({ reminders: state.dogs.filter((d) => d.active !== false).flatMap(dogReminders).filter((r) => r.status !== "OK").sort((a, b) => a.due_date.localeCompare(b.due_date)) })],

    ["GET", /^\/dogs\/([^/]+)$/, (m) => {
      const d = state.dogs.find((x) => x.id === decodeURIComponent(m[1]));
      if (!d) return fail(404, "Perro no encontrado");
      const events = state.dog_events.filter((x) => x.dog_id === d.id).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
      const lots = state.harvests.filter((h) => norm(h.dog_name || "") === norm(d.name)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20)
        .map((h) => ({ lot_code: h.lot_code, date: h.date, category: h.category, weight_g: h.weight_g, pieces: h.pieces, parcel_id: h.parcel_id, parcel_name: (state.parcels.find((p) => p.id === h.parcel_id) || {}).name || "–" }));
      return ok({ dog: enrichDog(d), events, lots });
    }],

    ["POST", /^\/dogs$/, (m, q, body) => {
      const name = String(body.name || "").trim();
      if (!name) return fail(422, "Escribe el nombre del perro", { field: "name" });
      if (state.dogs.some((d) => d.active !== false && norm(d.name) === norm(name))) return fail(409, `Ya tienes un perro llamado ${name}`, { field: "name" });
      state.dog_counter = (state.dog_counter || 0) + 1;
      const d = {
        id: `DOG-${String(state.dog_counter).padStart(3, "0")}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
        name, breed: String(body.breed || "").trim(), sex: body.sex === "H" ? "H" : "M", birth_date: body.birth_date || null,
        chip: String(body.chip || "").trim(), color: String(body.color || "").trim(), trainer: String(body.trainer || "").trim(),
        notes: String(body.notes || "").trim(), photo: body.photo || null, active: true, created_at: new Date().toISOString(),
      };
      state.dogs.push(d);
      save();
      return ok({ dog: enrichDog(d) }, 201);
    }],

    ["PATCH", /^\/dogs\/([^/]+)$/, (m, q, body) => {
      const d = state.dogs.find((x) => x.id === decodeURIComponent(m[1]));
      if (!d) return fail(404, "Perro no encontrado");
      if (body.name !== undefined) {
        const name = String(body.name || "").trim();
        if (!name) return fail(422, "Escribe el nombre del perro", { field: "name" });
        d.name = name;
      }
      ["breed", "chip", "color", "trainer", "notes"].forEach((k) => { if (body[k] !== undefined) d[k] = String(body[k] || "").trim(); });
      if (body.sex !== undefined) d.sex = body.sex === "H" ? "H" : "M";
      if (body.birth_date !== undefined) d.birth_date = body.birth_date || null;
      if (body.photo !== undefined) d.photo = body.photo || null;
      save();
      return ok({ dog: enrichDog(d) });
    }],

    ["DELETE", /^\/dogs\/([^/]+)$/, (m) => {
      const d = state.dogs.find((x) => x.id === decodeURIComponent(m[1]));
      if (!d) return fail(404, "Perro no encontrado");
      // Se da de baja (no se borra) para conservar la trazabilidad de los lotes de cosecha
      d.active = false;
      save();
      return ok(null, 204);
    }],

    ["POST", /^\/dogs\/([^/]+)\/events$/, (m, q, body) => {
      const d = state.dogs.find((x) => x.id === decodeURIComponent(m[1]));
      if (!d) return fail(404, "Perro no encontrado");
      const err = required(body, ["type", "date"]);
      if (err) return err;
      if (!DOG_EVENT_TYPES.includes(body.type)) return fail(422, "Tipo de anotación no válido");
      if (body.type === "PESO" && !(Number(body.weight_kg) > 0)) return fail(422, "Indica el peso en kg", { field: "weight_kg" });
      if (body.next_due && body.next_due < body.date) return fail(422, "La próxima dosis no puede ser anterior a la fecha", { field: "next_due" });
      state.dog_event_counter = (state.dog_event_counter || 0) + 1;
      const ev = {
        id: `DEV-${String(state.dog_event_counter).padStart(4, "0")}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
        dog_id: d.id, type: body.type, date: body.date, title: String(body.title || "").trim() || BL.agro.dogEventLabel(body.type),
        detail: String(body.detail || "").trim(), next_due: body.next_due || null, vet: String(body.vet || "").trim(),
        cost_eur: body.cost_eur === "" || body.cost_eur === undefined || body.cost_eur === null ? null : Number(body.cost_eur),
        weight_kg: body.weight_kg ? Number(body.weight_kg) : null, created_at: new Date().toISOString(),
        created_by: actor ? actor.id : null, created_by_name: actor ? fullName(actor) : "",
      };
      state.dog_events.push(ev);
      save();
      return ok({ event: ev, dog: enrichDog(d) }, 201);
    }],

    ["DELETE", /^\/dogs\/([^/]+)\/events\/([^/]+)$/, (m) => {
      const id = decodeURIComponent(m[2]);
      if (!state.dog_events.some((x) => x.id === id)) return fail(404, "Anotación no encontrada");
      state.dog_events = state.dog_events.filter((x) => x.id !== id);
      save();
      return ok(null, 204);
    }],

    ["POST", /^\/demo\/reset$/, () => { reset(); return ok({ reset: true }); }],
  ];

  const PUBLIC_ROUTES = [/^\/health$/, /^\/auth\/(register|login|forgot-password)$/];
  // Lo que solo puede hacer el administrador de la explotación
  const ADMIN_ONLY = [
    [/^(POST|PATCH|DELETE)$/, /^\/parcels(\/|$)/],
    [/.*/, /^\/sales(\/|$)/],
    [/.*/, /^\/team(\/|$)/],
    [/^POST$/, /^\/demo\/reset$/],
    [/^DELETE$/, /^\/dogs\/[^/]+$/],
  ];

  async function handle(method, fullPath, body, ctx = {}) {
    const [lo, hi] = BL.config.DEMO_LATENCY_MS;
    await new Promise((r) => setTimeout(r, lo + Math.random() * (hi - lo)));

    actor = null;
    const [path, qs] = fullPath.split("?");
    const query = Object.fromEntries(new URLSearchParams(qs || ""));

    if (!PUBLIC_ROUTES.some((re) => re.test(path))) {
      const u = userFromToken(ctx.token);
      if (!u) return fail(401, "Tu sesión ha caducado. Vuelve a iniciar sesión.");
      if (u.active === false) return fail(401, "Tu acceso a esta explotación está desactivado. Habla con el administrador.");
      ctx.user = u;
      ctx.admin = isAdmin(u);
      actor = u;
      if (!ctx.admin && ADMIN_ONLY.some(([mre, pre]) => mre.test(method) && pre.test(path))) {
        return fail(403, "Esto solo lo puede hacer el administrador de la explotación");
      }
      useUser(orgOf(u));
      if (!state) load();
    }
    for (const [mth, re, fn] of routes) {
      if (mth !== method) continue;
      const m = path.match(re);
      if (m) {
        try {
          return await fn(m, query, body || {}, ctx);
        } catch (e) {
          console.error("[mock-server]", e);
          return fail(500, "Error interno del servidor simulado");
        }
      }
    }
    return fail(404, `Ruta no encontrada: ${method} ${path}`);
  }

  return { handle };
})();
