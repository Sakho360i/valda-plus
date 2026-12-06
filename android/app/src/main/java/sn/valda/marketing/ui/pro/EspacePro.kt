@file:OptIn(ExperimentalMaterial3Api::class)

package sn.valda.marketing.ui.pro

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.QrCode
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Switch
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import sn.valda.marketing.data.AppViewModel
import sn.valda.marketing.data.CampagneStat
import sn.valda.marketing.data.Catalog
import sn.valda.marketing.data.CodeVerifier
import sn.valda.marketing.data.Config
import sn.valda.marketing.data.Verdict
import sn.valda.marketing.data.fcfa
import sn.valda.marketing.ui.BandeauDemo
import sn.valda.marketing.ui.CarteKpi
import sn.valda.marketing.ui.ChampChoix
import sn.valda.marketing.ui.FicheProduit
import sn.valda.marketing.ui.ImageQr
import sn.valda.marketing.ui.LigneProduit
import sn.valda.marketing.ui.ScannerBox
import sn.valda.marketing.ui.Titre
import sn.valda.marketing.ui.appeler
import sn.valda.marketing.ui.partager
import sn.valda.marketing.ui.theme.OrValda
import sn.valda.marketing.ui.theme.RougeAlerte
import sn.valda.marketing.ui.theme.VertValda
import sn.valda.marketing.ui.whatsapp

@Composable
fun EspacePro(vm: AppViewModel, onQuitter: () -> Unit) {
    var onglet by rememberSaveable { mutableStateOf(0) }
    var fiche by rememberSaveable { mutableStateOf<String?>(null) }
    var pdvChoisi by rememberSaveable { mutableStateOf(Catalog.pointsDeVente.first().id) }
    val produit = fiche?.let { Catalog.bySku(it) }

    BackHandler {
        when {
            fiche != null -> fiche = null
            onglet != 0 -> onglet = 0
            else -> onQuitter()
        }
    }

    if (produit != null) {
        FicheProduit(produit, onRetour = { fiche = null }, afficherPrix = true)
        return
    }

    val onglets = listOf(
        "Tableau" to Icons.Default.Dashboard,
        "Commande" to Icons.Default.ShoppingCart,
        "Stock" to Icons.Default.Inventory2,
        "PDV" to Icons.Default.Place,
        "QR" to Icons.Default.QrCode,
    )
    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        when {
                            vm.estSuperAdmin -> "Valda+ Pro ⭐"
                            else -> "Valda+ Pro"
                        },
                        fontWeight = FontWeight.Bold,
                    )
                },
                actions = { IconButton(onClick = onQuitter) { Icon(Icons.Default.SwapHoriz, "Changer d'espace") } },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color(0xFF0A3D22), titleContentColor = Color.White, actionIconContentColor = Color.White,
                ),
            )
        },
        bottomBar = {
            NavigationBar {
                onglets.forEachIndexed { i, (libelle, icone) ->
                    NavigationBarItem(selected = onglet == i, onClick = { onglet = i },
                        icon = { Icon(icone, libelle) }, label = { Text(libelle) })
                }
            }
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            BandeauDemo()
            when (onglet) {
                0 -> Tableau(vm)
                1 -> Commande(vm, pdvChoisi, { pdvChoisi = it }, onProduit = { fiche = it })
                2 -> Stock(vm)
                3 -> PointsDeVente(vm, onCommander = { pdvChoisi = it; onglet = 1 })
                else -> OutilsQr(vm)
            }
        }
    }
}

