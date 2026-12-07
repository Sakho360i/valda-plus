# API Valda+ (serveur de l'application)

Serveur Node.js qui rend l'application **Valda+** réellement anti-contrefaçon :
registre de tous les codes imprimés, compteur de scans pour tout le pays, comptes clients
par SMS, points et cadeaux, espace commercial (commandes, inventaires, visites, statistiques).

- Node.js 22.13 ou plus récent, une seule dépendance (Express), base SQLite intégrée.
- Tests automatisés : `npm test`.

## Démarrer en local (5 minutes)
```bash
npm install
npm start            # http://localhost:3000, mode développement
```
En développement :
- compte administrateur créé automatiquement : téléphone `221000000000`, PIN `1942` ;
- le code SMS de connexion client est renvoyé dans la réponse (`otp_dev`), aucun SMS n'est envoyé.

Pour tester avec l'application Android dans l'émulateur, mettez dans
`app/src/main/java/sn/valda/marketing/data/Config.kt` :
```kotlin
const val API_URL = "http://10.0.2.2:3000"
```
Sur un vrai téléphone, utilisez l'adresse HTTPS du serveur déployé.

## Mettre en production
1. Copier `.env.example` en `.env` et remplir : `JWT_SECRET`, `ADMIN_TELEPHONE`, `ADMIN_PIN`,
   `SMS_WEBHOOK_URL` (le serveur refuse de démarrer si la clé manque ou si `OTP_MODE=dev`).
2. Lancer avec Docker :
   ```bash
   docker build -t valda-api .
   docker run -d --name valda-api --env-file .env -p 3000:3000 -v valda-data:/data valda-api
   ```
   Fonctionne sur tout VPS (OVH, Hetzner, DigitalOcean…) ou PaaS qui accepte Docker (Render, Railway, Fly.io).
3. Mettre un HTTPS devant (Caddy, Nginx + Let's Encrypt, ou celui du PaaS).
4. Sauvegarder chaque jour le volume `/data` (fichier `valda.db`).
5. Renseigner l'adresse HTTPS dans `Config.API_URL` de l'app, puis publier l'app.

### Envoi des SMS
Le serveur appelle `SMS_WEBHOOK_URL` en POST avec `{"telephone": "...", "message": "..."}`.
Reliez-le à votre fournisseur (Orange SMS API Sénégal, Twilio, etc.) ou remplacez la fonction
`envoyerSms` dans `src/server.js` par l'appel direct à son API.

## Faire imprimer les codes uniques
1. Se connecter en admin : `POST /api/pro/connexion`.
2. Créer un lot : `POST /api/pro/lots` avec `{"sku":"PEU28","lot":"L2612A","quantite":50000}`.
3. Télécharger `GET /api/pro/lots/<id>/codes.csv` (colonnes `code,url`) et l'envoyer à l'imprimeur :
   chaque étui reçoit un QR contenant l'`url` de sa ligne.

Ces opérations sont aussi possibles depuis l'onglet **QR** de l'espace pro de l'app (aperçu de 24 codes).

## Règles de vérification
| Situation | Verdict |
|---|---|
| Code émis, 1er scan | `AUTHENTIQUE` (+ points si le client est connecté) |
| 2e ou 3e scan, même ville | `DEJA_SCANNE` |
| 4e scan et plus, ou scan dans une autre ville que le 1er | `SUSPECT` |
| Code au bon format mais jamais émis | `SUSPECT` |
| QR fiche produit (`?produit=SKU`) | `QR_MARKETING` |
| Autre QR | `INVALIDE` |

Les seuils se modifient dans `src/app.js` (route `/api/verifier`).

## Points d'accès
Public
- `GET /api/sante` · `GET /api/produits` · `GET /api/promos` · `GET /api/recompenses`
- `POST /api/verifier` `{code, ville?}` (connexion client facultative)
- `POST /api/auth/otp` `{telephone}` → SMS · `POST /api/auth/otp/verifier` `{telephone, otp}` → jeton client

Client (jeton client)
- `GET /api/moi` (points, bons, jeu disponible)
- `POST /api/recompenses/:id/echanger` · `POST /api/concours/jouer` · `POST /api/partages/:sku`

Pro (jeton commercial ou admin)
- `POST /api/pro/connexion` `{telephone, pin}`
- `GET|POST /api/pro/pdv` (`lat`, `lon` facultatifs) · `POST /api/pro/pdv/:id/visites`
- `PUT /api/pro/pdv/:id/position` `{lat, lon}` : position GPS d'une boutique (dans le Sénégal)
- `GET|POST /api/pro/commandes` (prix recalculés par le serveur)
- `POST /api/pro/inventaires` `{codes[], pdv_id?}` → comptage + codes suspects
- `GET /api/pro/stats`
- `GET /api/pro/carte` : points de vente, scans par ville et alertes, avec coordonnées

## Carte du terrain (`/carte`)
Globe 3D (CesiumJS) réservé aux commerciaux et aux administrateurs (même connexion que `/admin`).
- **Scans par ville** : une colonne par ville, plus haute s'il y a plus de scans, rouge s'il y a beaucoup d'alertes.
- **Points de vente**, colorés par type ; un anneau orange signale ceux qui n'ont pas été visités depuis 30 jours.
- **Alertes contrefaçon** (codes suspects ou inconnus) qui clignotent, et une fiche au clic.
- Une liste « À visiter en priorité », une visite guidée et un **mode démo** (données inventées, signalées par un bandeau) pour présenter l'outil.

Rien à installer : Cesium est chargé depuis un CDN par le navigateur (environ 4 Mo, une seule fois).
Les positions sont approximatives (centre du quartier à Dakar, sinon de la ville, voir `src/lieux.js`),
sauf pour les boutiques dont le commercial a enregistré le GPS. Aucune position de client n'est enregistrée.
Une ville absente de `src/lieux.js` n'est pas placée sur la carte, mais elle reste comptée (« scans sans ville reconnue ») :
ajoutez-la dans la liste `VILLES` pour l'afficher.
Idée inspirée de [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view) (licence MIT).

Admin uniquement
- `POST /api/pro/comptes` `{telephone, nom, pin, role}` (créer un commercial)
- `POST /api/pro/lots` · `GET /api/pro/lots` · `GET /api/pro/lots/:id/codes.csv`
- `PATCH /api/pro/commandes/:id` `{statut: nouvelle|validee|livree|annulee}`

## Sécurité en place
- PIN et codes SMS hachés (scrypt), jamais stockés en clair.
- Sessions signées (HMAC-SHA256) : 90 jours pour les clients, 12 h pour les commerciaux.
- Code SMS valable 10 minutes, 5 essais maximum ; limitation des tentatives par IP.
- Points crédités dans une transaction : un même code ne rapporte des points qu'une fois.

## Données de départ
Le catalogue (24 produits repris de valdafrique.com), les promos, les cadeaux, les points de vente
et les campagnes sont chargés au premier démarrage depuis `src/donnees.js`.
**Les prix, promos et points de vente sont des exemples à remplacer.**
