// Signature de l'APK « release » avec VOTRE clé (secrets GitHub). Variables attendues :
// KEYSTORE_FILE, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD
import fs from "fs";

const file = "android/app/build.gradle";
let g = fs.readFileSync(file, "utf8");
if (!g.includes("signingConfigs")) {
    g = g.replace("    buildTypes {", `    signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_FILE"))
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {`);
    g = g.replace("        release {\n            minifyEnabled", "        release {\n            signingConfig signingConfigs.release\n            minifyEnabled");
    fs.writeFileSync(file, g);
}
if (!g.includes("signingConfig signingConfigs.release")) { console.error("Signature : app/build.gradle non reconnu"); process.exit(1); }
console.log("Signature release configurée");
