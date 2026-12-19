// Prépare le dossier www/ (site complet, hors-ligne) pour Capacitor
import fs from "fs";
import path from "path";

const root = process.cwd();
const out = path.join(root, "www");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// Sur Netlify (site web) on garde le service worker (mode hors-ligne) ; dans l'APK il est inutile
const web = !!process.env.NETLIFY;
for (const item of ["main.js", "manifest.json", "src", "assets"].concat(web ? ["sw.js"] : [])) {
    fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
}

// Bibliothèques embarquées : l'application fonctionne sans Internet
const vendor = path.join(out, "vendor");
const take = (from, to) => {
    try { fs.cpSync(path.join(root, "node_modules", from), path.join(vendor, to), { recursive: true }); }
    catch (e) { console.warn("Fichier introuvable (npm install fait ?) :", from); }
};
take("@fortawesome/fontawesome-free/css/all.min.css", "fontawesome/css/all.min.css");
take("@fortawesome/fontawesome-free/webfonts", "fontawesome/webfonts");
take("@zxing/library/umd/index.min.js", "zxing.min.js");
take("html2canvas/dist/html2canvas.min.js", "html2canvas.min.js");
take("html2pdf.js/dist/html2pdf.bundle.min.js", "html2pdf.bundle.min.js");
if (!web) take("@capacitor/core/dist/capacitor.js", "capacitor.js");   // pont JS des plugins natifs (APK)

// index.html : ressources locales (et pas de service worker dans l'application)
let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = html.replace(/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome\/[^"]+/, "vendor/fontawesome/css/all.min.css");
if (!web) html = html.replace(/<script>\s*if \("serviceWorker"[\s\S]*?<\/script>/, "");
const local = { zxing: "vendor/zxing.min.js", html2canvas: "vendor/html2canvas.min.js", html2pdf: "vendor/html2pdf.bundle.min.js" };
const core = web ? "" : '<script src="vendor/capacitor.js"></script>\n  ';
html = html.replace('<script type="module" src="main.js"></script>', `${core}<script>window.KAAJATE_VENDOR = ${JSON.stringify(local)};</script>\n  <script type="module" src="main.js"></script>`);
fs.writeFileSync(path.join(out, "index.html"), html);
console.log("www/ prêt :", fs.readdirSync(out).join(", "));
