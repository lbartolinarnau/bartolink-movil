/* =====================================================================
 * BARTOLINK · Sesión de usuario (lado navegador)
 * ---------------------------------------------------------------------
 * Guarda el token de sesión que devuelve la API (/auth/login o
 * /auth/register) y lo adjunta a cada petición. La identidad la valida
 * siempre el servidor (en demo, el servidor simulado).
 * ===================================================================== */
window.BL = window.BL || {};

BL.auth = (function () {
  const KEY = "bartolink.session.v1";
  let user = null;

  function read() {
    try {
      const raw = localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function getToken() { const s = read(); return s ? s.token : null; }

  function setSession(token, remember) {
    clear();
    const data = JSON.stringify({ token, at: Date.now() });
    try { (remember ? localStorage : sessionStorage).setItem(KEY, data); } catch (e) { /* ignorar */ }
  }

  function clear() {
    try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (e) { /* ignorar */ }
    user = null;
  }

  function setUser(u) { user = u; }
  function getUser() { return user; }
  function firstName() { return user && user.name ? user.name.trim().split(/\s+/)[0] : ""; }
  function initials() {
    if (!user) return "?";
    const a = (user.name || "").trim().charAt(0);
    const b = (user.surname || "").trim().charAt(0);
    return (a + b || a || "?").toUpperCase();
  }

  // SHA-256 en JavaScript puro (funciona también sin HTTPS, p. ej. desde el móvil en la red local).
  // Solo se usa en el servidor simulado de la demo; el backend real usará bcrypt/argon2.
  function sha256(ascii) {
    function rrot(v, a) { return (v >>> a) | (v << (32 - a)); }
    const mathPow = Math.pow, maxWord = mathPow(2, 32);
    let result = "", words = [], i, j;
    const str = unescape(encodeURIComponent(ascii));
    const asciiBitLength = str.length * 8;
    const hash = [], k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    let s = str + "\x80";
    while ((s.length % 64) - 56) s += "\x00";
    for (i = 0; i < s.length; i++) {
      j = s.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    let H = hash.slice(0, 8);
    for (j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = H;
      H = H.slice(0, 8);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = H[0], e = H[4];
        const temp1 = H[7] + (rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25)) + ((e & H[5]) ^ (~e & H[6])) + k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rrot(w15, 7) ^ rrot(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rrot(w2, 17) ^ rrot(w2, 19) ^ (w2 >>> 10))) | 0);
        const temp2 = (rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22)) + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
        H = [(temp1 + temp2) | 0].concat(H);
        H[4] = (H[4] + temp1) | 0;
        H.length = 8;
      }
      for (i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { const b = (H[i] >> (j * 8)) & 255; result += (b < 16 ? "0" : "") + b.toString(16); }
    return result;
  }

  function randomHex(bytes = 24) {
    const a = new Uint8Array(bytes);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  return { getToken, setSession, clear, setUser, getUser, firstName, initials, sha256, randomHex };
})();
