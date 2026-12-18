/* BARTOLINK · Conocimiento agronómico compartido (umbrales, textos sencillos, categorías IGP)
 * Los umbrales replican THRESHOLDS_TRUFFLE de backend/server.py para que demo y backend
 * den el mismo diagnóstico. Cuando el backend esté operativo, el estado lo calculará él.
 * NOTA: revisar las referencias bibliográficas y los valores con un agrónomo antes de la venta.
 */
window.BL = window.BL || {};

BL.agro = (function () {
  const THRESHOLDS = {
    psi_optimal_min: -30.0,   // kPa: 0 a -30 óptimo
    psi_critical_min: -80.0,  // kPa: por debajo, estrés crítico
    temp_soil_max_summer: 24.0, // ºC a 10 cm
    moisture_20cm_min: 18.0,  // % en capa nodular
    battery_low_pct: 20,
    offline_minutes: 120,
  };

  const STATUS = {
    OPTIMAL: {
      key: "OPTIMAL", color: "#8aa14a", tw: "emerald", icon: "fa-circle-check",
      label: "Óptimo", plain: "Suelo en su punto", advice: "No hace falta regar.",
    },
    WARNING: {
      key: "WARNING", color: "#d9a043", tw: "amber", icon: "fa-triangle-exclamation",
      label: "Estrés moderado", plain: "Suelo algo seco", advice: "Conviene regar en las próximas 24 horas.",
    },
    CRITICAL: {
      key: "CRITICAL", color: "#c2502f", tw: "red", icon: "fa-circle-exclamation",
      label: "Estrés crítico", plain: "Suelo muy seco", advice: "Hay que regar hoy (mejor de noche).",
    },
    OFFLINE: {
      key: "OFFLINE", color: "#85735f", tw: "slate", icon: "fa-plug-circle-xmark",
      label: "Sin señal", plain: "Sensor sin señal", advice: "Revisa el sensor o su batería.",
    },
  };

  /** Evalúa una lectura de sensor y devuelve { status, alerts[] } (mismo formato que la API). */
  function evaluate(reading) {
    const alerts = [];
    let status = "OPTIMAL";
    const t = reading.tensiometer_kpa;
    const temp = reading.soil_temp_c;

    const minutesOld = reading.timestamp ? (Date.now() - new Date(reading.timestamp).getTime()) / 60000 : 0;
    if (minutesOld > THRESHOLDS.offline_minutes) {
      return {
        status: "OFFLINE",
        alerts: [{
          code: "ALERT_OFFLINE", severity: "medium",
          message: `Sin datos desde hace ${Math.round(minutesOld / 60)} h.`,
          plain: "El sensor no envía datos. Revisa batería o cobertura.",
          recommendation: "Comprobar el nodo LoRaWAN en campo.",
        }],
      };
    }

    if (t < THRESHOLDS.psi_critical_min) {
      status = "CRITICAL";
      alerts.push({
        code: "ALERT_PSI_CRITICAL", severity: "high",
        message: `Tensión matricial de ${t} kPa por debajo del umbral crítico de ${THRESHOLDS.psi_critical_min} kPa.`,
        plain: "El suelo está muy seco. La trufa puede dejar de crecer o perderse.",
        recommendation: "Riego de socorro por microaspersión nocturna (15-20 mm).",
      });
    } else if (t < THRESHOLDS.psi_optimal_min) {
      status = "WARNING";
      alerts.push({
        code: "ALERT_PSI_MODERATE", severity: "medium",
        message: `Tensión de ${t} kPa en rango de estrés moderado (${THRESHOLDS.psi_optimal_min} a ${THRESHOLDS.psi_critical_min} kPa).`,
        plain: "El suelo empieza a secarse. El trufo crece más despacio.",
        recommendation: "Programar turno de riego en las próximas 24 horas.",
      });
    }

    if (temp > THRESHOLDS.temp_soil_max_summer) {
      alerts.push({
        code: "ALERT_SOIL_TEMP_HIGH", severity: "medium",
        message: `Temperatura de suelo a 10 cm (${temp} ºC) por encima de ${THRESHOLDS.temp_soil_max_summer} ºC.`,
        plain: "La tierra está demasiado caliente.",
        recommendation: "Aumentar acolchado (mulching) o sombreo en el quemado.",
      });
      if (status === "OPTIMAL") status = "WARNING";
    }

    if (reading.moisture_20cm_pct !== undefined && reading.moisture_20cm_pct < THRESHOLDS.moisture_20cm_min) {
      alerts.push({
        code: "ALERT_MOISTURE_20_LOW", severity: "medium",
        message: `Humedad a 20 cm (${reading.moisture_20cm_pct} %) por debajo del ${THRESHOLDS.moisture_20cm_min} %.`,
        plain: "Falta humedad donde se forma la trufa.",
        recommendation: "Revisar uniformidad del riego en el quemado.",
      });
      if (status === "OPTIMAL") status = "WARNING";
    }

    if (reading.battery_pct !== undefined && reading.battery_pct < THRESHOLDS.battery_low_pct) {
      alerts.push({
        code: "ALERT_BATTERY_LOW", severity: "low",
        message: `Batería baja (${reading.battery_pct} %).`,
        plain: "Hay que cambiar pronto la batería del sensor.",
        recommendation: "Sustituir batería en la próxima visita.",
      });
    }

    return { status, alerts };
  }

  // Estado de una parcela: el peor de los sensores con señal; "sin señal" solo si fallan todos
  function parcelStatus(sensors) {
    if (!sensors || !sensors.length) return null;
    const online = sensors.filter((x) => x.status !== "OFFLINE");
    if (!online.length) return "OFFLINE";
    return worstStatus(online.map((x) => x.status));
  }

  function worstStatus(list) {
    const order = { CRITICAL: 3, WARNING: 2, OFFLINE: 1, OPTIMAL: 0 };
    return list.reduce((w, s) => (order[s] > order[w] ? s : w), "OPTIMAL");
  }

  // ---------- Categorías IGP (según el prototipo; verificar con el pliego vigente) ----------
  const HARVEST_CATEGORIES = [
    { id: "EXTRA", label: "Extra", hint: "≥ 20 g · peridio uniforme", min: 20, max: null },
    { id: "PRIMERA_MAS20", label: "Primera (> 20 g)", hint: "> 20 g · daño < 1/3", min: 20.01, max: null },
    { id: "PRIMERA_MENOS20", label: "Primera (10–20 g)", hint: "10 a 20 g", min: 10, max: 20 },
    { id: "PEQUENA", label: "Pequeña", hint: "5 a 10 g", min: 5, max: 10 },
    { id: "TROZOS", label: "Trozos", hint: "≥ 10 g · corte limpio", min: 10, max: null },
  ];

  // Se valida el peso MEDIO por pieza del lote (peso total / nº de piezas)
  function validateCategory(catId, totalWeight, pieces = 1) {
    const c = HARVEST_CATEGORIES.find((x) => x.id === catId);
    if (!c) return "Categoría desconocida";
    if (!pieces || pieces < 1) return "El número de piezas debe ser al menos 1.";
    const avg = totalWeight / pieces;
    const avgTxt = avg.toFixed(1).replace(".", ",");
    if (c.min !== null && avg < c.min) return `La categoría ${c.label} exige piezas de al menos ${c.min} g (media actual: ${avgTxt} g).`;
    if (c.max !== null && avg > c.max) return `La categoría ${c.label} admite piezas de como máximo ${c.max} g (media actual: ${avgTxt} g).`;
    return null;
  }

  function categoryLabel(id) {
    const c = HARVEST_CATEGORIES.find((x) => x.id === id);
    return c ? c.label : id;
  }

  function isInSeason(dateISO) {
    const { startMonthDay, endMonthDay } = BL.config.HARVEST_SEASON;
    const md = dateISO.slice(5, 10);
    return startMonthDay > endMonthDay ? md >= startMonthDay || md <= endMonthDay : md >= startMonthDay && md <= endMonthDay;
  }

  // Campaña: de noviembre a marzo -> "2026/27"
  function seasonOf(dateISO) {
    const y = Number(dateISO.slice(0, 4));
    const m = Number(dateISO.slice(5, 7));
    const start = m >= 9 ? y : y - 1;
    return `${start}/${String(start + 1).slice(2)}`;
  }

  // ---------- Labores del cuaderno ----------
  const LABOR_TYPES = [
    { id: "RIEGO", label: "Riego", color: "cyan", icon: "fa-droplet" },
    { id: "FITOSANITARIO", label: "Tratamiento fitosanitario", color: "emerald", icon: "fa-spray-can-sparkles" },
    { id: "NIDOS", label: "Nidos / aporte de esporas", color: "amber", icon: "fa-seedling" },
    { id: "LABOREO", label: "Laboreo / pase de grada", color: "orange", icon: "fa-tractor" },
    { id: "PODA", label: "Poda", color: "lime", icon: "fa-scissors" },
    { id: "ACOLCHADO", label: "Acolchado / sombreo", color: "yellow", icon: "fa-layer-group" },
    { id: "PLUVIOMETRIA", label: "Lluvia (pluviómetro)", color: "blue", icon: "fa-cloud-rain" },
    { id: "COSECHA", label: "Recolección", color: "violet", icon: "fa-basket-shopping" },
    { id: "ALTA_PARCELA", label: "Alta de parcela", color: "teal", icon: "fa-map-location-dot" },
    { id: "OTRA", label: "Otra labor", color: "slate", icon: "fa-pen" },
  ];

  function laborType(id) {
    return LABOR_TYPES.find((l) => l.id === id) || LABOR_TYPES[LABOR_TYPES.length - 1];
  }

  // ---------- Ventas ----------
  const BUYER_TYPES = [
    { id: "EMPRESA", label: "Empresa / comercializadora" },
    { id: "RESTAURANTE", label: "Restaurante / hostelería" },
    { id: "PARTICULAR", label: "Particular" },
    { id: "MERCADO", label: "Mercado / lonja" },
  ];
  function buyerTypeLabel(id) { const b = BUYER_TYPES.find((x) => x.id === id); return b ? b.label : id || "–"; }

  // ---------- Códigos de tiempo WMO (Open-Meteo) ----------
  function weatherInfo(code) {
    const map = [
      [[0], "Despejado", "fa-sun", "text-amber-400"],
      [[1, 2], "Poco nuboso", "fa-cloud-sun", "text-amber-300"],
      [[3], "Nublado", "fa-cloud", "text-slate-300"],
      [[45, 48], "Niebla", "fa-smog", "text-slate-400"],
      [[51, 53, 55, 56, 57], "Llovizna", "fa-cloud-rain", "text-sky-400"],
      [[61, 63, 65, 66, 67, 80, 81, 82], "Lluvia", "fa-cloud-showers-heavy", "text-blue-400"],
      [[71, 73, 75, 77, 85, 86], "Nieve", "fa-snowflake", "text-cyan-200"],
      [[95, 96, 99], "Tormenta", "fa-cloud-bolt", "text-violet-400"],
    ];
    const hit = map.find(([codes]) => codes.includes(code));
    return hit ? { label: hit[1], icon: hit[2], cls: hit[3] } : { label: "–", icon: "fa-cloud", cls: "text-slate-400" };
  }

  // Cartilla de los perros truferos
  const DOG_EVENT_TYPES = [
    { id: "VACUNA", label: "Vacuna", icon: "fa-syringe", color: "violet", due: 365 },
    { id: "DESPARASITACION_INT", label: "Desparasitación interna", icon: "fa-capsules", color: "amber", due: 90 },
    { id: "DESPARASITACION_EXT", label: "Desparasitación externa", icon: "fa-bug-slash", color: "orange", due: 30 },
    { id: "VETERINARIO", label: "Visita al veterinario", icon: "fa-user-doctor", color: "blue", due: null },
    { id: "TRATAMIENTO", label: "Tratamiento", icon: "fa-prescription-bottle-medical", color: "cyan", due: null },
    { id: "INCIDENCIA", label: "Incidencia o lesión", icon: "fa-band-aid", color: "red", due: null },
    { id: "PESO", label: "Peso", icon: "fa-weight-scale", color: "slate", due: null },
  ];
  const VACCINES = ["Rabia", "Polivalente (moquillo, parvovirus, hepatitis, leptospira)", "Leishmaniosis", "Tos de las perreras", "Leptospirosis (refuerzo)"];
  const dogEventType = (id) => DOG_EVENT_TYPES.find((t) => t.id === id) || DOG_EVENT_TYPES[3];
  const dogEventLabel = (id) => dogEventType(id).label;

  return {
    THRESHOLDS, STATUS, evaluate, worstStatus, parcelStatus, HARVEST_CATEGORIES, validateCategory, categoryLabel,
    isInSeason, seasonOf, LABOR_TYPES, laborType, weatherInfo, BUYER_TYPES, buyerTypeLabel,
    DOG_EVENT_TYPES, VACCINES, dogEventType, dogEventLabel,
  };
})();
