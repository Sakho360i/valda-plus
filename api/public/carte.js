/* Valda+ · Carte du terrain (globe 3D CesiumJS).
   Données : GET /api/pro/carte (compte commercial, admin ou super admin). */
'use strict';

const $ = (s) => document.querySelector(s);
const fmt = (n) => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));
const echapper = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (d) => (d ? new Date(d.replace(' ', 'T') + 'Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'jamais');
const joursDepuis = (d) => (d ? (Date.now() - new Date(d.replace(' ', 'T') + 'Z')) / 86400000 : Infinity);

const COULEURS_PDV = {
  pharmacie: '#5fd08f', boutique: '#e0a526', superette: '#38bdf8', grossiste: '#c084fc', autre: '#e5e7eb',
};
const famillePdv = (type) => {
  const t = String(type ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (t.includes('pharma')) return 'pharmacie';
  if (t.includes('grossiste')) return 'grossiste';
  if (t.includes('superette') || t.includes('supermarche')) return 'superette';
  if (t.includes('boutique')) return 'boutique';
  return 'autre';
};

// ------------------------------------------------------------------ Globe
const viewer = new Cesium.Viewer('globe', {
  baseLayer: new Cesium.ImageryLayer(new Cesium.UrlTemplateImageryProvider({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maximumLevel: 19, credit: 'Esri, Maxar, Earthstar Geographics',
  })),
  baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false, navigationHelpButton: false,
  animation: false, timeline: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
});
viewer.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  maximumLevel: 19,
}));

const VUES = {
  // Caméra décalée vers l'ouest pour que Dakar ne passe pas sous le panneau de gauche.
  senegal: { destination: Cesium.Cartesian3.fromDegrees(-15.75, 9.9, 760000),
    orientation: { heading: 0, pitch: Cesium.Math.toRadians(-52), roll: 0 } },
  dakar: { destination: Cesium.Cartesian3.fromDegrees(-17.47, 14.55, 22000),
    orientation: { heading: 0, pitch: Cesium.Math.toRadians(-40), roll: 0 } },
};
viewer.camera.setView(VUES.senegal);

// ------------------------------------------------------------------ Connexion
let jeton = sessionStorage.getItem('valda_jeton');

async function api(chemin, options = {}) {
  const r = await fetch(chemin, {
    ...options,
    headers: { 'content-type': 'application/json', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) },
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { deconnecter(); throw new Error(d.erreur || 'Connexion requise'); }
  if (!r.ok) throw new Error(d.erreur || 'Erreur ' + r.status);
  return d;
}

function deconnecter() {
  jeton = null;
  sessionStorage.removeItem('valda_jeton');
  $('#contenu').classList.add('cache');
  $('#connexion').classList.remove('cache');
}

$('#connexion').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#msg').textContent = '';
  try {
    const d = await api('/api/pro/connexion', { method: 'POST', body: JSON.stringify({ telephone: $('#tel').value.trim(), pin: $('#pin').value }) });
    jeton = d.jeton;
    sessionStorage.setItem('valda_jeton', d.jeton);
    sessionStorage.setItem('valda_role', d.pro.role);
    sessionStorage.setItem('valda_nom', d.pro.nom);
    $('#pin').value = '';
    demarrer();
  } catch (err) {
    $('#msg').textContent = err.message;
    $('#non-localisees').textContent = `Erreur de chargement : ${err.message}`;
  }
});

// ------------------------------------------------------------------ Couches
const couches = {};
function brancher(nom, source) {
  if (couches[nom]) viewer.dataSources.remove(couches[nom], true);
  couches[nom] = source;
  source.show = document.querySelector(`[data-couche="${nom}"]`).checked;
  viewer.dataSources.add(source);
}
document.querySelectorAll('[data-couche]').forEach((c) => c.addEventListener('change', () => {
  if (couches[c.dataset.couche]) couches[c.dataset.couche].show = c.checked;
}));

const etiquette = (texte, distanceMax, extra = {}) => ({
  text: texte, font: 'bold 13px system-ui, sans-serif', fillColor: Cesium.Color.WHITE,
  showBackground: true, backgroundColor: Cesium.Color.fromCssColorString('rgba(8,28,17,0.78)'),
  verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
  distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, distanceMax),
  disableDepthTestDistance: Number.POSITIVE_INFINITY, ...extra,
});

