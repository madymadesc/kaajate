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

// Version de l'application = celle de update.json (un seul endroit à modifier pour publier une nouvelle version)
const release = JSON.parse(fs.readFileSync(path.join(root, "update.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(release.version)) throw new Error("update.json : « version » doit être de la forme 1.4.0");
const versionFile = path.join(out, "src", "utils", "version.js");
fs.writeFileSync(versionFile, fs.readFileSync(versionFile, "utf8").replace(/APP_VERSION = "[^"]*"/, `APP_VERSION = "${release.version}"`));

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
if (!web) take("@capacitor/core/dist/capacitor.js", "capacitor.js");   // pont JS des plugins natifs (APK)

// index.html : ressources locales (et pas de service worker dans l'application)
let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = html.replace(/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome\/[^"]+/, "vendor/fontawesome/css/all.min.css");
if (!web) html = html.replace('<script src="assets/sw-register.js"></script>', "");
const local = { zxing: "vendor/zxing.min.js", html2canvas: "vendor/html2canvas.min.js" };
const core = web ? "" : '<script src="vendor/capacitor.js"></script>\n  ';
fs.writeFileSync(path.join(out, "vendor", "config.js"), `window.KAAJATE_VENDOR = ${JSON.stringify(local)};\n`);
html = html.replace('<script type="module" src="main.js"></script>', `${core}<script src="vendor/config.js"></script>\n  <script type="module" src="main.js"></script>`);
// service worker du site web : plus de bibliothèques chargées depuis des CDN externes
if (web) fs.writeFileSync(path.join(out, "sw.js"), fs.readFileSync(path.join(root, "sw.js"), "utf8").replace(/var CDN = \[[\s\S]*?\];/, "var CDN = [];").replace(/var CACHE = "[^"]*";/, `var CACHE = "kaajate-${release.version}-${(process.env.COMMIT_REF || Date.now().toString(36)).slice(0, 7)}";`));
fs.writeFileSync(path.join(out, "index.html"), html);
console.log("www/ prêt :", fs.readdirSync(out).join(", "));
