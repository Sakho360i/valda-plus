import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ouvrirBase } from '../src/db.js';
import { creerApp } from '../src/app.js';
import { generer, extraire, estSigne } from '../src/codes.js';

let serveur, base;
const sms = [];

before(async () => {
  const db = ouvrirBase(':memory:', { adminTelephone: '221770000000', adminPin: '1942' });
  const app = creerApp(db, {
    secret: 'test-secret', otpMode: 'dev', baseVerif: 'https://www.valdafrique.com/verif?c=',
    envoyerSms: async (t, m) => sms.push([t, m]),
  });
  await new Promise((ok) => { serveur = app.listen(0, ok); });
  base = `http://127.0.0.1:${serveur.address().port}`;
});
after(() => serveur.close());

async function api(methode, chemin, corps, jeton, entetes = {}) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}), ...entetes },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const type = r.headers.get('content-type') ?? '';
  return { statut: r.status, corps: type.includes('json') ? await r.json() : await r.text() };
}

async function connecterClient(tel) {
  const a = await api('POST', '/api/auth/otp', { telephone: tel });
  assert.equal(a.statut, 200);
  const b = await api('POST', '/api/auth/otp/verifier', { telephone: tel, otp: a.corps.otp_dev });
  assert.equal(b.statut, 200);
  return b.corps.jeton;
}

test('format et clé de contrôle des codes', () => {
  const c = generer('PEU28', 'L2612A');
  const p = extraire(`https://www.valdafrique.com/verif?c=${c}`);
  assert.equal(p.code, c);
  assert.ok(estSigne(p));
  const falsifie = c.slice(0, -1) + (c.at(-1) === 'A' ? 'B' : 'A');
  assert.equal(estSigne(extraire(falsifie)), false);
});

test('catalogue public', async () => {
  const r = await api('GET', '/api/produits');
  assert.equal(r.statut, 200);
  assert.equal(r.corps.length, 24);
  assert.ok(Array.isArray(r.corps[0].conseils));
});

