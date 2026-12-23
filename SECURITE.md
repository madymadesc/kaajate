# Sécurité de KaaJate

## Ce qui est protégé

| Sujet | Protection |
|---|---|
| Injection de code (XSS) | Logo, couleurs et identifiants venant d'une sauvegarde importée ou du cloud sont validés avant d'être affichés ou enregistrés (`src/utils/security.js`). |
| Site web | En-têtes de sécurité et politique CSP stricte (`netlify.toml`) : seuls les scripts du site s'exécutent, connexions limitées au site et à Supabase, pas d'intégration dans un autre site (anti-clickjacking), HTTPS imposé. |
| Code PIN (application et coffre) | Hachage salé et lent (PBKDF2, 150 000 tours), plus de code stocké en clair. Après 5 erreurs : attente de 30 s, puis 1 min, 2 min... jusqu'à 1 h. Les anciens codes sont migrés automatiquement à la première utilisation. |
| Mots de passe | 8 caractères minimum à l'inscription et au changement, mots de passe évidents refusés. Les anciens mots de passe restent acceptés à la connexion. |
| Base Supabase | Chaque utilisateur ne voit que ses lignes (RLS), aucun accès pour les visiteurs non connectés, types de données et taille contrôlés (`supabase.sql`). |
| APK | Sauvegarde Android désactivée (pas d'extraction des données par `adb backup` ou cloud), trafic non chiffré interdit, débogage WebView désactivé, journaux coupés. |
| Dépendances | Versions figées (`package-lock.json`, `npm ci`), 0 faille connue dans le code livré (la bibliothèque PDF vulnérable, devenue inutile, a été retirée). |
| Compilation GitHub | Droits minimaux, secrets de signature donnés uniquement à l'étape qui en a besoin. |

## À faire une seule fois

### 1. Signer l'APK avec votre propre clé
Sans clé, GitHub fabrique un APK de **test** (debug), moins sûr : à ne pas distribuer.

1. Sur un ordinateur avec Java :
   `keytool -genkeypair -v -keystore kaajate.keystore -alias kaajate -keyalg RSA -keysize 2048 -validity 10000`
2. Encodez le fichier : `base64 -w0 kaajate.keystore` (Mac : `base64 -i kaajate.keystore`).
3. Sur GitHub : Settings > Secrets and variables > Actions > New repository secret. Créez :
   `KEYSTORE_B64` (le texte encodé), `KEYSTORE_PASSWORD`, `KEY_ALIAS` (kaajate), `KEY_PASSWORD`.
4. **Gardez le fichier `kaajate.keystore` et ses mots de passe en lieu sûr, hors de GitHub.** Sans eux, impossible de publier une mise à jour de l'application.

### 2. Réglages Supabase (tableau de bord)
- **SQL Editor** : exécutez `supabase.sql` (rejouable sans risque).
- **Authentication > Sign In / Providers > Email** : activez « Confirm email » ; longueur minimale du mot de passe à 8 et exigence de lettres et chiffres.
- **Authentication > Attack Protection** : activez la protection contre les robots (CAPTCHA) et gardez les limites de débit par défaut ; activez la protection contre les mots de passe compromis si votre offre le permet.
- **Authentication > URL Configuration** : « Site URL » = `https://kaajate.netlify.app` et n'autorisez que vos propres adresses de redirection.
- **Settings > API** : seul le schéma `public` doit être exposé. N'utilisez jamais la clé `service_role` dans l'application (seule la clé publique `sb_publishable_...` y est).

## Limites à connaître
- **Le verrouillage protège contre un curieux, pas contre un expert.** Les données restent stockées sur l'appareil sans chiffrement : sur le site web, quelqu'un qui maîtrise les outils du navigateur peut contourner l'écran de code. La vraie protection de l'appareil reste son propre verrouillage et le chiffrement d'Android.
- La session (jeton de connexion) est conservée sur l'appareil jusqu'à la déconnexion : déconnectez-vous sur un appareil partagé.
- Si le projet Supabase change d'adresse, mettez à jour `connect-src` dans `netlify.toml`.
