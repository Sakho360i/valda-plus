@file:OptIn(ExperimentalMaterial3Api::class)

package sn.valda.marketing.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import sn.valda.marketing.data.Config
import sn.valda.marketing.data.Product
import sn.valda.marketing.data.fcfa
import sn.valda.marketing.ui.theme.VertValda

/**
 * Fiche produit partagée par les deux espaces.
 * @param onPartage appelé après un partage (le client gagne des points).
 */
@Composable
fun FicheProduit(p: Product, onRetour: () -> Unit, afficherPrix: Boolean = false, onPartage: (() -> Unit)? = null) {
    val context = LocalContext.current
    val lien = Config.BASE_PRODUIT + p.sku
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(p.gamme.label) },
                navigationIcon = {
                    IconButton(onClick = onRetour) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Retour") }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = VertValda, titleContentColor = Color.White, navigationIconContentColor = Color.White,
                ),
            )
        },
    ) { pad ->
        LazyColumn(Modifier.padding(pad).fillMaxSize(), contentPadding = PaddingValues(16.dp)) {
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Pastille(p, 64.dp)
                    Spacer(Modifier.width(14.dp))
                    Column {
                        Text(p.nom, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(p.format, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (p.nouveau) BadgeNouveau()
                    }
                }
            }
            item {
                Spacer(Modifier.width(0.dp))
                Text(p.description, Modifier.padding(top = 16.dp))
                if (afficherPrix) {
                    Text("Prix indicatif (démo) : ${fcfa(p.prixDemo)}", Modifier.padding(top = 8.dp), fontWeight = FontWeight.SemiBold)
                }
                Text("+${p.pointsScan} points au premier scan d'un code authentique",
                    Modifier.padding(top = 8.dp), color = VertValda, style = MaterialTheme.typography.bodySmall)
            }
            item { Titre("Conseils d'utilisation") }
            items(p.conseils.size) { i -> Text("• ${p.conseils[i]}", Modifier.padding(vertical = 2.dp)) }
            item { Titre("QR de la fiche produit") }
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ImageQr(lien, 180.dp)
                        Text(lien, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Button(onClick = {
                            context.partager("Je recommande ${p.nom} (${p.format}) de Valda ! Découvrez-le ici : $lien")
                            onPartage?.invoke()
                        }) {
                            Icon(Icons.Default.Share, null)
                            Spacer(Modifier.width(8.dp))
                            Text(if (onPartage != null) "Partager (+5 points)" else "Partager")
                        }
                    }
                }
            }
        }
    }
}