test('parcours complet : lot, scans, points, cadeau, inventaire, commande, stats', async () => {
  // Connexion admin et génération d'un lot
  const mauvais = await api('POST', '/api/pro/connexion', { telephone: '221770000000', pin: '0000' });
  assert.equal(mauvais.statut, 401);
  const adm = (await api('POST', '/api/pro/connexion', { telephone: '221770000000', pin: '1942' })).corps.jeton;
  const lot = await api('POST', '/api/pro/lots', { sku: 'YLQ1L', lot: 'l-26/12', quantite: 50 }, adm);
  assert.equal(lot.statut, 201);
  assert.equal(lot.corps.lot, 'L2612');
  assert.equal(lot.corps.apercu.length, 24);
  const [c1, c2, c3] = lot.corps.apercu;

  const csv = await api('GET', lot.corps.export_csv, null, adm);
  assert.equal(csv.statut, 200);
  assert.equal(csv.corps.trim().split('\n').length, 51);

  // Client connecté : 1er scan = authentique + points
  const jeton = await connecterClient('221771112233');
  let r = await api('POST', '/api/verifier', { code: `https://www.valdafrique.com/verif?c=${c1}`, ville: 'Dakar' }, jeton);
  assert.equal(r.corps.verdict, 'AUTHENTIQUE');
  assert.equal(r.corps.points_gagnes, 20);
  assert.equal(r.corps.solde, 20);
  assert.equal(r.corps.produit.sku, 'YLQ1L');

  // Re-scans : déjà scanné, puis suspect au 4e
  r = await api('POST', '/api/verifier', { code: c1, ville: 'Dakar' });
  assert.equal(r.corps.verdict, 'DEJA_SCANNE');
  await api('POST', '/api/verifier', { code: c1, ville: 'Dakar' });
  r = await api('POST', '/api/verifier', { code: c1, ville: 'Dakar' });
  assert.equal(r.corps.verdict, 'SUSPECT');

  // Même code dans une autre ville = suspect dès le 2e scan
  await api('POST', '/api/verifier', { code: c2, ville: 'Dakar' });
  r = await api('POST', '/api/verifier', { code: c2, ville: 'Kaolack' });
  assert.equal(r.corps.verdict, 'SUSPECT');

  // Code bien formé mais jamais émis
  r = await api('POST', '/api/verifier', { code: generer('YLQ1L', 'L2612') });
  assert.equal(r.corps.verdict, 'SUSPECT');
  // QR marketing et QR étranger
  r = await api('POST', '/api/verifier', { code: 'https://www.valdafrique.com/?produit=pfr28' });
  assert.equal(r.corps.verdict, 'QR_MARKETING');
  r = await api('POST', '/api/verifier', { code: 'https://exemple.com' });
  assert.equal(r.corps.verdict, 'INVALIDE');

  // Scan anonyme authentique : pas de points
  r = await api('POST', '/api/verifier', { code: c3 });
  assert.equal(r.corps.verdict, 'AUTHENTIQUE');
  assert.equal(r.corps.points_gagnes, 0);

  // Partage (une seule fois) et cadeaux
  r = await api('POST', '/api/partages/PEU28', null, jeton);
  assert.equal(r.corps.solde, 25);
  r = await api('POST', '/api/partages/PEU28', null, jeton);
  assert.equal(r.corps.gain, 0);
  r = await api('POST', '/api/recompenses/r1/echanger', null, jeton);
  assert.equal(r.statut, 409); // 25 < 50
  for (const c of lot.corps.apercu.slice(3, 5)) await api('POST', '/api/verifier', { code: c }, jeton);
  r = await api('POST', '/api/recompenses/r1/echanger', null, jeton);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.solde, 15);
  assert.match(r.corps.bon.code, /^BON-/);

  // Concours une fois par jour
  r = await api('POST', '/api/concours/jouer', null, jeton);
  assert.equal(r.statut, 200);
  r = await api('POST', '/api/concours/jouer', null, jeton);
  assert.equal(r.statut, 409);
  const moi = await api('GET', '/api/moi', null, jeton);
  assert.equal(moi.corps.peut_jouer, false);
  assert.equal(moi.corps.bons.length, 1);

  // Un client ne peut pas accéder à l'espace pro
  assert.equal((await api('GET', '/api/pro/stats', null, jeton)).statut, 403);

  // Commercial créé par l'admin
  r = await api('POST', '/api/pro/comptes', { telephone: '221775556677', nom: 'Awa', pin: '2468' }, adm);
  assert.equal(r.statut, 201);
  const com = (await api('POST', '/api/pro/connexion', { telephone: '221775556677', pin: '2468' })).corps.jeton;
  assert.equal((await api('POST', '/api/pro/lots', { sku: 'PEU28', lot: 'X', quantite: 1 }, com)).statut, 403);

  // Inventaire : doublon ignoré, faux code repéré
  r = await api('POST', '/api/pro/inventaires', { pdv_id: 'pdv1', codes: [c1, c1, c2, generer('YLQ1L', 'L2612')] }, com);
  assert.deepEqual(r.corps.par_sku, { YLQ1L: 2 });
  assert.equal(r.corps.suspects.length, 1);

  // Commande : prix calculés par le serveur
  r = await api('POST', '/api/pro/commandes', { pdv_id: 'pdv1', lignes: [{ sku: 'PEU28', quantite: 10 }, { sku: 'YLQ1L', quantite: 2 }] }, com);
  assert.equal(r.statut, 201);
  assert.equal(r.corps.total, 10 * 500 + 2 * 2500);
  r = await api('POST', '/api/pro/commandes', { pdv_id: 'pdv1', lignes: [{ sku: 'PEU28', quantite: -3 }] }, com);
  assert.equal(r.statut, 400);
  assert.equal((await api('GET', '/api/pro/commandes', null, com)).corps.length, 1);

  r = await api('POST', '/api/pro/pdv/pdv1/visites', { note: 'Présentoir installé' }, com);
  assert.equal(r.statut, 201);

  const stats = (await api('GET', '/api/pro/stats', null, com)).corps;
  assert.equal(stats.codes_emis, 50);
  assert.equal(stats.commandes, 1);
  assert.equal(stats.pdv_visites_30j, 1);
  assert.ok(stats.alertes >= 4);
  assert.ok(stats.campagnes.find((c) => c.id === 'c3').scans > 0);
});

test('OTP : mauvais code puis blocage', async () => {
  await api('POST', '/api/auth/otp', { telephone: '221779998877' });
  for (let i = 0; i < 5; i++) {
    const r = await api('POST', '/api/auth/otp/verifier', { telephone: '221779998877', otp: '000000x' });
    assert.equal(r.statut, 401);
  }
  const r = await api('POST', '/api/auth/otp/verifier', { telephone: '221779998877', otp: '123456' });
  assert.match(r.corps.erreur, /expiré/);
  assert.equal((await api('POST', '/api/auth/otp', { telephone: '12' })).statut, 400);
});

