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
- `GET|POST /api/pro/pdv` · `POST /api/pro/pdv/:id/visites`
- `GET|POST /api/pro/commandes` (prix recalculés par le serveur)
- `POST /api/pro/inventaires` `{codes[], pdv_id?}` → comptage + codes suspects
- `GET /api/pro/stats`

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

## Synchronisation Salesforce (facultative)
Renseignez `SALESFORCE_BRIDGE_URL` (adresse du service `salesforce-bridge`) et `SALESFORCE_BRIDGE_KEY`
(la clé `valda-plus` de son `BRIDGE_KEYS`). Sans ces deux variables, rien n'est envoyé.

- **Ce qui part :** les points de vente, les commerciaux (jamais le PIN ni les admins), les lots de QR (quantité
  et compteurs de scans, mis à jour après chaque scan), les clients (téléphone,
  points, date d'inscription, ville du premier scan) et les commandes (montant total et statut, pas encore les lignes).
  Les points de vente « (exemple) » et leurs commandes ne partent pas, ni les campagnes (ce sont des exemples ;
  les vraies campagnes sont dans Campagnes Pro).
- **Jamais envoyé :** une commande n'est jamais marquée payée (le paiement se confirme dans Salesforce contre le
  relevé Wave, Orange Money ou banque) ; l'accord WhatsApp n'est jamais supposé.
- **Boîte d'envoi :** chaque changement est noté dans la table `sync_salesforce`, envoyé toutes les 30 secondes
  (`SALESFORCE_SYNC_INTERVALLE_MS`). Si le pont ou Salesforce est indisponible, l'envoi est réessayé plus tard
  (30 s, 1 min, 2 min… jusqu'à 6 h) ; rien n'est perdu.
- **Suivi (admin) :**
  - `GET /api/pro/salesforce` : nombre en attente, bloqués, dernières erreurs ;
  - `POST /api/pro/salesforce/tout` : premier branchement, met en file toutes les données existantes ;
  - `POST /api/pro/salesforce/relancer` : renvoie les éléments bloqués après correction.
