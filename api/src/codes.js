// Format des codes uniques, identique à l'application Android (CodeVerifier.kt) :
// VDA-<SKU>-<LOT>-<6 caractères>, le dernier caractère étant une clé de contrôle.
import { randomInt } from 'node:crypto';

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const REGEX = /VDA-([A-Z0-9]+)-([A-Z0-9]+)-([A-Z0-9]{6})/;

export function extraire(brut) {
  const m = String(brut ?? '').toUpperCase().match(REGEX);
  if (!m) return null;
  return { code: m[0], sku: m[1], lot: m[2], serie: m[3] };
}

function cle(corps) {
  let h = 7;
  for (const c of corps) h = (Math.imul(h, 31) + c.charCodeAt(0)) & 0x7fffffff;
  return ALPHABET[h % ALPHABET.length];
}

export function estSigne(p) {
  return p.serie.at(-1) === cle(`${p.sku}-${p.lot}-${p.serie.slice(0, -1)}`);
}

export function aleatoire(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function generer(sku, lot) {
  const corps = `${sku}-${lot}-${aleatoire(5)}`;
  return `VDA-${corps}${cle(corps)}`;
}

/** QR « fiche produit » : …?produit=SKU */
export function skuMarketing(brut) {
  const m = String(brut ?? '').match(/[?&]produit=([A-Za-z0-9]+)/);
  return m ? m[1].toUpperCase() : null;
}

export function nettoyerLot(lot) {
  return String(lot ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}
