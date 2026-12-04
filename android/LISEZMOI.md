# Valda+ : application Android de marketing digital (prototype)

Application native Android (Kotlin + Jetpack Compose) pour les produits Valdafrique,
avec deux espaces dans la même app.

> Démo non officielle : prix, promotions, points de vente et campagnes sont des exemples.

## Espace client
- **Scanner** : vérification d'authenticité par QR unique (caméra ou saisie du code)
  → authentique / déjà scanné / contrefaçon possible, et signalement par WhatsApp.
- **Fidélité** : points gagnés à chaque premier scan (+10 pastilles, +20 Yotox), cadeaux à échanger, bons.
- **Accueil** : solde, jeu du jour (un tirage par jour), promotions à partager, nouveautés, historique.
- **Produits** : catalogue avec recherche et filtres par gamme, fiche produit avec QR et partage (+5 points).
- Un QR scanné avec l'appareil photo du téléphone ouvre directement l'app sur le résultat (lien `https://www.valdafrique.com/verif?c=…`).

## Espace pro (PIN de démo : 1942)
- **Tableau** : scans, authentiques, alertes contrefaçon, suivi des campagnes QR, scans par produit.
- **Commande** : choix du point de vente, quantités, total, envoi du bon de commande par WhatsApp.
- **Stock** : inventaire en scannant les étuis à la suite (chaque code n'est compté qu'une fois).
- **PDV** : points de vente, appel, envoi des promos par WhatsApp, visite, commande.
- **QR** : QR « fiche produit » et génération de codes uniques par lot, exportables pour l'imprimeur.

## Ouvrir et lancer
1. Installer **Android Studio** (version Koala 2024.1 ou plus récente).
2. *File › Open* → choisir le dossier `ValdaMarketing`. Laisser Gradle se synchroniser (connexion internet nécessaire la première fois).
3. Brancher un téléphone Android (mode développeur + débogage USB) ou lancer un émulateur, puis ▶ *Run*.
4. Pour obtenir un APK à partager : *Build › Build App Bundle(s) / APK(s) › Build APK(s)*.

Configuration minimale : Android 7.0 (API 24).

## Deux modes de fonctionnement
- **Démo hors ligne** (par défaut, `Config.API_URL = ""`) : tout reste sur le téléphone, PIN pro 1942.
- **Avec serveur** : renseigner `Config.API_URL` (dossier `valda-api`, voir son LISEZMOI).
  Les clients se connectent par SMS ; vérifications, points, cadeaux, jeu, commandes,
  inventaires, lots de codes et statistiques passent par le serveur.
  Si le serveur est injoignable, l'app contrôle seulement le format du code (« Vérification incomplète »).
  Test dans l'émulateur avec le serveur sur votre PC : `API_URL = "http://10.0.2.2:3000"`,
  connexion pro `221000000000` / `1942`.

## À régler avant la production
Tout est regroupé dans `app/src/main/java/sn/valda/marketing/data/Config.kt` :
- numéros WhatsApp des commandes et du service client (actuellement `221000000000`) ;
- adresses des QR (domaine de vérification) ;
- PIN de l'espace pro → remplacer par une vraie connexion (compte commercial).

Données à remplacer dans `data/Catalog.kt` : prix réels, promotions, points de vente, campagnes.

## Fonctionnement des codes uniques
Format : `VDA-<SKU>-<LOT>-<6 caractères>`, le dernier caractère étant une clé de contrôle.
L'app rejette ainsi un code inventé même hors connexion, et compte les scans de chaque code.

Avec le serveur, seul un code présent dans le registre (lots créés par l'admin et imprimés)
est reconnu authentique ; la clé de contrôle sert seulement à rejeter les faux codes hors connexion.

Reste à ajouter plus tard : notifications push (Firebase Cloud Messaging) pour les promos.

## Structure
```
app/src/main/java/sn/valda/marketing/
├── MainActivity.kt          point d'entrée, liens QR entrants
├── data/
│   ├── Models.kt            produits, promos, scans…
│   ├── Catalog.kt           catalogue et données d'exemple
│   ├── CodeVerifier.kt      format et contrôle des codes uniques
│   ├── Config.kt            réglages à adapter (dont API_URL)
│   ├── Api.kt               appels HTTP vers le serveur
│   └── AppViewModel.kt      logique (points, scans, panier, stock)
└── ui/
    ├── ValdaApp.kt          choix client / pro
    ├── Scanner.kt           caméra CameraX + ML Kit
    ├── Composants.kt, FicheProduit.kt, Outils.kt
    ├── client/EspaceClient.kt
    └── pro/EspacePro.kt
```
