# KaaJate
*Mady mades Camara*

Application de gestion de commerce : ventes, reçus, factures, devis, devis peinture, impayés, épargne, CA et statistiques, contacts, produits, coffre, registre.
100 % JavaScript (modules natifs) : aucun compilateur. Fonctionne sans compte ; avec un compte, les données se synchronisent entre appareils (Supabase). Disponible comme site web (PWA, hébergé sur Netlify) et comme application Android (APK construit par GitHub).

## Sommaire
1. [Où sont les choses](#1-où-sont-les-choses)
2. [Le site web (Netlify)](#2-le-site-web-netlify)
3. [Compte, synchronisation et connexion Google / Facebook (Supabase)](#3-compte-synchronisation-et-connexion-google--facebook-supabase)
4. [L'application Android (APK)](#4-lapplication-android-apk)
5. [Publier une mise à jour de l'APK](#5-publier-une-mise-à-jour-de-lapk)
6. [Sécurité](#6-sécurité)
7. [Structure du projet](#7-structure-du-projet)

---

## 1. Où sont les choses
- **Formulaires directs** : Vente, Reçu, Facture, Devis, Devis peinture, Registre, Reçus rapides (ISAGO, EDM/SOMAGEP). L'historique, la modification et la suppression se font dans **Opérations** (toucher = détail, glisser à gauche = modifier, à droite = supprimer).
- **Accueil** : favoris, bandeau d'informations (impayés, stock, rappels), dernières opérations. Menu latéral : profil, paramètres, tous les services, en-têtes et pieds de page, coffre, contacts, À propos, mise à jour (quand elle existe), déconnexion.
- **Paramètres** (blocs repliables) : apparence (mode, couleur, style des cartes), barre d'onglets (activable/désactivable, 3 à 5 icônes, 3 styles), accueil (bandeau d'informations), documents (sigle, TVA, éléments par page), notifications, sécurité (code PIN et/ou empreinte ou visage), sauvegarde, suppression par service et période.
- **Profil** (sections repliables, une seule ouverte à la fois) : compte, changement du mot de passe, synchronisation (fréquence automatique, bouton Synchroniser, Tout resynchroniser), accès aux en-têtes de la boutique.
- **Impayés** : paiements partiels qui se soustraient de la dette. **Épargne** : dépôts et retraits par client. **CA** : périodes, comparaison et statistiques.
- **En-têtes & pieds de page** : 7 modèles, couleur, logo, exemples modifiables. Les documents s'affichent de l'A4 au ticket 58 mm (liste déroulante des formats) et se partagent en image avec l'icône de partage du téléphone.
- **Notifications** : rupture de stock dès qu'elle apparaît, impayés à partir d'une semaine, stock faible chaque dimanche à 9 h, rappels à l'heure choisie (même application fermée dans l'APK).
- Les données sont dans IndexedDB (sur l'appareil) ; sauvegarde manuelle : Paramètres > Sauvegarde.

## 2. Le site web (Netlify)
Netlify construit le site à chaque `git push` (réglages dans `netlify.toml`) : `npm ci --ignore-scripts && npm run www`, puis publie le dossier `www/` (généré, il n'est pas dans Git). Le mode hors-ligne et l'installation sur l'écran d'accueil exigent **https** (fourni par Netlify).
- Pour tester en local : ouvrez `index.html`, ou lancez `npm run www` puis servez `www/`.
- `netlify.toml` ajoute aussi les en-têtes de sécurité (voir [Sécurité](#6-sécurité)).
- Si l'écran reste blanc après un déploiement, une ancienne version est en cache : rechargez la page deux fois.
- Dans **À propos**, la version web propose le téléchargement de l'APK (dernière release GitHub).

## 3. Compte, synchronisation et connexion Google / Facebook (Supabase)
### Mise en place de la base
1. Supabase > **SQL Editor** : collez `supabase.sql` puis **Run** (le script peut être relancé sans risque ; il donne aussi l'accès nécessaire à l'API, obligatoire depuis 2026, et contrôle la taille et le type des données).
2. Supabase > **Project Settings > API** : copiez *Project URL* et la clé publique `sb_publishable_...` (jamais la clé `service_role`) dans `src/utils/config.js` (`SUPABASE_URL`, `SUPABASE_KEY`). Si l'adresse du projet change, mettez aussi à jour `connect-src` dans `netlify.toml`.
3. Supabase > **Authentication** :
   - **Sign In / Providers > Email** : « Confirm email » activé, mot de passe de 8 caractères minimum avec lettres et chiffres.
   - **Attack Protection** : protection anti-robots (CAPTCHA) ; gardez les limites de débit par défaut ; protection contre les mots de passe compromis si votre offre le permet.
   - **URL Configuration** : *Site URL* = `https://kaajate.netlify.app`. Dans *Redirect URLs*, ajoutez :
     - `https://kaajate.netlify.app/**` (site web),
     - `com.kaajate.app://auth` (application Android).
4. **Settings > API** : seul le schéma `public` doit être exposé.

### Connexion avec Google
1. [Google Cloud Console](https://console.cloud.google.com) > **APIs & Services > OAuth consent screen** : type *Externe*, nom de l'application, e-mail d'assistance ; publiez l'application.
2. **Credentials > Create credentials > OAuth client ID** > type **Web application**. Dans *Authorized redirect URIs*, ajoutez l'adresse de rappel de Supabase :
   `https://bcqeggrldhlwggkmddqo.supabase.co/auth/v1/callback`
3. Copiez le *Client ID* et le *Client secret*.
4. Supabase > **Authentication > Sign In / Providers > Google** : activez, collez le Client ID et le secret, enregistrez.

### Connexion avec Facebook
1. [Meta for Developers](https://developers.facebook.com) > **Create App**, ajoutez le produit **Facebook Login** (web).
2. **Facebook Login > Settings** > *Valid OAuth Redirect URIs* : la même adresse de rappel
   `https://bcqeggrldhlwggkmddqo.supabase.co/auth/v1/callback`
3. **Settings > Basic** : copiez l'*App ID* et l'*App Secret* ; renseignez l'adresse d'une politique de confidentialité, puis passez l'application en mode **Live** (sinon seuls vous et vos testeurs peuvent se connecter).
4. Supabase > **Authentication > Sign In / Providers > Facebook** : activez, collez l'App ID et le secret, enregistrez. Les permissions par défaut (`email`, `public_profile`) suffisent.

### Comment ça marche dans l'application
- Les boutons « Continuer avec Google / Facebook » de la page de connexion servent à la fois à se connecter et à créer un compte.
- **Site web** : l'utilisateur est envoyé chez le fournisseur, puis revient sur le site avec un code à usage unique, échangé contre sa session (flux PKCE : aucun jeton dans l'adresse de la page).
- **APK** : Google interdit la connexion dans une vue intégrée ; l'application ouvre donc le navigateur du téléphone, qui revient dans l'application par le lien `com.kaajate.app://auth` (déclaré automatiquement par `scripts/android-setup.mjs`).
- Un compte Google ou Facebook n'a pas de mot de passe : le bloc « Mot de passe » du Profil n'apparaît que pour les comptes e-mail. Si l'e-mail du compte Google ou Facebook est déjà celui d'un compte existant, Supabase relie en principe les deux connexions au même compte (réglage « liaison automatique des identités ») ; sinon un second compte est créé.
- Le lien « mot de passe oublié » ouvre le site sur une fenêtre « Nouveau mot de passe ».

### Synchronisation
Fréquence réglable dans **Profil** : en continu, chaque jour, tous les 3 jours, chaque semaine, chaque mois, ou jamais. En cas d'échec, le message indique la cause (accès refusé : relancer `supabase.sql` ; table introuvable ; session expirée ; pas de connexion). Le bouton **Tout resynchroniser** retélécharge tout le compte et renvoie tout ce qui est sur l'appareil.

## 4. L'application Android (APK)
Capacitor + GitHub Actions, sans ordinateur. Le workflow est `.github/workflows/build-apk.yml` ; il tourne à chaque `push` sur `main`/`master` ou avec **Actions > Construire l'APK KaaJate > Run workflow**.

### Première installation
1. Envoyez sur GitHub **tout le contenu du projet**, y compris le dossier caché `.github`.
2. Créez votre clé de signature, une seule fois (Java requis) :
   `keytool -genkeypair -v -keystore kaajate.keystore -alias kaajate -keyalg RSA -keysize 2048 -validity 10000`
3. Encodez-la : `base64 -w0 kaajate.keystore` (Mac : `base64 -i kaajate.keystore`).
4. GitHub > **Settings > Secrets and variables > Actions > New repository secret** : `KEYSTORE_B64` (le texte encodé), `KEYSTORE_PASSWORD`, `KEY_ALIAS` (kaajate), `KEY_PASSWORD`.
   **Gardez `kaajate.keystore` et ses mots de passe en lieu sûr, hors de GitHub** : sans eux, impossible de publier une mise à jour.
5. GitHub > **Settings > Actions > General > Workflow permissions** : *Read and write permissions* (nécessaire pour créer la release).
6. Le dépôt doit être **public** pour que l'application puisse lire les mises à jour.
7. Après la compilation (5 à 10 minutes), téléchargez `KaaJate.apk` dans l'onglet **Releases** du dépôt (pas besoin de décompresser) et installez-le. Autorisez l'installation depuis votre navigateur si Android le demande.

### Ce que fait le workflow
Met toutes les versions d'accord avec `update.json`, prépare le site (`npm run www`) avec les bibliothèques embarquées (tout fonctionne hors-ligne), crée le projet Android, ajoute les autorisations (caméra, contacts en lecture/écriture, biométrie, notifications, vibreur), règle la sécurité (sauvegarde Android désactivée, trafic non chiffré interdit), le lien de retour Google/Facebook et le numéro de version Android, génère les icônes depuis `resources/`, compile, **signe l'APK avec votre clé**, l'ajoute aux artefacts et publie la **release GitHub**.

### Dans l'APK
- **Déverrouillage** : code PIN et/ou empreinte, visage ou code du téléphone (plugin biométrique natif).
- **Contacts du téléphone** : import du répertoire complet (après autorisation).
- **Partage** : les documents se partagent en image par le partage Android (enregistrer, WhatsApp, e-mail...). Les sauvegardes passent aussi par le partage.
- **Scanner de codes-barres** : caméra du téléphone, avec bip et vibration à chaque code lu.
- **Notifications** : plugin natif `@capacitor/local-notifications` ; Paramètres > Notifications > alertes sur le téléphone.
- **Bouton retour du téléphone** : même comportement que la flèche de l'application ; à l'accueil, un double appui quitte.
- **Mise à jour** : bouton « Mise à jour disponible » dans le menu latéral (voir ci-dessous).
- `SUPABASE_URL` / `SUPABASE_KEY` de `src/utils/config.js` sont embarqués dans l'APK.

### À savoir
- Les versions des plugins sont figées dans `package-lock.json` (`npm ci`) : la construction donne toujours le même résultat. Si elle échoue, ouvrez le journal de l'étape en erreur dans l'onglet Actions.
- Changer l'identifiant de l'application : `appId` dans `capacitor.config.json` (et le lien `com.kaajate.app://auth` dans `src/utils/sync.js`, `scripts/android-setup.mjs` et Supabase).
- Un APK signé avec une autre clé ne s'installe pas par-dessus l'ancien : désinstallez d'abord.

## 5. Publier une mise à jour de l'APK
Tout se règle dans **un seul fichier : `update.json`**.

```json
{
  "version": "1.4.1",
  "mandatory": false,
  "notes": ["Ce qui change, une phrase par ligne", "..."]
}
```

1. Changez la version avec une seule commande (elle met à jour `update.json`, `package.json`, `package-lock.json`, `src/utils/version.js` et `sw.js`) :
   `npm run version:set -- 1.4.1`
   Puis écrivez les `notes` dans `update.json`. Mettez `"mandatory": true` pour que la fenêtre de mise à jour s'ouvre toute seule.
   (Toujours un numéro **plus grand** que le précédent. Si vous modifiez seulement `update.json`, GitHub remet les autres fichiers d'accord pendant la compilation, avec un avertissement.)
2. `git add -A`, `git commit`, `git push`.
3. GitHub compile l'APK, le signe avec votre clé, puis crée la release `v1.4.1` avec le fichier `KaaJate.apk` (onglet **Releases** du dépôt).
4. Les téléphones détectent la nouvelle version à l'ouverture de l'application (vérification au plus toutes les 6 h) : un point rouge apparaît sur le menu et le bouton **Mise à jour disponible** s'affiche avant « Se déconnecter ». L'annonce n'apparaît qu'une fois la release réellement publiée, et l'application n'accepte de télécharger que depuis le dépôt `madymadesc/kaajate`.
5. L'utilisateur touche **Télécharger la mise à jour** puis ouvre le fichier. Ses données sont conservées, car l'APK est signé avec la même clé.

Le numéro de version affiché (menu, À propos) vient aussi de `update.json`. Si vous poussez du code sans changer la version, l'APK de la release existante est simplement remplacé.

### Si aucune release n'apparaît
Ouvrez l'onglet **Actions**, puis la dernière exécution :
- **Pas d'étape « Publier la release GitHub »** : `.github/workflows/build-apk.yml` n'a pas été remplacé par la dernière version (le dossier `.github` est caché : activez l'affichage des fichiers cachés). Vérifiez qu'il n'existe qu'un seul fichier de workflow.
- **Étape rouge avec « Resource not accessible by integration » (403)** : réglez *Workflow permissions* sur *Read and write permissions* (voir plus haut), puis **Re-run all jobs**.
- **Une étape plus haut est rouge** : la compilation a échoué avant la release, lisez le journal de cette étape.
- **Aucune exécution** : le workflow ne démarre que sur un push vers `main` ou `master`, ou avec **Run workflow**.

## 6. Sécurité
| Sujet | Protection |
|---|---|
| Injection de code (XSS) | Logo, couleurs et identifiants venant d'une sauvegarde importée ou du cloud sont validés avant d'être affichés ou enregistrés (`src/utils/security.js`). |
| Site web | En-têtes de sécurité et politique CSP stricte (`netlify.toml`) : seuls les scripts du site s'exécutent, connexions limitées au site et à Supabase, pas d'intégration dans un autre site, HTTPS imposé. |
| Code PIN (application et coffre) | Hachage salé et lent (PBKDF2, 150 000 tours). Après 5 erreurs : attente de 30 s, puis 1 min, 2 min... jusqu'à 1 h. Les anciens codes sont migrés automatiquement. |
| Mots de passe | 8 caractères minimum à l'inscription et au changement, mots de passe évidents refusés. Les anciens mots de passe restent acceptés à la connexion. |
| Connexion Google / Facebook | Flux PKCE : aucun jeton dans l'adresse ; le code reçu n'est accepté que si une connexion a été lancée depuis cet appareil ; seuls les liens `com.kaajate.app://auth` sont acceptés dans l'APK. |
| Base Supabase | Chaque utilisateur ne voit que ses lignes (RLS), aucun accès pour les visiteurs non connectés, types de données et taille contrôlés (`supabase.sql`). |
| APK | Signé avec votre clé, sauvegarde Android désactivée, trafic non chiffré interdit, débogage WebView désactivé, journaux coupés, téléchargement des mises à jour limité à votre dépôt. |
| Dépendances | Versions figées (`package-lock.json`, `npm ci`), 0 faille connue dans le code livré. |
| Compilation GitHub | Secrets de signature donnés uniquement aux étapes qui en ont besoin. |

### Limites à connaître
- **Le verrouillage protège contre un curieux, pas contre un expert.** Les données restent stockées sur l'appareil sans chiffrement : sur le site web, quelqu'un qui maîtrise les outils du navigateur peut contourner l'écran de code. La vraie protection de l'appareil reste son propre verrouillage et le chiffrement d'Android.
- La session (jeton de connexion) est conservée sur l'appareil jusqu'à la déconnexion : déconnectez-vous sur un appareil partagé.
- N'utilisez jamais la clé `service_role` dans l'application (seule la clé publique `sb_publishable_...` y est).

## 7. Structure du projet
- `src/utils` : db, sync, security, lock, services, tabbar, updater, auth-return, version...
- `src/router` : routes de l'application ; un dossier par écran dans `src/` (home, login, profile, apropos, documents...).
- `assets/styles` : theme, components, layout, modules, documents. `assets/icon` : logo et icônes. `resources/` : sources des icônes Android.
- `scripts/` : `build-www.mjs` (prépare `www/`), `android-setup.mjs` (autorisations, sécurité, version Android, lien profond), `set-version.mjs` (une seule version partout).
- `update.json` : version, notes et mise à jour obligatoire. `supabase.sql` : base. `netlify.toml` : build et en-têtes du site. `.github/workflows/build-apk.yml` : construction, signature et publication de l'APK.
