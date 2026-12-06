package sn.valda.marketing.data

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random
import android.os.Build
import androidx.core.content.pm.PackageInfoCompat
import java.net.URLEncoder
import java.util.UUID

/**
 * État de l'application.
 * - Config.API_URL vide : mode démo, tout est stocké sur le téléphone.
 * - Config.API_URL renseignée : vérifications, points, cadeaux, commandes et stats passent par le serveur.
 */
class AppViewModel(app: Application) : AndroidViewModel(app) {

    private val prefs = app.getSharedPreferences("valda", Context.MODE_PRIVATE)
    val enLigne: Boolean get() = Api.active

    // ---------- Espace client ----------
    var points by mutableIntStateOf(prefs.getInt("points", 0))
        private set
    private val scanCounts: MutableMap<String, Int> = chargerCompteurs()
    val historique = mutableStateListOf<ScanResult>()
    var dernierResultat by mutableStateOf<ScanResult?>(null)
        private set
    private var dernierConcours by mutableStateOf(prefs.getString("concours", "") ?: "")
    private var peutJouerServeur by mutableStateOf(true)
    val bons = mutableStateListOf<String>().apply {
        addAll((prefs.getString("bons", "") ?: "").split("\n").filter { it.isNotBlank() })
    }
    var jetonClient by mutableStateOf(prefs.getString("jeton_client", null))
        private set
    var telephoneClient by mutableStateOf(prefs.getString("tel_client", null))
        private set
    val clientConnecte: Boolean get() = jetonClient != null

    var chargement by mutableStateOf(false)
        private set

    /** Maintenance / version minimale imposées par le serveur (null = pas encore connu). */
    var etatAppli by mutableStateOf<EtatAppli?>(null)
        private set

    // ---------- Espace pro ----------
    var jetonPro by mutableStateOf<String?>(null)
        private set
    var nomPro by mutableStateOf<String?>(null)
        private set
    var rolePro by mutableStateOf<String?>(null)
        private set
    /** Administrateur ou super administrateur connecté. */
    val estAdmin: Boolean get() = jetonPro != null && (rolePro == "admin" || rolePro == "superadmin")
    /** Super administrateur : seul à avoir l'interrupteur et à passer l'écran de maintenance. */
    val estSuperAdmin: Boolean get() = jetonPro != null && rolePro == "superadmin"
    val panier = mutableStateListOf<LigneCommande>()
    val stock = mutableStateMapOf<String, Int>()
    private val codesComptes = linkedSetOf<String>()
    val visites = mutableStateMapOf<String, String>()
    val codesGeneres = mutableStateListOf<String>()
    var statsServeur by mutableStateOf<StatsServeur?>(null)
        private set

    /** Ville indiquée par l'utilisateur (facultative) : aide à repérer les zones de contrefaçon. */
    var ville by mutableStateOf(prefs.getString("ville", "") ?: "")
        private set

    init {
        preparerEnTetes()
        if (enLigne && clientConnecte) rafraichirCompte()
    }

    /** Identifiant anonyme créé une seule fois, à la première ouverture de l'application. */
    private fun preparerEnTetes() {
        val id = prefs.getString("appareil_id", null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString("appareil_id", it).apply()
        }
        val app = getApplication<Application>()
        val info = runCatching { app.packageManager.getPackageInfo(app.packageName, 0) }.getOrNull()
        val code = info?.let { PackageInfoCompat.getLongVersionCode(it) } ?: 0L
        val enc = { v: String -> URLEncoder.encode(v, "UTF-8") }
        Api.enTetes = buildMap {
            put("X-Appareil-Id", id)
            put("X-Appareil-Modele", enc("${Build.MANUFACTURER} ${Build.MODEL}".trim()))
            put("X-Appareil-Android", enc(Build.VERSION.RELEASE ?: ""))
            put("X-App-Version", code.toString())
            put("X-App-Version-Nom", enc(info?.versionName ?: ""))
            if (ville.isNotBlank()) put("X-Appareil-Ville", enc(ville))
        }
    }

