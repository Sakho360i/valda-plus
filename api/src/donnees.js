// Données de départ, reprises de l'application. Prix, promos, PDV et campagnes = EXEMPLES.
const pastille = ["Laisser fondre lentement en bouche", "Conserver au sec, à l'abri de la chaleur"];
const insecticide = [
  "Lire l'étiquette avant chaque utilisation",
  'Tenir hors de portée des enfants',
  'Ne pas pulvériser sur les aliments ni les ustensiles',
];

// [sku, gamme, nom, format, description, conseils, nouveau, prix, points]
export const produits = [
  ['PEU28', 'PASTILLES', 'Pastilles Classique Menthe Eucalyptol', 'Étui 28 g · sachet 5 g', 'Gomme arabique du Sénégal, menthol et eucalyptol. Pour les gorges sensibles et irritées, haleine fraîche.', pastille, 0, 500, 10],
  ['PVD30', 'PASTILLES', 'Pastilles Valdouce Bio Menthe Anis', 'Boîte 30 g', "Version bio au menthol et à l'anis, au goût pensé pour les plus jeunes.", pastille, 1, 600, 10],
  ['PDT28', 'PASTILLES', 'Pastilles Diet sans sucre', 'Étui 28 g', 'Menthol et eucalyptol, adaptées aux régimes sans sucre et hypocaloriques.', pastille, 1, 600, 10],
  ['PAN28', 'PASTILLES', 'Pastilles Ananas', 'Étui 28 g · sachet 5 g', 'Pastille à la gomme arabique du Sénégal, saveur ananas.', pastille, 0, 500, 10],
  ['PCI28', 'PASTILLES', 'Pastilles Citron', 'Étui 28 g · sachet 5 g', 'Pastille à la gomme arabique, saveur citron.', pastille, 0, 500, 10],
  ['POR28', 'PASTILLES', 'Pastilles Orange', 'Étui 28 g · sachet 5 g', "Saveur d'agrume intense, à la gomme arabique.", pastille, 0, 500, 10],
  ['PFR28', 'PASTILLES', 'Pastilles Fraise', 'Étui 28 g · sachet 5 g', 'Goût frais et agréable, à la gomme arabique.', pastille, 0, 500, 10],
  ['PTF28', 'PASTILLES', 'Pastilles Tutti Frutti', 'Étui 28 g · sachet 5 g', 'Un cocktail de fruits à la gomme arabique.', pastille, 0, 500, 10],
  ['PGI', 'PASTILLES', 'Pastilles Gingembre', 'Format à préciser', 'Pastille au gingembre.', pastille, 1, 600, 10],
  ['PTA60', 'PASTILLES', 'Pastilles Tamarin sans sucre', '60 pastilles', 'Extrait naturel de tamarin, sans sucre, goût frais.', pastille, 1, 800, 10],
  ['PMV', 'PASTILLES', 'Pastilles multivitaminées', 'Format à préciser', 'Apport de vitamines et minéraux.', ['Ne remplace pas une alimentation variée', 'Conserver au sec'], 0, 700, 10],
  ['CGM15', 'CHEWING', 'Chewing Gum Valda Menthe', 'Étui de 15', 'Chewing-gum à la gomme arabique, saveur menthe.', ['Conserver au sec'], 1, 300, 10],
  ['CGS15', 'CHEWING', 'Chewing Gum Valda Menthe sans sucre', 'Étui de 15', 'Version sans sucre, à la gomme arabique.', ['Conserver au sec'], 1, 350, 10],
  ['CGF15', 'CHEWING', 'Chewing Gum Valda Fraise', 'Étui de 15', 'Chewing-gum à la gomme arabique, saveur fraise.', ['Conserver au sec'], 1, 300, 10],
  ['YLQ1L', 'YOTOX', 'YOTOX® Liquide', '1 L · 400 ml', 'Contre les insectes volants (mouches, moustiques, guêpes), parfum citron-citronnelle.', insecticide, 0, 2500, 20],
  ['YSA520', 'YOTOX', 'YOTOX® Suractivé', '1 L · 520 ml', 'Insectes volants et rampants, parfum lavande.', insecticide, 0, 2200, 20],
  ['YMO520', 'YOTOX', 'YOTOX® Mouches', '520 ml', 'Contre les mouches, parfum pomme, pour maisons, bureaux et hôtels.', insecticide, 1, 2000, 20],
  ['YPL520', 'YOTOX', 'YOTOX® Plus', '520 ml', 'Moustiques et insectes rampants, nouvelle formule au citron.', insecticide, 0, 2000, 20],
  ['YSP10', 'YOTOX', 'YOTOX® Spirales', 'Boîte de 10', "Protection d'environ 6 h dans les espaces peu ventilés.", ['Ne jamais laisser brûler sans surveillance', 'Éloigner des matières inflammables', 'Tenir hors de portée des enfants'], 0, 500, 10],
  ['YKIT', 'YOTOX', "Kit d'imprégnation de moustiquaires", 'Kit', 'Imprégnation et ré-imprégnation des moustiquaires.', ['Suivre la notice pas à pas', 'Porter des gants', 'Tenir hors de portée des enfants'], 0, 1500, 20],
  ['YCAF', 'YOTOX', 'YOTOX® Cafard', 'Flacon 500 ml · pot 80 g', 'Gamme liquide, pâte et aérosol contre les cafards.', insecticide, 0, 1800, 20],
  ['YLEN', 'YOTOX', 'Lotion répulsive enfant', 'Flacon 100 ml', "Répulsif corporel pour enfants, protection d'au moins 6 h.", ["Respecter l'âge minimum indiqué sur l'étiquette", 'Éviter les yeux et la bouche'], 0, 1500, 20],
  ['PYRO', 'PARA', 'Gamme Pyro Valda', 'Voir conditionnements', 'Gamme de parapharmacie Pyro Valda.', ['Lire la notice'], 0, 1000, 10],
  ['MENT', 'PARA', 'Gamme Mentho Valda', 'Voir conditionnements', 'Gamme de parapharmacie Mentho Valda.', ['Lire la notice'], 0, 1000, 10],
];

