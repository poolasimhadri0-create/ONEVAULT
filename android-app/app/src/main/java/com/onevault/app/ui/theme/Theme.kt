package com.onevault.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object VaultColors {
    val ObsidianBg = Color(0xFF05070F)
    val SurfaceDark = Color(0xFF0D1326)
    val CardSurface = Color(0xFF121A30)
    val CardElevated = Color(0xFF1A2542)
    val CardBorder = Color(0xFF283655)

    val EmeraldPrimary = Color(0xFF2EE59D)
    val EmeraldDark = Color(0xFF06291C)
    val IndigoAccent = Color(0xFF8B5CF6)
    val CyanGlow = Color(0xFF38BDF8)
    val SkyCyan = CyanGlow

    val TextPrimary = Color(0xFFF3F6FC)
    val TextMuted = Color(0xFF94A3B8)
    val WarningAmber = Color(0xFFFBBF24)
    val ErrorCoral = Color(0xFFFB7185)
}

private val OneVaultDarkScheme = darkColorScheme(
    primary = VaultColors.EmeraldPrimary,
    onPrimary = VaultColors.EmeraldDark,
    secondary = VaultColors.IndigoAccent,
    onSecondary = Color.White,
    tertiary = VaultColors.CyanGlow,
    background = VaultColors.ObsidianBg,
    onBackground = VaultColors.TextPrimary,
    surface = VaultColors.SurfaceDark,
    onSurface = VaultColors.TextPrimary,
    surfaceVariant = VaultColors.CardSurface,
    onSurfaceVariant = VaultColors.TextMuted,
    outline = VaultColors.CardBorder,
    error = VaultColors.ErrorCoral
)

private val OneVaultTypography = Typography(
    headlineMedium = TextStyle(
        fontSize = 24.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.4).sp,
        color = VaultColors.TextPrimary
    ),
    titleLarge = TextStyle(
        fontSize = 20.sp,
        fontWeight = FontWeight.SemiBold,
        color = VaultColors.TextPrimary
    ),
    titleMedium = TextStyle(
        fontSize = 16.sp,
        fontWeight = FontWeight.SemiBold,
        color = VaultColors.TextPrimary
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = VaultColors.TextPrimary
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        color = VaultColors.TextMuted
    )
)

@Composable
fun OneVaultTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = OneVaultDarkScheme,
        typography = OneVaultTypography,
        content = content
    )
}
