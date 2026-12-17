// Ajoute au projet Android les autorisations dont KaaJate a besoin (caméra, contacts, biométrie, notifications, vibreur)
import fs from "fs";

const file = "android/app/src/main/AndroidManifest.xml";
let xml = fs.readFileSync(file, "utf8");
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
if (missing.length) {
    xml = xml.replace(/<\/manifest>\s*$/, `    ${missing.join("\n    ")}\n</manifest>\n`);
    fs.writeFileSync(file, xml);
}
console.log("Autorisations Android ajoutées :", missing.length);
