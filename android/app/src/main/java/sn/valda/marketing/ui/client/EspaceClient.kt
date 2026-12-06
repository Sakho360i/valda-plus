@file:OptIn(ExperimentalMaterial3Api::class)

package sn.valda.marketing.ui.client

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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Casino
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Stars
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import sn.valda.marketing.data.AppViewModel
import sn.valda.marketing.data.Catalog
import sn.valda.marketing.data.Gamme
import sn.valda.marketing.data.Verdict
import sn.valda.marketing.ui.BandeauDemo
import sn.valda.marketing.ui.CarteResultat
import sn.valda.marketing.ui.FicheProduit
import sn.valda.marketing.ui.LigneProduit
import sn.valda.marketing.ui.Pastille
import sn.valda.marketing.ui.ScannerBox
import sn.valda.marketing.ui.Titre
import sn.valda.marketing.ui.partager
import sn.valda.marketing.ui.theme.OrValda
import sn.valda.marketing.ui.theme.RougeAlerte
import sn.valda.marketing.ui.theme.VertValda

@Composable
fun EspaceClient(vm: AppViewModel, onglet: Int, onOnglet: (Int) -> Unit, onQuitter: () -> Unit) {
    var fiche by rememberSaveable { mutableStateOf<String?>(null) }
    val produit = fiche?.let { Catalog.bySku(it) }

    BackHandler {
        when {
            fiche != null -> fiche = null
            onglet != 0 -> onOnglet(0)
            else -> onQuitter()
        }
    }

    if (produit != null) {
        FicheProduit(produit, onRetour = { fiche = null }, onPartage = { vm.bonusPartage(produit.sku) })
    } else {
        val onglets = listOf(
            "Accueil" to Icons.Default.Home,
            "Scanner" to Icons.Default.QrCodeScanner,
            "Fidélité" to Icons.Default.Stars,
            "Produits" to Icons.Default.Storefront,
        )
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text("Valda+", fontWeight = FontWeight.Bold) },
                    actions = {
                        Text("${vm.points} pts", color = OrValda, fontWeight = FontWeight.Bold)
                        IconButton(onClick = onQuitter) { Icon(Icons.Default.SwapHoriz, "Changer d'espace") }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = VertValda, titleContentColor = Color.White, actionIconContentColor = Color.White,
                    ),
                )
            },
            bottomBar = {
                NavigationBar {
                    onglets.forEachIndexed { i, (libelle, icone) ->
                        NavigationBarItem(
                            selected = onglet == i,
                            onClick = { onOnglet(i) },
                            icon = { Icon(icone, libelle) },
                            label = { Text(libelle) },
                        )
                    }
                }
            },
        ) { pad ->
            Column(Modifier.padding(pad).fillMaxSize()) {
                BandeauDemo()
                when (onglet) {
                    0 -> Accueil(vm, onScanner = { onOnglet(1) }, onFidelite = { onOnglet(2) }, onProduit = { fiche = it })
                    1 -> Scanner(vm, onProduit = { fiche = it })
                    2 -> Fidelite(vm)
                    else -> Catalogue(onProduit = { fiche = it })
                }
            }
        }
    }
}

