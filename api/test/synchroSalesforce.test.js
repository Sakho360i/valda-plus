import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ouvrirBase } from '../src/db.js';
import { creerApp } from '../src/app.js';
import { creerSynchro } from '../src/synchroSalesforce.js';

// Faux pont Salesforce : enregistre les envois et répond selon `reponses` (chemin → statut), 201 par défaut.
let envois, reponses, horloge, db, synchro, serveur, base;
const fauxPont = async (url, init) => {
  const chemin = new URL(url).pathname;
  envois.push({ chemin, corps: JSON.parse(init.body), auth: init.headers.authorization });
  const r = reponses[chemin] ?? 201;
  if (r === 'reseau') throw new Error('fetch failed');
  const corps = r < 300 ? { ok: true, id: 'SF1' } : { ok: false, code: 'X', error: 'refus', retryable: r === 503 };
  return new Response(JSON.stringify(corps), { status: r });
};

beforeEach(async () => {
  envois = []; reponses = {}; horloge = 1_000_000;
  db = ouvrirBase(':memory:', { adminTelephone: '221770000000', adminPin: '1942' });
  synchro = creerSynchro(db, { url: 'https://pont.test', cle: 'cle-de-test-0123456789', intervalleMs: 0, fetchImpl: fauxPont, maintenant: () => horloge, journal: () => {} });
  const app = creerApp(db, { secret: 'test-secret', otpMode: 'dev', baseVerif: 'x', envoyerSms: async () => {}, synchro });
  await new Promise((ok) => { serveur = app.listen(0, ok); });
  base = `http://127.0.0.1:${serveur.address().port}`;
});
afterEach(() => serveur.close());

