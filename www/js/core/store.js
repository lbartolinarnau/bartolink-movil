/* BARTOLINK · Estado compartido de la interfaz + bus de eventos
 * Guarda en memoria lo que piden varias pantallas (parcelas, sensores, clima)
 * para no repetir llamadas, y avisa a los módulos cuando algo cambia.
 */
window.BL = window.BL || {};

BL.store = (function () {
  const listeners = {};
  const state = {
    parcels: [],
    sensors: [],
    thresholds: null,
    weather: {},          // por id de parcela
    lastSensorsAt: null,
    prefs: loadPrefs(),
  };

  function loadPrefs() {
    try {
      return Object.assign({ mode: "simple" }, JSON.parse(localStorage.getItem(BL.config.PREFS_KEY) || "{}"));
    } catch (e) {
      return { mode: "simple" };
    }
  }

  function savePrefs() {
    try { localStorage.setItem(BL.config.PREFS_KEY, JSON.stringify(state.prefs)); } catch (e) { /* ignorar */ }
  }

  function on(evt, cb) { (listeners[evt] = listeners[evt] || []).push(cb); }
  function emit(evt, data) { (listeners[evt] || []).forEach((cb) => { try { cb(data); } catch (e) { console.error(e); } }); }

  async function refreshParcels() {
    const r = await BL.api.listParcels();
    state.parcels = r.parcels;
    emit("parcels:changed", state.parcels);
    return state.parcels;
  }

  async function refreshSensors() {
    const r = await BL.api.listSensors();
    state.sensors = r.sensors;
    state.thresholds = r.thresholds;
    state.lastSensorsAt = new Date().toISOString();
    emit("sensors:changed", state.sensors);
    return state.sensors;
  }

  async function ensureLoaded() {
    const tasks = [];
    if (!state.parcels.length) tasks.push(refreshParcels());
    if (!state.sensors.length) tasks.push(refreshSensors());
    await Promise.all(tasks);
  }

  async function weatherForParcel(parcelId, force) {
    const p = state.parcels.find((x) => x.id === parcelId) || state.parcels[0];
    if (!p) return null;
    if (!force && state.weather[p.id] && Date.now() - state.weather[p.id].at < 10 * 60000) return state.weather[p.id].data;
    const [lat, lng] = p.centroid;
    const data = await BL.api.weather(lat.toFixed(4), lng.toFixed(4));
    state.weather[p.id] = { at: Date.now(), data };
    return data;
  }

  function parcel(id) { return state.parcels.find((p) => p.id === id); }
  function sensorsOf(parcelId) { return state.sensors.filter((s) => s.parcel_id === parcelId); }

  function setMode(mode) {
    state.prefs.mode = mode;
    savePrefs();
    emit("mode:changed", mode);
  }

  function isSimple() { return state.prefs.mode !== "tech"; }

  return { state, on, emit, refreshParcels, refreshSensors, ensureLoaded, weatherForParcel, parcel, sensorsOf, setMode, isSimple };
})();
