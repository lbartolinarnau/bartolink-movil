/* =====================================================================
 * BARTOLINK · Configuración del frontend
 * ---------------------------------------------------------------------
 * API_MODE:
 *   "demo" -> las llamadas a la API las responde el servidor simulado
 *             del navegador (js/core/mock-server.js) con el MISMO
 *             contrato REST que implementará el backend.
 *   "live" -> las llamadas van por red a API_BASE_URL (backend Flask).
 *
 * Se puede forzar desde la URL:  index.html?api=live&apiUrl=http://192.168.1.20:8000
 * ===================================================================== */
window.BL = window.BL || {};

(function () {
  const params = new URLSearchParams(window.location.search);

  // Por defecto el backend se busca en el mismo host que sirve la web, puerto 8000.
  const host = window.location.hostname || "localhost";
  const defaultApi = `${window.location.protocol === "https:" ? "https" : "http"}://${host}:8000/api/v1`;

  BL.config = {
    APP_NAME: "BARTOLINK",
    APP_VERSION: "0.6.0-demo",

    API_MODE: params.get("api") || "demo",          // "demo" | "live"
    API_BASE_URL: params.get("apiUrl") ? params.get("apiUrl").replace(/\/$/, "") + "/api/v1" : defaultApi,
    API_TIMEOUT_MS: 12000,

    // Latencia simulada en modo demo (ms) para que la demo se comporte como una red real
    DEMO_LATENCY_MS: [120, 420],

    // Clima: en modo demo se intenta Open-Meteo real desde el navegador; si no hay red, datos simulados
    WEATHER_USE_OPEN_METEO_IN_DEMO: true,
    OPEN_METEO_URL: "https://api.open-meteo.com/v1/forecast",

    // Balance hídrico (valores orientativos, ajustables por parcela en el futuro)
    CROP_COEFFICIENT_KC: 0.6,       // coeficiente de cultivo para plantación trufera adulta
    EFFECTIVE_RAIN_FACTOR: 0.8,     // fracción de la lluvia que aprovecha el suelo
    IRRIGATION_RATE_MM_H: 24,       // pluviometría de la microaspersión (18 mm en 45 min)

    // SIGPAC (servicios abiertos del FEGA). En producción los consulta el backend.
    SIGPAC_BASE_URL: "https://sigpac-hubcloud.es",
    SIGPAC_WMS_URL: "https://sigpac-hubcloud.es/wms",
    SIGPAC_WMS_LAYER: "AU.Sigpac:recinto",
    SIGPAC_DEFAULT_PROVINCE: 44,      // Teruel
    SIGPAC_MIN_ZOOM: 15,              // a partir de este zoom se ven y se pueden tocar los recintos

    // Campaña de recolección (orientativa, configurable). VERIFICAR con el pliego de la IGP vigente.
    HARVEST_SEASON: { startMonthDay: "11-15", endMonthDay: "03-15" },

    // Prefijo de lotes
    LOT_PREFIX: "TRUF",
    LOT_REGION: "TER",

    // URL pública de verificación de pasaportes (la servirá el backend)
    PASSPORT_VERIFY_URL: "https://bartolink.io/igp/",

    STORAGE_KEY: "bartolink.demo.v2",
    PREFS_KEY: "bartolink.prefs.v1",
  };
})();