async function api(methode, chemin, corps, jeton) {
  const r = await fetch(base + chemin, { method: methode, headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, corps: await r.json() };
}
const connexion = async (telephone, pin) => (await api('POST', '/api/pro/connexion', { telephone, pin })).corps.jeton;

async function commercialEtPdv() {
  const adm = await connexion('221770000000', '1942');
  const com = await api('POST', '/api/pro/comptes', { telephone: '221760000001', nom: 'Fatou Commerciale', pin: '1234' }, adm);
  const jeton = await connexion('221760000001', '1234');
  const pdv = (await api('POST', '/api/pro/pdv', { nom: 'Pharmacie Liberté', type: 'Pharmacie', ville: 'Dakar', telephone: '221330000001' }, jeton)).corps.id;
  return { adm, jeton, comId: com.corps.id, pdv };
}

test("une commande part après son point de vente et son commercial, sans le PIN ni les lignes", async () => {
  const { jeton, comId, pdv } = await commercialEtPdv();
  const cmd = await api('POST', '/api/pro/commandes', { pdv_id: pdv, lignes: [{ sku: 'YLQ1L', quantite: 3 }] }, jeton);
  assert.equal(cmd.statut, 201);

  const bilan = await synchro.traiter();
  assert.deepEqual(bilan, { envoyes: 3, reportes: 0, bloques: 0 });
  assert.deepEqual(envois.map((e) => e.chemin).slice(-1), ['/v1/commandes']);
  assert.ok(envois.findIndex((e) => e.chemin === '/v1/points-de-vente') < 2);
  assert.ok(envois.findIndex((e) => e.chemin === '/v1/commerciaux') < 2);
  assert.ok(envois.every((e) => e.auth === 'Bearer cle-de-test-0123456789'));

  const com = envois.find((e) => e.chemin === '/v1/commerciaux').corps;
  assert.deepEqual(Object.keys(com).sort(), ['id', 'nom', 'telephone']);
  const c = envois.find((e) => e.chemin === '/v1/commandes').corps;
  assert.equal(c.pdv_id, pdv);
  assert.equal(c.pro_id, comId);
  assert.equal(c.total, cmd.corps.total);
  assert.equal(c.statut, 'nouvelle');
  assert.equal('lignes' in c, false);
  assert.equal(synchro.etat().en_attente, 0);
});

test('un changement de statut renvoie la commande', async () => {
  const { adm, jeton, pdv } = await commercialEtPdv();
  const cmd = await api('POST', '/api/pro/commandes', { pdv_id: pdv, lignes: [{ sku: 'YLQ1L', quantite: 1 }] }, jeton);
  await synchro.traiter();
  envois = [];
  await api('PATCH', `/api/pro/commandes/${cmd.corps.id}`, { statut: 'livree' }, adm);
  await synchro.traiter();
  assert.equal(envois.length, 1);
  assert.equal(envois[0].corps.statut, 'livree');
});

test("la commande d'un admin part sans commercial ; les admins ne sont pas envoyés", async () => {
  const { adm, pdv } = await commercialEtPdv();
  await synchro.traiter();
  envois = [];
  await api('POST', '/api/pro/commandes', { pdv_id: pdv, lignes: [{ sku: 'YLQ1L', quantite: 1 }] }, adm);
  await synchro.traiter();
  assert.deepEqual(envois.map((e) => e.chemin).sort(), ['/v1/commandes', '/v1/points-de-vente']);
  assert.equal('pro_id' in envois.find((e) => e.chemin === '/v1/commandes').corps, false);
});

test("les points de vente d'exemple et leurs commandes ne partent pas", async () => {
  const adm = await connexion('221770000000', '1942');
  await api('POST', '/api/pro/commandes', { pdv_id: 'pdv1', lignes: [{ sku: 'YLQ1L', quantite: 1 }] }, adm);
  await synchro.traiter();
  assert.equal(envois.length, 0);
  assert.equal(synchro.etat().en_attente, 0);
});

test('un client part à sa connexion puis quand ses points changent', async () => {
  const tel = '221770000055';
  const otp = (await api('POST', '/api/auth/otp', { telephone: tel })).corps.otp_dev;
  const jeton = (await api('POST', '/api/auth/otp/verifier', { telephone: tel, otp })).corps.jeton;
  await synchro.traiter();
  assert.equal(envois.length, 1);
  assert.equal(envois[0].chemin, '/v1/clients');
  assert.equal(envois[0].corps.telephone, tel);
  assert.equal(envois[0].corps.points, 0);
  assert.equal('opt_in_whatsapp' in envois[0].corps, false);

  envois = [];
  await api('POST', '/api/partages/YLQ1L', null, jeton);
  await synchro.traiter();
  assert.equal(envois[0].corps.points, 5);
});

test('pont injoignable : la donnée reste en file et repart plus tard', async () => {
  const { pdv } = await commercialEtPdv();
  reponses['/v1/points-de-vente'] = 'reseau';
  const b1 = await synchro.traiter();
  assert.equal(b1.reportes, 1);
  assert.equal(synchro.etat().en_attente, 1);

  reponses = {};
  envois = [];
  assert.equal((await synchro.traiter()).envoyes, 0, 'pas avant le délai');
  horloge += 60_000;
  assert.equal((await synchro.traiter()).envoyes, 1);
  assert.equal(envois[0].corps.id, pdv);
  assert.equal(synchro.etat().en_attente, 0);
});

test('Salesforce indisponible (503) : réessai avec délai croissant', async () => {
  await commercialEtPdv();
  reponses['/v1/points-de-vente'] = 503;
  await synchro.traiter();
  horloge += 30_000;
  await synchro.traiter();
  const e = db.prepare("SELECT essais, prochain_essai FROM sync_salesforce WHERE type = 'pdv'").get();
  assert.equal(e.essais, 2);
  assert.equal(e.prochain_essai, horloge + 60_000);
});

test('donnée refusée (400) : bloquée, visible par l’admin, relançable', async () => {
  const { adm } = await commercialEtPdv();
  reponses['/v1/commerciaux'] = 400;
  const b = await synchro.traiter();
  assert.equal(b.bloques, 1);
  const etat = (await api('GET', '/api/pro/salesforce', null, adm)).corps;
  assert.equal(etat.bloques, 1);
  assert.equal(etat.erreurs[0].type, 'commercial');

  reponses = {};
  assert.equal((await api('POST', '/api/pro/salesforce/relancer', null, adm)).corps.relances, 1);
  assert.equal((await synchro.traiter()).envoyes, 1);
});

test('commande refusée faute de parent (422) : réessayée quelques fois avant blocage', async () => {
  const { jeton, pdv } = await commercialEtPdv();
  await synchro.traiter();
  await api('POST', '/api/pro/commandes', { pdv_id: pdv, lignes: [{ sku: 'YLQ1L', quantite: 1 }] }, jeton);
  reponses['/v1/commandes'] = 422;
  for (let i = 0; i < 5; i++) { await synchro.traiter(); horloge += 7 * 3600_000; }
  const e = db.prepare("SELECT statut, essais FROM sync_salesforce WHERE type = 'commande'").get();
  assert.equal(e.statut, 'bloque');
  assert.equal(e.essais, 5);
});

test("une donnée remise en file pendant l'envoi n'est pas effacée", async () => {
  const { pdv } = await commercialEtPdv();
  await synchro.traiter();
  synchro.ajouter('pdv', pdv);
  const lent = creerSynchro(db, {
    url: 'https://pont.test', cle: 'cle-de-test-0123456789', intervalleMs: 0, maintenant: () => horloge, journal: () => {},
    fetchImpl: async (url, init) => { synchro.ajouter('pdv', pdv); return fauxPont(url, init); },
  });
  await lent.traiter();
  assert.equal(synchro.etat().en_attente, 1);
});

test('premier branchement : tout envoyer, sauf les exemples', async () => {
  const { adm } = await commercialEtPdv();
  await synchro.traiter();
  const r = await api('POST', '/api/pro/salesforce/tout', null, adm);
  assert.equal(r.corps.en_file, 2); // le point de vente réel et le commercial
});

test('sans adresse de pont, la synchro est désactivée et rien ne change', async () => {
  const db2 = ouvrirBase(':memory:', {});
  const s = creerSynchro(db2, { url: '', cle: '' });
  assert.equal(s.active, false);
  assert.equal(db2.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'sync_salesforce'").get().n, 0);
});

test('un lot de QR part à sa création, puis ses compteurs à chaque scan', async () => {
  const adm = await connexion('221770000000', '1942');
  const lot = (await api('POST', '/api/pro/lots', { sku: 'YLQ1L', lot: 'L2612A', quantite: 3 }, adm)).corps;
  await synchro.traiter();
  const premier = envois.find((e) => e.chemin === '/v1/lots').corps;
  assert.equal(premier.id, lot.lot_id);
  assert.equal(premier.lot, 'L2612A');
  assert.equal(premier.quantite, 3);
  assert.equal(premier.scans_authentiques, 0);

  envois = [];
  const code = lot.apercu[0];
  await api('POST', '/api/verifier', { code, ville: 'Dakar' });
  await api('POST', '/api/verifier', { code, ville: 'Dakar' });
  await api('POST', '/api/verifier', { code, ville: 'Thiès' });
  await synchro.traiter();
  assert.equal(envois.length, 1, 'plusieurs scans = un seul envoi');
  const c = envois[0].corps;
  assert.deepEqual([c.scans_authentiques, c.scans_deja_scannes, c.scans_suspects], [1, 1, 1]);
});

test('premier branchement : les lots existants partent aussi', async () => {
  const adm = await connexion('221770000000', '1942');
  await api('POST', '/api/pro/lots', { sku: 'YLQ1L', lot: 'L1', quantite: 1 }, adm);
  await synchro.traiter();
  assert.equal((await api('POST', '/api/pro/salesforce/tout', null, adm)).corps.en_file, 1);
});

test('un administrateur qui redevient commercial part dans Salesforce ; un admin non', async () => {
  const sup = await connexion('221770000000', '1942');
  const a = (await api('POST', '/api/pro/comptes', { telephone: '221760000009', nom: 'Moussa Admin', pin: '1234', role: 'admin' }, sup)).corps;
  await synchro.traiter();
  assert.equal(envois.filter((e) => e.chemin === '/v1/commerciaux').length, 0);
  await api('PATCH', `/api/pro/comptes/${a.id}`, { role: 'commercial' }, sup);
  await synchro.traiter();
  const c = envois.filter((e) => e.chemin === '/v1/commerciaux');
  assert.equal(c.length, 1);
  assert.equal(c[0].corps.id, a.id);
});
