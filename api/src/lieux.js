// Coordonnées approximatives des villes du Sénégal et des quartiers de Dakar.
// Servent à placer sur la carte les points de vente et les scans qui n'ont pas de GPS
// (la ville d'un scan est le nom envoyé par l'application, jamais une position précise).

export const VILLES = {
  dakar: ['Dakar', 14.6937, -17.4441],
  pikine: ['Pikine', 14.7547, -17.39],
  guediawaye: ['Guédiawaye', 14.7769, -17.3936],
  rufisque: ['Rufisque', 14.716, -17.273],
  'keur massar': ['Keur Massar', 14.783, -17.311],
  diamniadio: ['Diamniadio', 14.726, -17.183],
  thies: ['Thiès', 14.791, -16.9256],
  tivaouane: ['Tivaouane', 14.95, -16.8167],
  mbour: ['Mbour', 14.42, -16.964],
  saly: ['Saly', 14.447, -17.018],
  'joal fadiouth': ['Joal-Fadiouth', 14.1667, -16.8333],
  kaolack: ['Kaolack', 14.152, -16.0726],
  'saint louis': ['Saint-Louis', 16.0326, -16.4818],
  'richard toll': ['Richard-Toll', 16.4625, -15.7008],
  podor: ['Podor', 16.6517, -14.9592],
  ziguinchor: ['Ziguinchor', 12.5833, -16.2719],
  touba: ['Touba', 14.85, -15.8833],
  mbacke: ['Mbacké', 14.7908, -15.9081],
  diourbel: ['Diourbel', 14.655, -16.2314],
  bambey: ['Bambey', 14.7, -16.45],
  louga: ['Louga', 15.6142, -16.2244],
  linguere: ['Linguère', 15.395, -15.119],
  tambacounda: ['Tambacounda', 13.7707, -13.6673],
  kolda: ['Kolda', 12.8939, -14.9411],
  velingara: ['Vélingara', 13.15, -14.1167],
  fatick: ['Fatick', 14.339, -16.4111],
  kaffrine: ['Kaffrine', 14.1059, -15.5508],
  kedougou: ['Kédougou', 12.5556, -12.1743],
  matam: ['Matam', 15.6559, -13.2554],
  sedhiou: ['Sédhiou', 12.7081, -15.5569],
};

const ALIAS_VILLES = { 'st louis': 'saint louis', ndar: 'saint louis', joal: 'joal fadiouth', 'dakar plateau': 'dakar' };

export const QUARTIERS_DAKAR = {
  plateau: ['Plateau', 14.668, -17.438],
  medina: ['Médina', 14.684, -17.452],
  'gueule tapee': ['Gueule Tapée', 14.687, -17.458],
  colobane: ['Colobane', 14.693, -17.445],
  fann: ['Fann', 14.69, -17.465],
  'point e': ['Point E', 14.695, -17.457],
  'grand dakar': ['Grand Dakar', 14.708, -17.455],
  hlm: ['HLM', 14.712, -17.446],
  mermoz: ['Mermoz', 14.711, -17.473],
  'sacre coeur': ['Sacré-Cœur', 14.722, -17.468],
  liberte: ['Liberté', 14.716, -17.459],
  sicap: ['Sicap', 14.716, -17.459],
  dieuppeul: ['Dieuppeul', 14.721, -17.455],
  'hann bel air': ['Hann Bel-Air', 14.722, -17.43],
  hann: ['Hann', 14.722, -17.43],
  ouakam: ['Ouakam', 14.724, -17.491],
  'grand yoff': ['Grand Yoff', 14.736, -17.457],
  'patte d oie': ["Patte d'Oie", 14.748, -17.443],
  almadies: ['Almadies', 14.745, -17.515],
  ngor: ['Ngor', 14.751, -17.514],
  yoff: ['Yoff', 14.758, -17.477],
  'parcelles assainies': ['Parcelles Assainies', 14.764, -17.437],
  parcelles: ['Parcelles Assainies', 14.764, -17.437],
  camberene: ['Cambérène', 14.773, -17.448],
  thiaroye: ['Thiaroye', 14.748, -17.36],
  yeumbeul: ['Yeumbeul', 14.775, -17.35],
  malika: ['Malika', 14.795, -17.335],
  mbao: ['Mbao', 14.735, -17.325],
};

const VILLES_AGGLO_DAKAR = new Set(['dakar', 'pikine', 'guediawaye', 'rufisque', 'keur massar']);

/** "Saint-Louis " → "saint louis", "Médina" → "medina". */
export function normaliser(texte) {
  return String(texte ?? '')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const villeConnue = (cle) => VILLES[ALIAS_VILLES[cle] ?? cle];

/**
 * Trouve des coordonnées à partir d'une ville et, à Dakar, d'un quartier.
 * @returns {{ lat, lon, nom, precision: 'quartier'|'ville' } | null}
 */
export function localiser(ville, quartier) {
  const v = normaliser(ville);
  const qu = normaliser(quartier);
  const cleVille = ALIAS_VILLES[v] ?? v;
  if (qu && (!v || VILLES_AGGLO_DAKAR.has(cleVille)) && QUARTIERS_DAKAR[qu]) {
    const [nom, lat, lon] = QUARTIERS_DAKAR[qu];
    return { lat, lon, nom, precision: 'quartier' };
  }
  const trouvee = villeConnue(v);
  if (trouvee) return { lat: trouvee[1], lon: trouvee[2], nom: trouvee[0], precision: 'ville' };
  // Certains écrivent le quartier à la place de la ville (« Médina »).
  if (QUARTIERS_DAKAR[v]) {
    const [nom, lat, lon] = QUARTIERS_DAKAR[v];
    return { lat, lon, nom, precision: 'quartier' };
  }
  return null;
}

/** Petit décalage stable (± ~350 m) pour que deux boutiques du même quartier ne se superposent pas. */
export function decaler(id, lat, lon) {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const a = ((h >>> 0) % 3600) / 3600 * 2 * Math.PI;
  const r = 0.0015 + ((h >>> 12) % 100) / 100 * 0.0017;
  return { lat: +(lat + Math.sin(a) * r).toFixed(5), lon: +(lon + Math.cos(a) * r).toFixed(5) };
}
