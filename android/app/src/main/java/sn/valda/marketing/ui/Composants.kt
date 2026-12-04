@file:OptIn(ExperimentalMaterial3Api::class)

package sn.valda.marketing.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.QrCode
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import sn.valda.marketing.data.Config
import sn.valda.marketing.data.Gamme
import sn.valda.marketing.data.Product
import sn.valda.marketing.data.ScanResult
import sn.valda.marketing.data.Verdict
import sn.valda.marketing.ui.theme.OrValda
import sn.valda.marketing.ui.theme.OrangeAlerte
import sn.valda.marketing.ui.theme.RougeAlerte
import sn.valda.marketing.ui.theme.VertValda

@Composable
fun BandeauDemo() {
    Surface(color = Color(0xFFFFF7E3)) {
        Text(
            "Version de démonstration · prix, promos et points de vente d'exemple",
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
            style = MaterialTheme.typography.labelSmall,
            color = Color(0xFF7A5A10),
        )
    }
}

@Composable
fun Titre(texte: String) {
    Text(
        texte,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(top = 18.dp, bottom = 8.dp),
    )
}

fun couleurGamme(g: Gamme): Color = when (g) {
    Gamme.PASTILLES -> VertValda
    Gamme.CHEWING -> Color(0xFF2E86AB)
    Gamme.YOTOX -> Color(0xFFB8860B)
    Gamme.PARA -> Color(0xFF8E44AD)
}

@Composable
fun Pastille(p: Product, taille: Dp = 48.dp) {
    val initiale = p.nom.removePrefix("Pastilles ").removePrefix("YOTOX® ").removePrefix("Chewing Gum Valda ")
        .removePrefix("Gamme ").take(1).uppercase()
    Box(
        Modifier.size(taille).clip(CircleShape).background(couleurGamme(p.gamme)),
        contentAlignment = Alignment.Center,
    ) {
        Text(initiale, color = Color.White, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
    }
}

@Composable
fun BadgeNouveau() {
    Surface(color = OrValda, shape = RoundedCornerShape(10.dp)) {
        Text(
            "Nouveau",
            color = Color.White,
            style = MaterialTheme.typography.labelSmall,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
        )
    }
}

@Composable
fun LigneProduit(p: Product, onClick: () -> Unit, droite: (@Composable () -> Unit)? = null) {
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Pastille(p)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(p.gamme.label.uppercase(), style = MaterialTheme.typography.labelSmall, color = couleurGamme(p.gamme), fontWeight = FontWeight.Bold)
                Text(p.nom, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(p.format, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (p.nouveau) {
                        Spacer(Modifier.width(6.dp))
                        BadgeNouveau()
                    }
                }
            }
            if (droite != null) droite()
        }
    }
}

@Composable
fun ImageQr(texte: String, taille: Dp = 180.dp) {
    val bmp = remember(texte) { QrTools.bitmap(texte) }
    Image(bitmap = bmp, contentDescription = "QR code", modifier = Modifier.size(taille))
}

@Composable
fun CarteKpi(valeur: String, libelle: String, modifier: Modifier = Modifier, couleur: Color = VertValda) {
    Card(modifier, colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Column(Modifier.padding(14.dp)) {
            Text(valeur, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = couleur)
            Text(libelle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Liste déroulante simple. */
@Composable
fun <T> ChampChoix(libelle: String, options: List<T>, choisi: T, texte: (T) -> String, onChoix: (T) -> Unit) {
    var ouvert by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        Text(libelle, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.height(4.dp))
        Box {
            OutlinedButton(onClick = { ouvert = true }, modifier = Modifier.fillMaxWidth()) {
                Text(texte(choisi), Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Icon(Icons.Default.ArrowDropDown, null)
            }
            DropdownMenu(expanded = ouvert, onDismissRequest = { ouvert = false }) {
                options.forEach { o ->
                    DropdownMenuItem(text = { Text(texte(o)) }, onClick = { onChoix(o); ouvert = false })
                }
            }
        }
    }
}

private data class Apparence(val couleur: Color, val icone: ImageVector, val titre: String, val message: String)

private fun apparence(r: ScanResult): Apparence = when (r.verdict) {
    Verdict.AUTHENTIQUE -> Apparence(VertValda, Icons.Default.Verified, "Produit authentique",
        "Code vérifié pour la première fois. Merci d'avoir choisi un produit original !")
    Verdict.DEJA_SCANNE -> Apparence(OrangeAlerte, Icons.Default.Warning, "Code déjà vérifié (${r.nbScans - 1} fois)",
        "C'est normal si vous l'avez déjà scanné vous-même. Sinon, l'emballage a peut-être été copié.")
    Verdict.SUSPECT -> Apparence(RougeAlerte, Icons.Default.Error, "Contrefaçon possible",
        "Ce code n'a pas été émis par Valda ou a été scanné trop souvent. Merci de signaler le point de vente.")
    Verdict.INVALIDE -> Apparence(RougeAlerte, Icons.Default.Error, "QR non reconnu",
        "Ce QR code n'appartient pas à un produit Valda.")
    Verdict.QR_MARKETING -> Apparence(VertValda, Icons.Default.QrCode, "Fiche produit",
        "Ce QR présente le produit. Pour vérifier l'authenticité, scannez le code unique imprimé sur l'étui.")
    Verdict.NON_VERIFIE -> Apparence(OrangeAlerte, Icons.Default.Warning, "Vérification incomplète",
        "Le serveur n'a pas pu être joint.")
}

@Composable
fun CarteResultat(r: ScanResult, onRecommencer: () -> Unit, onProduit: (String) -> Unit) {
    val a = apparence(r)
    val context = LocalContext.current
    Card(colors = CardDefaults.cardColors(containerColor = a.couleur.copy(alpha = 0.08f)), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(a.icone, null, tint = a.couleur, modifier = Modifier.size(36.dp))
                Spacer(Modifier.width(10.dp))
                Text(a.titre, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = a.couleur)
            }
            Text(a.message)
            r.message?.let { Text(it, fontWeight = FontWeight.SemiBold) }
            r.product?.let { p ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Pastille(p, 40.dp)
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text(p.nom, fontWeight = FontWeight.SemiBold)
                        Text(listOfNotNull(p.format, r.lot?.let { "Lot $it" }).joinToString(" · "), style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            if (r.verdict != Verdict.QR_MARKETING && r.verdict != Verdict.INVALIDE) {
                Text("Code : ${r.code}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (r.pointsGagnes > 0) {
                Surface(color = OrValda, shape = RoundedCornerShape(8.dp)) {
                    Text("🎁 +${r.pointsGagnes} points fidélité", color = Color.White, fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onRecommencer) { Text("Scanner un autre") }
                r.product?.let { p -> OutlinedButton(onClick = { onProduit(p.sku) }) { Text("Voir le produit") } }
            }
            if (r.verdict == Verdict.SUSPECT || r.verdict == Verdict.DEJA_SCANNE) {
                OutlinedButton(onClick = {
                    context.whatsapp(Config.WHATSAPP_SERVICE_CLIENT,
                        "Bonjour, je signale un produit Valda suspect. Code : ${r.code}. Point de vente : ")
                }) { Text("Signaler au service client (WhatsApp)") }
            }
        }
    }
}
