@file:OptIn(ExperimentalMaterial3Api::class)

package sn.valda.marketing.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.core.content.pm.PackageInfoCompat
import android.content.Intent
import android.net.Uri
import sn.valda.marketing.data.AppViewModel
import sn.valda.marketing.data.Config
import sn.valda.marketing.ui.client.EspaceClient
import sn.valda.marketing.ui.pro.EspacePro
import sn.valda.marketing.ui.theme.OrValda
import sn.valda.marketing.ui.theme.VertValda

@Composable
fun ValdaApp(lienEntrant: String?, onLienTraite: () -> Unit, vm: AppViewModel = viewModel()) {
    var espace by rememberSaveable { mutableStateOf("choix") }
    var ongletClient by rememberSaveable { mutableStateOf(0) }

    // Un QR scanné avec l'appareil photo du téléphone ouvre directement le résultat.
    LaunchedEffect(lienEntrant) {
        if (lienEntrant != null) {
            vm.verifier(lienEntrant)
            espace = "client"
            ongletClient = 1
            onLienTraite()
        }
    }

    // Vérifie la maintenance au démarrage et à chaque retour dans l'application.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { vm.verifierEtatAppli() }

    val context = LocalContext.current
    val versionApp = remember {
        runCatching {
            PackageInfoCompat.getLongVersionCode(context.packageManager.getPackageInfo(context.packageName, 0)).toInt()
        }.getOrDefault(Int.MAX_VALUE)
    }
    val etat = vm.etatAppli
    var dialogueAdmin by remember { mutableStateOf(false) }

    when {
        etat != null && etat.appareilBloque -> EcranBlocage(
            icone = Icons.Default.Block,
            titre = "Appareil bloqué",
            message = "Cet appareil a été bloqué par l'administrateur. Contactez Valda pour plus d'informations.",
            bouton = "Réessayer",
            onBouton = { vm.verifierEtatAppli() },
        )
        // Le super administrateur connecté n'est pas bloqué : il peut rouvrir avec l'interrupteur.
        etat != null && etat.maintenance && !vm.estSuperAdmin -> EcranBlocage(
            icone = Icons.Default.Build,
            titre = "Application en maintenance",
            message = etat.message,
            bouton = "Réessayer",
            onBouton = { vm.verifierEtatAppli() },
            onAdmin = if (vm.enLigne) ({ dialogueAdmin = true }) else null,
        )
        etat != null && versionApp < etat.versionMin -> EcranBlocage(
            icone = Icons.Default.SystemUpdate,
            titre = "Mise à jour nécessaire",
            message = "Une nouvelle version de Valda+ est disponible. Installez-la pour continuer.",
            bouton = if (etat.lienMaj.isNotBlank()) "Télécharger la mise à jour" else "Réessayer",
            onBouton = {
                if (etat.lienMaj.isNotBlank()) {
                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(etat.lienMaj))) }
                } else {
                    vm.verifierEtatAppli()
                }
            },
        )
        else -> when (espace) {
            "client" -> EspaceClient(vm, ongletClient, { ongletClient = it }) { espace = "choix" }
            "pro" -> EspacePro(vm) { vm.deconnecterPro(); espace = "choix" }
            else -> EcranChoix(vm, onClient = { espace = "client" }, onPro = { espace = "pro" })
        }
    }

    if (dialogueAdmin) {
        DialogueConnexionPro(vm, superAdminSeulement = true,
            onFermer = { dialogueAdmin = false },
            onConnecte = { dialogueAdmin = false; espace = "pro" })
    }
}

