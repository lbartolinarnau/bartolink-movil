// Genera movil/www a partir de ../frontend: librerías locales (sin CDN),
// Tailwind compilado, fuentes incluidas y service worker. Así la app funciona
// sin conexión, se instala como PWA y se empaqueta en el APK.
// Uso:  node scripts/build-www.mjs [ruta/a/frontend]
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
import { execFileSync } from "node:child_process"; import crypto from "node:crypto"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(process.argv[2] || path.join(ROOT, "..", "frontend"));
const OUT = path.join(ROOT, "www"); const NM = path.join(ROOT, "node_modules");
const SKIP = new Set(["index_v0_original.html", "servir_demo.bat", "servir_demo.py", "__pycache__", "_prueba_movil"]);
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: (p) => !SKIP.has(path.basename(p)) });
const V = path.join(OUT, "vendor"); fs.mkdirSync(V, { recursive: true });
const cp = (from, to) => fs.cpSync(path.join(NM, from), path.join(V, to), { recursive: true });
cp("leaflet/dist", "leaflet");
cp("chart.js/dist/chart.umd.js", "chart.umd.js");
cp("html2pdf.js/dist/html2pdf.bundle.min.js", "html2pdf.bundle.min.js");
cp("qrcodejs/qrcode.min.js", "qrcode.min.js");
cp("@fortawesome/fontawesome-free/css", "fontawesome/css");
cp("@fortawesome/fontawesome-free/webfonts", "fontawesome/webfonts");
// Fuentes: solo latin (español) para no inflar el APK
let fontsCss = "";
for (const [pkg, weights] of [["inter", [400, 500, 600, 700, 800]], ["montserrat", [600, 700, 800]]]) {
  fs.mkdirSync(path.join(V, "fonts"), { recursive: true });
  for (const w of weights) {
    for (const sub of ["latin", "latin-ext"]) {
      const f = `${pkg}-${sub}-${w}-normal.woff2`;
      fs.copyFileSync(path.join(NM, "@fontsource", pkg, "files", f), path.join(V, "fonts", f));
    }
    const css = fs.readFileSync(path.join(NM, "@fontsource", pkg, `${w}.css`), "utf8");
    fontsCss += css.split("/*").filter((b) => /latin(-ext)? \*\//.test(b.slice(0, 40)) || b.includes(`${pkg}-latin-${w}`) || b.includes(`${pkg}-latin-ext-${w}`))
      .map((b) => "/*" + b).join("")
      .replace(/url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\),\s*url\(\.\/files\/[^)]+\.woff\) format\('woff'\)/g, "url(./fonts/$1) format('woff2')");
  }
}
fs.writeFileSync(path.join(V, "fonts.css"), fontsCss);
// Tailwind compilado con la misma configuración que js/theme.js
const ctx = { window: { tailwind: {} } }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(SRC, "js", "theme.js"), "utf8"), ctx);
const twCfg = ctx.window.tailwind.config;
const colors = ["slate","gray","stone","emerald","green","lime","amber","yellow","red","rose","orange","cyan","teal","blue","sky","violet","purple","pink"];
const shades = [50,100,200,300,400,500,600,700,800,900,950];
const ops = ["", "/15", "/20", "/40", "/50", "/60", "/70", "/80"];
const safelist = [];
for (const c of colors) for (const s of shades) for (const o of ops) for (const u of ["bg","text","border","from"]) safelist.push(`${u}-${c}-${s}${o}`);
fs.writeFileSync(path.join(ROOT, "tailwind.config.cjs"), "module.exports = " + JSON.stringify({
  content: [path.join(OUT, "index.html"), path.join(OUT, "js/**/*.js")], safelist, theme: twCfg.theme }, null, 1));
fs.writeFileSync(path.join(ROOT, "tailwind.input.css"), "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n");
execFileSync(path.join(NM, ".bin", "tailwindcss"), ["-c", path.join(ROOT, "tailwind.config.cjs"), "-i", path.join(ROOT, "tailwind.input.css"), "-o", path.join(V, "tailwind.css"), "--minify"], { stdio: "inherit" });
// index.html: CDN -> local
let html = fs.readFileSync(path.join(OUT, "index.html"), "utf8");
const rep = (re, s) => { if (!re.test(html)) throw new Error("No encontrado: " + re); html = html.replace(re, s); };
rep(/\s*<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">/, "");
rep(/\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>/, "");
rep(/<link href="https:\/\/fonts\.googleapis\.com[^>]+>/, '<link rel="stylesheet" href="vendor/fonts.css">');
// Tailwind (CDN) inyectaba sus estilos al final del <head>: se carga el último para respetar el mismo orden
rep(/<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>/, "");
rep(/<\/head>/, '  <link rel="stylesheet" href="vendor/tailwind.css">\n</head>');
rep(/<link rel="stylesheet" href="https:\/\/unpkg\.com\/leaflet@[^"]+">/, '<link rel="stylesheet" href="vendor/leaflet/leaflet.css">');
rep(/<script src="https:\/\/unpkg\.com\/leaflet@[^"]+"><\/script>/, '<script src="vendor/leaflet/leaflet.js"></script>');
rep(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]+"><\/script>/, '<script src="vendor/chart.umd.js"></script>');
rep(/<script src="https:\/\/cdnjs[^"]+html2pdf[^"]+"><\/script>/, '<script src="vendor/html2pdf.bundle.min.js"></script>');
rep(/<script src="https:\/\/cdnjs[^"]+qrcode[^"]+"><\/script>/, '<script src="vendor/qrcode.min.js"></script>');
rep(/<link rel="stylesheet" href="https:\/\/cdnjs[^"]+font-awesome[^"]+">/, '<link rel="stylesheet" href="vendor/fontawesome/css/all.min.css">');
rep(/<!-- Librerías \(CDN\)[^>]*-->/, "<!-- Librerías incluidas en la app (funciona sin conexión) -->");
rep(/<\/body>/, `<script>
  // PWA: service worker (no se usa dentro del APK, que ya lleva los ficheros)
  if ("serviceWorker" in navigator && location.protocol === "https:" && !window.Capacitor) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
</script>
</body>`);
fs.writeFileSync(path.join(OUT, "index.html"), html);
// Service worker con la lista de ficheros y una versión basada en su contenido
const files = []; const hash = crypto.createHash("sha256");
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f);
  if (fs.statSync(p).isDirectory()) walk(p); else { const rel = path.relative(OUT, p).split(path.sep).join("/");
    if (/\.(map|txt)$/.test(rel) || /fontawesome\/webfonts\/.*\.ttf$/.test(rel) || /fontawesome\/css\/(?!all\.min)/.test(rel)) { if (!rel.startsWith("vendor")) {} else { fs.rmSync(p); continue; } }
    files.push(rel); hash.update(rel); hash.update(fs.readFileSync(p)); } } })(OUT);
const sw = fs.readFileSync(path.join(ROOT, "scripts", "sw.template.js"), "utf8")
  .replace("__VERSION__", hash.digest("hex").slice(0, 12)).replace("__FILES__", JSON.stringify(["./", ...files], null, 1));
fs.writeFileSync(path.join(OUT, "sw.js"), sw);
console.log(`www generado: ${files.length} ficheros`);