test('jeton falsifié refusé', async () => {
  const r = await api('GET', '/api/moi', null, 'abc.def.ghi');
  assert.equal(r.statut, 401);
});

test('pages web', async () => {
  for (const chemin of ['/', '/admin', '/verif?c=VDA-X', '/style.css']) {
    const r = await fetch(base + chemin);
    assert.equal(r.status, 200, chemin);
  }
  const accueil = await (await fetch(base + '/')).text();
  assert.match(accueil, /Vérifier un produit/);
  assert.equal((await fetch(base + '/inexistant')).status, 404);
});

test('mode maintenance', async () => {
  const adm = (await api('POST', '/api/pro/connexion', { telephone: '221770000000', pin: '1942' })).corps.jeton;
  let c = await api('GET', '/api/config');
  assert.equal(c.corps.maintenance, false);
  const com = (await api('POST', '/api/pro/connexion', { telephone: '221775556677', pin: '2468' })).corps.jeton;
  assert.equal((await api('PUT', '/api/pro/config', { maintenance: true }, com)).statut, 403);
  // Un administrateur simple n'a pas l'interrupteur
  await api('POST', '/api/pro/comptes', { telephone: '221778889900', nom: 'Admin2', pin: '1357', role: 'admin' }, adm);
  const adm2 = (await api('POST', '/api/pro/connexion', { telephone: '221778889900', pin: '1357' })).corps.jeton;
  assert.equal((await api('PUT', '/api/pro/config', { maintenance: true }, adm2)).statut, 403);

  c = await api('PUT', '/api/pro/config', { maintenance: true, message: 'Mise à jour en cours', version_min: 2, lien_maj: 'https://exemple.com/app.apk' }, adm);
  assert.equal(c.corps.maintenance, true);
  // API publique fermée avec le message, config et espace pro ouverts
  let r = await api('POST', '/api/verifier', { code: 'x' });
  assert.equal(r.statut, 503);
  assert.equal(r.corps.erreur, 'Mise à jour en cours');
  assert.equal((await api('GET', '/api/produits')).statut, 503);
  assert.equal((await api('GET', '/api/config')).corps.version_min, 2);
  assert.equal((await api('GET', '/api/pro/stats', null, adm)).statut, 200);
  assert.equal((await api('PUT', '/api/pro/config', { lien_maj: 'http://pas-https' }, adm)).statut, 400);

  c = await api('PUT', '/api/pro/config', { maintenance: false }, adm);
  assert.equal(c.corps.maintenance, false);
  assert.equal(c.corps.message, 'Mise à jour en cours');
  assert.equal((await api('GET', '/api/produits')).statut, 200);
  await api('PUT', '/api/pro/config', { version_min: 1 }, adm);
});

test('super administrateur et gestion des comptes', async () => {
  const sup = await api('POST', '/api/pro/connexion', { telephone: '221770000000', pin: '1942' });
  assert.equal(sup.corps.pro.role, 'superadmin');
  const jSup = sup.corps.jeton;
  const jAdm = (await api('POST', '/api/pro/connexion', { telephone: '221778889900', pin: '1357' })).corps.jeton;

  // Un admin ne crée pas d'admin, mais crée un commercial
  assert.equal((await api('POST', '/api/pro/comptes', { telephone: '221771010101', nom: 'X', pin: '1111', role: 'admin' }, jAdm)).statut, 403);
  const c = await api('POST', '/api/pro/comptes', { telephone: '221771010101', nom: 'Moussa', pin: '1111' }, jAdm);
  assert.equal(c.statut, 201);
  const jCom = (await api('POST', '/api/pro/connexion', { telephone: '221771010101', pin: '1111' })).corps.jeton;

  const liste = (await api('GET', '/api/pro/comptes', null, jAdm)).corps;
  assert.equal(liste[0].role, 'superadmin');
  const idSup = liste[0].id;
  const idAdm = liste.find((p) => p.telephone === '221778889900').id;

  // Personne ne touche au super admin ; l'admin ne touche pas un autre admin
  assert.equal((await api('PATCH', `/api/pro/comptes/${idSup}`, { actif: false }, jSup)).statut, 403);
  assert.equal((await api('PATCH', `/api/pro/comptes/${idAdm}`, { actif: false }, jAdm)).statut, 403);

  // Désactivation immédiate d'un commercial, même avec un jeton valide
  assert.equal((await api('GET', '/api/pro/stats', null, jCom)).statut, 200);
  assert.equal((await api('PATCH', `/api/pro/comptes/${c.corps.id}`, { actif: false }, jAdm)).statut, 200);
  assert.equal((await api('GET', '/api/pro/stats', null, jCom)).statut, 401);
  assert.equal((await api('POST', '/api/pro/connexion', { telephone: '221771010101', pin: '1111' })).statut, 401);

  // Nouveau PIN puis réactivation
  await api('PATCH', `/api/pro/comptes/${c.corps.id}`, { actif: true, pin: '2222' }, jAdm);
  assert.equal((await api('POST', '/api/pro/connexion', { telephone: '221771010101', pin: '2222' })).statut, 200);

  // Rétrogradation par le super admin : effet immédiat
  assert.equal((await api('PATCH', `/api/pro/comptes/${idAdm}`, { role: 'commercial' }, jAdm)).statut, 403);
  assert.equal((await api('PATCH', `/api/pro/comptes/${idAdm}`, { role: 'commercial' }, jSup)).statut, 200);
  assert.equal((await api('POST', '/api/pro/lots', { sku: 'PEU28', lot: 'Z', quantite: 1 }, jAdm)).statut, 403);
});