// ------------------------------------------------------------------ Tableau de bord
@Composable
private fun Tableau(vm: AppViewModel) {
    LaunchedEffect(Unit) { vm.chargerStats() }
    val s = vm.statsServeur
    val parSku = s?.parSku ?: vm.scansParSku()
    val campagnes = s?.campagnes ?: Catalog.campagnes.map { c ->
        CampagneStat(c.nom, c.canal, c.periode, c.skus.sumOf { parSku[it] ?: 0 }, c.objectifScans)
    }
    val alertes = s?.alertesRecentes ?: vm.historique
        .filter { it.verdict == Verdict.SUSPECT || it.verdict == Verdict.INVALIDE }
        .map { "${it.product?.nom ?: "QR inconnu"} · ${it.code.take(40)}" }
    LazyColumn(contentPadding = PaddingValues(16.dp)) {
        if (vm.enLigne && vm.estSuperAdmin) {
            item { InterrupteurApplication(vm) }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (s != null) "Données du serveur (tous les scans)" else "Données de ce téléphone (mode démo)",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                )
                if (vm.enLigne) TextButton(onClick = { vm.chargerStats() }) { Text("Actualiser") }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CarteKpi("${s?.scans ?: vm.historique.size}", "Scans clients", Modifier.weight(1f))
                CarteKpi("${s?.authentiques ?: vm.nbAuthentiques()}", "Authentiques", Modifier.weight(1f))
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CarteKpi("${s?.alertes ?: vm.nbAlertes()}", "Alertes contrefaçon", Modifier.weight(1f), RougeAlerte)
                CarteKpi(if (s != null) "${s.pdvVisites30j}" else "${vm.visites.size}/${Catalog.pointsDeVente.size}",
                    if (s != null) "PDV visités (30 j)" else "PDV visités", Modifier.weight(1f), OrValda)
            }
            if (s != null) {
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    CarteKpi("${s.clients}", "Clients inscrits", Modifier.weight(1f))
                    CarteKpi("${s.commandes}", "Commandes · ${fcfa(s.chiffreCommandes)}", Modifier.weight(1f))
                }
            }
        }

        item { Titre("Campagnes QR en cours") }
        items(campagnes) { c ->
            val scans = c.scans
            val ratio = (scans.toFloat() / c.objectif.coerceAtLeast(1)).coerceIn(0f, 1f)
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Row {
                        Text(c.nom, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        Text(c.periode, style = MaterialTheme.typography.labelSmall)
                    }
                    Text(c.canal, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(8.dp))
                    LinearProgressIndicator(progress = { ratio }, modifier = Modifier.fillMaxWidth())
                    Text("$scans / ${c.objectif} scans", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }

        if (alertes.isNotEmpty()) {
            item { Titre("Alertes récentes") }
            items(alertes.take(10)) { a ->
                Text("⚠ $a", color = RougeAlerte,
                    modifier = Modifier.padding(vertical = 3.dp), style = MaterialTheme.typography.bodySmall)
            }
        }

        if (parSku.isNotEmpty()) {
            item { Titre("Scans par produit") }
            items(parSku.entries.sortedByDescending { it.value }) { (sku, n) ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Text(Catalog.bySku(sku)?.nom ?: sku, Modifier.weight(1f))
                    Text("$n", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

// ------------------------------------------------------------------ Interrupteur (administrateur)
@Composable
private fun InterrupteurApplication(vm: AppViewModel) {
    val etat = vm.etatAppli
    val enMaintenance = etat?.maintenance == true
    var message by rememberSaveable(etat?.message) { mutableStateOf(etat?.message ?: "") }
    var confirmer by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf<String?>(null) }

    Card(
        colors = CardDefaults.cardColors(containerColor = if (enMaintenance) Color(0xFFFDECEA) else Color.White),
        modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Application ouverte", fontWeight = FontWeight.Bold)
                    Text(
                        if (enMaintenance) "🔒 En maintenance : les clients et commerciaux sont bloqués"
                        else "✅ Tout le monde peut utiliser l'application",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (enMaintenance) RougeAlerte else VertValda,
                    )
                }
                Switch(
                    checked = !enMaintenance,
                    enabled = etat != null && !vm.chargement,
                    onCheckedChange = { ouvrir ->
                        if (ouvrir) vm.changerMaintenance(false, message) { info = it } else confirmer = true
                    },
                )
            }
            OutlinedTextField(
                value = message, onValueChange = { message = it.take(500) },
                label = { Text("Message de maintenance") },
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            )
            info?.let { Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp)) }
            if (etat == null) {
                Text("Chargement de l'état…", style = MaterialTheme.typography.bodySmall)
            }
        }
    }

    if (confirmer) {
        AlertDialog(
            onDismissRequest = { confirmer = false },
            title = { Text("Mettre en maintenance ?") },
            text = { Text("Les clients et les commerciaux verront l'écran de maintenance et ne pourront plus utiliser l'application. Vous restez connecté pour la rouvrir.") },
            confirmButton = {
                TextButton(onClick = { confirmer = false; vm.changerMaintenance(true, message) { info = it } }) {
                    Text("Mettre en maintenance", color = RougeAlerte)
                }
            },
            dismissButton = { TextButton(onClick = { confirmer = false }) { Text("Annuler") } },
        )
    }
}

