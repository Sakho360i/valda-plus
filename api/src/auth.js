// Jetons signés (format JWT HS256) et contrôle d'accès, sans dépendance externe.
import { createHmac, timingSafeEqual, scryptSync, randomBytes } from 'node:crypto';

const b64 = (s) => Buffer.from(s).toString('base64url');

export function signer(payload, secret, dureeSec) {
  const entete = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const corps = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + dureeSec }));
  const sig = createHmac('sha256', secret).update(`${entete}.${corps}`).digest('base64url');
  return `${entete}.${corps}.${sig}`;
}

export function verifierJeton(jeton, secret) {
  const [entete, corps, sig] = String(jeton ?? '').split('.');
  if (!entete || !corps || !sig) return null;
  const attendu = createHmac('sha256', secret).update(`${entete}.${corps}`).digest();
  const recu = Buffer.from(sig, 'base64url');
  if (recu.length !== attendu.length || !timingSafeEqual(recu, attendu)) return null;
  try {
    const p = JSON.parse(Buffer.from(corps, 'base64url').toString());
    return p.exp > Date.now() / 1000 ? p : null;
  } catch {
    return null;
  }
}

/** Hachage des PIN et OTP (scrypt + sel). */
export function hacher(secretEnClair) {
  const sel = randomBytes(16).toString('hex');
  return `${sel}:${scryptSync(String(secretEnClair), sel, 32).toString('hex')}`;
}

export function comparer(secretEnClair, stocke) {
  const [sel, h] = String(stocke ?? '').split(':');
  if (!sel || !h) return false;
  const calcule = scryptSync(String(secretEnClair), sel, 32);
  const attendu = Buffer.from(h, 'hex');
  return attendu.length === calcule.length && timingSafeEqual(attendu, calcule);
}

/** Lit le jeton s'il existe (n'échoue pas s'il est absent). */
export function lireJeton(secret) {
  return (req, _res, next) => {
    const h = req.get('authorization') ?? '';
    req.auth = h.startsWith('Bearer ') ? verifierJeton(h.slice(7), secret) : null;
    next();
  };
}

export function exiger(...roles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ erreur: 'Connexion requise' });
    if (!roles.includes(req.auth.role)) return res.status(403).json({ erreur: 'Accès refusé' });
    next();
  };
}

/** Limiteur très simple en mémoire (par clé, fenêtre glissante). */
export function limiteur({ max, fenetreMs, cle = (req) => req.ip }) {
  const compteurs = new Map();
  return (req, res, next) => {
    const k = cle(req);
    const maintenant = Date.now();
    const liste = (compteurs.get(k) ?? []).filter((t) => maintenant - t < fenetreMs);
    if (liste.length >= max) return res.status(429).json({ erreur: 'Trop de tentatives, réessayez plus tard' });
    liste.push(maintenant);
    compteurs.set(k, liste);
    next();
  };
}
