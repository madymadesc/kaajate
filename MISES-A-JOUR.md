# Publier une mise à jour de l'APK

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
4. Les téléphones détectent la nouvelle version à l'ouverture de l'application (vérification au plus toutes les 6 h) : un point rouge apparaît sur le menu et le bouton **Mise à jour disponible** s'affiche avant « Se déconnecter ». L'annonce n'apparaît qu'une fois la release réellement publiée.
5. L'utilisateur touche **Télécharger la mise à jour** puis ouvre le fichier. Ses données sont conservées, car l'APK est signé avec la même clé.

À savoir :
- Le dépôt GitHub doit être **public**, sinon l'application ne peut pas lire `update.json` ni la release.
- La première fois, installez à la main l'APK contenant cette fonction ; les suivantes se feront depuis l'application. Si l'ancienne version installée n'était pas signée avec votre clé actuelle, désinstallez-la d'abord.
- Si vous poussez du code sans changer la version, l'APK de la release existante est simplement remplacé.
- Le numéro de version affiché (menu, À propos) vient aussi de `update.json`.

## Si aucune release n'apparaît
Ouvrez l'onglet **Actions** du dépôt, puis la dernière exécution :
- **Il n'y a pas d'étape « Publier la release GitHub »** : le fichier `.github/workflows/build-apk.yml` du dépôt n'a pas été remplacé par la nouvelle version (le dossier `.github` est caché : activez l'affichage des fichiers cachés). Vérifiez aussi qu'il n'existe qu'un seul fichier de workflow.
- **L'étape est rouge avec « Resource not accessible by integration » (403)** : Settings > Actions > General > Workflow permissions > cochez **Read and write permissions**, puis relancez (**Re-run all jobs**).
- **Une étape plus haut est rouge** : la compilation a échoué avant la release, lisez le journal de cette étape.
- **Aucune exécution** : le workflow ne démarre que sur un push vers `main` ou `master` (ou via le bouton **Run workflow**).