export const promos = [
  ['p1', 'Rentrée fraîcheur', '2 étuis de pastilles achetés = 1 sachet offert chez les revendeurs participants.', 'VALDA2X1', '31/12'],
  ['p2', 'Saison des pluies : Yotox', 'Points fidélité doublés sur toute la gamme Yotox.', 'YOTOXX2', '31/01'],
  ['p3', 'Nouveau : Chewing-gums Valda', 'Partagez la nouveauté avec 3 amis et gagnez 30 points.', 'GUM30', '15/01'],
];

export const recompenses = [
  ['r1', 'Sachet de pastilles 5 g offert', 50],
  ['r2', 'Étui de pastilles 28 g offert', 100],
  ['r3', 'Bon de réduction 500 FCFA sur Yotox', 150],
  ['r4', 'Crédit téléphonique 1 000 FCFA', 250],
];

export const pointsDeVente = [
  ['pdv1', 'Pharmacie (exemple) Médina', 'Pharmacie', 'Médina', 'Dakar', '221000000001'],
  ['pdv2', 'Boutique (exemple) Grand Yoff', 'Boutique de quartier', 'Grand Yoff', 'Dakar', '221000000002'],
  ['pdv3', 'Supérette (exemple) Mermoz', 'Supérette', 'Mermoz', 'Dakar', '221000000003'],
  ['pdv4', 'Grossiste (exemple) Thiès', 'Grossiste', 'Centre-ville', 'Thiès', '221000000004'],
  ['pdv5', 'Pharmacie (exemple) Saint-Louis', 'Pharmacie', 'Sor', 'Saint-Louis', '221000000005'],
];

export const campagnes = [
  ['c1', "Pastilles fruitées · fin d'année", 'QR étui + WhatsApp', 'Déc.', ['PAN28', 'PCI28', 'POR28', 'PFR28', 'PTF28'], 500],
  ['c2', 'Lancement chewing-gums', 'QR étui + Facebook', 'Déc.–Janv.', ['CGM15', 'CGS15', 'CGF15'], 300],
  ['c3', 'Yotox saison des pluies', 'QR flacon + radio', 'Juil.–Oct.', ['YLQ1L', 'YSA520', 'YMO520', 'YPL520'], 400],
];
