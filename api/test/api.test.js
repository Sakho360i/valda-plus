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

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) },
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
