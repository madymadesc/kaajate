# Publier une mise à jour de l'APK

Tout se règle dans **un seul fichier : `update.json`**.

```json
{
  "version": "1.4.1",
  "mandatory": false,
  "notes": ["Ce qui change, une phrase par ligne", "..."]
}
```

1. Modifiez `version` (toujours un numéro **plus grand** que le précédent) et `notes`.
   Mettez `"mandatory": true` pour que la fenêtre de mise à jour s'ouvre toute seule.
2. `git add -A`, `git commit`, `git push`.
3. GitHub compile l'APK, le signe avec votre clé, puis crée la release `v1.4.1` avec le fichier `KaaJate.apk` (onglet **Releases** du dépôt).
4. Les téléphones détectent la nouvelle version à l'ouverture de l'application (vérification au plus toutes les 6 h) : un point rouge apparaît sur le menu et le bouton **Mise à jour disponible** s'affiche avant « Se déconnecter ». L'annonce n'apparaît qu'une fois la release réellement publiée.
5. L'utilisateur touche **Télécharger la mise à jour** puis ouvre le fichier. Ses données sont conservées, car l'APK est signé avec la même clé.

À savoir :
- Le dépôt GitHub doit être **public**, sinon l'application ne peut pas lire `update.json` ni la release.
- La première fois, installez à la main l'APK contenant cette fonction ; les suivantes se feront depuis l'application. Si l'ancienne version installée n'était pas signée avec votre clé actuelle, désinstallez-la d'abord.
- Si vous poussez du code sans changer la version, l'APK de la release existante est simplement remplacé.
- Le numéro de version affiché (menu, À propos) vient aussi de `update.json`.
