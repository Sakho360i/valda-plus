package sn.valda.marketing.data

import java.security.SecureRandom
import java.util.Random

/**
 * Codes uniques imprimés sur chaque étui : VDA-<SKU>-<LOT>-<6 caractères>.
 * Le dernier caractère est une clé de contrôle : l'app peut rejeter un code inventé
 * même hors connexion.
 *
 * ⚠️ Démo : en production, la vérification doit se faire sur un serveur
 * (registre des codes émis + signature HMAC avec une clé secrète jamais livrée dans l'app).
 */
object CodeVerifier {
    private const val ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    private val regex = Regex("VDA-([A-Z0-9]+)-([A-Z0-9]+)-([A-Z0-9]{6})")
    private val rnd: Random = SecureRandom()

    data class Parsed(val code: String, val sku: String, val lot: String, val serial: String)

    fun extract(raw: String): Parsed? {
        val m = regex.find(raw.uppercase()) ?: return null
        val (sku, lot, serial) = m.destructured
        return Parsed(m.value, sku, lot, serial)
    }

    private fun checksum(body: String): Char {
        var h = 7
        for (c in body) h = (h * 31 + c.code) and 0x7fffffff
        return ALPHABET[h % ALPHABET.length]
    }

    fun isSigned(p: Parsed): Boolean {
        val body = "${p.sku}-${p.lot}-${p.serial.dropLast(1)}"
        return p.serial.last() == checksum(body)
    }

    fun randomChars(n: Int): String = (1..n).map { ALPHABET[rnd.nextInt(ALPHABET.length)] }.joinToString("")

    fun generate(sku: String, lot: String): String {
        val body = "$sku-$lot-${randomChars(5)}"
        return "VDA-$body${checksum(body)}"
    }

    /** QR « fiche produit » : https://…?produit=SKU */
    fun marketingSku(raw: String): String? =
        Regex("[?&]produit=([A-Za-z0-9]+)").find(raw)?.groupValues?.get(1)?.uppercase()
}
