// Une seule version pour toute l'application.
//   node scripts/set-version.mjs 1.4.1   -> change la version partout
//   node scripts/set-version.mjs         -> remet tout en accord avec update.json (utilisé aussi par GitHub)
// Fichiers tenus à jour : update.json, package.json, package-lock.json, src/utils/version.js, sw.js
import fs from "fs";

const read = (f) => fs.readFileSync(f, "utf8");
const arg = process.argv[2];
const ci = process.argv.includes("--ci");
const update = JSON.parse(read("update.json"));
const version = arg && !arg.startsWith("--") ? arg : update.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) { console.error(`Version invalide : « ${version} » (attendu : 1.4.1)`); process.exit(1); }

const changed = [];
const write = (file, next) => { if (read(file) !== next) { fs.writeFileSync(file, next); changed.push(file); } };

// update.json (les autres champs sont conservés tels quels)
write("update.json", JSON.stringify({ ...update, version }, null, 2) + "\n");

// package.json et package-lock.json
const pkg = JSON.parse(read("package.json"));
pkg.version = version;
write("package.json", JSON.stringify(pkg, null, 2) + "\n");
if (fs.existsSync("package-lock.json")) {
    const lock = JSON.parse(read("package-lock.json"));
    lock.version = version;
    if (lock.packages && lock.packages[""]) lock.packages[""].version = version;
    write("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
}

// version affichée dans l'application et nom du cache hors-ligne
write("src/utils/version.js", read("src/utils/version.js").replace(/APP_VERSION = "[^"]*"/, `APP_VERSION = "${version}"`));
write("sw.js", read("sw.js").replace(/var CACHE = "[^"]*";/, `var CACHE = "kaajate-${version}";`));

if (changed.length) {
    console.log(`Version ${version} appliquée à : ${changed.join(", ")}`);
    if (ci) console.log(`::warning::Les fichiers ${changed.join(", ")} n'étaient pas à la version ${version} de update.json. Lancez « npm run version:set » en local puis poussez pour les remettre d'accord.`);
} else console.log(`Toutes les versions sont déjà à ${version}`);