/** Une colonne par ville : hauteur = nombre de scans ; couleur = part d'alertes (vert → rouge). */
function coucheVilles(villes) {
  const src = new Cesium.CustomDataSource('villes');
  const max = Math.max(1, ...villes.map((v) => v.scans));
  const vert = Cesium.Color.fromCssColorString('#5fd08f');
  const rouge = Cesium.Color.fromCssColorString('#e5484d');
  // Les colonnes ne s'affichent que vues de haut (au-delà de 70 km) : en vue ville, elles cacheraient les boutiques.
  const vuesDeHaut = new Cesium.DistanceDisplayCondition(70000, 5e6);
  for (const v of villes) {
    const hauteur = 3000 + (v.scans / max) * 70000;
    const partAlertes = v.scans ? v.alertes / v.scans : 0;
    // Une ville proche (< 30 km) d'une ville plus active n'affiche son nom que de près, pour éviter les chevauchements.
    const voisineDominante = villes.some((w) => w.scans > v.scans && Math.hypot(w.lat - v.lat, w.lon - v.lon) < 0.3);
    src.entities.add({
      position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, hauteur / 2),
      cylinder: { length: hauteur, topRadius: 4500, bottomRadius: 4500, distanceDisplayCondition: vuesDeHaut,
        material: Cesium.Color.lerp(vert, rouge, Math.min(1, partAlertes * 4), new Cesium.Color()).withAlpha(0.88) },
      properties: { genre: 'ville', donnees: v },
    });
    src.entities.add({
      position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, hauteur + 300),
      label: etiquette(`${v.nom} · ${fmt(v.scans)} scans`, voisineDominante ? 250000 : 5e6,
        { distanceDisplayCondition: new Cesium.DistanceDisplayCondition(70000, voisineDominante ? 250000 : 5e6) }),
      properties: { genre: 'ville', donnees: v },
    });
  }
  return src;
}

function couchePdv(pdv) {
  const src = new Cesium.CustomDataSource('pdv');
  const maxChiffre = Math.max(1, ...pdv.map((p) => p.chiffre));
  for (const p of pdv.filter((x) => x.lat != null)) {
    const enRetard = joursDepuis(p.derniere_visite) > 30;
    src.entities.add({
      position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat),
      point: {
        pixelSize: 9 + Math.sqrt(p.chiffre / maxChiffre) * 10,
        color: Cesium.Color.fromCssColorString(COULEURS_PDV[famillePdv(p.type)]),
        outlineColor: enRetard ? Cesium.Color.fromCssColorString('#f08c2e') : Cesium.Color.fromCssColorString('#082c17'),
        outlineWidth: enRetard ? 3 : 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: etiquette(p.nom, 9000, { font: '12px system-ui, sans-serif', pixelOffset: new Cesium.Cartesian2(0, -14) }),
      properties: { genre: 'pdv', donnees: p },
    });
  }
  return src;
}

