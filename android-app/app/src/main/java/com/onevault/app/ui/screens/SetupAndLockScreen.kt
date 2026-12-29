package com.onevault.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.MailOutline
import androidx.compose.material.icons.rounded.Pin
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.onevault.app.ui.components.Vault3DShieldOrb
import com.onevault.app.ui.theme.VaultColors

@Composable
fun SetupVaultScreen(
    isBusy: Boolean,
    onSetupComplete: (mainGmail: String, pin: String, enableBiometric: Boolean) -> Unit
) {
    var mainGmail by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    var enableBiometric by remember { mutableStateOf(true) }
    var localError by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(VaultColors.ObsidianBg, VaultColors.SurfaceDark, VaultColors.ObsidianBg)
                )
            )
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(12.dp))
        Vault3DShieldOrb(isUnlocking = isBusy, typingEnergy = pin.length)
        Spacer(modifier = Modifier.height(16.dp))

        Text(
            text = "Welcome to OneVault",
            style = MaterialTheme.typography.headlineMedium,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = "Remember just one Main Gmail & PIN — all your other Gmails & passwords stay encrypted here.",
            style = MaterialTheme.typography.bodyMedium,
            color = VaultColors.TextMuted,
            textAlign = TextAlign.Center
        )

        Spacer(modifier = Modifier.height(22.dp))

        Surface(
            shape = RoundedCornerShape(24.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                OutlinedTextField(
                    value = mainGmail,
                    onValueChange = { mainGmail = it; localError = null },
                    label = { Text("Your 1 Main Gmail") },
                    placeholder = { Text("e.g., ravi.personal@gmail.com") },
                    leadingIcon = { Icon(Icons.Rounded.MailOutline, contentDescription = null) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = pin,
                    onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { pin = it; localError = null } },
                    label = { Text("Create Master PIN (4-6 digits)") },
                    leadingIcon = { Icon(Icons.Rounded.Pin, contentDescription = null) },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = confirmPin,
                    onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { confirmPin = it; localError = null } },
                    label = { Text("Confirm Master PIN") },
                    leadingIcon = { Icon(Icons.Rounded.Pin, contentDescription = null) },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Fingerprint / Face Unlock", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Daily 1-second fast unlock",
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                    Switch(
                        checked = enableBiometric,
                        onCheckedChange = { enableBiometric = it },
                        colors = SwitchDefaults.colors(checkedThumbColor = VaultColors.ObsidianBg, checkedTrackColor = VaultColors.EmeraldPrimary)
                    )
                }

                AnimatedVisibility(visible = localError != null) {
                    Text(
                        text = localError.orEmpty(),
                        color = VaultColors.ErrorCoral,
                        style = MaterialTheme.typography.labelMedium
                    )
                }

                Button(
                    onClick = {
                        when {
                            !mainGmail.contains("@") -> localError = "Please enter a valid Gmail address."
                            pin.length < 4 -> localError = "PIN must be at least 4 digits."
                            pin != confirmPin -> localError = "PINs do not match."
                            else -> onSetupComplete(mainGmail, pin, enableBiometric)
                        }
                    },
                    enabled = !isBusy,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = VaultColors.EmeraldPrimary,
                        contentColor = VaultColors.EmeraldDark
                    ),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                ) {
                    Text(
                        text = if (isBusy) "Encrypting Vault..." else "Create Encrypted Vault",
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )
                }
            }
        }
    }
}

