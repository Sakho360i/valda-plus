package sn.valda.marketing.data

/**
 * Catalogue de démonstration repris de valdafrique.com.
 * Les prix, promotions, points de vente et campagnes sont des EXEMPLES à remplacer
 * par les données réelles (idéalement chargées depuis le serveur).
 */
object Catalog {

    private val conseilPastille = listOf("Laisser fondre lentement en bouche", "Conserver au sec, à l'abri de la chaleur")
    private val conseilInsecticide = listOf(
        "Lire l'étiquette avant chaque utilisation",
        "Tenir hors de portée des enfants",
        "Ne pas pulvériser sur les aliments ni les ustensiles",
    )

    val products: List<Product> = listOf(
        // Pastilles à la gomme arabique
        Product("PEU28", Gamme.PASTILLES, "Pastilles Classique Menthe Eucalyptol", "Étui 28 g · sachet 5 g",
            "Gomme arabique du Sénégal, menthol et eucalyptol. Pour les gorges sensibles et irritées, haleine fraîche.",
            conseilPastille, prixDemo = 500),
        Product("PVD30", Gamme.PASTILLES, "Pastilles Valdouce Bio Menthe Anis", "Boîte 30 g",
            "Version bio au menthol et à l'anis, au goût pensé pour les plus jeunes.",
            conseilPastille, nouveau = true, prixDemo = 600),
        Product("PDT28", Gamme.PASTILLES, "Pastilles Diet sans sucre", "Étui 28 g",
            "Menthol et eucalyptol, adaptées aux régimes sans sucre et hypocaloriques.",
            conseilPastille, nouveau = true, prixDemo = 600),
        Product("PAN28", Gamme.PASTILLES, "Pastilles Ananas", "Étui 28 g · sachet 5 g",
            "Pastille à la gomme arabique du Sénégal, saveur ananas.", conseilPastille, prixDemo = 500),
        Product("PCI28", Gamme.PASTILLES, "Pastilles Citron", "Étui 28 g · sachet 5 g",
            "Pastille à la gomme arabique, saveur citron.", conseilPastille, prixDemo = 500),
        Product("POR28", Gamme.PASTILLES, "Pastilles Orange", "Étui 28 g · sachet 5 g",
            "Saveur d'agrume intense, à la gomme arabique.", conseilPastille, prixDemo = 500),
        Product("PFR28", Gamme.PASTILLES, "Pastilles Fraise", "Étui 28 g · sachet 5 g",
            "Goût frais et agréable, à la gomme arabique.", conseilPastille, prixDemo = 500),
        Product("PTF28", Gamme.PASTILLES, "Pastilles Tutti Frutti", "Étui 28 g · sachet 5 g",
            "Un cocktail de fruits à la gomme arabique.", conseilPastille, prixDemo = 500),
        Product("PGI", Gamme.PASTILLES, "Pastilles Gingembre", "Format à préciser",
            "Pastille au gingembre.", conseilPastille, nouveau = true, prixDemo = 600),
        Product("PTA60", Gamme.PASTILLES, "Pastilles Tamarin sans sucre", "60 pastilles",
            "Extrait naturel de tamarin, sans sucre, goût frais.", conseilPastille, nouveau = true, prixDemo = 800),
        Product("PMV", Gamme.PASTILLES, "Pastilles multivitaminées", "Format à préciser",
            "Apport de vitamines et minéraux.",
            listOf("Ne remplace pas une alimentation variée", "Conserver au sec"), prixDemo = 700),

        // Chewing-gums
        Product("CGM15", Gamme.CHEWING, "Chewing Gum Valda Menthe", "Étui de 15",
            "Chewing-gum à la gomme arabique, saveur menthe.", listOf("Conserver au sec"), nouveau = true, prixDemo = 300),
        Product("CGS15", Gamme.CHEWING, "Chewing Gum Valda Menthe sans sucre", "Étui de 15",
            "Version sans sucre, à la gomme arabique.", listOf("Conserver au sec"), nouveau = true, prixDemo = 350),
        Product("CGF15", Gamme.CHEWING, "Chewing Gum Valda Fraise", "Étui de 15",
            "Chewing-gum à la gomme arabique, saveur fraise.", listOf("Conserver au sec"), nouveau = true, prixDemo = 300),

        // Insecticides Yotox
        Product("YLQ1L", Gamme.YOTOX, "YOTOX® Liquide", "1 L · 400 ml",
            "Contre les insectes volants (mouches, moustiques, guêpes), parfum citron-citronnelle.",
            conseilInsecticide, prixDemo = 2500, pointsScan = 20),
        Product("YSA520", Gamme.YOTOX, "YOTOX® Suractivé", "1 L · 520 ml",
            "Insectes volants et rampants, parfum lavande.", conseilInsecticide, prixDemo = 2200, pointsScan = 20),
        Product("YMO520", Gamme.YOTOX, "YOTOX® Mouches", "520 ml",
            "Contre les mouches, parfum pomme, pour maisons, bureaux et hôtels.",
            conseilInsecticide, nouveau = true, prixDemo = 2000, pointsScan = 20),
        Product("YPL520", Gamme.YOTOX, "YOTOX® Plus", "520 ml",
            "Moustiques et insectes rampants, nouvelle formule au citron.", conseilInsecticide, prixDemo = 2000, pointsScan = 20),
        Product("YSP10", Gamme.YOTOX, "YOTOX® Spirales", "Boîte de 10",
            "Protection d'environ 6 h dans les espaces peu ventilés.",
            listOf("Ne jamais laisser brûler sans surveillance", "Éloigner des matières inflammables", "Tenir hors de portée des enfants"),
            prixDemo = 500),
        Product("YKIT", Gamme.YOTOX, "Kit d'imprégnation de moustiquaires", "Kit",
            "Imprégnation et ré-imprégnation des moustiquaires.",
            listOf("Suivre la notice pas à pas", "Porter des gants", "Tenir hors de portée des enfants"), prixDemo = 1500, pointsScan = 20),
        Product("YCAF", Gamme.YOTOX, "YOTOX® Cafard", "Flacon 500 ml · pot 80 g",
            "Gamme liquide, pâte et aérosol contre les cafards.", conseilInsecticide, prixDemo = 1800, pointsScan = 20),
        Product("YLEN", Gamme.YOTOX, "Lotion répulsive enfant", "Flacon 100 ml",
            "Répulsif corporel pour enfants, protection d'au moins 6 h.",
            listOf("Respecter l'âge minimum indiqué sur l'étiquette", "Éviter les yeux et la bouche"), prixDemo = 1500, pointsScan = 20),

        // Parapharmacie
        Product("PYRO", Gamme.PARA, "Gamme Pyro Valda", "Voir conditionnements",
            "Gamme de parapharmacie Pyro Valda.", listOf("Lire la notice"), prixDemo = 1000),
        Product("MENT", Gamme.PARA, "Gamme Mentho Valda", "Voir conditionnements",
            "Gamme de parapharmacie Mentho Valda.", listOf("Lire la notice"), prixDemo = 1000),
    )