function coucheAlertes(alertes) {
  const src = new Cesium.CustomDataSource('alertes');
  const debut = Date.now();
  for (const a of alertes) {
    src.entities.add({
      position: Cesium.Cartesian3.fromDegrees(a.lon, a.lat),
      point: {
        // Pulsation pour attirer l'œil
        pixelSize: new Cesium.CallbackProperty(() => 10 + 4 * Math.sin((Date.now() - debut) / 300), false),
        color: Cesium.Color.fromCssColorString('#e5484d'),
        outlineColor: Cesium.Color.WHITE, outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      properties: { genre: 'alerte', donnees: a },
    });
  }
  return src;
}

// ------------------------------------------------------------------ Fiches
const FICHES = {
  ville: (v) => ({
    titre: v.nom, sous: 'Scans de QR codes',
    badge: v.alertes ? ['ko', `${fmt(v.alertes)} alerte${v.alertes > 1 ? 's' : ''}`] : ['ok', 'Aucune alerte'],
    lignes: [['Scans (total)', fmt(v.scans)], ['Scans (30 jours)', fmt(v.scans_30j)],
      ['Authentiques', fmt(v.authentiques)], ['Déjà scannés', fmt(v.deja_scannes)], ['Suspects / invalides', fmt(v.alertes)],
      ['Taux d’alerte', v.scans ? `${(100 * v.alertes / v.scans).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %` : '–']],
    note: v.alertes / (v.scans || 1) > 0.05 ? 'Plus de 5 % d’alertes : vérifier les revendeurs de cette ville.' : '',
  }),
  pdv: (p) => {
    const enRetard = joursDepuis(p.derniere_visite) > 30;
    return {
      titre: p.nom, sous: [p.type, p.quartier, p.ville].filter(Boolean).join(' · '),
      badge: enRetard ? ['attention', 'À visiter'] : ['ok', 'Visité ce mois'],
      lignes: [['Dernière visite', date(p.derniere_visite)], ['Visites (30 jours)', fmt(p.visites_30j)],
        ['Commandes', fmt(p.commandes)], ['Chiffre commandé', `${fmt(p.chiffre)} FCFA`],
        ['Position', p.precision === 'gps' ? 'GPS' : p.precision === 'quartier' ? 'quartier (approx.)' : 'ville (approx.)']],
    };
  },
  alerte: (a) => ({
    titre: a.produit || 'Produit inconnu', sous: `Scan ${a.verdict === 'INVALIDE' ? 'invalide' : 'suspect'} · ${a.ville}`,
    badge: ['ko', a.verdict === 'INVALIDE' ? 'Code inconnu' : 'Suspect'],
    lignes: [['Code', a.code], ['Date', date(a.le)]],
    note: a.verdict === 'INVALIDE' ? 'Code jamais émis par Valda : contrefaçon probable.' : 'Code scanné trop souvent ou dans plusieurs villes.',
  }),
};

function ouvrirFiche(f) {
  $('#fiche-contenu').innerHTML = `<h3>${echapper(f.titre)}</h3>
    <div class="sous">${echapper(f.sous)} ${f.badge ? `<span class="badge ${f.badge[0]}">${echapper(f.badge[1])}</span>` : ''}</div>
    <dl>${f.lignes.map(([k, v]) => `<dt>${echapper(k)}</dt><dd>${echapper(v)}</dd>`).join('')}</dl>
    ${f.note ? `<p class="note">${echapper(f.note)}</p>` : ''}`;
  $('#fiche').classList.remove('cache');
}
$('#fiche .fermer').onclick = () => $('#fiche').classList.add('cache');

new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas).setInputAction((clic) => {
  const ent = viewer.scene.pick(clic.position)?.id;
  const genre = ent?.properties?.genre?.getValue();
  if (genre && FICHES[genre]) ouvrirFiche(FICHES[genre](ent.properties.donnees.getValue()));
  else $('#fiche').classList.add('cache');
}, Cesium.ScreenSpaceEventType.LEFT_CLICK);

// ------------------------------------------------------------------ Caméra
function volerVers(lat, lon, hauteur, duree = 2) {
  return new Promise((fini) => viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lon - hauteur / 400000, lat - hauteur / 75000, hauteur),
    orientation: { heading: 0, pitch: Cesium.Math.toRadians(-40), roll: 0 },
    duration: duree, complete: fini, cancel: fini,
  }));
}

let visite = false;
async function visiteGuidee() {
  if (visite) { visite = false; return; }
  visite = true;
  $('#tour').textContent = '■ Arrêter';
  for (const v of donnees.villes.slice(0, 6)) {
    if (!visite) break;
    ouvrirFiche(FICHES.ville(v));
    await volerVers(v.lat, v.lon, 60000, 3);
    await new Promise((r) => setTimeout(r, 2500));
  }
  visite = false;
  $('#tour').textContent = '▶ Visite guidée';
  viewer.camera.flyTo({ ...VUES.senegal, duration: 2.5 });
}
$('#tour').onclick = visiteGuidee;
$('#vue-senegal').onclick = () => viewer.camera.flyTo({ ...VUES.senegal, duration: 2 });
$('#vue-dakar').onclick = () => viewer.camera.flyTo({ ...VUES.dakar, duration: 2 });
$('#replier').onclick = () => $('#panneau').classList.toggle('replie');

