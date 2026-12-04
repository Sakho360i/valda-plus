package sn.valda.marketing.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.Executors

/**
 * Zone caméra qui lit les QR codes.
 * @param continu false = s'arrête au premier code ; true = lit en boucle (inventaire),
 *                en ignorant le même code pendant 2,5 s.
 */
@Composable
fun ScannerBox(modifier: Modifier, continu: Boolean = false, onCode: (String) -> Unit) {
    val context = LocalContext.current
    var autorise by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val demande = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { autorise = it }

    if (autorise) {
        CameraQr(modifier, continu, onCode)
    } else {
        Box(modifier.background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center, modifier = Modifier.padding(24.dp)) {
                Icon(Icons.Default.QrCodeScanner, null, Modifier.size(56.dp), tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.height(8.dp))
                Text("L'app a besoin de la caméra pour lire les QR codes.", textAlign = TextAlign.Center)
                Spacer(Modifier.height(12.dp))
                Button(onClick = { demande.launch(Manifest.permission.CAMERA) }) { Text("Autoriser la caméra") }
            }
        }
    }
}

private class EtatLecture {
    @Volatile var termine = false
    @Volatile var dernier: String? = null
    @Volatile var instant = 0L
}

@androidx.annotation.OptIn(ExperimentalGetImage::class)
@Composable
private fun CameraQr(modifier: Modifier, continu: Boolean, onCode: (String) -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val rappel by rememberUpdatedState(onCode)
    val etat = remember { EtatLecture() }
    val executor = remember { Executors.newSingleThreadExecutor() }
    val lecteur = remember {
        BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build())
    }
    val fournisseur = remember { ProcessCameraProvider.getInstance(context) }

    DisposableEffect(Unit) {
        onDispose {
            if (fournisseur.isDone) runCatching { fournisseur.get().unbindAll() }
            executor.shutdown()
            lecteur.close()
        }
    }

    AndroidView(modifier = modifier, factory = { ctx ->
        val previewView = PreviewView(ctx)
        fournisseur.addListener({
            val provider = fournisseur.get()
            val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
            val analyse = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
            analyse.setAnalyzer(executor) { proxy ->
                val media = proxy.image
                if (media == null || etat.termine) {
                    proxy.close()
                    return@setAnalyzer
                }
                val image = InputImage.fromMediaImage(media, proxy.imageInfo.rotationDegrees)
                lecteur.process(image)
                    .addOnSuccessListener { codes ->
                        val valeur = codes.firstOrNull()?.rawValue ?: return@addOnSuccessListener
                        val maintenant = System.currentTimeMillis()
                        val accepte = if (continu) {
                            valeur != etat.dernier || maintenant - etat.instant > 2500
                        } else {
                            !etat.termine
                        }
                        if (accepte) {
                            etat.dernier = valeur
                            etat.instant = maintenant
                            if (!continu) etat.termine = true
                            rappel(valeur)
                        }
                    }
                    .addOnCompleteListener { proxy.close() }
            }
            runCatching {
                provider.unbindAll()
                provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analyse)
            }
        }, ContextCompat.getMainExecutor(ctx))
        previewView
    })
}
