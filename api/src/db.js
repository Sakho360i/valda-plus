import { DatabaseSync } from 'node:sqlite';
import { hacher } from './auth.js';
import * as D from './donnees.js';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS produits (
  sku TEXT PRIMARY KEY, gamme TEXT NOT NULL, nom TEXT NOT NULL, format TEXT, description TEXT,
  conseils TEXT NOT NULL DEFAULT '[]', nouveau INTEGER NOT NULL DEFAULT 0, prix INTEGER NOT NULL DEFAULT 0,
  points_scan INTEGER NOT NULL DEFAULT 10, actif INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS promos (
  id TEXT PRIMARY KEY, titre TEXT NOT NULL, detail TEXT, code TEXT, jusquau TEXT, actif INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS recompenses (
  id TEXT PRIMARY KEY, titre TEXT NOT NULL, cout INTEGER NOT NULL, actif INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT, telephone TEXT NOT NULL UNIQUE, points INTEGER NOT NULL DEFAULT 0,
  dernier_concours TEXT, cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS otp (
  telephone TEXT PRIMARY KEY, hash TEXT NOT NULL, expire INTEGER NOT NULL, essais INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lots (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sku TEXT NOT NULL REFERENCES produits(sku), lot TEXT NOT NULL,
  quantite INTEGER NOT NULL, cree_par INTEGER, cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS codes (
  code TEXT PRIMARY KEY, sku TEXT NOT NULL REFERENCES produits(sku), lot TEXT NOT NULL,
  lot_id INTEGER REFERENCES lots(id), nb_scans INTEGER NOT NULL DEFAULT 0,
  premier_scan_le TEXT, premier_client_id INTEGER, premiere_ville TEXT
);
CREATE TABLE IF NOT EXISTS scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, sku TEXT, verdict TEXT NOT NULL,
  client_id INTEGER, ville TEXT, le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS scans_sku ON scans(sku);
CREATE INDEX IF NOT EXISTS scans_verdict ON scans(verdict);
CREATE TABLE IF NOT EXISTS bons (
  id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER NOT NULL REFERENCES clients(id),
  recompense_id TEXT NOT NULL, titre TEXT NOT NULL, code TEXT NOT NULL UNIQUE,
  cree_le TEXT NOT NULL DEFAULT (datetime('now')), utilise_le TEXT
);
CREATE TABLE IF NOT EXISTS partages (
  client_id INTEGER NOT NULL, sku TEXT NOT NULL, PRIMARY KEY (client_id, sku)
);
CREATE TABLE IF NOT EXISTS pros (
  id INTEGER PRIMARY KEY AUTOINCREMENT, telephone TEXT NOT NULL UNIQUE, nom TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('commercial','admin','superadmin')), pin_hash TEXT NOT NULL, actif INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS pdv (
  id TEXT PRIMARY KEY, nom TEXT NOT NULL, type TEXT, quartier TEXT, ville TEXT, telephone TEXT
);
CREATE TABLE IF NOT EXISTS visites (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pdv_id TEXT NOT NULL REFERENCES pdv(id), pro_id INTEGER NOT NULL,
  note TEXT, le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS commandes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pdv_id TEXT NOT NULL REFERENCES pdv(id), pro_id INTEGER NOT NULL,
  lignes TEXT NOT NULL, total INTEGER NOT NULL, statut TEXT NOT NULL DEFAULT 'nouvelle',
  cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS inventaires (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pdv_id TEXT REFERENCES pdv(id), pro_id INTEGER NOT NULL,
  resultat TEXT NOT NULL, le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS reglages (
  cle TEXT PRIMARY KEY, valeur TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS appareils (
  id TEXT PRIMARY KEY, modele TEXT, android TEXT, version_app INTEGER, version_nom TEXT, ville TEXT,
  client_id INTEGER, pro_id INTEGER, bloque INTEGER NOT NULL DEFAULT 0,
  premier_vu TEXT NOT NULL DEFAULT (datetime('now')), dernier_vu TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS appareils_vu ON appareils(dernier_vu);
CREATE TABLE IF NOT EXISTS campagnes (
  id TEXT PRIMARY KEY, nom TEXT NOT NULL, canal TEXT, periode TEXT, skus TEXT NOT NULL, objectif INTEGER NOT NULL
);
`;

export function ouvrirBase(chemin, { adminTelephone, adminPin } = {}) {
  const db = new DatabaseSync(chemin);
  // Migration : ancienne table pros sans le rôle superadmin
  const ancien = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='pros'").get();
  if (ancien && !ancien.sql.includes('superadmin')) {
    db.exec(`
      ALTER TABLE pros RENAME TO pros_ancien;
      CREATE TABLE pros (
        id INTEGER PRIMARY KEY AUTOINCREMENT, telephone TEXT NOT NULL UNIQUE, nom TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('commercial','admin','superadmin')), pin_hash TEXT NOT NULL, actif INTEGER NOT NULL DEFAULT 1
      );
      INSERT INTO pros (id, telephone, nom, role, pin_hash, actif) SELECT id, telephone, nom, role, pin_hash, actif FROM pros_ancien;
      DROP TABLE pros_ancien;`);
  }
  db.exec(SCHEMA);
  // Migration : position GPS facultative des points de vente (pour la carte)
  const colonnesPdv = db.prepare('PRAGMA table_info(pdv)').all().map((c) => c.name);
  if (!colonnesPdv.includes('lat')) db.exec('ALTER TABLE pdv ADD COLUMN lat REAL; ALTER TABLE pdv ADD COLUMN lon REAL;');

  const vide = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n === 0;

  if (vide('produits')) {
    const ins = db.prepare('INSERT INTO produits (sku,gamme,nom,format,description,conseils,nouveau,prix,points_scan) VALUES (?,?,?,?,?,?,?,?,?)');
    for (const [sku, g, n, f, d, c, nv, prix, pts] of D.produits) ins.run(sku, g, n, f, d, JSON.stringify(c), nv, prix, pts);
  }
  if (vide('promos')) {
    const ins = db.prepare('INSERT INTO promos (id,titre,detail,code,jusquau) VALUES (?,?,?,?,?)');
    for (const p of D.promos) ins.run(...p);
  }
  if (vide('recompenses')) {
    const ins = db.prepare('INSERT INTO recompenses (id,titre,cout) VALUES (?,?,?)');
    for (const r of D.recompenses) ins.run(...r);
  }
  if (vide('pdv')) {
    const ins = db.prepare('INSERT INTO pdv (id,nom,type,quartier,ville,telephone) VALUES (?,?,?,?,?,?)');
    for (const p of D.pointsDeVente) ins.run(...p);
  }
  if (vide('campagnes')) {
    const ins = db.prepare('INSERT INTO campagnes (id,nom,canal,periode,skus,objectif) VALUES (?,?,?,?,?,?)');
    for (const [id, n, c, p, skus, o] of D.campagnes) ins.run(id, n, c, p, JSON.stringify(skus), o);
  }
  // Super administrateur : défini par ADMIN_TELEPHONE / ADMIN_PIN, resynchronisé à chaque démarrage
  // (changer le PIN sur Render puis redémarrer suffit). Il est unique : un ancien super admin redevient admin.
  if (adminTelephone && adminPin) {
    db.prepare("UPDATE pros SET role = 'admin' WHERE role = 'superadmin' AND telephone <> ?").run(adminTelephone);
    db.prepare(`INSERT INTO pros (telephone, nom, role, pin_hash) VALUES (?, 'Super administrateur', 'superadmin', ?)
      ON CONFLICT(telephone) DO UPDATE SET role = 'superadmin', pin_hash = excluded.pin_hash, actif = 1`)
      .run(adminTelephone, hacher(adminPin));
  }
  // Les appareils inactifs depuis plus de 6 mois sont oubliés (conservation limitée des données).
  db.exec("DELETE FROM appareils WHERE dernier_vu < datetime('now', '-180 days') AND bloque = 0");
  return db;
}

/** Exécute fn dans une transaction. */
export function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