// ------------------------------------------------------------------ Panneau
let donnees = { pdv: [], villes: [], alertes: [], villes_non_localisees: [] };

function afficher(d) {
  donnees = d;
  brancher('villes', coucheVilles(d.villes));
  brancher('pdv', couchePdv(d.pdv));
  brancher('alertes', coucheAlertes(d.alertes));

  const somme = (cle) => d.villes.reduce((s, v) => s + v[cle], 0)
    + (cle === 'scans' ? d.villes_non_localisees.reduce((s, v) => s + v.scans, 0) : 0);
  const scans = somme('scans');
  $('#k-scans').textContent = fmt(scans);
  $('#k-auth').textContent = scans ? `${Math.round(100 * somme('authentiques') / scans)} %` : '–';
  $('#k-alertes').textContent = fmt(somme('alertes'));
  $('#k-pdv').textContent = fmt(d.pdv.length);

  const max = Math.max(1, ...d.villes.map((v) => v.scans));
  $('#classement').innerHTML = d.villes.slice(0, 12).map((v, i) => `
    <li data-i="${i}">${echapper(v.nom)} <span class="val">${fmt(v.scans)}</span>
      <span class="barre" style="width:${Math.max(4, Math.round(100 * v.scans / max))}%">
        <i style="flex:${v.authentiques + v.deja_scannes};background:#5fd08f"></i><i style="flex:${v.alertes};background:#e5484d"></i>
      </span></li>`).join('') || '<li class="discret">Aucun scan pour l’instant</li>';
  $('#classement').onclick = (e) => {
    const v = d.villes[e.target.closest('li')?.dataset.i];
    if (v) { ouvrirFiche(FICHES.ville(v)); volerVers(v.lat, v.lon, 60000); }
  };
  const nl = d.villes_non_localisees.reduce((s, v) => s + v.scans, 0);
  $('#non-localisees').textContent = nl ? `${fmt(nl)} scans sans ville reconnue (non affichés)` : '';

  const aVisiter = d.pdv.filter((p) => p.lat != null && joursDepuis(p.derniere_visite) > 30)
    .sort((a, b) => joursDepuis(b.derniere_visite) - joursDepuis(a.derniere_visite)).slice(0, 8);
  $('#a-visiter').innerHTML = aVisiter.map((p) => `<li data-id="${echapper(p.id)}">${echapper(p.nom)}
      <span class="val">${p.derniere_visite ? Math.round(joursDepuis(p.derniere_visite)) + ' j' : 'jamais'}</span></li>`).join('')
    || '<li class="discret">Tous les points de vente ont été visités ce mois-ci</li>';
  $('#a-visiter').onclick = (e) => {
    const p = d.pdv.find((x) => x.id === e.target.closest('li')?.dataset.id);
    if (p) { ouvrirFiche(FICHES.pdv(p)); volerVers(p.lat, p.lon, 5000); }
  };
}

async function charger() {
  try {
    afficher(await api('/api/pro/carte'));
  } catch (err) {
    $('#msg').textContent = err.message;
  }
}

