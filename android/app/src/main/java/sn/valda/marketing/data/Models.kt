package sn.valda.marketing.data

enum class Gamme(val label: String) {
    PASTILLES("Pastilles"),
    CHEWING("Chewing-gums"),
    YOTOX("Insecticides Yotox"),
    PARA("Parapharmacie"),
}

data class Product(
    val sku: String,
    val gamme: Gamme,
    val nom: String,
    val format: String,
    val description: String,
    val conseils: List<String>,
    val nouveau: Boolean = false,
    /** Prix de démonstration, à remplacer par la grille tarifaire réelle. */
    val prixDemo: Int,
    /** Points fidélité gagnés au premier scan d'un code authentique. */
    val pointsScan: Int = 10,
)

data class Promo(
    val id: String,
    val titre: String,
    val detail: String,
    val code: String,
    val jusquau: String,
)

data class Recompense(val id: String, val titre: String, val cout: Int)

data class PointDeVente(
    val id: String,
    val nom: String,
    val type: String,
    val quartier: String,
    val ville: String,
    val telephone: String,
)

data class Campagne(
    val id: String,
    val nom: String,
    val canal: String,
    val periode: String,
    val skus: List<String>,
    val objectifScans: Int,
)

enum class Verdict { AUTHENTIQUE, DEJA_SCANNE, SUSPECT, INVALIDE, QR_MARKETING, NON_VERIFIE }

data class ScanResult(
    val verdict: Verdict,
    val code: String,
    val product: Product?,
    val lot: String?,
    val nbScans: Int,
    val pointsGagnes: Int,
    val message: String? = null,
    val horodatage: Long = System.currentTimeMillis(),
)

data class CampagneStat(val nom: String, val canal: String, val periode: String, val scans: Int, val objectif: Int)

data class StatsServeur(
    val scans: Int,
    val authentiques: Int,
    val alertes: Int,
    val clients: Int,
    val codesEmis: Int,
    val commandes: Int,
    val chiffreCommandes: Int,
    val pdvVisites30j: Int,
    val parSku: Map<String, Int>,
    val campagnes: List<CampagneStat>,
    val alertesRecentes: List<String>,
)

/** Réglages renvoyés par GET /api/config (modifiables dans /admin › Application). */
data class EtatAppli(
    val maintenance: Boolean,
    val message: String,
    val versionMin: Int,
    val lienMaj: String,
    val appareilBloque: Boolean = false,
)

data class LigneCommande(val product: Product, val quantite: Int)