test('migration et resynchronisation du super admin', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { mkdtempSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const chemin = join(mkdtempSync(join(tmpdir(), 'valda-')), 'v.db');
  // Base au format précédent (sans superadmin)
  const vieille = new DatabaseSync(chemin);
  vieille.exec(`CREATE TABLE pros (id INTEGER PRIMARY KEY AUTOINCREMENT, telephone TEXT NOT NULL UNIQUE, nom TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('commercial','admin')), pin_hash TEXT NOT NULL, actif INTEGER NOT NULL DEFAULT 1);
    INSERT INTO pros (telephone, nom, role, pin_hash) VALUES ('221700000001','Ancien','commercial','x:y');`);
  vieille.close();
  let db = ouvrirBase(chemin, { adminTelephone: '221700000009', adminPin: '1234' });
  let roles = db.prepare('SELECT telephone, role FROM pros ORDER BY id').all();
  assert.deepEqual(roles.map((r) => r.role), ['commercial', 'superadmin']);
  db.close();
  // Changement de super admin sur Render : l'ancien redevient admin
  db = ouvrirBase(chemin, { adminTelephone: '221700000001', adminPin: '9999' });
  roles = Object.fromEntries(db.prepare('SELECT telephone, role FROM pros').all().map((r) => [r.telephone, r.role]));
  assert.equal(roles['221700000001'], 'superadmin');
  assert.equal(roles['221700000009'], 'admin');
  db.close();
});

test('registre des appareils et blocage', async () => {
  const sup = (await api('POST', '/api/pro/connexion', { telephone: '221770000000', pin: '1942' })).corps.jeton;
  const tel = { 'x-appareil-id': 'a1b2c3d4-0000-4000-8000-000000000001', 'x-appareil-modele': encodeURIComponent('Samsung Galaxy A15'),
    'x-appareil-android': '14', 'x-app-version': '5', 'x-app-version-nom': '1.4', 'x-appareil-ville': encodeURIComponent('Thiès') };
  const jClient = await connecterClient('221776543210');
  assert.equal((await api('GET', '/api/moi', null, jClient, tel)).statut, 200);
  // Un identifiant invalide est ignoré
  assert.equal((await api('GET', '/api/produits', null, null, { 'x-appareil-id': "x'; DROP" })).statut, 200);

  let r = (await api('GET', '/api/pro/appareils?jours=7', null, sup)).corps;
  const a = r.appareils.find((x) => x.id === tel['x-appareil-id']);
  assert.equal(a.modele, 'Samsung Galaxy A15');
  assert.equal(a.ville, 'Thiès');
  assert.equal(a.version_app, 5);
  assert.equal(a.client_telephone, '221776543210');
  assert.ok(r.actifs.jour >= 1);
  assert.ok(r.versions.some((v) => v.version === '1.4'));

  // La ville de l'appareil sert à la vérification des codes
  const lot = (await api('POST', '/api/pro/lots', { sku: 'PEU28', lot: 'APP', quantite: 1 }, sup)).corps.apercu[0];
  await api('POST', '/api/verifier', { code: lot }, jClient, tel);
  const stats = (await api('GET', '/api/pro/stats', null, sup)).corps;
  assert.ok(stats.par_ville.some((v) => v.ville === 'Thiès'));

  // Blocage : tout est refusé sauf /api/config qui le signale
  assert.equal((await api('PATCH', `/api/pro/appareils/${tel['x-appareil-id']}`, { bloque: true }, sup)).statut, 200);
  r = await api('POST', '/api/verifier', { code: lot }, jClient, tel);
  assert.equal(r.statut, 403);
  assert.equal(r.corps.appareil_bloque, true);
  assert.equal((await api('GET', '/api/config', null, null, tel)).corps.appareil_bloque, true);
  assert.equal((await api('GET', '/api/config')).corps.appareil_bloque, false);
  // Le même compte sur un autre téléphone n'est pas bloqué
  assert.equal((await api('GET', '/api/moi', null, jClient, { 'x-appareil-id': 'autre-appareil-0002' })).statut, 200);
  await api('PATCH', `/api/pro/appareils/${tel['x-appareil-id']}`, { bloque: false }, sup);
  assert.equal((await api('GET', '/api/moi', null, jClient, tel)).statut, 200);
  // Réservé aux administrateurs
  assert.equal((await api('GET', '/api/pro/appareils', null, jClient)).statut, 403);
});

