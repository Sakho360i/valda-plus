package sn.valda.marketing.data

/** Réglages à adapter avant la mise en production. */
object Config {
    /**
     * Adresse de l'API Valda+ (dossier valda-api).
     * Vide = mode démo hors ligne (tout reste sur le téléphone).
     * Émulateur + serveur sur votre PC : "http://10.0.2.2:3000"
     * Production : "https://api.votre-domaine.sn"
     */
    const val API_URL = "https://valda-plus.onrender.com"

    /** Adresse encodée dans les QR uniques (l'app s'ouvre directement si elle est installée). */
    const val BASE_VERIF = "https://www.valdafrique.com/verif?c="

    /** Adresse encodée dans les QR « fiche produit ». */
    const val BASE_PRODUIT = "https://www.valdafrique.com/?produit="

    /** Numéros WhatsApp au format international sans « + » : À REMPLACER. */
    const val WHATSAPP_COMMANDES = "221000000000"
    const val WHATSAPP_SERVICE_CLIENT = "221000000000"

    /** Code d'accès de l'espace pro en démo. En production : vraie authentification. */
    const val PIN_PRO = "1942"
}
