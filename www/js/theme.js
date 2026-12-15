/* =====================================================================
 * BARTOLINK · Paleta corporativa "tierra" (tema claro beige)
 * ---------------------------------------------------------------------
 * Se redefinen las escalas de Tailwind que usa la interfaz, de modo que
 * toda la app adopta la identidad de marca sin tocar cada pantalla:
 *   slate   -> espresso / tierra (neutros, sacados del fondo del logo #3F312B)
 *   emerald -> oliva / encina (acción principal, "todo bien")
 *   amber   -> ocre / oro trufa (IGP, cosecha, avisos)
 *   red     -> terracota (crítico, borrar)
 *   cyan/teal -> salvia (agua de riego, sensores)
 *   blue/sky  -> azul polvo (lluvia)
 *   violet/purple/pink -> brezo (cosecha en calendario, IA)
 * Debe cargarse justo después del script de Tailwind.
 * ===================================================================== */
window.BL_THEME = {
  espresso: {
    50: "#f7f3ee", 100: "#efe8df", 200: "#ddd2c4", 300: "#c4b5a3", 400: "#a39280", 500: "#85735f",
    600: "#6a5a4a", 700: "#4f4238", 800: "#3a2f28", 900: "#2a221d", 950: "#1b1512",
  },
  olive: {
    50: "#f5f7ec", 100: "#e8eed2", 200: "#d2dea8", 300: "#b5c878", 400: "#9ab052", 500: "#7f963a",
    600: "#66792d", 700: "#4f5e25", 800: "#3f4a21", 900: "#343e1f", 950: "#1d230f",
  },
  ochre: {
    50: "#fcf7ec", 100: "#f7ebcf", 200: "#eed59c", 300: "#e3ba66", 400: "#d9a043", 500: "#c9852c",
    600: "#ad6823", 700: "#8f4f20", 800: "#754021", 900: "#61361f", 950: "#371b0e",
  },
  terracotta: {
    50: "#fbf3f0", 100: "#f6e2db", 200: "#ecc3b6", 300: "#df9c86", 400: "#cf7457", 500: "#bf5838",
    600: "#a5452b", 700: "#873725", 800: "#6f2f23", 900: "#5c2a21", 950: "#32130f",
  },
  sage: {
    50: "#f2f6f4", 100: "#e0ebe6", 200: "#c2d7cd", 300: "#9bbcad", 400: "#7fa898", 500: "#5c8473",
    600: "#48695c", 700: "#3c554b", 800: "#33463e", 900: "#2c3a34", 950: "#17201c",
  },
  dustblue: {
    50: "#f2f5f8", 100: "#e2e9ef", 200: "#c7d4df", 300: "#a2b6c7", 400: "#7d98ae", 500: "#627e96",
    600: "#4f667c", 700: "#425365", 800: "#394655", 900: "#323c48", 950: "#20262f",
  },
  heather: {
    50: "#f7f3f6", 100: "#ede3eb", 200: "#dcc8d8", 300: "#c3a3bd", 400: "#a77f9f", 500: "#8e6585",
    600: "#77516e", 700: "#61425a", 800: "#51384b", 900: "#453140", 950: "#281b24",
  },
  clay: {
    50: "#fbf5f0", 100: "#f4e4d6", 200: "#e8c7ab", 300: "#d9a37a", 400: "#c98455", 500: "#b46b3e",
    600: "#965532", 700: "#78442b", 800: "#623826", 900: "#512f22", 950: "#2c1710",
  },
  cream: "#F6F1E2",
};

// ---------------------------------------------------------------------
// Tema CLARO (beige). La interfaz se escribió con clases de tema oscuro
// (fondos slate-900/950, textos slate-200/300, chips X-950 + texto X-300).
// Para pasarla a claro sin reescribir cada pantalla, se remapean las
// tonalidades: lo que era fondo oscuro pasa a ser claro y viceversa.
// Los colores sólidos (600) se mantienen fuertes para los botones.
// ---------------------------------------------------------------------
window.BL_THEME.light = {
  bg: "#F3ECDF",       // beige claro (fondo de la app)
  surface: "#FFFCF6",  // tarjetas
  ink: "#2A221D",      // texto principal
};

(function () {
  const T = window.BL_THEME;
  // Neutros: valores elegidos a mano para fondo beige
  const neutral = {
    50: "#1B1512", 100: "#2A221D", 200: "#3A2F28", 300: "#4F4238", 400: "#6A5A4A", 500: "#85735F",
    600: "#A39280", 700: "#D3C5B0", 800: "#E6DCCB", 900: "#F1E9DC", 950: "#FBF7F0",
  };
  // Acentos: tintes claros para fondos de chips, tonos oscuros para textos, 600 sólido para botones
  const MAP = { 50: 950, 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 600, 700: 300, 800: 200, 900: 100, 950: 50 };
  const lighten = (scale) => Object.fromEntries(Object.keys(MAP).map((k) => [k, scale[MAP[k]]]));
  T.lightScales = {
    neutral,
    olive: lighten(T.olive), ochre: lighten(T.ochre), terracotta: lighten(T.terracotta), sage: lighten(T.sage),
    dustblue: lighten(T.dustblue), heather: lighten(T.heather), clay: lighten(T.clay),
  };
})();

if (window.tailwind) {
  const L = window.BL_THEME.lightScales;
  window.tailwind.config = {
    theme: {
      extend: {
        colors: {
          // "white" se usaba para el texto destacado sobre fondo oscuro: ahora es tinta espresso
          white: window.BL_THEME.light.ink,
          slate: L.neutral, gray: L.neutral, stone: L.neutral,
          emerald: L.olive, green: L.olive, lime: L.olive,
          amber: L.ochre, yellow: L.ochre,
          red: L.terracotta, rose: L.terracotta,
          orange: L.clay,
          cyan: L.sage, teal: L.sage,
          blue: L.dustblue, sky: L.dustblue,
          violet: L.heather, purple: L.heather, pink: L.heather,
          cream: window.BL_THEME.cream,
          brand: "#3F312B",
        },
        fontFamily: {
          sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
          display: ["Montserrat", "Inter", "system-ui", "sans-serif"],
        },
      },
    },
  };
}