// ------------------------------------------------------------------ Accueil
@Composable
private fun Accueil(vm: AppViewModel, onScanner: () -> Unit, onFidelite: () -> Unit, onProduit: (String) -> Unit) {
    val context = LocalContext.current
    var resultatJeu by remember { mutableStateOf<String?>(null) }

    LazyColumn(contentPadding = PaddingValues(16.dp)) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = VertValda), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(18.dp)) {
                    Text("Mes points fidélité", color = Color.White.copy(alpha = 0.8f))
                    Text("${vm.points}", color = Color.White, style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.Black)
                    Text("Scannez le QR unique de vos produits Valda et Yotox pour gagner des points.", color = Color.White)
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = onScanner, colors = ButtonDefaults.buttonColors(containerColor = OrValda)) {
                            Icon(Icons.Default.QrCodeScanner, null); Spacer(Modifier.width(6.dp)); Text("Scanner")
                        }
                        OutlinedButton(onClick = onFidelite, colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) {
                            Text("Mes cadeaux")
                        }
                    }
                }
            }
        }

        item { Titre("Jeu du jour") }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Casino, null, tint = OrValda)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Tentez votre chance", fontWeight = FontWeight.Bold)
                        Text(
                            resultatJeu ?: when {
                                vm.enLigne && !vm.clientConnecte -> "Connectez-vous dans l'onglet Fidélité pour jouer"
                                vm.peutJouer() -> "Un tirage gratuit par jour"
                                else -> "Déjà joué aujourd'hui, revenez demain"
                            },
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                    Button(onClick = { vm.jouerConcours { resultatJeu = it } }, enabled = vm.peutJouer() && !vm.chargement) { Text("Jouer") }
                }
            }
        }

        item { Titre("Promotions") }
        items(Catalog.promos) { promo ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.LocalOffer, null, tint = VertValda)
                        Spacer(Modifier.width(8.dp))
                        Text(promo.titre, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Text("jusqu'au ${promo.jusquau}", style = MaterialTheme.typography.labelSmall)
                    }
                    Text(promo.detail, Modifier.padding(vertical = 6.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Code : ${promo.code}", fontWeight = FontWeight.SemiBold, color = VertValda, modifier = Modifier.weight(1f))
                        OutlinedButton(onClick = {
                            context.partager("Promo Valda « ${promo.titre} » : ${promo.detail} Code : ${promo.code}")
                        }) { Text("Partager") }
                    }
                }
            }
        }

        item { Titre("Nouveautés") }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(Catalog.products.filter { it.nouveau }) { p ->
                    Card(onClick = { onProduit(p.sku) }, colors = CardDefaults.cardColors(containerColor = Color.White),
                        modifier = Modifier.width(150.dp)) {
                        Column(Modifier.padding(12.dp)) {
                            Pastille(p, 40.dp)
                            Spacer(Modifier.height(8.dp))
                            Text(p.nom, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(p.format, style = MaterialTheme.typography.bodySmall, maxLines = 1)
                        }
                    }
                }
            }
        }

        if (vm.historique.isNotEmpty()) {
            item { Titre("Mes derniers scans") }
            items(vm.historique.take(5)) { r ->
                val (txt, couleur) = when (r.verdict) {
                    Verdict.AUTHENTIQUE -> "Authentique" to VertValda
                    Verdict.DEJA_SCANNE -> "Déjà scanné" to OrValda
                    Verdict.QR_MARKETING -> "Fiche produit" to VertValda
                    Verdict.NON_VERIFIE -> "Non vérifié" to OrValda
                    else -> "Alerte" to RougeAlerte
                }
                Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(r.product?.nom ?: "QR inconnu", Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(txt, color = couleur, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

// ------------------------------------------------------------------ Scanner
@Composable
private fun Scanner(vm: AppViewModel, onProduit: (String) -> Unit) {
    var saisie by remember { mutableStateOf("") }
    val r = vm.dernierResultat

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (r != null) {
            item { CarteResultat(r, onRecommencer = { vm.effacerResultat() }, onProduit = onProduit) }
        } else {
            item {
                Text("Visez le QR code unique imprimé sur l'étui ou le flacon", fontWeight = FontWeight.SemiBold)
            }
            item {
                ScannerBox(Modifier.fillMaxWidth().height(320.dp).clip(RoundedCornerShape(16.dp))) { vm.verifier(it) }
            }
            item {
                OutlinedTextField(
                    value = saisie,
                    onValueChange = { saisie = it },
                    label = { Text("Ou saisissez le code (VDA-…)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            item {
                Button(onClick = { vm.verifier(saisie); saisie = "" }, enabled = saisie.isNotBlank() && !vm.chargement) {
                    Text(if (vm.chargement) "Vérification…" else "Vérifier")
                }
            }
        }
    }
}

// ------------------------------------------------------------------ Fidélité
@Composable
private fun Fidelite(vm: AppViewModel) {
    var message by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { vm.rafraichirCompte() }
    LazyColumn(contentPadding = PaddingValues(16.dp)) {
        if (vm.enLigne && !vm.clientConnecte) {
            item { CarteConnexion(vm) }
        }
        if (vm.enLigne && vm.clientConnecte) {
            item {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(bottom = 8.dp)) {
                    Text("Compte : +${vm.telephoneClient}", Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                    TextButton(onClick = { vm.deconnecterClient() }) { Text("Se déconnecter") }
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = OrValda), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(18.dp)) {
                    Text("Solde", color = Color.White)
                    Text("${vm.points} points", color = Color.White, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Black)
                }
            }
        }
        if (vm.enLigne) {
            item { CarteVille(vm) }
        }
        item { Titre("Comment gagner des points") }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("• Scan d'un code authentique : +10 (pastilles) ou +20 (Yotox)")
                Text("• Jeu du jour : jusqu'à +100")
                Text("• Partage d'une fiche produit : +5 (une fois par produit)")
            }
        }
        item { Titre("Cadeaux") }
        message?.let { item { Text(it, color = VertValda, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(bottom = 8.dp)) } }
        items(Catalog.recompenses) { rec ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(rec.titre, fontWeight = FontWeight.SemiBold)
                        Text("${rec.cout} points", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Button(
                        onClick = { vm.echanger(rec) { message = it } },
                        enabled = vm.points >= rec.cout && !vm.chargement && (!vm.enLigne || vm.clientConnecte),
                    ) { Text("Échanger") }
                }
            }
        }
        if (vm.bons.isNotEmpty()) {
            item { Titre("Mes bons (à présenter au revendeur)") }
            items(vm.bons) { b -> Text("🎟 $b", Modifier.padding(vertical = 4.dp)) }
        }
    }
}

/** Ville facultative, envoyée avec les vérifications (pas de GPS). */
@Composable
private fun CarteVille(vm: AppViewModel) {
    var saisie by rememberSaveable { mutableStateOf(vm.ville) }
    var info by remember { mutableStateOf<String?>(null) }
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Ma ville (facultatif)", fontWeight = FontWeight.Bold)
            Text("Elle aide Valda à repérer les zones où circulent des contrefaçons. Votre position GPS n'est jamais utilisée.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = saisie, onValueChange = { saisie = it.take(60); info = null },
                    placeholder = { Text("Ex. Dakar, Thiès, Touba…") }, singleLine = true, modifier = Modifier.weight(1f),
                )
                Button(onClick = { vm.definirVille(saisie); info = "Enregistré" }, enabled = saisie.trim() != vm.ville) { Text("OK") }
            }
            info?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = VertValda) }
        }
    }
}

