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

// 2) Sécurité : pas de copie des données de l'application (adb backup, sauvegarde cloud) et pas de trafic non chiffré
xml = xml.replace('android:allowBackup="true"', 'android:allowBackup="false"');
if (!xml.includes("usesCleartextTraffic")) xml = xml.replace("<application", '<application\n        android:usesCleartextTraffic="false"');

if (xml !== before) fs.writeFileSync(file, xml);
console.log("Autorisations Android ajoutées :", missing.length, "| sauvegarde désactivée, trafic non chiffré interdit");
