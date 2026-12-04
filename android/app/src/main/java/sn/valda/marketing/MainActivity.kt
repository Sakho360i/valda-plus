package sn.valda.marketing

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.mutableStateOf
import sn.valda.marketing.ui.ValdaApp
import sn.valda.marketing.ui.theme.ValdaTheme

class MainActivity : ComponentActivity() {

    /** Lien reçu quand le client scanne un QR avec l'appareil photo du téléphone. */
    private val lienEntrant = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) lienEntrant.value = intent?.dataString
        setContent {
            ValdaTheme {
                ValdaApp(lienEntrant = lienEntrant.value, onLienTraite = { lienEntrant.value = null })
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        lienEntrant.value = intent.dataString
    }
}
