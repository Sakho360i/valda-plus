# Valda+ : QR codes, anti-contrefaçon et marketing digital

Projet complet pour les produits Valdafrique (pastilles, chewing-gums, Yotox, parapharmacie).
Démo non officielle : prix, promotions et points de vente sont des exemples.

| Dossier | Contenu |
|---|---|
| [`android/`](android/) | Application Android native (Kotlin, Jetpack Compose) : espace client et espace pro |
| [`api/`](api/) | Serveur Node.js + SQLite : registre des codes, scans, fidélité, commandes, statistiques |
| [`prototype/`](prototype/) | Première maquette web (un seul fichier HTML) |

## Ce que GitHub fait automatiquement
- **À chaque modification de `android/`** : GitHub Actions compile l'application.
  L'APK se télécharge dans l'onglet **Actions** › dernier passage › *Artifacts* › `Valda-plus-apk`.
- **À chaque tag `v1.0`, `v1.1`…** : l'APK est publié dans une **Release** (page Releases du dépôt).
- **À chaque modification de `api/`** : les tests du serveur sont lancés, puis l'image Docker est
  publiée sur GitHub Container Registry (`ghcr.io/<compte>/<dépôt>-api`).

Créer une version :
```bash
git tag v1.0 && git push origin v1.0
```

## Mettre le serveur en ligne
GitHub héberge le code et les APK, pas les serveurs. Deux options simples :
1. **Render.com** : *New › Blueprint*, choisir ce dépôt ; le fichier `render.yaml` configure tout.
   Renseigner ensuite `ADMIN_TELEPHONE`, `ADMIN_PIN` et `SMS_WEBHOOK_URL`.
2. **Un VPS** avec Docker :
   ```bash
   docker run -d --env-file .env -p 3000:3000 -v valda-data:/data ghcr.io/<compte>/<dépôt>-api:latest
   ```
Puis mettre l'adresse HTTPS obtenue dans `android/app/src/main/java/sn/valda/marketing/data/Config.kt`
(`API_URL`) et pousser : GitHub recompile l'APK.

Détails : [`api/LISEZMOI.md`](api/LISEZMOI.md) et [`android/LISEZMOI.md`](android/LISEZMOI.md).
