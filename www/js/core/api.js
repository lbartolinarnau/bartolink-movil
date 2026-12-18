/* =====================================================================
 * BARTOLINK · Cliente de API
 * ---------------------------------------------------------------------
 * Toda la interfaz habla SOLO con este cliente. Las rutas y formatos son
 * el contrato REST que debe cumplir el backend (ver docs/API_CONTRACT.md).
 *  - Modo "demo": responde BL.mockServer (simula red, latencia y errores).
 *  - Modo "live": fetch real contra BL.config.API_BASE_URL.
 * ===================================================================== */
window.BL = window.BL || {};

BL.api = (function () {
  class ApiError extends Error {
    constructor(status, message, details) {
      super(message);
      this.status = status;
      this.details = details;
    }
  }

  function buildPath(path, query) {
    if (!query) return path;
    const qs = Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
    return qs ? `${path}?${qs}` : path;
  }

  async function request(method, path, { query, body } = {}) {
    const fullPath = buildPath(path, query);

    const token = BL.auth ? BL.auth.getToken() : null;
    const unauthorized = (status) => {
      if (status === 401 && !path.startsWith("/auth/")) {
        BL.auth.clear();
        if (typeof BL.onUnauthorized === "function") BL.onUnauthorized();
      }
    };

    if (BL.config.API_MODE === "demo") {
      const res = await BL.mockServer.handle(method, fullPath, body ? JSON.parse(JSON.stringify(body)) : undefined, { token });
      if (res.status >= 400) {
        unauthorized(res.status);
        throw new ApiError(res.status, (res.body && res.body.error) || "Error en la API", res.body);
      }
      return res.body;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BL.config.API_TIMEOUT_MS);
    try {
      const resp = await fetch(`${BL.config.API_BASE_URL}${fullPath}`, {
        method,
        headers: Object.assign({ "Content-Type": "application/json", Accept: "application/json" }, token ? { Authorization: `Bearer ${token}` } : {}),
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const data = resp.status === 204 ? null : await resp.json().catch(() => null);
      if (!resp.ok) { unauthorized(resp.status); throw new ApiError(resp.status, (data && data.error) || `Error ${resp.status}`, data); }
      return data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err.name === "AbortError") throw new ApiError(0, "El servidor tarda demasiado en responder");
      throw new ApiError(0, "No hay conexión con el servidor BARTOLINK");
    } finally {
      clearTimeout(timer);
    }
  }

  const get = (p, query) => request("GET", p, { query });
  const post = (p, body) => request("POST", p, { body });
  const del = (p) => request("DELETE", p);
  const patch = (p, body) => request("PATCH", p, { body });

  return {
    ApiError,
    mode: () => BL.config.API_MODE,

    health: () => get("/health"),

    // Cuenta de usuario
    register: (data) => post("/auth/register", data),
    login: (email, password) => post("/auth/login", { email, password }),
    me: () => get("/auth/me"),
    logout: () => post("/auth/logout"),
    forgotPassword: (email) => post("/auth/forgot-password", { email }),
    updateMe: (data) => patch("/auth/me", data),
    changePassword: (current_password, new_password) => post("/auth/change-password", { current_password, new_password }),

    // Equipo de la explotación (administrador)
    listTeam: () => get("/team"),
    createWorker: (data) => post("/team", data),
    updateMember: (id, data) => patch(`/team/${encodeURIComponent(id)}`, data),
    removeMember: (id) => del(`/team/${encodeURIComponent(id)}`),

    // Perros truferos
    listDogs: () => get("/dogs"),
    dogReminders: () => get("/dogs/reminders"),
    getDog: (id) => get(`/dogs/${encodeURIComponent(id)}`),
    createDog: (data) => post("/dogs", data),
    updateDog: (id, data) => patch(`/dogs/${encodeURIComponent(id)}`, data),
    deleteDog: (id) => del(`/dogs/${encodeURIComponent(id)}`),
    addDogEvent: (id, data) => post(`/dogs/${encodeURIComponent(id)}/events`, data),
    deleteDogEvent: (id, eid) => del(`/dogs/${encodeURIComponent(id)}/events/${encodeURIComponent(eid)}`),

    // Parcelas
    listParcels: () => get("/parcels"),
    createParcel: (data) => post("/parcels", data),
    updateParcel: (id, data) => patch(`/parcels/${encodeURIComponent(id)}`, data),
    deleteParcel: (id) => del(`/parcels/${encodeURIComponent(id)}`),

    // Sensores y telemetría
    listSensors: (filters) => get("/sensors", filters),
    sensorHistory: (sensorId, range) => get(`/sensors/${encodeURIComponent(sensorId)}/history`, { range }),
    listAlerts: () => get("/alerts"),

    // Clima
    weather: (lat, lng) => get("/weather", { lat, lng }),

    // Trazabilidad IGP
    listHarvests: (filters) => get("/harvests", filters),
    createHarvest: (data) => post("/harvests", data),
    getHarvest: (lotCode) => get(`/harvests/${encodeURIComponent(lotCode)}`),
    annualReport: (season) => get("/reports/annual-production", { season }),

    // Ventas y resumen de campaña
    listSales: (filters) => get("/sales", filters),
    createSale: (data) => post("/sales", data),
    deleteSale: (id) => del(`/sales/${encodeURIComponent(id)}`),
    seasonSummary: (season) => get("/reports/season-summary", { season }),

    // Calendario (labores + lluvia + cosechas + ventas)
    calendar: (from, to, parcelId) => get("/calendar", { from, to, parcel_id: parcelId }),

    // Cuaderno de explotación
    listNotebook: (filters) => get("/notebook", filters),
    createNotebookEntry: (data) => post("/notebook", data),
    deleteNotebookEntry: (id) => del(`/notebook/${encodeURIComponent(id)}`),

    // SIGPAC (referencias oficiales de parcelas)
    sigpacRecintoAt: (lat, lng) => get("/sigpac/recinto", { lat, lng }),
    sigpacParcela: (q) => get("/sigpac/parcela", q),
    sigpacMunicipios: (provincia) => get("/sigpac/municipios", { provincia }),

    // Asistente IA
    chat: (payload) => post("/assistant/chat", payload),

    // Solo demo
    resetDemo: () => post("/demo/reset"),
  };
})();
