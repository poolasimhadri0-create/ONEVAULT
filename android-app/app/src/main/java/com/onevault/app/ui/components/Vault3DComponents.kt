package com.onevault.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AlternateEmail
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.VpnKey
import androidx.compose.material.icons.rounded.Work
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import com.onevault.app.autofill.AutofillMatcher
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.ui.theme.VaultColors
import androidx.compose.runtime.remember
import java.util.concurrent.ConcurrentHashMap

/**
 * 3D rotating vault emblem for the Lock & Setup screens.
 * Uses cameraDistance + rotationY/rotationX to create real perspective depth.
 */
@Composable
fun Vault3DShieldOrb(
    isError: Boolean = false,
    isUnlocking: Boolean = false,
    isUnlockedBurst: Boolean = false,
    typingEnergy: Int = 0,
    modifier: Modifier = Modifier
) {
    val glowColor = when {
        isError -> VaultColors.ErrorCoral
        isUnlockedBurst || isUnlocking -> VaultColors.EmeraldPrimary
        else -> VaultColors.IndigoAccent
    }
    val ringColor = when {
        isError -> VaultColors.ErrorCoral.copy(alpha = 0.65f)
        typingEnergy > 0 || isUnlocking || isUnlockedBurst -> VaultColors.EmeraldPrimary.copy(alpha = 0.7f)
        else -> VaultColors.CardBorder
    }

    Box(
        modifier = modifier.size(92.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(88.dp)
                .clip(CircleShape)
                .border(width = 1.5.dp, color = ringColor, shape = CircleShape)
        )
        Box(
            modifier = Modifier
                .size(68.dp)
                .clip(RoundedCornerShape(22.dp))
                .background(
                    Brush.linearGradient(
                        listOf(
                            VaultColors.CardElevated,
                            VaultColors.CardSurface,
                            glowColor.copy(alpha = 0.28f)
                        )
                    )
                )
                .border(
                    width = 1.5.dp,
                    color = if (isError) VaultColors.ErrorCoral else VaultColors.EmeraldPrimary.copy(alpha = 0.75f),
                    shape = RoundedCornerShape(22.dp)
                ),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = when {
                    isUnlockedBurst -> Icons.Rounded.Shield
                    isUnlocking -> Icons.Rounded.Fingerprint
                    else -> Icons.Rounded.Lock
                },
                contentDescription = "OneVault Security Shield",
                tint = if (isError) VaultColors.ErrorCoral else VaultColors.EmeraldPrimary,
                modifier = Modifier.size(32.dp)
            )
        }
    }
}

@Composable
fun Password3DStrengthMeter(password: String, modifier: Modifier = Modifier) {
    val len = password.length
    var score = 0
    if (len >= 6) score++
    if (len >= 10) score++
    if (password.any { it.isUpperCase() } && password.any { it.isLowerCase() }) score++
    if (password.any { it.isDigit() } && password.any { !it.isLetterOrDigit() }) score++

    val label = when {
        len == 0 -> "Start typing..."
        score <= 1 -> "Weak"
        score == 2 -> "Fair"
        score == 3 -> "Strong"
        else -> "Vault Grade"
    }
    val activeColor = when {
        score <= 1 -> VaultColors.ErrorCoral
        score == 2 -> VaultColors.WarningAmber
        score == 3 -> VaultColors.CyanGlow
        else -> VaultColors.EmeraldPrimary
    }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
            repeat(4) { idx ->
                val active = idx < score
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(6.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(if (active) activeColor else VaultColors.ObsidianBg)
                        .border(
                            width = 1.dp,
                            color = if (active) activeColor else VaultColors.CardBorder,
                            shape = RoundedCornerShape(6.dp)
                        )
                )
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text("Password Strength", style = MaterialTheme.typography.labelMedium)
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = if (len == 0) VaultColors.TextMuted else activeColor,
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

/**
 * 3D Perspective Card that flips cleanly around Y-axis (0° <-> 180°).
 * Used on the Account Detail screen to flip between Live Credentials and Password History.
 */
@Composable
fun Vault3DFlipCard(
    flipped: Boolean,
    modifier: Modifier = Modifier,
    frontContent: @Composable () -> Unit,
    backContent: @Composable () -> Unit
) {
    val density = LocalDensity.current.density
    val rotation by animateFloatAsState(
        targetValue = if (flipped) 180f else 0f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioLowBouncy,
            stiffness = Spring.StiffnessLow
        ),
        label = "cardFlip"
    )

    val subtleLift = 1f - (kotlin.math.abs(90f - rotation).let { 90f - it } / 90f) * 0.05f

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .graphicsLayer {
                cameraDistance = 16f * density
                rotationY = rotation
                scaleX = subtleLift
                scaleY = subtleLift
            },
        shape = RoundedCornerShape(24.dp),
        color = VaultColors.CardSurface,
        border = BorderStroke(
            width = 1.dp,
            brush = Brush.linearGradient(
                listOf(
                    VaultColors.EmeraldPrimary.copy(alpha = 0.45f),
                    VaultColors.CardBorder,
                    VaultColors.IndigoAccent.copy(alpha = 0.45f)
                )
            )
        ),
        shadowElevation = 12.dp
    ) {
        if (rotation <= 90f) {
            Box(modifier = Modifier.padding(20.dp)) {
                frontContent()
            }
        } else {
            Box(
                modifier = Modifier
                    .padding(20.dp)
                    .graphicsLayer { rotationY = 180f }
            ) {
                backContent()
            }
        }
    }
}

