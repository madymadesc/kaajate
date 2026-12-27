// Prépare le projet Android : autorisations dont KaaJate a besoin et réglages de sécurité de l'application
import fs from "fs";

const file = "android/app/src/main/AndroidManifest.xml";
let xml = fs.readFileSync(file, "utf8");
const before = xml;

// 1) Autorisations (caméra, contacts, biométrie, notifications, vibreur)
const lines = [
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.READ_CONTACTS" />',
    '<uses-permission android:name="android.permission.WRITE_CONTACTS" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.USE_BIOMETRIC" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />'
];
const missing = lines.filter(l => !xml.includes(l.match(/android:name="([^"]+)"/)[1]));
if (missing.length) xml = xml.replace(/<\/manifest>\s*$/, `    ${missing.join("\n    ")}\n</manifest>\n`);

// 3) Numéro de version Android (indispensable pour que les mises à jour s'installent par-dessus l'ancienne version)
const rel = JSON.parse(fs.readFileSync("update.json", "utf8"));
const [maj, min, pat] = rel.version.split(".").map(Number);
const gradleFile = "android/app/build.gradle";
let gradle = fs.readFileSync(gradleFile, "utf8");
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${maj * 10000 + min * 100 + pat}`).replace(/versionName\s+"[^"]*"/, `versionName "${rel.version}"`);
fs.writeFileSync(gradleFile, gradle);
console.log("Version Android :", rel.version, "(code", maj * 10000 + min * 100 + pat + ")");

// 4) Lien profond com.kaajate.app://auth : retour de la connexion Google / Facebook faite dans le navigateur
if (!xml.includes('android:scheme="com.kaajate.app"'))
    xml = xml.replace("</activity>", `    <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="com.kaajate.app" android:host="auth" />
            </intent-filter>
        </activity>`);

// 2) Sécurité : pas de copie des données de l'application (adb backup, sauvegarde cloud) et pas de trafic non chiffré
xml = xml.replace('android:allowBackup="true"', 'android:allowBackup="false"');
if (!xml.includes("usesCleartextTraffic")) xml = xml.replace("<application", '<application\n        android:usesCleartextTraffic="false"');

if (xml !== before) fs.writeFileSync(file, xml);
console.log("Autorisations Android ajoutées :", missing.length, "| sauvegarde désactivée, trafic non chiffré interdit");