test('localisation des villes et quartiers', async () => {
  const { localiser, normaliser } = await import('../src/lieux.js');
  assert.equal(normaliser(' Saint-Louis '), 'saint louis');
  assert.equal(localiser('St Louis').nom, 'Saint-Louis');
  assert.equal(localiser('THIÈS').nom, 'Thiès');
  assert.equal(localiser('Dakar', 'Médina').precision, 'quartier');
  assert.equal(localiser('Médina').nom, 'Médina');
  assert.equal(localiser('Thiès', 'Médina').nom, 'Thiès'); // le quartier ne compte qu'à Dakar
  assert.equal(localiser('Paris'), null);
});

test('carte du terrain', async () => {
  // Réservée aux comptes pro
  assert.equal((await api('GET', '/api/pro/carte')).statut, 401);
  const jClient = await connecterClient('221779990001');
  assert.equal((await api('GET', '/api/pro/carte', null, jClient)).statut, 403);

  const adm = (await api('POST', '/api/pro/connexion', { telephone: '221770000000', pin: '1942' })).corps.jeton;
  // Un scan d'un code inconnu à Kaolack → alerte placée à Kaolack ; une ville inconnue n'est pas placée
  await api('POST', '/api/verifier', { code: 'FAUX-CODE-123', ville: 'Kaolack' });
  await api('POST', '/api/verifier', { code: 'FAUX-CODE-456', ville: 'Ville Imaginaire' });

  let r = await api('GET', '/api/pro/carte', null, adm);
  assert.equal(r.statut, 200);
  const kaolack = r.corps.villes.find((v) => v.nom === 'Kaolack');
  assert.ok(kaolack && kaolack.alertes >= 1);
  assert.ok(r.corps.alertes.some((a) => a.ville === 'Kaolack' && a.lat > 13 && a.lat < 15));
  assert.ok(r.corps.villes_non_localisees.some((v) => v.nom === 'Ville Imaginaire'));
  // Les PDV d'exemple sont placés (quartier ou ville)
  const medina = r.corps.pdv.find((p) => p.id === 'pdv1');
  assert.equal(medina.precision, 'quartier');
  assert.ok(Math.abs(medina.lat - 14.684) < 0.01);

  // Position GPS d'une boutique
  assert.equal((await api('PUT', '/api/pro/pdv/pdv4/position', { lat: 48.85, lon: 2.35 }, adm)).statut, 400);
  assert.equal((await api('PUT', '/api/pro/pdv/inconnu/position', { lat: 14.8, lon: -16.9 }, adm)).statut, 404);
  assert.equal((await api('PUT', '/api/pro/pdv/pdv4/position', { lat: 14.7921, lon: -16.9301 }, adm)).statut, 200);
  r = await api('POST', '/api/pro/pdv', { nom: 'Boutique GPS', ville: 'Dakar', lat: 14.70, lon: -17.45 }, adm);
  assert.equal(r.statut, 201);
  assert.equal((await api('POST', '/api/pro/pdv', { nom: 'X', ville: 'Dakar', lat: 'abc', lon: 1 }, adm)).statut, 400);
  r = await api('GET', '/api/pro/carte', null, adm);
  const thies = r.corps.pdv.find((p) => p.id === 'pdv4');
  assert.equal(thies.precision, 'gps');
  assert.equal(thies.lat, 14.7921);

  // La page est servie
  const page = await api('GET', '/carte');
  assert.equal(page.statut, 200);
  assert.match(page.corps, /Carte du terrain/);
});
