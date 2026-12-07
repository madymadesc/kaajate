# KaaJate – mise en route

Application 100 % JavaScript (modules natifs) : aucun compilateur, aucun outil à installer.
Ouvrez `index.html` avec l'aperçu de Spck, ou hébergez le dossier.

## 1. Configurer Supabase (une seule fois)
1. Créez un projet sur supabase.com.
2. **SQL Editor > New query** : collez `supabase.sql` puis **Run**.
3. **Project Settings > API** : copiez *Project URL* et la clé *anon public*.
4. Collez-les dans `src/utils/config.js` (`SUPABASE_URL`, `SUPABASE_KEY`).
5. (Optionnel) **Authentication > Providers > Email** : désactivez « Confirm email ».

## 2. Hors-ligne
Le mode hors-ligne exige **https** (GitHub Pages, Netlify, Cloudflare Pages…).
À chaque mise à jour, changez `kaajate-v9` en `kaajate-v10`… dans `sw.js`.

## 3. Données
- Tout est dans **IndexedDB**, avec ou sans compte. Connecté : synchronisation automatique (dernière modification gagnante).
- Sauvegarde manuelle : Menu > Paramètres > Exporter / Importer.
- Réglages : `DEFAULT_COUNTRY_CODE` dans `config.js` (indicatif WhatsApp, 223 = Mali).

## 4. Structure
- `src/utils` : `db.js` (IndexedDB), `sync.js` (compte + synchro), `utils.js` (outils), `config.js`
- `src/router` : navigation ; un dossier par écran dans `src/`
- `assets/styles` : `theme.css` (couleurs, thème sombre), `components.css`, `layout.css`, `modules.css`

## 5. Personnalisation
- **Paramètres > Apparence** : mode clair/sombre, couleur de l'application (8 couleurs + sélecteur libre), style des cartes (grille, liste, compact, coloré, bulles). Ces choix sont propres à chaque appareil.
- **Accueil > Choisir** : services favoris (synchronisés avec le compte).
- **Cloche (en haut à droite)** : rappels, stock faible/rupture, impayés de plus de 30 jours. Configurable dans Paramètres. Les alertes téléphone ne fonctionnent que si l'application est ouverte.

## 6. Reçus, factures, devis (repris de CSC Print)
- **Reçus** : ISAGO (avec saisie rapide par texte collé), Énergie (EDM SA, SOMAGEP), TV/Média, Mobile Money, et « Autre » (articles + TVA).
- **Factures / devis** : articles, lignes supplémentaires (remise, transport…), TVA, montant en lettres, devis → facture.
- **Aperçu A4 / A5**, impression, export **PDF** et **image** (les bibliothèques PDF se chargent à la demande, puis restent en cache).
- **En-têtes & pieds de page** : plusieurs modèles (nom, contacts, message, mentions), un par défaut, choisi à chaque document.
- **Importer CSC Print** : Paramètres > Importer un fichier (sauvegarde JSON de CSC Print : en-têtes et documents, sans doublons).
- Réglages (sigle des références, TVA, nombre par page) : Paramètres > Documents.