// ------------------------------------------------------------------ Démo
// Données inventées pour présenter la carte avant que les vrais scans arrivent.
function donneesDemo() {
  let g = 42;
  const r = () => ((g = (g * 16807) % 2147483647) / 2147483647);
  const VILLES = [['Dakar', 14.6937, -17.4441, 1], ['Pikine', 14.7547, -17.39, .55], ['Guédiawaye', 14.7769, -17.3936, .4],
    ['Rufisque', 14.716, -17.273, .3], ['Thiès', 14.791, -16.9256, .45], ['Mbour', 14.42, -16.964, .3], ['Touba', 14.85, -15.8833, .5],
    ['Kaolack', 14.152, -16.0726, .35], ['Saint-Louis', 16.0326, -16.4818, .3], ['Ziguinchor', 12.5833, -16.2719, .2],
    ['Diourbel', 14.655, -16.2314, .15], ['Louga', 15.6142, -16.2244, .12], ['Tambacounda', 13.7707, -13.6673, .12],
    ['Kolda', 12.8939, -14.9411, .08], ['Matam', 15.6559, -13.2554, .05], ['Kédougou', 12.5556, -12.1743, .04]];
  const villes = VILLES.map(([nom, lat, lon, poids]) => {
    const scans = Math.round(4000 * poids * (0.7 + r() * 0.6));
    const alertes = Math.round(scans * (nom === 'Touba' || nom === 'Kaolack' ? 0.07 + r() * 0.04 : r() * 0.025));
    const deja = Math.round(scans * 0.12);
    return { nom, lat, lon, scans, scans_30j: Math.round(scans * 0.3), authentiques: scans - alertes - deja, deja_scannes: deja, alertes };
  });
  const TYPES = ['Pharmacie', 'Boutique de quartier', 'Supérette', 'Grossiste'];
  const QUARTIERS = [['Médina', 14.684, -17.452], ['Grand Yoff', 14.736, -17.457], ['Mermoz', 14.711, -17.473], ['Plateau', 14.668, -17.438],
    ['Parcelles Assainies', 14.764, -17.437], ['HLM', 14.712, -17.446], ['Ouakam', 14.724, -17.491], ['Yoff', 14.758, -17.477]];
  const pdv = [];
  const ajouter = (nom, ville, quartier, lat, lon) => {
    const derniere = r() < 0.35 ? null : new Date(Date.now() - r() * 60 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
    pdv.push({ id: 'demo' + pdv.length, nom, type: TYPES[Math.floor(r() * 4)], quartier, ville,
      lat: lat + (r() - 0.5) * 0.008, lon: lon + (r() - 0.5) * 0.008, precision: 'quartier',
      derniere_visite: derniere, visites_30j: derniere && joursDepuis(derniere) < 30 ? 1 + Math.floor(r() * 3) : 0,
      commandes: Math.floor(r() * 12), chiffre: Math.round(r() * 450000 / 500) * 500 });
  };
  QUARTIERS.forEach(([q, lat, lon]) => { for (let i = 0; i < 3; i++) ajouter(`Boutique démo ${q} ${i + 1}`, 'Dakar', q, lat, lon); });
  VILLES.slice(3).forEach(([v, lat, lon]) => { for (let i = 0; i < 2; i++) ajouter(`Point de vente démo ${v} ${i + 1}`, v, '', lat, lon); });
  const alertes = [];
  villes.forEach((v) => { for (let i = 0; i < Math.min(5, Math.ceil(v.alertes / 40)); i++) {
    alertes.push({ code: 'DEMO-' + Math.floor(r() * 1e6), ville: v.nom, verdict: r() < 0.5 ? 'INVALIDE' : 'SUSPECT',
      le: new Date(Date.now() - r() * 20 * 86400000).toISOString().slice(0, 19).replace('T', ' '),
      produit: r() < 0.6 ? 'YOTOX® Liquide' : 'Pastilles Classique Menthe Eucalyptol',
      lat: v.lat + (r() - 0.5) * 0.06, lon: v.lon + (r() - 0.5) * 0.06 });
  } });
  return { pdv, villes: villes.sort((a, b) => b.scans - a.scans), alertes, villes_non_localisees: [] };
}

let modeDemo = false;
$('#demo').onclick = () => {
  modeDemo = !modeDemo;
  $('#bandeau-demo').classList.toggle('cache', !modeDemo);
  $('#demo').textContent = modeDemo ? 'Revenir aux vraies données' : 'Voir avec des données de démo';
  if (modeDemo) afficher(donneesDemo()); else charger();
};

// ------------------------------------------------------------------ Démarrage
let minuterie = null;
function demarrer() {
  $('#connexion').classList.add('cache');
  $('#contenu').classList.remove('cache');
  $('#qui').textContent = sessionStorage.getItem('valda_nom') || '';
  charger();
  if (!minuterie) minuterie = setInterval(() => { if (!modeDemo && jeton) charger(); }, 5 * 60_000);
}
if (jeton) demarrer(); else $('#connexion').classList.remove('cache');