/**
 * Floating 3D-tilted Vault Hero Card for the Home Dashboard.
 */
@Composable
fun Vault3DHeroSummaryCard(
    mainGmail: String,
    totalAccounts: Int,
    gmailCount: Int,
    staleCount: Int,
    onClickAccounts: () -> Unit = {},
    onClickGmails: () -> Unit = {},
    onClickStale: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(
                Brush.linearGradient(
                    listOf(
                        Color(0xFF14283E),
                        Color(0xFF111B33),
                        Color(0xFF102A28)
                    )
                )
            )
            .border(
                width = 1.dp,
                color = VaultColors.EmeraldPrimary.copy(alpha = 0.42f),
                shape = RoundedCornerShape(22.dp)
            )
            .padding(16.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "PRIMARY GMAIL KEY",
                        style = MaterialTheme.typography.labelMedium,
                        color = VaultColors.EmeraldPrimary,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = mainGmail.ifBlank { "Not configured" },
                        style = MaterialTheme.typography.titleMedium,
                        color = VaultColors.TextPrimary
                    )
                }
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(VaultColors.EmeraldPrimary.copy(alpha = 0.16f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Shield,
                        contentDescription = null,
                        tint = VaultColors.EmeraldPrimary
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                StatPill(
                    label = "Accounts ›",
                    value = totalAccounts.toString(),
                    accent = VaultColors.EmeraldPrimary,
                    onClick = onClickAccounts,
                    modifier = Modifier.weight(1f)
                )
                StatPill(
                    label = "Gmails ›",
                    value = gmailCount.toString(),
                    accent = VaultColors.CyanGlow,
                    onClick = onClickGmails,
                    modifier = Modifier.weight(1f)
                )
                StatPill(
                    label = "30+ Days ›",
                    value = staleCount.toString(),
                    accent = if (staleCount > 0) VaultColors.WarningAmber else VaultColors.EmeraldPrimary,
                    onClick = onClickStale,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Composable
private fun StatPill(
    label: String,
    value: String,
    accent: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = VaultColors.ObsidianBg.copy(alpha = 0.65f),
        border = BorderStroke(1.dp, VaultColors.CardBorder.copy(alpha = 0.8f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                color = accent,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = VaultColors.TextMuted
            )
        }
    }
}

private object AppIconMemoryCache {
    val bitmaps = ConcurrentHashMap<String, ImageBitmap>()
    val missing = ConcurrentHashMap.newKeySet<String>()
}

private data class BrandBadgeSpec(
    val shortText: String,
    val gradient: List<Color>,
    val textColor: Color = Color.White
)

private fun matchBrandBadge(appName: String): BrandBadgeSpec? {
    val name = appName.trim().lowercase()
    return when {
        "instagram" in name -> BrandBadgeSpec(
            shortText = "IG",
            gradient = listOf(Color(0xFFF58529), Color(0xFFDD2A7B), Color(0xFF8134AF))
        )
        "facebook" in name -> BrandBadgeSpec(
            shortText = "f",
            gradient = listOf(Color(0xFF1877F2), Color(0xFF0C5DC7))
        )
        "whatsapp" in name -> BrandBadgeSpec(
            shortText = "WA",
            gradient = listOf(Color(0xFF25D366), Color(0xFF128C7E))
        )
        "snapchat" in name -> BrandBadgeSpec(
            shortText = "SC",
            gradient = listOf(Color(0xFFFFFC00), Color(0xFFF5DC00)),
            textColor = Color(0xFF111827)
        )
        "gmail" in name -> BrandBadgeSpec(
            shortText = "M",
            gradient = listOf(Color(0xFFEA4335), Color(0xFFC5221F))
        )
        "youtube" in name -> BrandBadgeSpec(
            shortText = "▶",
            gradient = listOf(Color(0xFFFF0000), Color(0xFFCC0000))
        )
        "flipkart" in name -> BrandBadgeSpec(
            shortText = "F",
            gradient = listOf(Color(0xFF2874F0), Color(0xFF1652B8))
        )
        "amazon" in name -> BrandBadgeSpec(
            shortText = "a",
            gradient = listOf(Color(0xFFFF9900), Color(0xFFE67E00)),
            textColor = Color(0xFF111827)
        )
        "phonepe" in name -> BrandBadgeSpec(
            shortText = "पे",
            gradient = listOf(Color(0xFF5F259F), Color(0xFF421673))
        )
        "paytm" in name -> BrandBadgeSpec(
            shortText = "₹",
            gradient = listOf(Color(0xFF00BAF2), Color(0xFF002E6E))
        )
        "google pay" in name || "gpay" in name -> BrandBadgeSpec(
            shortText = "G",
            gradient = listOf(Color(0xFF4285F4), Color(0xFF0F9D58))
        )
        "netflix" in name -> BrandBadgeSpec(
            shortText = "N",
            gradient = listOf(Color(0xFFE50914), Color(0xFFB20710))
        )
        "twitter" in name || name == "x" || "x (" in name -> BrandBadgeSpec(
            shortText = "𝕏",
            gradient = listOf(Color(0xFF1F2937), Color(0xFF090D16))
        )
        "telegram" in name -> BrandBadgeSpec(
            shortText = "TG",
            gradient = listOf(Color(0xFF26A5E4), Color(0xFF0088CC))
        )
        "sbi" in name -> BrandBadgeSpec(
            shortText = "SBI",
            gradient = listOf(Color(0xFF1A64B7), Color(0xFF0E3F7A))
        )
        "hdfc" in name -> BrandBadgeSpec(
            shortText = "HD",
            gradient = listOf(Color(0xFF004C8F), Color(0xFFED232A))
        )
        else -> null
    }
}

/**
 * Displays the real installed phone app icon (e.g. Instagram, Facebook) when installed,
 * or a crisp branded badge / category icon fallback when added from web or offline.
 */
@Composable
fun AppBrandAvatar(
    appName: String,
    category: AccountCategory,
    packageName: String = "",
    notes: String = "",
    size: Dp = 44.dp
) {
    val context = LocalContext.current
    val resolvedPkg = remember(appName, packageName, notes) {
        AutofillMatcher.resolvePackageForAccount(
            VaultAccount(
                appName = appName,
                category = category,
                gmail = "",
                password = "",
                notes = notes,
                packageName = packageName
            )
        )
    }

    val appBitmap = remember(resolvedPkg) {
        if (resolvedPkg.isNullOrBlank() || AppIconMemoryCache.missing.contains(resolvedPkg)) {
            null
        } else {
            AppIconMemoryCache.bitmaps[resolvedPkg] ?: run {
                val loaded = runCatching {
                    context.packageManager
                        .getApplicationIcon(resolvedPkg)
                        .toBitmap(width = 96, height = 96)
                        .asImageBitmap()
                }.getOrNull()
                if (loaded != null) {
                    AppIconMemoryCache.bitmaps[resolvedPkg] = loaded
                } else {
                    AppIconMemoryCache.missing.add(resolvedPkg)
                }
                loaded
            }
        }
    }

    if (appBitmap != null) {
        Image(
            bitmap = appBitmap,
            contentDescription = "$appName icon",
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .size(size)
                .clip(RoundedCornerShape(14.dp))
                .border(1.dp, VaultColors.CardBorder, RoundedCornerShape(14.dp))
        )
        return
    }

    val badge = remember(appName) { matchBrandBadge(appName) }
    if (badge != null) {
        Box(
            modifier = Modifier
                .size(size)
                .clip(RoundedCornerShape(14.dp))
                .background(Brush.linearGradient(badge.gradient)),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = badge.shortText,
                color = badge.textColor,
                fontWeight = FontWeight.ExtraBold,
                fontSize = if (badge.shortText.length >= 3) 12.sp else 16.sp
            )
        }
        return
    }

    val accent = categoryAccent(category)
    Box(
        modifier = Modifier
            .size(size)
            .clip(RoundedCornerShape(14.dp))
            .background(accent.copy(alpha = 0.16f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = categoryIcon(category),
            contentDescription = "$appName icon",
            tint = accent,
            modifier = Modifier.size(size * 0.5f)
        )
    }
}

fun categoryIcon(category: AccountCategory): ImageVector = when (category) {
    AccountCategory.GMAIL -> Icons.Rounded.Email
    AccountCategory.SOCIAL -> Icons.Rounded.AlternateEmail
    AccountCategory.SHOPPING -> Icons.Rounded.ShoppingBag
    AccountCategory.BANKING -> Icons.Rounded.AccountBalance
    AccountCategory.WORK -> Icons.Rounded.Work
    AccountCategory.OTHER -> Icons.Rounded.VpnKey
}

fun categoryAccent(category: AccountCategory): Color = when (category) {
    AccountCategory.GMAIL -> VaultColors.ErrorCoral
    AccountCategory.SOCIAL -> VaultColors.IndigoAccent
    AccountCategory.SHOPPING -> VaultColors.WarningAmber
    AccountCategory.BANKING -> VaultColors.EmeraldPrimary
    AccountCategory.WORK -> VaultColors.CyanGlow
    AccountCategory.OTHER -> VaultColors.TextPrimary
}

@Composable
fun VaultToastBanner(
    message: String?,
    modifier: Modifier = Modifier
) {
    AnimatedVisibility(
        visible = message != null,
        enter = slideInVertically { -it } + fadeIn(),
        exit = slideOutVertically { -it } + fadeOut(),
        modifier = modifier
    ) {
        if (message != null) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = VaultColors.CardElevated,
                border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.7f)),
                shadowElevation = 8.dp,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = VaultColors.EmeraldPrimary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = message,
                        style = MaterialTheme.typography.bodyMedium,
                        color = VaultColors.TextPrimary
                    )
                }
            }
        }
    }
}