@Composable
fun LockVaultScreen(
    mainGmail: String,
    biometricEnabled: Boolean,
    pinError: String?,
    isBusy: Boolean,
    isUnlockSuccess: Boolean,
    onUnlockPin: (String) -> Unit,
    onRequestBiometric: () -> Unit
) {
    var enteredPin by remember { mutableStateOf("") }
    val density = LocalDensity.current.density

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(VaultColors.ObsidianBg, VaultColors.SurfaceDark, VaultColors.ObsidianBg)
                )
            )
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(top = 18.dp)
        ) {
            Vault3DShieldOrb(
                isError = pinError != null,
                isUnlocking = isBusy,
                isUnlockedBurst = isUnlockSuccess,
                typingEnergy = enteredPin.length
            )
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = if (isUnlockSuccess) "Opening Vault..." else "OneVault Locked",
                style = MaterialTheme.typography.headlineMedium,
                color = if (isUnlockSuccess) VaultColors.EmeraldPrimary else VaultColors.TextPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = mainGmail,
                style = MaterialTheme.typography.bodyMedium,
                color = VaultColors.EmeraldPrimary
            )
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "Enter your 4–6 digit Master PIN",
                style = MaterialTheme.typography.labelMedium
            )
            Spacer(modifier = Modifier.height(14.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                repeat(4) { idx ->
                    val filled = idx < enteredPin.length
                    val dotRot by animateFloatAsState(
                        targetValue = if (filled) 180f else 0f,
                        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
                        label = "dotFlip$idx"
                    )
                    val dotScale by animateFloatAsState(
                        targetValue = if (filled) 1.22f else 1f,
                        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
                        label = "dotScale$idx"
                    )
                    Box(
                        modifier = Modifier
                            .size(16.dp)
                            .graphicsLayer {
                                cameraDistance = 12f * density
                                rotationY = dotRot
                                scaleX = dotScale
                                scaleY = dotScale
                            }
                            .clip(CircleShape)
                            .background(if (filled) VaultColors.EmeraldPrimary else VaultColors.CardSurface)
                            .border(
                                width = 1.5.dp,
                                color = if (pinError != null) VaultColors.ErrorCoral else VaultColors.EmeraldPrimary,
                                shape = CircleShape
                            )
                    )
                }
                if (enteredPin.length > 4) {
                    repeat(enteredPin.length - 4) {
                        Box(
                            modifier = Modifier
                                .size(16.dp)
                                .clip(CircleShape)
                                .background(VaultColors.EmeraldPrimary)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = pinError ?: " ",
                color = VaultColors.ErrorCoral,
                style = MaterialTheme.typography.labelMedium
            )
            Spacer(modifier = Modifier.height(12.dp))

            val rows = listOf(
                listOf("1", "2", "3"),
                listOf("4", "5", "6"),
                listOf("7", "8", "9")
            )
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                rows.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        row.forEach { digit ->
                            KeypadButton(label = digit) {
                                if (!isBusy && enteredPin.length < 6) {
                                    enteredPin += digit
                                    if (enteredPin.length == 4) {
                                        onUnlockPin(enteredPin)
                                    }
                                }
                            }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                    KeypadIconButton(
                        enabled = biometricEnabled,
                        onClick = onRequestBiometric
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Fingerprint,
                            contentDescription = "Fingerprint Unlock",
                            tint = if (biometricEnabled) VaultColors.EmeraldPrimary else VaultColors.TextMuted
                        )
                    }
                    KeypadButton(label = "0") {
                        if (!isBusy && enteredPin.length < 6) {
                            enteredPin += "0"
                            if (enteredPin.length == 4) {
                                onUnlockPin(enteredPin)
                            }
                        }
                    }
                    KeypadIconButton(enabled = enteredPin.isNotEmpty(), onClick = {
                        if (enteredPin.isNotEmpty()) enteredPin = enteredPin.dropLast(1)
                    }) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.Backspace,
                            contentDescription = "Delete",
                            tint = VaultColors.TextPrimary
                        )
                    }
                }
            }
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (enteredPin.length >= 4) {
                Button(
                    onClick = { onUnlockPin(enteredPin) },
                    enabled = !isBusy,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = VaultColors.EmeraldPrimary,
                        contentColor = VaultColors.EmeraldDark
                    ),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Text("Unlock Vault", fontWeight = FontWeight.Bold)
                }
            }
            if (biometricEnabled) {
                OutlinedButton(
                    onClick = onRequestBiometric,
                    border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.6f)),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Rounded.Fingerprint, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Unlock with Fingerprint", color = VaultColors.EmeraldPrimary)
                }
            }
        }
    }
}

@Composable
private fun KeypadButton(label: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = VaultColors.CardSurface,
        border = BorderStroke(1.dp, VaultColors.CardBorder),
        modifier = Modifier.size(68.dp)
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = label,
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                color = VaultColors.TextPrimary
            )
        }
    }
}

@Composable
private fun KeypadIconButton(
    enabled: Boolean,
    onClick: () -> Unit,
    icon: @Composable () -> Unit
) {
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        color = VaultColors.CardSurface.copy(alpha = if (enabled) 1f else 0.4f),
        border = BorderStroke(1.dp, VaultColors.CardBorder),
        modifier = Modifier.size(68.dp)
    ) {
        Box(contentAlignment = Alignment.Center) {
            icon()
        }
    }
}

@Composable
fun vaultTextFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = VaultColors.EmeraldPrimary,
    unfocusedBorderColor = VaultColors.CardBorder,
    focusedLabelColor = VaultColors.EmeraldPrimary,
    unfocusedLabelColor = VaultColors.TextMuted,
    focusedTextColor = VaultColors.TextPrimary,
    unfocusedTextColor = VaultColors.TextPrimary,
    cursorColor = VaultColors.EmeraldPrimary,
    focusedContainerColor = VaultColors.ObsidianBg.copy(alpha = 0.55f),
    unfocusedContainerColor = VaultColors.ObsidianBg.copy(alpha = 0.45f)
)