/** Connexion par numéro de téléphone + code reçu par SMS (mode serveur). */
@Composable
private fun CarteConnexion(vm: AppViewModel) {
    var telephone by rememberSaveable { mutableStateOf("221") }
    var otp by rememberSaveable { mutableStateOf("") }
    var codeDemande by rememberSaveable { mutableStateOf(false) }
    var info by remember { mutableStateOf<String?>(null) }

    Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Connectez-vous pour gagner et garder vos points", fontWeight = FontWeight.Bold)
            OutlinedTextField(
                value = telephone, onValueChange = { telephone = it.filter(Char::isDigit).take(15) },
                label = { Text("Numéro (ex. 221771234567)") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            )
            if (codeDemande) {
                OutlinedTextField(
                    value = otp, onValueChange = { otp = it.filter(Char::isDigit).take(6) },
                    label = { Text("Code reçu par SMS") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                )
                Button(onClick = { vm.validerOtp(telephone, otp) { info = it } }, enabled = otp.length == 6 && !vm.chargement) {
                    Text("Valider")
                }
            } else {
                Button(onClick = {
                    vm.demanderOtp(telephone) { info = it; codeDemande = true }
                }, enabled = telephone.length >= 9 && !vm.chargement) { Text("Recevoir un code par SMS") }
            }
            info?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = VertValda) }
        }
    }
}

// ------------------------------------------------------------------ Catalogue
@Composable
private fun Catalogue(onProduit: (String) -> Unit) {
    var gamme by rememberSaveable { mutableStateOf<Gamme?>(null) }
    var recherche by rememberSaveable { mutableStateOf("") }
    val liste = Catalog.products.filter {
        (gamme == null || it.gamme == gamme) && (recherche.isBlank() || it.nom.contains(recherche, ignoreCase = true))
    }
    LazyColumn(contentPadding = PaddingValues(16.dp)) {
        item {
            OutlinedTextField(
                value = recherche, onValueChange = { recherche = it },
                leadingIcon = { Icon(Icons.Default.Search, null) },
                placeholder = { Text("Rechercher un produit") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
            )
        }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 10.dp)) {
                item { FilterChip(selected = gamme == null, onClick = { gamme = null }, label = { Text("Tous") }) }
                items(Gamme.entries) { g ->
                    FilterChip(selected = gamme == g, onClick = { gamme = g }, label = { Text(g.label) })
                }
            }
        }
        items(liste) { p -> LigneProduit(p, onClick = { onProduit(p.sku) }) }
    }
}