    private val parSku = products.associateBy { it.sku }
    fun bySku(sku: String): Product? = parSku[sku.uppercase()]

    val promos = listOf(
        Promo("p1", "Rentrée fraîcheur", "2 étuis de pastilles achetés = 1 sachet offert chez les revendeurs participants.", "VALDA2X1", "31/12"),
        Promo("p2", "Saison des pluies : Yotox", "Points fidélité doublés sur toute la gamme Yotox.", "YOTOXX2", "31/01"),
        Promo("p3", "Nouveau : Chewing-gums Valda", "Partagez la nouveauté avec 3 amis et gagnez 30 points.", "GUM30", "15/01"),
    )

    val recompenses = listOf(
        Recompense("r1", "Sachet de pastilles 5 g offert", 50),
        Recompense("r2", "Étui de pastilles 28 g offert", 100),
        Recompense("r3", "Bon de réduction 500 FCFA sur Yotox", 150),
        Recompense("r4", "Crédit téléphonique 1 000 FCFA", 250),
    )

    val pointsDeVente = listOf(
        PointDeVente("pdv1", "Pharmacie (exemple) Médina", "Pharmacie", "Médina", "Dakar", "221000000001"),
        PointDeVente("pdv2", "Boutique (exemple) Grand Yoff", "Boutique de quartier", "Grand Yoff", "Dakar", "221000000002"),
        PointDeVente("pdv3", "Supérette (exemple) Mermoz", "Supérette", "Mermoz", "Dakar", "221000000003"),
        PointDeVente("pdv4", "Grossiste (exemple) Thiès", "Grossiste", "Centre-ville", "Thiès", "221000000004"),
        PointDeVente("pdv5", "Pharmacie (exemple) Saint-Louis", "Pharmacie", "Sor", "Saint-Louis", "221000000005"),
    )

    val campagnes = listOf(
        Campagne("c1", "Pastilles fruitées · fin d'année", "QR étui + WhatsApp", "Déc.", listOf("PAN28", "PCI28", "POR28", "PFR28", "PTF28"), 500),
        Campagne("c2", "Lancement chewing-gums", "QR étui + Facebook", "Déc.–Janv.", listOf("CGM15", "CGS15", "CGF15"), 300),
        Campagne("c3", "Yotox saison des pluies", "QR flacon + radio", "Juil.–Oct.", listOf("YLQ1L", "YSA520", "YMO520", "YPL520"), 400),
    )
}
