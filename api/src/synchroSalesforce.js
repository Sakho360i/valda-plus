// Synchronisation vers Salesforce, via le pont Salesforce (dépôt salesforce-bridge).
// Envoyés : points de vente, commerciaux, lots de QR (avec leurs compteurs de scans), clients et commandes.
// Les campagnes de l'app sont des exemples (donnees.js) : elles ne partent pas ; les vraies campagnes sont
// dans Campagnes Pro.
//
// Principe « boîte d'envoi » : quand un client, un point de vente, un commercial ou une commande change,
// on enregistre seulement (type, ref) dans la table sync_salesforce. Une boucle en arrière-plan lit la
// ligne à jour au moment de l'envoi et la poste au pont. Si le pont ou Salesforce est indisponible,
// l'élément reste dans la file et repart plus tard : rien n'est perdu, et plusieurs changements
// rapprochés ne font qu'un seul envoi.

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sync_salesforce (
  type TEXT NOT NULL,
  ref TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente','bloque')),
  essais INTEGER NOT NULL DEFAULT 0,
  prochain_essai INTEGER NOT NULL DEFAULT 0,
  derniere_erreur TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  maj_le TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (type, ref)
);
`;

// Les parents partent avant les enfants : une commande a besoin de son point de vente et de son commercial.
const ORDRE = { pdv: 1, commercial: 1, lot: 1, client: 2, commande: 3 };
const ROUTES = { pdv: '/v1/points-de-vente', commercial: '/v1/commerciaux', lot: '/v1/lots', client: '/v1/clients', commande: '/v1/commandes' };
// Une commande refusée faute de parent (422) est réessayée quelques fois : le parent est peut-être encore en file.
const ESSAIS_PARENT_MANQUANT = 5;
const DELAI_MAX_MS = 6 * 3600_000;

const estExemple = (nom) => /\(exemple\)/i.test(String(nom ?? ''));

/** Désactivée : toutes les méthodes existent mais ne font rien. */
export const synchroInactive = {
  active: false, ajouter() {}, ajouterTout() { return 0; }, relancerBloques() { return 0; },
  etat() { return { active: false }; }, async traiter() { return { envoyes: 0, reportes: 0, bloques: 0 }; }, arreter() {},
};

/**
 * @param db     base SQLite ouverte
 * @param config { url, cle, intervalleMs?, fetchImpl?, maintenant?, journal? }
 */
export function creerSynchro(db, config) {
  if (!config?.url || !config?.cle) return synchroInactive;
  db.exec(SCHEMA);
  const q = (sql) => db.prepare(sql);
  const fetchImpl = config.fetchImpl ?? fetch;
  const maintenant = config.maintenant ?? (() => Date.now());
  const journal = config.journal ?? ((o) => console.log(JSON.stringify({ synchro_salesforce: o })));

  /** Construit le corps à envoyer à partir de la ligne actuelle ; null = rien à envoyer (supprimée, exemple, admin). */
  function charge(type, ref) {
    if (type === 'pdv') {
      const p = q('SELECT id, nom, type, quartier, ville, telephone FROM pdv WHERE id = ?').get(ref);
      return p && !estExemple(p.nom) ? p : null;
    }
    if (type === 'commercial') {
      // Jamais le hash du PIN : seulement l'identité. Les admins ne sont pas des commerciaux.
      const p = q("SELECT id, nom, telephone FROM pros WHERE id = ? AND role = 'commercial'").get(ref);
      return p ?? null;
    }
    if (type === 'client') {
      const c = q('SELECT id, telephone, points, cree_le FROM clients WHERE id = ?').get(ref);
      if (!c) return null;
      const ville = q('SELECT premiere_ville AS v FROM codes WHERE premier_client_id = ? AND premiere_ville IS NOT NULL ORDER BY premier_scan_le LIMIT 1').get(c.id)?.v;
      return { ...c, ...(ville ? { ville } : {}) };
    }
    if (type === 'lot') {
      // Lot de QR uniques et ses compteurs de scans (sur les codes enregistrés de ce lot).
      const l = q('SELECT id, sku, lot, quantite, cree_le FROM lots WHERE id = ?').get(ref);
      if (!l) return null;
      const n = q(`SELECT
          COALESCE(SUM(s.verdict = 'AUTHENTIQUE'), 0) AS scans_authentiques,
          COALESCE(SUM(s.verdict = 'DEJA_SCANNE'), 0) AS scans_deja_scannes,
          COALESCE(SUM(s.verdict = 'SUSPECT'), 0) AS scans_suspects,
          COUNT(DISTINCT s.client_id) AS clients_uniques
        FROM scans s JOIN codes c ON c.code = s.code WHERE c.lot_id = ?`).get(ref);
      return { ...l, ...n };
    }
    if (type === 'commande') {
      const c = q(`SELECT c.id, c.pdv_id, c.pro_id, c.total, c.statut, c.cree_le, p.nom AS pdv_nom, r.role AS pro_role
                   FROM commandes c JOIN pdv p ON p.id = c.pdv_id LEFT JOIN pros r ON r.id = c.pro_id WHERE c.id = ?`).get(ref);
      if (!c || estExemple(c.pdv_nom)) return null;
      return {
        id: c.id, pdv_id: c.pdv_id, total: c.total, statut: c.statut, cree_le: c.cree_le, canal: 'visite',
        ...(c.pro_role === 'commercial' ? { pro_id: c.pro_id } : {}),
      };
    }
    return null;
  }

  const inserer = q(`INSERT INTO sync_salesforce (type, ref) VALUES (?, ?)
    ON CONFLICT(type, ref) DO UPDATE SET statut = 'en_attente', essais = 0, prochain_essai = 0, derniere_erreur = NULL,
      version = version + 1, maj_le = datetime('now')`);

  /** Met un élément en file (sans effet si la synchro est désactivée). */
  function ajouter(type, ref) {
    if (ref == null || !ROUTES[type]) return;
    inserer.run(type, String(ref));
  }

  /** Met en file toutes les données existantes (premier branchement). Renvoie le nombre d'éléments. */
  function ajouterTout() {
    let n = 0;
    const tout = (type, sql) => { for (const r of q(sql).all()) { ajouter(type, r.id); n++; } };
    tout('pdv', "SELECT id FROM pdv WHERE nom NOT LIKE '%(exemple)%'");
    tout('commercial', "SELECT id FROM pros WHERE role = 'commercial'");
    tout('lot', 'SELECT id FROM lots');
    tout('client', 'SELECT id FROM clients');
    tout('commande', "SELECT c.id FROM commandes c JOIN pdv p ON p.id = c.pdv_id WHERE p.nom NOT LIKE '%(exemple)%'");
    return n;
  }

  function etat() {
    const compte = (statut) => q('SELECT COUNT(*) AS n FROM sync_salesforce WHERE statut = ?').get(statut).n;
    return {
      active: true,
      en_attente: compte('en_attente'),
      bloques: compte('bloque'),
      erreurs: q("SELECT type, ref, essais, derniere_erreur, maj_le FROM sync_salesforce WHERE derniere_erreur IS NOT NULL ORDER BY maj_le DESC LIMIT 20").all(),
    };
  }

  // `version` change à chaque remise en file : si l'élément a été remis en file pendant l'envoi,
  // ces requêtes ne touchent pas la nouvelle version, qui repartira au prochain passage.
  const supprimer = q('DELETE FROM sync_salesforce WHERE type = ? AND ref = ? AND version = ?');
  const reporter = q('UPDATE sync_salesforce SET essais = ?, prochain_essai = ?, derniere_erreur = ? WHERE type = ? AND ref = ? AND version = ?');
  const bloquer = q("UPDATE sync_salesforce SET statut = 'bloque', essais = ?, derniere_erreur = ? WHERE type = ? AND ref = ? AND version = ?");

  let enCours = false;
  /** Envoie les éléments dus. Renvoie { envoyes, reportes, bloques }. */
  async function traiter(limite = 50) {
    if (enCours) return { envoyes: 0, reportes: 0, bloques: 0 };
    enCours = true;
    const bilan = { envoyes: 0, reportes: 0, bloques: 0 };
    try {
      const dus = q("SELECT * FROM sync_salesforce WHERE statut = 'en_attente' AND prochain_essai <= ?").all(maintenant())
        .sort((a, b) => ORDRE[a.type] - ORDRE[b.type] || a.maj_le.localeCompare(b.maj_le))
        .slice(0, limite);
      for (const e of dus) {
        const corps = charge(e.type, e.ref);
        if (!corps) { supprimer.run(e.type, e.ref, e.version); continue; }
        let statut = 0, reponse = {};
        try {
          const r = await fetchImpl(`${config.url}${ROUTES[e.type]}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${config.cle}` },
            body: JSON.stringify(corps),
            signal: AbortSignal.timeout(config.delaiRequeteMs ?? 90_000),
          });
          statut = r.status;
          reponse = await r.json().catch(() => ({}));
        } catch (err) {
          reponse = { error: `pont injoignable : ${err.message}`, retryable: true };
        }
        const essais = e.essais + 1;
        if (statut === 200 || statut === 201) {
          supprimer.run(e.type, e.ref, e.version);
          bilan.envoyes++;
          continue;
        }
        const erreur = `${statut || 'réseau'} ${reponse.code ?? ''} ${reponse.error ?? ''}`.trim().slice(0, 300);
        const reessayable = reponse.retryable === true || statut === 0 || statut >= 500
          || (statut === 422 && e.type === 'commande' && essais < ESSAIS_PARENT_MANQUANT);
        if (reessayable) {
          reporter.run(essais, maintenant() + Math.min(30_000 * 2 ** (essais - 1), DELAI_MAX_MS), erreur, e.type, e.ref, e.version);
          bilan.reportes++;
        } else {
          bloquer.run(essais, erreur, e.type, e.ref, e.version);
          bilan.bloques++;
        }
        journal({ type: e.type, ref: e.ref, statut: statut || 'réseau', code: reponse.code ?? null, reessai: reessayable });
      }
    } finally {
      enCours = false;
    }
    return bilan;
  }

  let minuteur = null;
  if (config.intervalleMs !== 0) {
    minuteur = setInterval(() => { traiter().catch((e) => journal({ erreur: e.message })); }, config.intervalleMs ?? 30_000);
    minuteur.unref();
  }

  /** Remet en file les éléments bloqués (après correction dans Salesforce). Renvoie leur nombre. */
  function relancerBloques() {
    return q("UPDATE sync_salesforce SET statut = 'en_attente', essais = 0, prochain_essai = 0, version = version + 1 WHERE statut = 'bloque'").run().changes;
  }

  return { active: true, ajouter, ajouterTout, relancerBloques, etat, traiter, arreter: () => clearInterval(minuteur) };
}
