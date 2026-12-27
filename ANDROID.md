# Construire l'APK avec GitHub (sans ordinateur)

Le projet contient déjà tout le nécessaire : `package.json`, `capacitor.config.json`, `scripts/` et `.github/workflows/build-apk.yml`.

## Étapes
1. Créez un dépôt GitHub (privé ou public) et envoyez-y **tout le contenu du projet** (y compris le dossier caché `.github`).
2. Dans le dépôt : onglet **Actions** > « Construire l'APK KaaJate » > **Run workflow**.
3. Attendez la fin (environ 5 à 10 minutes). Ouvrez l'exécution terminée : en bas, **Artifacts > KaaJate-apk** (zip).
4. Décompressez, copiez `app-debug.apk` sur le téléphone et installez-le (autorisez l'installation depuis cette source).
Chaque `push` sur la branche `main` reconstruit l'APK automatiquement.

## Ce que fait le workflow
Prépare le site (`npm run www`) avec les bibliothèques embarquées (icônes, lecteur de codes-barres, export PDF : tout fonctionne hors-ligne), crée le projet Android, ajoute les autorisations (caméra, contacts en lecture/écriture, biométrie, notifications, vibreur), génère les icônes depuis `resources/`, puis compile.

## Dans l'APK
- **Déverrouillage** : empreinte, visage ou code du téléphone (plugin biométrique natif), en plus du code PIN.
- **Contacts du téléphone** : import du répertoire complet (après autorisation).
- **PDF, images, sauvegardes** : ouverts via le partage Android (enregistrer, WhatsApp, imprimer...).
- **Impression** : l'APK génère un PDF que vous imprimez depuis votre visionneuse (pas de boîte d'impression dans le navigateur intégré).
- **Scanner de codes-barres** : caméra du téléphone, avec bip et vibration à chaque code lu.
- **Notifications** : plugin natif `@capacitor/local-notifications` ; les rappels à venir sonnent même application fermée (Paramètres > Notifications > alertes sur le téléphone).
- Le `SUPABASE_URL` / `SUPABASE_KEY` de `src/utils/config.js` sont embarqués dans l'APK.

## À savoir
- L'APK produit est un APK de **test** (« debug ») : il s'installe directement. Pour le Play Store il faudra un APK/AAB signé (clé de signature à ajouter dans les « Secrets » GitHub).
- Les versions des plugins sont figées dans `package-lock.json` : la construction donne toujours le même résultat. Si elle échoue, ouvrez le journal de l'étape en erreur dans l'onglet Actions.
- Changer l'identifiant de l'application : `appId` dans `capacitor.config.json`.
