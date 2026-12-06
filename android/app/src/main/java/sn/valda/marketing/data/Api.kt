package sn.valda.marketing.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Erreur renvoyée par l'API (message en français, prêt à afficher). */
class ApiErreur(val statut: Int, message: String) : Exception(message)

/**
 * Client HTTP minimal pour l'API Valda+ (sans bibliothèque externe).
 * Toutes les fonctions s'exécutent hors du fil principal.
 */
object Api {

    val active: Boolean get() = Config.API_URL.isNotBlank()

    /** En-têtes envoyés à chaque appel (identifiant anonyme de l'appareil, version…). */
    @Volatile var enTetes: Map<String, String> = emptyMap()

    private suspend fun appel(methode: String, chemin: String, corps: JSONObject?, jeton: String?): String =
        withContext(Dispatchers.IO) {
            val cnx = URL(Config.API_URL.trimEnd('/') + chemin).openConnection() as HttpURLConnection
            try {
                cnx.requestMethod = methode
                cnx.connectTimeout = 10_000
                cnx.readTimeout = 15_000
                cnx.setRequestProperty("Accept", "application/json")
                enTetes.forEach { (cle, valeur) -> cnx.setRequestProperty(cle, valeur) }
                if (jeton != null) cnx.setRequestProperty("Authorization", "Bearer $jeton")
                if (corps != null) {
                    cnx.doOutput = true
                    cnx.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    cnx.outputStream.use { it.write(corps.toString().toByteArray(Charsets.UTF_8)) }
                }
                val statut = cnx.responseCode
                val flux = if (statut in 200..299) cnx.inputStream else cnx.errorStream
                val texte = flux?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                if (statut !in 200..299) {
                    val msg = runCatching { JSONObject(texte).optString("erreur") }.getOrNull()
                    throw ApiErreur(statut, msg?.takeIf { it.isNotBlank() } ?: "Erreur serveur ($statut)")
                }
                texte
            } finally {
                cnx.disconnect()
            }
        }

    suspend fun objet(methode: String, chemin: String, corps: JSONObject? = null, jeton: String? = null): JSONObject =
        JSONObject(appel(methode, chemin, corps, jeton).ifBlank { "{}" })

    suspend fun liste(chemin: String, jeton: String? = null): JSONArray =
        JSONArray(appel("GET", chemin, null, jeton).ifBlank { "[]" })
}

/** Message lisible pour n'importe quelle erreur réseau. */
fun messageErreur(e: Throwable): String = when (e) {
    is ApiErreur -> e.message ?: "Erreur"
    is java.io.IOException -> "Pas de connexion au serveur. Vérifiez internet."
    else -> e.message ?: "Erreur inattendue"
}
