package sn.valda.marketing.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val VertValda = Color(0xFF0F6B3A)
val VertClair = Color(0xFFE9F5EE)
val OrValda = Color(0xFFE0A526)
val RougeAlerte = Color(0xFFC0392B)
val OrangeAlerte = Color(0xFFE67E22)
val Fond = Color(0xFFF6F8F6)

private val schema = lightColorScheme(
    primary = VertValda,
    onPrimary = Color.White,
    primaryContainer = VertClair,
    onPrimaryContainer = Color(0xFF0A3D22),
    secondary = OrValda,
    onSecondary = Color.White,
    background = Fond,
    surface = Color.White,
)

@Composable
fun ValdaTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = schema, content = content)
}
