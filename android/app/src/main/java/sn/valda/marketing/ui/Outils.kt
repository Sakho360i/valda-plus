package sn.valda.marketing.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.widget.Toast
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter

object QrTools {
    fun bitmap(texte: String, taille: Int = 512): ImageBitmap {
        val matrice = QRCodeWriter().encode(texte, BarcodeFormat.QR_CODE, taille, taille, mapOf(EncodeHintType.MARGIN to 1))
        val pixels = IntArray(taille * taille)
        for (y in 0 until taille) {
            for (x in 0 until taille) {
                pixels[y * taille + x] = if (matrice[x, y]) Color.BLACK else Color.WHITE
            }
        }
        val bmp = Bitmap.createBitmap(taille, taille, Bitmap.Config.ARGB_8888)
        bmp.setPixels(pixels, 0, taille, 0, 0, taille, taille)
        return bmp.asImageBitmap()
    }
}

private fun Context.lancer(intent: Intent) {
    try {
        startActivity(intent)
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(this, "Aucune application disponible pour cette action", Toast.LENGTH_SHORT).show()
    }
}

fun Context.partager(texte: String) {
    val i = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, texte)
    }
    lancer(Intent.createChooser(i, "Partager"))
}

fun Context.whatsapp(numero: String, texte: String) {
    lancer(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$numero?text=" + Uri.encode(texte))))
}

fun Context.appeler(numero: String) {
    lancer(Intent(Intent.ACTION_DIAL, Uri.parse("tel:+$numero")))
}