## 7. Vente et Coffre
- **Vente** : panier depuis les produits (ou article libre), remise, paiement espèces / Mobile Money / crédit. Une vente diminue le stock, ajoute une entrée au chiffre d'affaires (ou un impayé si crédit) et peut verser l'argent au coffre. Possibilité de créer un reçu ou d'annuler la vente (tout est remis en état).
- **Coffre** : solde, entrées et sorties, avec code de verrouillage facultatif (4 à 6 chiffres, verrou léger propre à l'appareil).

## 8. Gestes, formats, signatures, en-têtes
- **Listes** : toucher une carte = détail ; glisser à gauche = modifier ; glisser à droite = supprimer (avec confirmation). Les détails proposent aussi des boutons Modifier / Supprimer.
- **Impression** : A4, A5, A6, ticket 80 mm et ticket 58 mm (le plus petit), en impression, PDF ou image. Le dernier format choisi est mémorisé.
- **Signatures** : dans le formulaire d'un document, activez « Zones de signature » (une à gauche, une à droite, libellés libres ; un champ vide masque la zone).
- **En-têtes** : 6 modèles (classique, bandeau, élégant, minimal, encadré, latéral), couleur, logo, pied de page assorti. « Voir les modèles d'exemple » ouvre 6 exemples entièrement modifiables.
- **Suppression** : Paramètres > Supprimer des données : choisir un, plusieurs ou tous les services et une période (du ... au ...).

## 9. Codes-barres et accueil
- **Produits** : champ « Code-barres » avec bouton Scanner (caméra). L'icône code-barres du bandeau scanne un produit : fiche ouverte s'il existe, nouvelle fiche préremplie sinon. Un même code ne peut pas servir à deux produits.
- **Vente** : bouton Scanner = lecture en continu (le même article scanné deux fois augmente la quantité). Un lecteur USB/Bluetooth fonctionne aussi dans le champ de recherche (code puis Entrée).
- La caméra exige une connexion sécurisée (https). Sans BarcodeDetector (navigateur ancien), la bibliothèque ZXing se charge à la demande. La saisie manuelle du code reste toujours possible.
- **Accueil** : sous les favoris, les 5 dernières opérations (ventes, documents, impayés, CA, coffre, registre) ; toucher une ligne ouvre le service.

## 10. Contact, « Voir plus », verrouillage
- **Contact** regroupe Clients, Fournisseurs, Service client et Codes USSD (anciennes données conservées, anciennes adresses redirigées). Filtre « Vos contacts » (avec puces par type) et « Sur le téléphone ».
- **Contacts du téléphone** : un navigateur ne peut pas lire tout le répertoire sans votre accord. Sur Android (Chrome, https), « Choisir des contacts » ouvre le sélecteur du téléphone ; sinon, importez un fichier .vcf exporté depuis l'application Contacts. La liste reste sur l'appareil (non synchronisée). Depuis un contact : appeler, WhatsApp ou « Enregistrer dans vos contacts ».
- **Voir plus** : plus de pagination numérotée. Chaque liste affiche N éléments (Paramètres > Documents > « Éléments affichés par page », 10 par défaut) puis « Voir plus ».
- **Verrouillage** (Paramètres > Sécurité) : empreinte, visage ou code de déverrouillage du téléphone (WebAuthn, https requis) ET/OU code PIN. Avec les deux, l'écran propose les deux et chacun dépanne l'autre. Délai au choix. Retirer une méthode demande de se vérifier. Le verrouillage est propre à l'appareil.

## 11. Reçus rapides, impayés, devis peinture
- **Reçu ISAGO** et **Reçu EDM / SOMAGEP** : saisie rapide (ajout uniquement), ajoutables aux favoris. Les reçus créés sont enregistrés dans le service Reçu.
- **Impayés** : chaque dette a un montant et des paiements partiels (le reste à payer diminue). Paiement par client (réparti sur les plus anciennes dettes) ou par dette, annulation d'un paiement, filtres En cours / Soldés / Tous, barres de progression. Option « Ajouter au chiffre d'affaires » pour chaque paiement.
- **Devis peinture** : modèle fidèle à l'image (bannière avec rouleau et triangles, « Devis Estimatif / Travaux de Peinture », « Doit : », tableau Quantité / Désignation / Prix Unitaire / Montant avec lignes vides, Total Matériels / Main d'œuvre / Total Général, montant en lettres, signatures Propriétaire / Peintre). 5 modèles de couleur. L'en-tête vient de « En-têtes & pieds de page » (modèle « Bannière peinture » ou exemple « Peintre en bâtiment »). Le devis apparaît aussi dans le service Devis et peut être converti en facture.

## 12. Épargne, Opérations, services directs, onglets, CA
- **Épargne** : dépôts et retraits par client (solde calculé ; un retrait ne peut pas dépasser le solde).
- **Opérations** : historique de toutes les opérations (ventes, reçus, factures, devis, impayés, paiements, CA, épargne, registre, coffre), séparé par date (Aujourd'hui, Hier, 03 décembre 2026...), avec recherche, intervalle de dates et filtre par service. Toucher = détail, glisser à gauche = modifier (ouvre le formulaire), glisser à droite = supprimer. Même chose pour les 5 dernières opérations de l'accueil. Les opérations du coffre sont masquées si le coffre a un code.
- **Services directs** : Vente, Reçu, Facture, Devis et Registre ouvrent directement leur formulaire d'ajout ; leur historique est dans Opérations.
- **Barre d'onglets** (Paramètres) : 3, 4 ou 5 icônes, service de chaque icône au choix, 3 styles (flottante, classique, icônes seules).
- **Impayés** est aussi dans le menu et les favoris.
- **Chiffre d'affaires** : périodes (jour, 7 jours, mois, année, tout, personnalisé), comparaison avec la période précédente, catégories, origine automatique (ventes, paiements d'impayés : non modifiables à la main) ou manuelle, et onglet Statistiques (évolution, origine, catégories, jour de la semaine, meilleurs clients, produits les plus vendus). Graphiques intégrés : aucune bibliothèque externe, donc hors-ligne.
- **Logo** : icônes de l'application et logo vectoriel (assets/icon/logo.svg) d'après la nouvelle identité.