// ------------------------------------------------------------------ Commande
@Composable
private fun Commande(vm: AppViewModel, pdvId: String, onPdv: (String) -> Unit, onProduit: (String) -> Unit) {
    val context = LocalContext.current
    val pdv = Catalog.pointsDeVente.first { it.id == pdvId }
    var info by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
            ChampChoix("Point de vente", Catalog.pointsDeVente, pdv, { "${it.nom} · ${it.ville}" }) { onPdv(it.id) }
        }
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 16.dp)) {
            items(Catalog.products) { p ->
                val q = vm.quantite(p)
                LigneProduit(p, onClick = { onProduit(p.sku) }) {
                    Column(horizontalAlignment = Alignment.End) {
                        Text(fcfa(p.prixDemo), style = MaterialTheme.typography.labelSmall)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = { vm.ajouterPanier(p, -1) }, enabled = q > 0) { Icon(Icons.Default.Remove, "Moins") }
                            Text("$q", fontWeight = FontWeight.Bold)
                            IconButton(onClick = { vm.ajouterPanier(p, 1) }) { Icon(Icons.Default.Add, "Plus") }
                        }
                    }
                }
            }
        }
        Surface(shadowElevation = 8.dp) {
            Column(Modifier.fillMaxWidth().padding(16.dp)) {
                Row {
                    Text("${vm.panier.sumOf { it.quantite }} article(s)", Modifier.weight(1f))
                    Text(fcfa(vm.totalPanier()), fontWeight = FontWeight.Bold, color = VertValda)
                }
                info?.let { Text(it, color = VertValda, style = MaterialTheme.typography.bodySmall) }
                Spacer(Modifier.height(8.dp))
                if (vm.enLigne) {
                    Button(
                        onClick = { vm.envoyerCommande(pdv) { info = it } },
                        enabled = vm.panier.isNotEmpty() && !vm.chargement, modifier = Modifier.fillMaxWidth(),
                    ) { Text("Enregistrer la commande") }
                    Spacer(Modifier.height(6.dp))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { context.whatsapp(Config.WHATSAPP_COMMANDES, vm.texteCommande(pdv)) },
                        enabled = vm.panier.isNotEmpty(), modifier = Modifier.weight(1f),
                    ) { Text("Envoyer par WhatsApp") }
                    OutlinedButton(onClick = { vm.viderPanier() }, enabled = vm.panier.isNotEmpty()) { Text("Vider") }
                }
            }
        }
    }
}

// ------------------------------------------------------------------ Stock
@Composable
private fun Stock(vm: AppViewModel) {
    val context = LocalContext.current
    var message by remember { mutableStateOf("Passez les étuis un par un devant la caméra") }
    LazyColumn(contentPadding = PaddingValues(16.dp)) {
        item {
            ScannerBox(Modifier.fillMaxWidth().height(240.dp).clip(RoundedCornerShape(16.dp)), continu = true) {
                message = vm.scannerStock(it)
            }
        }
        item {
            Text(message, Modifier.fillMaxWidth().padding(vertical = 10.dp), textAlign = TextAlign.Center, fontWeight = FontWeight.SemiBold,
                color = if (message.startsWith("⚠")) RougeAlerte else VertValda)
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = {
                    val texte = "Inventaire Valda\n" + vm.stock.entries.joinToString("\n") { "• ${Catalog.bySku(it.key)?.nom}: ${it.value}" }
                    context.partager(texte)
                }, enabled = vm.stock.isNotEmpty()) { Text("Partager l'inventaire") }
                OutlinedButton(onClick = { vm.reinitialiserStock(); message = "Inventaire remis à zéro" }) { Text("Remettre à zéro") }
            }
        }
        if (vm.enLigne) {
            item {
                Button(
                    onClick = { vm.envoyerInventaire(null) { message = it } },
                    enabled = vm.stock.isNotEmpty() && !vm.chargement, modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                ) { Text("Contrôler et enregistrer sur le serveur") }
            }
        }
        item { Titre("Comptage (${vm.stock.values.sum()} unités)") }
        items(vm.stock.entries.sortedBy { it.key }) { (sku, n) ->
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                Text(Catalog.bySku(sku)?.nom ?: sku, Modifier.weight(1f))
                Text("$n", fontWeight = FontWeight.Bold)
            }
            HorizontalDivider()
        }
    }
}

