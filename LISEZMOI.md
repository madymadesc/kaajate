# KaaJate
Mady mades Camara
Application de gestion de commerce : ventes, reçus, factures, devis, devis peinture, impayés, épargne, CA et statistiques, contacts, produits, coffre, registre.
100 % JavaScript (modules natifs) : aucun compilateur. Fonctionne sans compte ; avec un compte Supabase, les données se synchronisent entre appareils.

## 1. Lancer le site
Ouvrez `index.html` (aperçu de l'éditeur) ou hébergez le dossier (GitHub Pages, Netlify...). Le mode hors-ligne et l'installation sur l'écran d'accueil exigent **https**.
Le numéro de version est unique : il se règle avec `npm run version:set -- 1.4.1` (voir `MISES-A-JOUR.md`). Le cache hors-ligne du site suit ce numéro automatiquement.

## 2. Compte et synchronisation (Supabase)
1. Supabase > **SQL Editor** : collez `supabase.sql` puis **Run** (une seule fois).
2. Supabase > **Project Settings > API** : copiez *Project URL* et la clé **anon public** (jamais la clé `service_role`).
3. Collez-les dans `src/utils/config.js` (`SUPABASE_URL`, `SUPABASE_KEY`).
4. Supabase > **Authentication** : fournisseur Email actif ; choisissez si « Confirm email » est demandé ; dans **URL Configuration**, renseignez l'adresse du site (pour le lien « mot de passe oublié »).

## 3. Application Android (APK)
Voir `ANDROID.md` : Capacitor + GitHub Actions, sans ordinateur.

## 4. Où sont les choses
- **Formulaires directs** : Vente, Reçu, Facture, Devis, Devis peinture, Registre, Reçus rapides (ISAGO, EDM/SOMAGEP). L'historique, la modification et la suppression se font dans **Opérations** (toucher = détail, glisser à gauche = modifier, à droite = supprimer).
- **Paramètres** (blocs repliables) : apparence (mode, couleur, style des cartes), barre d'onglets (activable/désactivable, 3 à 5 icônes, 3 styles), documents (sigle, TVA, éléments par page), notifications, sécurité (empreinte / visage / code du téléphone et/ou code PIN), sauvegarde, suppression par service et période.
- **Impayés** : paiements partiels qui se soustraient de la dette. **Épargne** : dépôts et retraits par client. **CA** : périodes, comparaison et statistiques.
- **En-têtes & pieds de page** : 7 modèles, couleur, logo, exemples modifiables. Les documents s'affichent de l'A4 au ticket 58 mm (liste déroulante des formats) et se partagent en image avec l'icône de partage du téléphone.
- Les données sont dans IndexedDB (sur l'appareil) ; sauvegarde manuelle : Paramètres > Sauvegarde.

## 5. Structure
`src/utils` (db, sync, lock, services, tabbar...), `src/router`, un dossier par écran dans `src/`, `assets/styles` (theme, components, layout, modules, documents).
