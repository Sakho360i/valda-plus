import express from 'express';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';
import { signer, hacher, comparer, lireJeton, exiger, limiteur } from './auth.js';
import { extraire, estSigne, generer, skuMarketing, nettoyerLot, aleatoire } from './codes.js';
import { transaction } from './db.js';
import { localiser, decaler } from './lieux.js';

/**
 * @param db     base SQLite (ouvrirBase)
 * @param config { secret, otpMode: 'dev'|'sms', envoyerSms?: async (tel, message) => void, baseVerif }
 */
export function creerApp(db, config) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(lireJeton(config.secret));

  const q = (sql) => db.prepare(sql);

  // ------------------------------------------------------------------ Réglages de l'application (maintenance)
  const REGLAGES_DEFAUT = {
    maintenance: false,
    message: "L'application Valda+ est en maintenance. Merci de réessayer un peu plus tard.",
    version_min: 1,
    lien_maj: '',
  };
  const lireReglages = () => {
    const r = { ...REGLAGES_DEFAUT };
    for (const { cle, valeur } of q('SELECT cle, valeur FROM reglages').all()) {
      if (cle in r) r[cle] = JSON.parse(valeur);
    }
    return r;
  };

  // En maintenance, l'API publique et l'espace client sont fermés ; l'espace pro reste ouvert
  // pour que l'administrateur puisse travailler et rouvrir l'application.
  // ------------------------------------------------------------------ Registre des appareils
  // L'application envoie un identifiant anonyme (généré à l'installation) et quelques informations
  // techniques. Aucune adresse IP ni position GPS n'est enregistrée.
  const ID_APPAREIL = /^[A-Za-z0-9-]{8,64}$/;
  const enTete = (req, nom, max) => {
    const v = req.get(nom);
    if (!v) return null;
    try { return decodeURIComponent(v).slice(0, max); } catch { return String(v).slice(0, max); }
  };
  const majAppareil = q(`INSERT INTO appareils (id, modele, android, version_app, version_nom, ville, client_id, pro_id)
    VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET modele = excluded.modele, android = excluded.android, version_app = excluded.version_app,
      version_nom = excluded.version_nom, ville = COALESCE(excluded.ville, appareils.ville),
      client_id = COALESCE(excluded.client_id, appareils.client_id), pro_id = COALESCE(excluded.pro_id, appareils.pro_id),
      dernier_vu = datetime('now')`);

  app.use('/api', (req, res, next) => {
    const id = req.get('x-appareil-id');
    req.appareil = null;
    if (!id || !ID_APPAREIL.test(id)) return next();
    const version = Number(req.get('x-app-version'));
    majAppareil.run(id, enTete(req, 'x-appareil-modele', 80), enTete(req, 'x-appareil-android', 20),
      Number.isInteger(version) ? version : null, enTete(req, 'x-app-version-nom', 20), enTete(req, 'x-appareil-ville', 60),
      req.auth?.role === 'client' ? req.auth.id : null,
      req.auth && req.auth.role !== 'client' ? req.auth.id : null);
    req.appareil = q('SELECT id, bloque FROM appareils WHERE id = ?').get(id);
    // Un appareil bloqué ne peut plus rien faire, sauf lire /api/config pour afficher l'écran de blocage.
    if (req.appareil?.bloque && req.path !== '/config') {
      return res.status(403).json({ erreur: "Cet appareil a été bloqué par l'administrateur. Contactez Valda.", appareil_bloque: true });
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    const libre = req.path === '/config' || req.path === '/sante' || req.path.startsWith('/pro/');
    if (libre) return next();
    const r = lireReglages();
    if (r.maintenance) return res.status(503).json({ erreur: r.message, maintenance: true });
    next();
  });
  const produitJson = (p) => p && ({
    sku: p.sku, gamme: p.gamme, nom: p.nom, format: p.format, description: p.description,
    conseils: JSON.parse(p.conseils), nouveau: !!p.nouveau, prix: p.prix, points_scan: p.points_scan,
  });
  const produit = (sku) => q('SELECT * FROM produits WHERE sku = ? AND actif = 1').get(sku);
  const aujourdhui = () => new Date().toISOString().slice(0, 10);
  const telephoneValide = (t) => /^\d{9,15}$/.test(String(t ?? ''));
  // undefined = pas de position fournie ; false = position invalide ; sinon { lat, lon } dans le Sénégal.
  const positionValide = (corps) => {
    if (corps?.lat == null && corps?.lon == null) return undefined;
    const lat = Number(corps.lat), lon = Number(corps.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 12 || lat > 17 || lon < -17.8 || lon > -11) return false;
    return { lat: +lat.toFixed(6), lon: +lon.toFixed(6) };
  };
  // Erreurs gérées proprement
  const route = (fn) => (req, res, next) => {
    try { Promise.resolve(fn(req, res, next)).catch(next); } catch (e) { next(e); }
  };

  // ------------------------------------------------------------------ Public
  app.get('/api/sante', (_req, res) => res.json({ ok: true }));

  app.get('/api/config', route((req, res) => {
    res.set('cache-control', 'no-store').json({ ...lireReglages(), appareil_bloque: !!req.appareil?.bloque });
  }));

  app.get('/api/produits', route((_req, res) => {
    res.json(q('SELECT * FROM produits WHERE actif = 1 ORDER BY gamme, nom').all().map(produitJson));
  }));

  app.get('/api/promos', route((_req, res) => {
    res.json(q('SELECT id, titre, detail, code, jusquau FROM promos WHERE actif = 1').all());
  }));

  app.get('/api/recompenses', route((_req, res) => {
    res.json(q('SELECT id, titre, cout FROM recompenses WHERE actif = 1 ORDER BY cout').all());
  }));

  // ------------------------------------------------------------------ Connexion client par SMS (OTP)
  const limiteOtp = limiteur({ max: 5, fenetreMs: 15 * 60_000, cle: (req) => `${req.ip}|${req.body?.telephone}` });

  app.post('/api/auth/otp', limiteOtp, route(async (req, res) => {
    const { telephone } = req.body ?? {};
    if (!telephoneValide(telephone)) return res.status(400).json({ erreur: 'Numéro invalide (format 221XXXXXXXXX)' });
    const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
    q('INSERT INTO otp (telephone, hash, expire, essais) VALUES (?,?,?,0) ON CONFLICT(telephone) DO UPDATE SET hash=excluded.hash, expire=excluded.expire, essais=0')
      .run(telephone, hacher(otp), Date.now() + 10 * 60_000);
    if (config.otpMode === 'sms') {
      await config.envoyerSms(telephone, `Valda+ : votre code de connexion est ${otp}. Il expire dans 10 minutes.`);
      return res.json({ envoye: true });
    }
    res.json({ envoye: true, otp_dev: otp }); // mode développement uniquement
  }));

  app.post('/api/auth/otp/verifier', route((req, res) => {
    const { telephone, otp } = req.body ?? {};
    const ligne = q('SELECT * FROM otp WHERE telephone = ?').get(String(telephone ?? ''));
    if (!ligne || ligne.expire < Date.now() || ligne.essais >= 5) return res.status(401).json({ erreur: 'Code expiré, demandez-en un nouveau' });
    if (!comparer(otp, ligne.hash)) {
      q('UPDATE otp SET essais = essais + 1 WHERE telephone = ?').run(telephone);
      return res.status(401).json({ erreur: 'Code incorrect' });
    }
    q('DELETE FROM otp WHERE telephone = ?').run(telephone);
    q('INSERT INTO clients (telephone) VALUES (?) ON CONFLICT(telephone) DO NOTHING').run(telephone);
    const client = q('SELECT id, telephone, points FROM clients WHERE telephone = ?').get(telephone);
    res.json({ jeton: signer({ role: 'client', id: client.id }, config.secret, 90 * 86400), client });
  }));

  // ------------------------------------------------------------------ Vérification d'un QR (connexion facultative)
  const limiteScan = limiteur({ max: 60, fenetreMs: 60_000 });

  app.post('/api/verifier', limiteScan, route((req, res) => {
    const brut = String(req.body?.code ?? '').trim();
    const ville = req.body?.ville ? String(req.body.ville).trim().slice(0, 60) || null : enTete(req, 'x-appareil-ville', 60);
    const clientId = req.auth?.role === 'client' ? req.auth.id : null;

    const repondre = (verdict, extra = {}) => {
      q('INSERT INTO scans (code, sku, verdict, client_id, ville) VALUES (?,?,?,?,?)')
        .run(extra.code ?? brut.slice(0, 120), extra.produit?.sku ?? null, verdict, clientId, ville);
      res.json({ verdict, code: extra.code ?? brut, produit: extra.produit ?? null, lot: extra.lot ?? null,
        nb_scans: extra.nb ?? 0, points_gagnes: extra.points ?? 0, message: extra.message ?? null,
        solde: clientId ? q('SELECT points FROM clients WHERE id = ?').get(clientId)?.points ?? null : null });
    };

    const p = extraire(brut);
    if (!p) {
      const pr = produit(skuMarketing(brut) ?? '');
      return pr ? repondre('QR_MARKETING', { produit: produitJson(pr) }) : repondre('INVALIDE');
    }
    const enregistre = q('SELECT * FROM codes WHERE code = ?').get(p.code);
    if (!enregistre || !estSigne(p)) {
      return repondre('SUSPECT', { code: p.code, produit: produitJson(produit(p.sku)), lot: p.lot,
        message: "Ce code n'a jamais été émis par Valda." });
    }

    const resultat = transaction(db, () => {
      const nb = enregistre.nb_scans + 1;
      const autreVille = nb > 1 && ville && enregistre.premiere_ville && ville.toLowerCase() !== enregistre.premiere_ville.toLowerCase();
      let verdict = nb === 1 ? 'AUTHENTIQUE' : nb <= 3 ? 'DEJA_SCANNE' : 'SUSPECT';
      if (autreVille) verdict = 'SUSPECT';
      const pr = produit(enregistre.sku);
      let points = 0;
      if (nb === 1) {
        q("UPDATE codes SET nb_scans = 1, premier_scan_le = datetime('now'), premier_client_id = ?, premiere_ville = ? WHERE code = ?")
          .run(clientId, ville, p.code);
        if (clientId && pr) {
          points = pr.points_scan;
          q('UPDATE clients SET points = points + ? WHERE id = ?').run(points, clientId);
        }
      } else {
        q('UPDATE codes SET nb_scans = ? WHERE code = ?').run(nb, p.code);
      }
      return { verdict, nb, points, pr, autreVille };
    });

    let message = null;
    if (resultat.autreVille) message = 'Ce code a déjà été vérifié dans une autre ville.';
    else if (resultat.verdict === 'AUTHENTIQUE' && !clientId) message = 'Connectez-vous pour gagner des points à chaque scan.';
    repondre(resultat.verdict, { code: p.code, produit: produitJson(resultat.pr), lot: enregistre.lot,
      nb: resultat.nb, points: resultat.points, message });
  }));

  // ------------------------------------------------------------------ Espace client
  const client = exiger('client');

  app.get('/api/moi', client, route((req, res) => {
    const c = q('SELECT id, telephone, points, dernier_concours FROM clients WHERE id = ?').get(req.auth.id);
    if (!c) return res.status(404).json({ erreur: 'Compte introuvable' });
    const bons = q('SELECT titre, code, cree_le, utilise_le FROM bons WHERE client_id = ? ORDER BY id DESC').all(c.id);
    res.json({ ...c, peut_jouer: c.dernier_concours !== aujourdhui(), bons });
  }));

  app.post('/api/recompenses/:id/echanger', client, route((req, res) => {
    const r = q('SELECT * FROM recompenses WHERE id = ? AND actif = 1').get(req.params.id);
    if (!r) return res.status(404).json({ erreur: 'Cadeau introuvable' });
    const bon = transaction(db, () => {
      const maj = q('UPDATE clients SET points = points - ? WHERE id = ? AND points >= ?').run(r.cout, req.auth.id, r.cout);
      if (maj.changes === 0) return null;
      const code = `BON-${aleatoire(8)}`;
      q('INSERT INTO bons (client_id, recompense_id, titre, code) VALUES (?,?,?,?)').run(req.auth.id, r.id, r.titre, code);
      return { titre: r.titre, code };
    });
    if (!bon) return res.status(409).json({ erreur: 'Points insuffisants' });
    res.json({ bon, solde: q('SELECT points FROM clients WHERE id = ?').get(req.auth.id).points });
  }));

  app.post('/api/concours/jouer', client, route((req, res) => {
    const jour = aujourdhui();
    const maj = q('UPDATE clients SET dernier_concours = ? WHERE id = ? AND (dernier_concours IS NULL OR dernier_concours <> ?)')
      .run(jour, req.auth.id, jour);
    if (maj.changes === 0) return res.status(409).json({ erreur: "Déjà joué aujourd'hui, revenez demain" });
    const t = randomInt(100);
    const [message, gain] = t < 5 ? ['Jackpot ! +100 points', 100] : t < 25 ? ['Bravo ! +20 points', 20]
      : t < 70 ? ['Gagné : +5 points', 5] : ["Pas de chance aujourd'hui… revenez demain !", 0];
    q('UPDATE clients SET points = points + ? WHERE id = ?').run(gain, req.auth.id);
    res.json({ message, gain, solde: q('SELECT points FROM clients WHERE id = ?').get(req.auth.id).points });
  }));

  app.post('/api/partages/:sku', client, route((req, res) => {
    if (!produit(req.params.sku)) return res.status(404).json({ erreur: 'Produit introuvable' });
    const ins = q('INSERT OR IGNORE INTO partages (client_id, sku) VALUES (?,?)').run(req.auth.id, req.params.sku);
    if (ins.changes) q('UPDATE clients SET points = points + 5 WHERE id = ?').run(req.auth.id);
    res.json({ gain: ins.changes ? 5 : 0, solde: q('SELECT points FROM clients WHERE id = ?').get(req.auth.id).points });
  }));

  // ------------------------------------------------------------------ Espace pro
  // Le rôle et l'état du compte sont relus en base à chaque requête :
  // un compte désactivé ou rétrogradé perd ses droits immédiatement, même avec un jeton encore valide.
  const exigerPro = (...roles) => (req, res, next) => {
    if (!req.auth) return res.status(401).json({ erreur: 'Connexion requise' });
    if (req.auth.role === 'client') return res.status(403).json({ erreur: 'Accès refusé' });
    const p = q('SELECT id, nom, role, actif FROM pros WHERE id = ?').get(req.auth.id);
    if (!p || !p.actif) return res.status(401).json({ erreur: 'Compte désactivé ou introuvable' });
    if (!roles.includes(p.role)) return res.status(403).json({ erreur: 'Accès refusé' });
    req.auth = { ...req.auth, role: p.role };
    req.pro = p;
    next();
  };
  const pro = exigerPro('commercial', 'admin', 'superadmin');
  const admin = exigerPro('admin', 'superadmin');
  const superadmin = exigerPro('superadmin');

  app.post('/api/pro/connexion', limiteur({ max: 10, fenetreMs: 15 * 60_000, cle: (req) => `${req.ip}|${req.body?.telephone}` }), route((req, res) => {
    const { telephone, pin } = req.body ?? {};
    const p = q('SELECT * FROM pros WHERE telephone = ? AND actif = 1').get(String(telephone ?? ''));
    if (!p || !comparer(pin, p.pin_hash)) return res.status(401).json({ erreur: 'Téléphone ou PIN incorrect' });
    res.json({ jeton: signer({ role: p.role, id: p.id }, config.secret, 12 * 3600), pro: { id: p.id, nom: p.nom, role: p.role } });
  }));

  app.post('/api/pro/comptes', admin, route((req, res) => {
    const { telephone, nom, pin, role = 'commercial' } = req.body ?? {};
    if (!telephoneValide(telephone) || !nom || !/^\d{4,8}$/.test(String(pin ?? '')) || !['commercial', 'admin'].includes(role)) {
      return res.status(400).json({ erreur: 'telephone, nom, pin (4 à 8 chiffres) et role requis' });
    }
    if (role === 'admin' && req.auth.role !== 'superadmin') {
      return res.status(403).json({ erreur: 'Seul le super administrateur peut créer un administrateur' });
    }
    try {
      const r = q('INSERT INTO pros (telephone, nom, role, pin_hash) VALUES (?,?,?,?)').run(telephone, nom, role, hacher(pin));
      res.status(201).json({ id: Number(r.lastInsertRowid), telephone, nom, role });
    } catch {
      res.status(409).json({ erreur: 'Ce numéro existe déjà' });
    }
  }));

  app.get('/api/pro/comptes', admin, route((_req, res) => {
    res.json(q("SELECT id, telephone, nom, role, actif FROM pros ORDER BY CASE role WHEN 'superadmin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, nom").all()
      .map((p) => ({ ...p, actif: !!p.actif })));
  }));

  // Modifier un compte : actif, nouveau PIN, rôle (commercial <-> admin).
  // Admin : seulement les commerciaux, sans changer le rôle. Super admin : tous sauf les super admins.
  app.patch('/api/pro/comptes/:id', admin, route((req, res) => {
    const cible = q('SELECT * FROM pros WHERE id = ?').get(req.params.id);
    if (!cible) return res.status(404).json({ erreur: 'Compte introuvable' });
    const estSuper = req.auth.role === 'superadmin';
    if (cible.role === 'superadmin') return res.status(403).json({ erreur: 'Le super administrateur se gère dans les réglages Render' });
    if (!estSuper && cible.role !== 'commercial') return res.status(403).json({ erreur: 'Seul le super administrateur peut modifier un administrateur' });
    const { actif, pin, role } = req.body ?? {};
    if (role !== undefined) {
      if (!estSuper) return res.status(403).json({ erreur: 'Seul le super administrateur peut changer un rôle' });
      if (!['commercial', 'admin'].includes(role)) return res.status(400).json({ erreur: 'Rôle invalide' });
      q('UPDATE pros SET role = ? WHERE id = ?').run(role, cible.id);
    }
    if (pin !== undefined) {
      if (!/^\d{4,8}$/.test(String(pin))) return res.status(400).json({ erreur: 'Le PIN doit avoir 4 à 8 chiffres' });
      q('UPDATE pros SET pin_hash = ? WHERE id = ?').run(hacher(pin), cible.id);
    }
    if (actif !== undefined) q('UPDATE pros SET actif = ? WHERE id = ?').run(actif ? 1 : 0, cible.id);
    const p = q('SELECT id, telephone, nom, role, actif FROM pros WHERE id = ?').get(cible.id);
    res.json({ ...p, actif: !!p.actif });
  }));

  // ------------------------------------------------------------------ Appareils (administrateurs)
  app.get('/api/pro/appareils', admin, route((req, res) => {
    const jours = Math.min(Math.max(Number(req.query.jours) || 30, 1), 365);
    const compte = (j) => q(`SELECT COUNT(*) AS n FROM appareils WHERE dernier_vu >= datetime('now', ?)`).get(`-${j} days`).n;
    const liste = q(`
      SELECT a.*, c.telephone AS client_telephone, p.nom AS pro_nom, p.role AS pro_role
      FROM appareils a
      LEFT JOIN clients c ON c.id = a.client_id
      LEFT JOIN pros p ON p.id = a.pro_id
      WHERE a.dernier_vu >= datetime('now', ?) OR a.bloque = 1
      ORDER BY a.dernier_vu DESC LIMIT 1000`).all(`-${jours} days`);
    res.json({
      actifs: { jour: compte(1), semaine: compte(7), mois: compte(30) },
      total: q('SELECT COUNT(*) AS n FROM appareils').get().n,
      bloques: q('SELECT COUNT(*) AS n FROM appareils WHERE bloque = 1').get().n,
      versions: q(`SELECT COALESCE(version_nom, '?') AS version, version_app, COUNT(*) AS n FROM appareils
        WHERE dernier_vu >= datetime('now', ?) GROUP BY version_app, version_nom ORDER BY version_app DESC`).all(`-${jours} days`),
      appareils: liste.map((a) => ({ ...a, bloque: !!a.bloque })),
    });
  }));

  app.patch('/api/pro/appareils/:id', admin, route((req, res) => {
    const r = q('UPDATE appareils SET bloque = ? WHERE id = ?').run(req.body?.bloque ? 1 : 0, req.params.id);
    if (!r.changes) return res.status(404).json({ erreur: 'Appareil introuvable' });
    res.json({ ok: true });
  }));

  app.put('/api/pro/config', superadmin, route((req, res) => {
    const b = req.body ?? {};
    const maj = {};
    if ('maintenance' in b) maj.maintenance = !!b.maintenance;
    if ('message' in b) maj.message = String(b.message ?? '').slice(0, 500) || REGLAGES_DEFAUT.message;
    if ('version_min' in b) {
      const v = Number(b.version_min);
      if (!Number.isInteger(v) || v < 1) return res.status(400).json({ erreur: 'version_min doit être un entier ≥ 1' });
      maj.version_min = v;
    }
    if ('lien_maj' in b) {
      const l = String(b.lien_maj ?? '').trim();
      if (l && !/^https:\/\//.test(l)) return res.status(400).json({ erreur: 'Le lien doit commencer par https://' });
      maj.lien_maj = l;
    }
    const ins = q('INSERT INTO reglages (cle, valeur) VALUES (?,?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur');
    for (const [k, v] of Object.entries(maj)) ins.run(k, JSON.stringify(v));
    res.json(lireReglages());
  }));

  app.get('/api/pro/pdv', pro, route((_req, res) => {
    res.json(q(`SELECT p.*, (SELECT MAX(le) FROM visites v WHERE v.pdv_id = p.id) AS derniere_visite FROM pdv p ORDER BY ville, nom`).all());
  }));

  app.post('/api/pro/pdv', pro, route((req, res) => {
    const { nom, type, quartier, ville, telephone } = req.body ?? {};
    if (!nom || !ville) return res.status(400).json({ erreur: 'nom et ville requis' });
    const gps = positionValide(req.body);
    if (gps === false) return res.status(400).json({ erreur: 'Position GPS invalide (lat/lon hors du Sénégal)' });
    const id = `pdv-${aleatoire(8).toLowerCase()}`;
    q('INSERT INTO pdv (id, nom, type, quartier, ville, telephone, lat, lon) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, nom, type ?? null, quartier ?? null, ville, telephone ?? null, gps?.lat ?? null, gps?.lon ?? null);
    res.status(201).json({ id });
  }));

  // Position GPS d'une boutique (prise par le commercial sur place). Aucune position de client n'est stockée.
  app.put('/api/pro/pdv/:id/position', pro, route((req, res) => {
    const gps = positionValide(req.body);
    if (!gps) return res.status(400).json({ erreur: 'lat et lon requis (dans le Sénégal)' });
    const r = q('UPDATE pdv SET lat = ?, lon = ? WHERE id = ?').run(gps.lat, gps.lon, req.params.id);
    if (!r.changes) return res.status(404).json({ erreur: 'Point de vente introuvable' });
    res.json({ ok: true });
  }));

  // ------------------------------------------------------------------ Carte (page /carte)
  app.get('/api/pro/carte', pro, route((_req, res) => {
    const pdv = q(`SELECT p.id, p.nom, p.type, p.quartier, p.ville, p.lat, p.lon,
        (SELECT MAX(le) FROM visites v WHERE v.pdv_id = p.id) AS derniere_visite,
        (SELECT COUNT(*) FROM visites v WHERE v.pdv_id = p.id AND v.le >= datetime('now','-30 days')) AS visites_30j,
        (SELECT COUNT(*) FROM commandes c WHERE c.pdv_id = p.id AND c.statut <> 'annulee') AS commandes,
        (SELECT COALESCE(SUM(total),0) FROM commandes c WHERE c.pdv_id = p.id AND c.statut <> 'annulee') AS chiffre
      FROM pdv p ORDER BY p.ville, p.nom`).all().map((p) => {
      if (p.lat != null && p.lon != null) return { ...p, precision: 'gps' };
      const lieu = localiser(p.ville, p.quartier);
      if (!lieu) return { ...p, lat: null, lon: null, precision: null };
      return { ...p, ...decaler(p.id, lieu.lat, lieu.lon), precision: lieu.precision };
    });

    // Scans regroupés par ville (nom normalisé), sur 30 jours et depuis le début.
    const villes = new Map();
    const nonLocalisees = new Map();
    for (const s of q(`SELECT ville, verdict, (le >= datetime('now','-30 days')) AS recent, COUNT(*) AS n
                       FROM scans GROUP BY ville, verdict, recent`).all()) {
      const lieu = localiser(s.ville);
      if (!lieu) {
        const nom = s.ville || 'Ville inconnue';
        nonLocalisees.set(nom, (nonLocalisees.get(nom) ?? 0) + s.n);
        continue;
      }
      const v = villes.get(lieu.nom) ?? { nom: lieu.nom, lat: lieu.lat, lon: lieu.lon,
        scans: 0, scans_30j: 0, authentiques: 0, deja_scannes: 0, alertes: 0 };
      v.scans += s.n;
      if (s.recent) v.scans_30j += s.n;
      if (s.verdict === 'AUTHENTIQUE') v.authentiques += s.n;
      else if (s.verdict === 'DEJA_SCANNE') v.deja_scannes += s.n;
      else if (s.verdict === 'SUSPECT' || s.verdict === 'INVALIDE') v.alertes += s.n;
      villes.set(lieu.nom, v);
    }

    const alertes = q(`SELECT s.code, s.ville, s.verdict, s.le, p.nom AS produit FROM scans s
                       LEFT JOIN produits p ON p.sku = s.sku
                       WHERE s.verdict IN ('SUSPECT','INVALIDE') ORDER BY s.id DESC LIMIT 50`).all()
      .map((a) => {
        const lieu = localiser(a.ville);
        return lieu ? { ...a, ...decaler(`${a.code}${a.le}`, lieu.lat, lieu.lon) } : null;
      }).filter(Boolean);

    res.json({
      pdv,
      villes: [...villes.values()].sort((a, b) => b.scans - a.scans),
      villes_non_localisees: [...nonLocalisees].map(([nom, scans]) => ({ nom, scans })),
      alertes,
    });
  }));

  app.post('/api/pro/pdv/:id/visites', pro, route((req, res) => {
    if (!q('SELECT 1 FROM pdv WHERE id = ?').get(req.params.id)) return res.status(404).json({ erreur: 'Point de vente introuvable' });
    q('INSERT INTO visites (pdv_id, pro_id, note) VALUES (?,?,?)').run(req.params.id, req.auth.id, req.body?.note ?? null);
    res.status(201).json({ ok: true });
  }));

  app.post('/api/pro/commandes', pro, route((req, res) => {
    const { pdv_id, lignes } = req.body ?? {};
    if (!q('SELECT 1 FROM pdv WHERE id = ?').get(String(pdv_id ?? ''))) return res.status(400).json({ erreur: 'Point de vente inconnu' });
    if (!Array.isArray(lignes) || lignes.length === 0) return res.status(400).json({ erreur: 'Commande vide' });
    const detail = [];
    for (const l of lignes) {
      const pr = produit(String(l?.sku ?? ''));
      const qte = Number(l?.quantite);
      if (!pr || !Number.isInteger(qte) || qte < 1 || qte > 100000) return res.status(400).json({ erreur: `Ligne invalide : ${l?.sku}` });
      detail.push({ sku: pr.sku, nom: pr.nom, quantite: qte, prix: pr.prix });
    }
    const total = detail.reduce((s, l) => s + l.prix * l.quantite, 0);
    const r = q('INSERT INTO commandes (pdv_id, pro_id, lignes, total) VALUES (?,?,?,?)').run(pdv_id, req.auth.id, JSON.stringify(detail), total);
    res.status(201).json({ id: Number(r.lastInsertRowid), total, lignes: detail });
  }));

  app.get('/api/pro/commandes', pro, route((req, res) => {
    const lignes = req.auth.role === 'admin'
      ? q('SELECT c.*, p.nom AS pdv_nom FROM commandes c JOIN pdv p ON p.id = c.pdv_id ORDER BY c.id DESC LIMIT 200').all()
      : q('SELECT c.*, p.nom AS pdv_nom FROM commandes c JOIN pdv p ON p.id = c.pdv_id WHERE c.pro_id = ? ORDER BY c.id DESC LIMIT 200').all(req.auth.id);
    res.json(lignes.map((c) => ({ ...c, lignes: JSON.parse(c.lignes) })));
  }));

  app.patch('/api/pro/commandes/:id', admin, route((req, res) => {
    const statut = String(req.body?.statut ?? '');
    if (!['nouvelle', 'validee', 'livree', 'annulee'].includes(statut)) return res.status(400).json({ erreur: 'Statut invalide' });
    const r = q('UPDATE commandes SET statut = ? WHERE id = ?').run(statut, req.params.id);
    if (!r.changes) return res.status(404).json({ erreur: 'Commande introuvable' });
    res.json({ ok: true });
  }));

  // Inventaire : le commercial envoie les codes scannés, le serveur compte et repère les codes inconnus.
  app.post('/api/pro/inventaires', pro, route((req, res) => {
    const codes = Array.isArray(req.body?.codes) ? req.body.codes.slice(0, 5000) : [];
    const vus = new Set();
    const parSku = {};
    const suspects = [];
    for (const brut of codes) {
      const p = extraire(brut);
      if (!p || vus.has(p.code)) continue;
      vus.add(p.code);
      const c = q('SELECT sku FROM codes WHERE code = ?').get(p.code);
      if (!c || !estSigne(p)) { suspects.push(p.code); continue; }
      parSku[c.sku] = (parSku[c.sku] ?? 0) + 1;
    }
    const resultat = { par_sku: parSku, total: Object.values(parSku).reduce((a, b) => a + b, 0), suspects };
    const pdv = req.body?.pdv_id && q('SELECT id FROM pdv WHERE id = ?').get(req.body.pdv_id) ? req.body.pdv_id : null;
    q('INSERT INTO inventaires (pdv_id, pro_id, resultat) VALUES (?,?,?)').run(pdv, req.auth.id, JSON.stringify(resultat));
    res.json(resultat);
  }));

  // Génération d'un lot de codes uniques pour l'imprimeur (admin).
  app.post('/api/pro/lots', admin, route((req, res) => {
    const pr = produit(String(req.body?.sku ?? '').toUpperCase());
    const lot = nettoyerLot(req.body?.lot);
    const quantite = Number(req.body?.quantite);
    if (!pr || !lot || !Number.isInteger(quantite) || quantite < 1 || quantite > 200000) {
      return res.status(400).json({ erreur: 'sku, lot et quantite (1 à 200 000) requis' });
    }
    const { lotId, codes } = transaction(db, () => {
      const r = q('INSERT INTO lots (sku, lot, quantite, cree_par) VALUES (?,?,?,?)').run(pr.sku, lot, quantite, req.auth.id);
      const lotId = Number(r.lastInsertRowid);
      const ins = q('INSERT OR IGNORE INTO codes (code, sku, lot, lot_id) VALUES (?,?,?,?)');
      const codes = [];
      while (codes.length < quantite) {
        const c = generer(pr.sku, lot);
        if (ins.run(c, pr.sku, lot, lotId).changes) codes.push(c);
      }
      return { lotId, codes };
    });
    res.status(201).json({ lot_id: lotId, sku: pr.sku, lot, quantite, apercu: codes.slice(0, 24),
      export_csv: `/api/pro/lots/${lotId}/codes.csv` });
  }));

  app.get('/api/pro/lots', admin, route((_req, res) => {
    res.json(q(`SELECT l.*, (SELECT COUNT(*) FROM codes c WHERE c.lot_id = l.id AND c.nb_scans > 0) AS scannes
                FROM lots l ORDER BY l.id DESC LIMIT 200`).all());
  }));

  app.get('/api/pro/lots/:id/codes.csv', admin, route((req, res) => {
    const lignes = q('SELECT code FROM codes WHERE lot_id = ? ORDER BY rowid').all(req.params.id);
    if (!lignes.length) return res.status(404).json({ erreur: 'Lot introuvable' });
    res.type('text/csv').attachment(`lot-${req.params.id}.csv`);
    res.send('code,url\n' + lignes.map((l) => `${l.code},${config.baseVerif}${l.code}`).join('\n') + '\n');
  }));

  app.get('/api/pro/stats', pro, route((_req, res) => {
    const compte = (sql, ...a) => q(sql).get(...a).n;
    const parSku = Object.fromEntries(
      q("SELECT sku, COUNT(*) AS n FROM scans WHERE sku IS NOT NULL AND verdict IN ('AUTHENTIQUE','DEJA_SCANNE','SUSPECT') GROUP BY sku").all()
        .map((r) => [r.sku, r.n]),
    );
    res.json({
      scans: compte('SELECT COUNT(*) AS n FROM scans'),
      authentiques: compte("SELECT COUNT(*) AS n FROM scans WHERE verdict = 'AUTHENTIQUE'"),
      alertes: compte("SELECT COUNT(*) AS n FROM scans WHERE verdict IN ('SUSPECT','INVALIDE')"),
      clients: compte('SELECT COUNT(*) AS n FROM clients'),
      codes_emis: compte('SELECT COUNT(*) AS n FROM codes'),
      commandes: compte('SELECT COUNT(*) AS n FROM commandes'),
      chiffre_commandes: q('SELECT COALESCE(SUM(total),0) AS n FROM commandes WHERE statut <> ?').get('annulee').n,
      pdv_visites_30j: compte("SELECT COUNT(DISTINCT pdv_id) AS n FROM visites WHERE le >= datetime('now','-30 days')"),
      par_sku: parSku,
      par_ville: q("SELECT COALESCE(ville,'?') AS ville, COUNT(*) AS n FROM scans GROUP BY ville ORDER BY n DESC LIMIT 20").all(),
      campagnes: q('SELECT * FROM campagnes').all().map((c) => {
        const skus = JSON.parse(c.skus);
        return { id: c.id, nom: c.nom, canal: c.canal, periode: c.periode, objectif: c.objectif,
          scans: skus.reduce((s, k) => s + (parSku[k] ?? 0), 0) };
      }),
      alertes_recentes: q("SELECT s.code, s.ville, s.le, p.nom FROM scans s LEFT JOIN produits p ON p.sku = s.sku WHERE s.verdict IN ('SUSPECT','INVALIDE') ORDER BY s.id DESC LIMIT 20").all(),
    });
  }));

  // ------------------------------------------------------------------ Pages web
  const dossierPublic = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'public');
  app.use(express.static(dossierPublic, { maxAge: '1h' }));
  app.get('/admin', (_req, res) => res.sendFile(join(dossierPublic, 'admin.html')));
  app.get('/verif', (_req, res) => res.sendFile(join(dossierPublic, 'index.html')));
  app.get('/carte', (_req, res) => res.sendFile(join(dossierPublic, 'carte.html')));

  // ------------------------------------------------------------------ Erreurs
  app.use((_req, res) => res.status(404).json({ erreur: 'Introuvable' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ erreur: 'JSON invalide' });
    console.error(err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  });

  return app;
}