    fun definirVille(nouvelle: String) {
        ville = nouvelle.trim().take(60)
        prefs.edit().putString("ville", ville).apply()
        preparerEnTetes()
    }

    private fun etatDepuisJson(j: JSONObject) = EtatAppli(
        maintenance = j.optBoolean("maintenance"),
        message = j.optString("message"),
        versionMin = j.optInt("version_min", 1),
        lienMaj = if (j.isNull("lien_maj")) "" else j.optString("lien_maj"),
        appareilBloque = j.optBoolean("appareil_bloque"),
    )

    private fun lancer(bloc: suspend () -> Unit) {
        viewModelScope.launch {
            chargement = true
            try { bloc() } finally { chargement = false }
        }
    }

    private fun chargerCompteurs(): MutableMap<String, Int> =
        (prefs.getString("counts", "") ?: "").split(";")
            .filter { it.contains("=") }
            .associate { val (k, v) = it.split("=", limit = 2); k to (v.toIntOrNull() ?: 0) }
            .toMutableMap()

    private fun sauver() {
        prefs.edit()
            .putInt("points", points)
            .putString("counts", scanCounts.entries.joinToString(";") { "${it.key}=${it.value}" })
            .putString("concours", dernierConcours)
            .putString("bons", bons.joinToString("\n"))
            .apply()
    }

