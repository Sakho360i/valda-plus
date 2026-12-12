import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { ouvrirBase } from './db.js';
import { creerApp } from './app.js';
import { creerSynchro } from './synchroSalesforce.js';

const env = process.env;
const production = env.NODE_ENV === 'production';

if (production && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) {
  console.error('JWT_SECRET (32 caractères minimum) est obligatoire en production.');
  process.exit(1);
}
const otpMode = env.OTP_MODE ?? (production ? 'sms' : 'dev');
if (production && otpMode === 'dev') {
  console.error("OTP_MODE=dev est interdit en production : les codes SMS seraient renvoyés dans l'API.");
  process.exit(1);
}

/**
 * Envoi des SMS : branchez ici votre fournisseur (Orange SMS API, Twilio, etc.).
 * Par défaut : appel HTTP POST générique vers SMS_WEBHOOK_URL avec { telephone, message }.
 */
async function envoyerSms(telephone, message) {
  if (!env.SMS_WEBHOOK_URL) throw new Error('SMS_WEBHOOK_URL non configurée');
  const r = await fetch(env.SMS_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(env.SMS_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.SMS_WEBHOOK_TOKEN}` } : {}) },
    body: JSON.stringify({ telephone, message }),
  });
  if (!r.ok) throw new Error(`Échec envoi SMS (${r.status})`);
}

const cheminBase = env.DB_PATH ?? 'valda.db';
mkdirSync(dirname(cheminBase), { recursive: true });
const db = ouvrirBase(cheminBase, {
  adminTelephone: env.ADMIN_TELEPHONE ?? (production ? undefined : '221000000000'),
  adminPin: env.ADMIN_PIN ?? (production ? undefined : '1942'),
});

// Synchronisation Salesforce : active seulement si l'adresse et la clé du pont sont renseignées.
if (env.SALESFORCE_BRIDGE_URL && (env.SALESFORCE_BRIDGE_KEY ?? '').length < 16) {
  console.error('SALESFORCE_BRIDGE_KEY (16 caractères minimum) est obligatoire quand SALESFORCE_BRIDGE_URL est renseignée.');
  process.exit(1);
}
const synchro = creerSynchro(db, {
  url: env.SALESFORCE_BRIDGE_URL?.replace(/\/+$/, ''),
  cle: env.SALESFORCE_BRIDGE_KEY,
  intervalleMs: Number(env.SALESFORCE_SYNC_INTERVALLE_MS ?? 30_000),
});

const app = creerApp(db, {
  secret: env.JWT_SECRET ?? 'secret-de-developpement-a-changer-absolument',
  otpMode,
  envoyerSms,
  baseVerif: env.BASE_VERIF ?? 'https://www.valdafrique.com/verif?c=',
  synchro,
});

const port = Number(env.PORT ?? 3000);
app.listen(port, () => console.log(`API Valda+ sur http://localhost:${port} (OTP : ${otpMode}, Salesforce : ${synchro.active ? 'synchro active' : 'désactivée'})`));