/** Écran plein qui bloque l'application (maintenance ou mise à jour obligatoire). */
@Composable
private fun EcranBlocage(
    icone: ImageVector,
    titre: String,
    message: String,
    bouton: String,
    onBouton: () -> Unit,
    onAdmin: (() -> Unit)? = null,
) {
    Column(
        Modifier.fillMaxSize().background(VertValda).padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(icone, null, tint = OrValda, modifier = Modifier.size(72.dp))
        Spacer(Modifier.height(20.dp))
        Text(titre, color = Color.White, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center)
        Spacer(Modifier.height(12.dp))
        Text(message, color = Color.White.copy(alpha = 0.9f), textAlign = TextAlign.Center)
        Spacer(Modifier.height(28.dp))
        Button(onClick = onBouton, colors = ButtonDefaults.buttonColors(containerColor = OrValda)) { Text(bouton) }
        if (onAdmin != null) {
            Spacer(Modifier.height(40.dp))
            TextButton(onClick = onAdmin) { Text("Accès super administrateur", color = Color.White.copy(alpha = 0.7f)) }
        }
    }
}

@Composable
private fun EcranChoix(vm: AppViewModel, onClient: () -> Unit, onPro: () -> Unit) {
    var dialoguePin by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().background(VertValda).padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text("Valda", color = Color.White, fontSize = 48.sp, fontWeight = FontWeight.Black)
            Text("+", color = OrValda, fontSize = 48.sp, fontWeight = FontWeight.Black)
        }
        Text("Scanner · Vérifier · Gagner", color = Color.White.copy(alpha = 0.85f))
        Spacer(Modifier.height(40.dp))
        CarteChoix(Icons.Default.Person, "Je suis client",
            "Vérifiez vos produits, gagnez des points, profitez des promos", onClient)
        Spacer(Modifier.height(14.dp))
        CarteChoix(Icons.Default.Storefront, "Espace professionnel",
            "Commerciaux et revendeurs : commandes, stock, points de vente, QR", { dialoguePin = true })
        Spacer(Modifier.height(30.dp))
        Text("Démo non officielle", color = Color.White.copy(alpha = 0.6f), style = MaterialTheme.typography.labelSmall)
    }

    if (dialoguePin) {
        DialogueConnexionPro(vm, onFermer = { dialoguePin = false }, onConnecte = { dialoguePin = false; onPro() })
    }
}

/** Connexion pro (téléphone + PIN). [superAdminSeulement] : n'accepte que le super administrateur. */
@Composable
private fun DialogueConnexionPro(vm: AppViewModel, onFermer: () -> Unit, onConnecte: () -> Unit, superAdminSeulement: Boolean = false) {
    var telephone by remember { mutableStateOf("221") }
    var pin by remember { mutableStateOf("") }
    var erreur by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onFermer,
        title = { Text(if (superAdminSeulement) "Accès super administrateur" else "Accès professionnel") },
        text = {
            Column {
                if (vm.enLigne) {
                    OutlinedTextField(
                        value = telephone,
                        onValueChange = { telephone = it.filter(Char::isDigit).take(15); erreur = null },
                        label = { Text("Téléphone") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    )
                    Spacer(Modifier.height(6.dp))
                }
                OutlinedTextField(
                    value = pin,
                    onValueChange = { pin = it.filter(Char::isDigit).take(8); erreur = null },
                    label = { Text("Code PIN") },
                    singleLine = true,
                    isError = erreur != null,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    erreur ?: if (vm.enLigne) "Compte créé par l'administrateur" else "PIN de démonstration : ${Config.PIN_PRO}",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        },
        confirmButton = {
            TextButton(enabled = !vm.chargement, onClick = {
                vm.connexionPro(telephone, pin) { ok, msg ->
                    when {
                        !ok -> erreur = msg
                        superAdminSeulement && !vm.estSuperAdmin -> { vm.deconnecterPro(); erreur = "Réservé au super administrateur" }
                        else -> onConnecte()
                    }
                }
            }) { Text(if (vm.chargement) "Connexion…" else "Entrer") }
        },
        dismissButton = { TextButton(onClick = onFermer) { Text("Annuler") } },
    )
}

@Composable
private fun CarteChoix(icone: ImageVector, titre: String, detail: String, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color.White),
    ) {
        Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icone, null, tint = VertValda, modifier = Modifier.size(40.dp))
            Spacer(Modifier.width(14.dp))
            Column {
                Text(titre, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                Text(detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