// ------------------------------------------------------------------ Points de vente
@Composable
private fun PointsDeVente(vm: AppViewModel, onCommander: (String) -> Unit) {
    val context = LocalContext.current
    LazyColumn(contentPadding = PaddingValues(16.dp)) {
        items(Catalog.pointsDeVente) { pdv ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                Column(Modifier.padding(14.dp)) {
                    Text(pdv.nom, fontWeight = FontWeight.Bold)
                    Text("${pdv.type} · ${pdv.quartier}, ${pdv.ville}", style = MaterialTheme.typography.bodySmall)
                    Text(vm.visites[pdv.id]?.let { "✔ Visité le $it" } ?: "Pas encore visité",
                        color = if (vm.visites.containsKey(pdv.id)) VertValda else MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 4.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { context.appeler(pdv.telephone) }) { Icon(Icons.Default.Call, "Appeler", tint = VertValda) }
                        OutlinedButton(onClick = {
                            context.whatsapp(pdv.telephone, "Bonjour ${pdv.nom}, voici les promotions Valda du moment : " +
                                Catalog.promos.joinToString(" | ") { "${it.titre} (code ${it.code})" })
                        }) { Text("Promos") }
                        OutlinedButton(onClick = { vm.marquerVisite(pdv.id) }) { Text("Visité") }
                    }
                    Button(onClick = { onCommander(pdv.id) }, modifier = Modifier.fillMaxWidth()) { Text("Prendre une commande") }
                }
            }
        }
    }
}

// ------------------------------------------------------------------ Outils QR
@Composable
private fun OutilsQr(vm: AppViewModel) {
    val context = LocalContext.current
    var produit by remember { mutableStateOf(Catalog.products.first()) }
    var lot by rememberSaveable { mutableStateOf("L2612A") }
    var nombre by rememberSaveable { mutableStateOf("4") }
    var info by remember { mutableStateOf<String?>(null) }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { ChampChoix("Produit", Catalog.products, produit, { it.nom }) { produit = it } }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("QR fiche produit (marketing)", fontWeight = FontWeight.Bold)
                    Text("Même QR pour toute la référence : affiches, présentoirs, réseaux sociaux.",
                        style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(8.dp))
                    ImageQr(Config.BASE_PRODUIT + produit.sku, 160.dp)
                }
            }
        }
        item { Titre("Codes uniques anti-contrefaçon") }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(lot, { lot = it.uppercase() }, label = { Text("Lot") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(nombre, { nombre = it.filter(Char::isDigit).take(6) }, label = { Text(if (vm.enLigne) "Quantité" else "Nombre (max 24)") },
                    singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
            }
        }
        item {
            Button(onClick = { vm.genererCodes(produit.sku, lot, nombre.toIntOrNull() ?: 1) { info = it } }, enabled = !vm.chargement) {
                Text(if (vm.enLigne) "Créer le lot sur le serveur" else "Générer")
            }
            info?.let { Text(it, color = VertValda, style = MaterialTheme.typography.bodySmall) }
            Text("Pour tester : affichez un code ici et scannez-le avec l'espace client d'un autre téléphone. " +
                "En production, ces codes sont générés par le serveur et envoyés à l'imprimeur des emballages.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        items(vm.codesGeneres) { code ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    ImageQr(Config.BASE_VERIF + code, 110.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(code, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
                        Text(CodeVerifier.extract(code)?.let { Catalog.bySku(it.sku)?.nom } ?: "", style = MaterialTheme.typography.labelSmall)
                        OutlinedButton(onClick = { context.partager(Config.BASE_VERIF + code) }) { Text("Partager") }
                    }
                }
            }
        }
        if (vm.codesGeneres.isNotEmpty()) {
            item {
                OutlinedButton(onClick = { context.partager(vm.codesGeneres.joinToString("\n") { Config.BASE_VERIF + it }) }) {
                    Text("Exporter la liste pour l'imprimeur")
                }
            }
        }
    }
}