    private fun aujourdhui(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    // ================================================================== Maintenance
    /** Interroge le serveur ; en cas d'échec réseau, on ne bloque pas l'application. */
    fun verifierEtatAppli() {
        if (!enLigne) return
        viewModelScope.launch {
            runCatching { Api.objet("GET", "/api/config") }.onSuccess { j ->
                etatAppli = etatDepuisJson(j)
            }
        }
    }

    /** Interrupteur de l'application (administrateur uniquement). */
    fun changerMaintenance(actif: Boolean, message: String, onFait: (String) -> Unit) {
        val jeton = jetonPro ?: run { onFait("Session expirée, reconnectez-vous"); return }
        lancer {
            try {
                val corps = JSONObject().put("maintenance", actif)
                if (message.isNotBlank()) corps.put("message", message)
                val j = Api.objet("PUT", "/api/pro/config", corps, jeton)
                etatAppli = etatDepuisJson(j)
                onFait(if (actif) "Application mise en maintenance" else "Application rouverte")
            } catch (e: Exception) {
                onFait(if (e is ApiErreur && e.statut == 403) "Réservé au super administrateur" else messageErreur(e))
            }
        }
    }

    // ================================================================== Vérification des QR
    fun verifier(raw: String) {
        val code = raw.trim()
        if (!enLigne) {
            publier(analyserLocal(code))
            return
        }
        lancer {
            val r = try {
                val corps = JSONObject().put("code", code)
                if (ville.isNotBlank()) corps.put("ville", ville)
                val j = Api.objet("POST", "/api/verifier", corps, jetonClient)
                if (!j.isNull("solde")) points = j.getInt("solde")
                resultatDepuisJson(j)
            } catch (e: Exception) {
                if (e is ApiErreur && e.statut == 401) deconnecterClient()
                if (e is ApiErreur && (e.statut == 503 || e.statut == 403)) verifierEtatAppli()
                analyserHorsLigne(code, messageErreur(e))
            }
            publier(r)
        }
    }

    private fun publier(r: ScanResult) {
        dernierResultat = r
        historique.add(0, r)
        sauver()
    }

    /** Mode démo : registre local sur le téléphone. */
    private fun analyserLocal(raw: String): ScanResult {
        val parsed = CodeVerifier.extract(raw)
        if (parsed == null) {
            val p = CodeVerifier.marketingSku(raw)?.let { Catalog.bySku(it) }
            return if (p != null) ScanResult(Verdict.QR_MARKETING, raw, p, null, 0, 0)
            else ScanResult(Verdict.INVALIDE, raw, null, null, 0, 0)
        }
        val p = Catalog.bySku(parsed.sku)
        if (p == null || !CodeVerifier.isSigned(parsed)) {
            return ScanResult(Verdict.SUSPECT, parsed.code, p, parsed.lot, 0, 0)
        }
        val n = (scanCounts[parsed.code] ?: 0) + 1
        scanCounts[parsed.code] = n
        val verdict = when {
            n == 1 -> Verdict.AUTHENTIQUE
            n <= 3 -> Verdict.DEJA_SCANNE
            else -> Verdict.SUSPECT
        }
        val gain = if (n == 1) p.pointsScan else 0
        points += gain
        return ScanResult(verdict, parsed.code, p, parsed.lot, n, gain)
    }

    /** Serveur injoignable : on ne contrôle que le format du code, sans donner de points. */
    private fun analyserHorsLigne(raw: String, erreur: String): ScanResult {
        val parsed = CodeVerifier.extract(raw)
        if (parsed == null) {
            val p = CodeVerifier.marketingSku(raw)?.let { Catalog.bySku(it) }
            return if (p != null) ScanResult(Verdict.QR_MARKETING, raw, p, null, 0, 0)
            else ScanResult(Verdict.INVALIDE, raw, null, null, 0, 0)
        }
        val p = Catalog.bySku(parsed.sku)
        return if (p == null || !CodeVerifier.isSigned(parsed)) {
            ScanResult(Verdict.SUSPECT, parsed.code, p, parsed.lot, 0, 0)
        } else {
            ScanResult(Verdict.NON_VERIFIE, parsed.code, p, parsed.lot, 0, 0,
                "$erreur Le format du code est correct ; réessayez une fois connecté pour confirmer et gagner vos points.")
        }
    }

    private fun JSONObject.texte(cle: String): String? =
        if (isNull(cle)) null else optString(cle).takeIf { it.isNotBlank() }

    private fun produitDepuisJson(j: JSONObject): Product {
        val conseils = j.optJSONArray("conseils") ?: JSONArray()
        return Product(
            sku = j.optString("sku"),
            gamme = Gamme.entries.firstOrNull { it.name == j.optString("gamme") } ?: Gamme.PARA,
            nom = j.optString("nom"),
            format = j.texte("format") ?: "",
            description = j.texte("description") ?: "",
            conseils = (0 until conseils.length()).map { conseils.optString(it) },
            nouveau = j.optBoolean("nouveau"),
            prixDemo = j.optInt("prix"),
            pointsScan = j.optInt("points_scan", 10),
        )
    }

    private fun resultatDepuisJson(j: JSONObject): ScanResult {
        val pj = j.optJSONObject("produit")
        val produit = pj?.let { Catalog.bySku(it.optString("sku")) ?: produitDepuisJson(it) }
        val verdict = runCatching { Verdict.valueOf(j.optString("verdict")) }.getOrDefault(Verdict.INVALIDE)
        return ScanResult(verdict, j.texte("code") ?: "", produit, j.texte("lot"),
            j.optInt("nb_scans"), j.optInt("points_gagnes"), j.texte("message"))
    }

    fun effacerResultat() { dernierResultat = null }

    // ================================================================== Compte client (SMS)
    fun demanderOtp(telephone: String, onFait: (String) -> Unit) = lancer {
        try {
            val j = Api.objet("POST", "/api/auth/otp", JSONObject().put("telephone", telephone))
            onFait(j.texte("otp_dev")?.let { "Mode test : votre code est $it" } ?: "Code envoyé par SMS")
        } catch (e: Exception) {
            onFait(messageErreur(e))
        }
    }

    fun validerOtp(telephone: String, otp: String, onFait: (String) -> Unit) = lancer {
        try {
            val j = Api.objet("POST", "/api/auth/otp/verifier", JSONObject().put("telephone", telephone).put("otp", otp))
            jetonClient = j.getString("jeton")
            telephoneClient = telephone
            points = j.getJSONObject("client").optInt("points")
            prefs.edit().putString("jeton_client", jetonClient).putString("tel_client", telephone).apply()
            rafraichirCompte()
            onFait("Connecté")
        } catch (e: Exception) {
            onFait(messageErreur(e))
        }
    }

    fun deconnecterClient() {
        jetonClient = null
        telephoneClient = null
        bons.clear()
        prefs.edit().remove("jeton_client").remove("tel_client").apply()
    }

    fun rafraichirCompte() {
        val jeton = jetonClient ?: return
        lancer {
            try {
                val j = Api.objet("GET", "/api/moi", jeton = jeton)
                points = j.optInt("points")
                peutJouerServeur = j.optBoolean("peut_jouer", true)
                val liste = j.optJSONArray("bons") ?: JSONArray()
                bons.clear()
                for (i in 0 until liste.length()) {
                    val b = liste.getJSONObject(i)
                    bons.add("${b.optString("titre")} · ${b.optString("code")}" + if (b.isNull("utilise_le")) "" else " (utilisé)")
                }
            } catch (e: Exception) {
                if (e is ApiErreur && e.statut == 401) deconnecterClient()
            }
        }
    }

    // ================================================================== Fidélité
    fun echanger(r: Recompense, onFait: (String) -> Unit) {
        if (!enLigne) {
            if (points < r.cout) { onFait("Points insuffisants"); return }
            points -= r.cout
            bons.add(0, "${r.titre} · BON-${CodeVerifier.randomChars(6)}")
            sauver()
            onFait("Bon obtenu : ${r.titre}")
            return
        }
        val jeton = jetonClient ?: run { onFait("Connectez-vous d'abord"); return }
        lancer {
            try {
                val j = Api.objet("POST", "/api/recompenses/${r.id}/echanger", jeton = jeton)
                points = j.optInt("solde", points)
                val bon = j.getJSONObject("bon")
                bons.add(0, "${bon.optString("titre")} · ${bon.optString("code")}")
                onFait("Bon obtenu : ${r.titre}")
            } catch (e: Exception) {
                onFait(messageErreur(e))
            }
        }
    }

    fun peutJouer(): Boolean = if (enLigne) clientConnecte && peutJouerServeur else dernierConcours != aujourdhui()

    fun jouerConcours(onFait: (String) -> Unit) {
        if (!enLigne) {
            val tirage = Random.nextInt(100)
            val (texte, gain) = when {
                tirage < 5 -> "Jackpot ! +100 points" to 100
                tirage < 25 -> "Bravo ! +20 points" to 20
                tirage < 70 -> "Gagné : +5 points" to 5
                else -> "Pas de chance aujourd'hui… revenez demain !" to 0
            }
            points += gain
            dernierConcours = aujourdhui()
            sauver()
            onFait(texte)
            return
        }
        val jeton = jetonClient ?: run { onFait("Connectez-vous pour jouer"); return }
        lancer {
            try {
                val j = Api.objet("POST", "/api/concours/jouer", jeton = jeton)
                points = j.optInt("solde", points)
                peutJouerServeur = false
                onFait(j.optString("message"))
            } catch (e: Exception) {
                if (e is ApiErreur && e.statut == 409) peutJouerServeur = false
                onFait(messageErreur(e))
            }
        }
    }

    /** +5 points une seule fois par produit partagé. */
    fun bonusPartage(sku: String) {
        if (enLigne) {
            val jeton = jetonClient ?: return
            lancer {
                runCatching { Api.objet("POST", "/api/partages/$sku", jeton = jeton) }
                    .onSuccess { points = it.optInt("solde", points) }
            }
            return
        }
        val partages = (prefs.getString("partages", "") ?: "").split(",").filter { it.isNotBlank() }.toMutableSet()
        if (partages.add(sku)) {
            points += 5
            prefs.edit().putString("partages", partages.joinToString(",")).apply()
            sauver()
        }
    }

    // ================================================================== Connexion pro
    fun connexionPro(telephone: String, pin: String, onFait: (Boolean, String) -> Unit) {
        if (!enLigne) {
            if (pin == Config.PIN_PRO) onFait(true, "") else onFait(false, "Code incorrect")
            return
        }
        lancer {
            try {
                val j = Api.objet("POST", "/api/pro/connexion", JSONObject().put("telephone", telephone).put("pin", pin))
                jetonPro = j.getString("jeton")
                nomPro = j.getJSONObject("pro").optString("nom")
                rolePro = j.getJSONObject("pro").optString("role")
                onFait(true, "")
            } catch (e: Exception) {
                onFait(false, messageErreur(e))
            }
        }
    }

    fun deconnecterPro() {
        jetonPro = null
        nomPro = null
        rolePro = null
        statsServeur = null
    }

    // ================================================================== Commandes
    fun ajouterPanier(p: Product, delta: Int) {
        val i = panier.indexOfFirst { it.product.sku == p.sku }
        if (i >= 0) {
            val n = panier[i].quantite + delta
            if (n <= 0) panier.removeAt(i) else panier[i] = panier[i].copy(quantite = n)
        } else if (delta > 0) {
            panier.add(LigneCommande(p, delta))
        }
    }

    fun quantite(p: Product): Int = panier.firstOrNull { it.product.sku == p.sku }?.quantite ?: 0
    fun totalPanier(): Int = panier.sumOf { it.product.prixDemo * it.quantite }
    fun viderPanier() = panier.clear()

    fun texteCommande(pdv: PointDeVente): String = buildString {
        appendLine("Bon de commande Valda – ${pdv.nom} (${pdv.quartier}, ${pdv.ville})")
        panier.forEach { appendLine("• ${it.quantite} × ${it.product.nom} (${it.product.format})") }
        append("Total indicatif : ${fcfa(totalPanier())}")
    }

    /** Enregistre la commande sur le serveur (prix recalculés côté serveur). */
    fun envoyerCommande(pdv: PointDeVente, onFait: (String) -> Unit) {
        val jeton = jetonPro ?: run { onFait("Session expirée, reconnectez-vous"); return }
        val lignes = JSONArray()
        panier.forEach { lignes.put(JSONObject().put("sku", it.product.sku).put("quantite", it.quantite)) }
        lancer {
            try {
                val j = Api.objet("POST", "/api/pro/commandes",
                    JSONObject().put("pdv_id", pdv.id).put("lignes", lignes), jeton)
                viderPanier()
                onFait("Commande n°${j.optInt("id")} enregistrée · ${fcfa(j.optInt("total"))}")
            } catch (e: Exception) {
                onFait(messageErreur(e))
            }
        }
    }

    // ================================================================== Inventaire
    fun scannerStock(raw: String): String {
        val parsed = CodeVerifier.extract(raw) ?: return "QR non reconnu"
        val p = Catalog.bySku(parsed.sku) ?: return "Produit inconnu : ${parsed.sku}"
        if (!CodeVerifier.isSigned(parsed)) return "⚠ Code non valide : ${p.nom} (contrefaçon possible)"
        if (!codesComptes.add(parsed.code)) return "Déjà compté : ${p.nom}"
        stock[p.sku] = (stock[p.sku] ?: 0) + 1
        return "✔ ${p.nom} (+1)"
    }

    fun reinitialiserStock() { stock.clear(); codesComptes.clear() }

    /** Envoie les codes comptés : le serveur repère ceux qui n'ont jamais été émis. */
    fun envoyerInventaire(pdvId: String?, onFait: (String) -> Unit) {
        val jeton = jetonPro ?: run { onFait("Session expirée, reconnectez-vous"); return }
        val codes = JSONArray(codesComptes.toList())
        lancer {
            try {
                val j = Api.objet("POST", "/api/pro/inventaires", JSONObject().put("codes", codes).put("pdv_id", pdvId), jeton)
                val suspects = j.optJSONArray("suspects")?.length() ?: 0
                onFait("Inventaire enregistré : ${j.optInt("total")} unités authentiques" +
                    if (suspects > 0) ", ⚠ $suspects code(s) jamais émis par Valda" else "")
            } catch (e: Exception) {
                onFait(messageErreur(e))
            }
        }
    }

    // ================================================================== Points de vente
    fun marquerVisite(id: String) {
        visites[id] = SimpleDateFormat("dd/MM HH:mm", Locale.FRANCE).format(Date())
        val jeton = jetonPro ?: return
        lancer { runCatching { Api.objet("POST", "/api/pro/pdv/$id/visites", JSONObject(), jeton) } }
    }

    // ================================================================== Codes uniques
    fun genererCodes(sku: String, lot: String, n: Int, onFait: (String) -> Unit) {
        val lotPropre = lot.uppercase().filter { it.isLetterOrDigit() }.ifEmpty { "LOT1" }
        if (!enLigne) {
            codesGeneres.clear()
            repeat(n.coerceIn(1, 24)) { codesGeneres.add(CodeVerifier.generate(sku, lotPropre)) }
            onFait("${codesGeneres.size} codes de démonstration générés sur ce téléphone")
            return
        }
        val jeton = jetonPro ?: run { onFait("Session expirée, reconnectez-vous"); return }
        lancer {
            try {
                val j = Api.objet("POST", "/api/pro/lots",
                    JSONObject().put("sku", sku).put("lot", lotPropre).put("quantite", n.coerceIn(1, 200_000)), jeton)
                val apercu = j.optJSONArray("apercu") ?: JSONArray()
                codesGeneres.clear()
                for (i in 0 until apercu.length()) codesGeneres.add(apercu.getString(i))
                onFait("Lot n°${j.optInt("lot_id")} enregistré : ${j.optInt("quantite")} codes. " +
                    "Fichier complet pour l'imprimeur : ${Config.API_URL.trimEnd('/')}${j.optString("export_csv")}")
            } catch (e: Exception) {
                onFait(if (e is ApiErreur && e.statut == 403) "Réservé aux administrateurs" else messageErreur(e))
            }
        }
    }

    // ================================================================== Statistiques
    fun chargerStats() {
        val jeton = jetonPro ?: return
        lancer {
            runCatching { Api.objet("GET", "/api/pro/stats", jeton = jeton) }.onSuccess { j ->
                val parSkuJ = j.optJSONObject("par_sku") ?: JSONObject()
                val parSku = parSkuJ.keys().asSequence().associateWith { parSkuJ.optInt(it) }
                val camp = j.optJSONArray("campagnes") ?: JSONArray()
                val alertes = j.optJSONArray("alertes_recentes") ?: JSONArray()
                statsServeur = StatsServeur(
                    scans = j.optInt("scans"),
                    authentiques = j.optInt("authentiques"),
                    alertes = j.optInt("alertes"),
                    clients = j.optInt("clients"),
                    codesEmis = j.optInt("codes_emis"),
                    commandes = j.optInt("commandes"),
                    chiffreCommandes = j.optInt("chiffre_commandes"),
                    pdvVisites30j = j.optInt("pdv_visites_30j"),
                    parSku = parSku,
                    campagnes = (0 until camp.length()).map { i ->
                        val c = camp.getJSONObject(i)
                        CampagneStat(c.optString("nom"), c.optString("canal"), c.optString("periode"), c.optInt("scans"), c.optInt("objectif"))
                    },
                    alertesRecentes = (0 until alertes.length()).map { i ->
                        val a = alertes.getJSONObject(i)
                        val nom = if (a.isNull("nom")) "QR inconnu" else a.optString("nom")
                        val ville = if (a.isNull("ville")) "" else " · ${a.optString("ville")}"
                        "$nom$ville · ${a.optString("code").take(40)}"
                    },
                )
            }
        }
    }

    // ================================================================== Statistiques locales (mode démo)
    fun scansParSku(): Map<String, Int> = historique
        .filter { it.product != null && it.verdict != Verdict.QR_MARKETING && it.verdict != Verdict.INVALIDE }
        .groupingBy { it.product!!.sku }.eachCount()

    fun nbAuthentiques() = historique.count { it.verdict == Verdict.AUTHENTIQUE }
    fun nbAlertes() = historique.count { it.verdict == Verdict.SUSPECT || it.verdict == Verdict.INVALIDE }
}

fun fcfa(n: Int): String = String.format(Locale.FRANCE, "%,d FCFA", n)
