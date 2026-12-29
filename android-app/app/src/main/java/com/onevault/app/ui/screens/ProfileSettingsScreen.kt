package com.onevault.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MailOutline
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Pin
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.onevault.app.data.model.VaultMetaConfig
import com.onevault.app.ui.theme.VaultColors
import kotlinx.coroutines.launch

@Composable
fun ProfileSettingsScreen(
    meta: VaultMetaConfig,
    accountCount: Int,
    onToggleBiometric: (Boolean) -> Unit,
    onTestFingerprint: () -> Unit,
    onChangeMasterPin: suspend (currentPin: String, newPin: String) -> String?,
    onLockVault: () -> Unit,
    onSwitchAccount: () -> Unit,
    onDeleteVaultAccount: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var biometricEnabled by remember(meta.biometricEnabled) { mutableStateOf(meta.biometricEnabled) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var showPinForm by remember { mutableStateOf(false) }
    var currentPin by remember { mutableStateOf("") }
    var newPin by remember { mutableStateOf("") }
    var confirmNewPin by remember { mutableStateOf("") }
    var pinError by remember { mutableStateOf<String?>(null) }
    var pinBusy by remember { mutableStateOf(false) }

    val avatarLetter = meta.mainGmail.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "U"

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            containerColor = VaultColors.CardSurface,
            title = { Text("Delete Account Permanently?") },
            text = {
                Text("This will permanently delete your OneVault profile, all saved accounts, and password history from this device.")
            },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteDialog = false
                    onDeleteVaultAccount()
                }) {
                    Text("Delete Account", color = VaultColors.ErrorCoral, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) {
                    Text("Cancel", color = VaultColors.TextMuted)
                }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(VaultColors.ObsidianBg)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Profile Settings", style = MaterialTheme.typography.headlineMedium)
        Text(
            text = "Manage your primary Gmail identity, fingerprint login, and account.",
            style = MaterialTheme.typography.labelMedium
        )

        // Profile Summary Card
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.45f)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(VaultColors.EmeraldPrimary.copy(alpha = 0.18f))
                        .border(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.55f), RoundedCornerShape(16.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = avatarLetter,
                        style = MaterialTheme.typography.headlineMedium,
                        color = VaultColors.EmeraldPrimary
                    )
                }
                Spacer(modifier = Modifier.width(14.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Rounded.Shield,
                            contentDescription = null,
                            tint = VaultColors.EmeraldPrimary,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "Primary Vault Profile",
                            style = MaterialTheme.typography.labelMedium,
                            color = VaultColors.EmeraldPrimary
                        )
                    }
                    Spacer(modifier = Modifier.height(2.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Rounded.MailOutline,
                            contentDescription = null,
                            tint = VaultColors.TextMuted,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(meta.mainGmail, style = MaterialTheme.typography.titleMedium)
                    }
                    if (meta.phoneNumber.isNotBlank()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Rounded.Phone,
                                contentDescription = null,
                                tint = VaultColors.SkyCyan,
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(meta.phoneNumber, style = MaterialTheme.typography.labelMedium, color = VaultColors.SkyCyan)
                        }
                    }
                    Text(
                        text = "$accountCount saved accounts • AES-256-GCM encrypted",
                        style = MaterialTheme.typography.labelMedium
                    )
                }
            }
        }

        // Fingerprint Login Card
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(42.dp)
                                .clip(CircleShape)
                                .background(
                                    if (biometricEnabled) VaultColors.EmeraldPrimary.copy(alpha = 0.18f)
                                    else VaultColors.IndigoAccent.copy(alpha = 0.18f)
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Fingerprint,
                                contentDescription = null,
                                tint = if (biometricEnabled) VaultColors.EmeraldPrimary else VaultColors.IndigoAccent
                            )
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Fingerprint Login", style = MaterialTheme.typography.titleMedium)
                                if (biometricEnabled) {
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Icon(
                                        imageVector = Icons.Rounded.CheckCircle,
                                        contentDescription = "Active",
                                        tint = VaultColors.EmeraldPrimary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                            Text(
                                text = if (biometricEnabled) {
                                    "Touch fingerprint on launch to open the app in 3D."
                                } else {
                                    "Enable to unlock the app with one touch."
                                },
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                    }

                    Switch(
                        checked = biometricEnabled,
                        onCheckedChange = { enabled ->
                            biometricEnabled = enabled
                            onToggleBiometric(enabled)
                        },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = VaultColors.ObsidianBg,
                            checkedTrackColor = VaultColors.EmeraldPrimary
                        )
                    )
                }

                if (biometricEnabled) {
                    OutlinedButton(
                        onClick = onTestFingerprint,
                        border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.65f)),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Fingerprint,
                            contentDescription = null,
                            tint = VaultColors.EmeraldPrimary
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Test Fingerprint Unlock", color = VaultColors.EmeraldPrimary)
                    }
                }
            }
        }

        // Update Master PIN Card
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Rounded.Pin, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text("Update Master PIN", style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "Change PIN & re-encrypt all saved passwords",
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                    }
                    TextButton(onClick = { showPinForm = !showPinForm; pinError = null }) {
                        Text(if (showPinForm) "Close" else "Update", color = VaultColors.EmeraldPrimary)
                    }
                }

                AnimatedVisibility(visible = showPinForm) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = currentPin,
                            onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { currentPin = it; pinError = null } },
                            label = { Text("Current PIN") },
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            singleLine = true,
                            colors = vaultTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = newPin,
                            onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { newPin = it; pinError = null } },
                            label = { Text("New PIN (4-6 digits)") },
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            singleLine = true,
                            colors = vaultTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = confirmNewPin,
                            onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { confirmNewPin = it; pinError = null } },
                            label = { Text("Confirm New PIN") },
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            singleLine = true,
                            colors = vaultTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        pinError?.let {
                            Text(it, color = VaultColors.ErrorCoral, style = MaterialTheme.typography.labelMedium)
                        }
                        Button(
                            onClick = {
                                if (currentPin.length < 4) {
                                    pinError = "Enter current Master PIN."
                                    return@Button
                                }
                                if (!newPin.matches(Regex("^\\d{4,6}$"))) {
                                    pinError = "New PIN must be 4 to 6 digits."
                                    return@Button
                                }
                                if (newPin != confirmNewPin) {
                                    pinError = "New PINs do not match."
                                    return@Button
                                }
                                pinBusy = true
                                scope.launch {
                                    val err = onChangeMasterPin(currentPin, newPin)
                                    pinBusy = false
                                    if (err != null) {
                                        pinError = err
                                    } else {
                                        currentPin = ""
                                        newPin = ""
                                        confirmNewPin = ""
                                        showPinForm = false
                                    }
                                }
                            },
                            enabled = !pinBusy,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = VaultColors.EmeraldPrimary,
                                contentColor = VaultColors.EmeraldDark
                            ),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (pinBusy) "Re-encrypting..." else "Save New Master PIN", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = onLockVault,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.Lock, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                Spacer(modifier = Modifier.width(6.dp))
                Text("Lock App", color = VaultColors.TextPrimary)
            }
            OutlinedButton(
                onClick = onSwitchAccount,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, tint = VaultColors.IndigoAccent)
                Spacer(modifier = Modifier.width(6.dp))
                Text("Switch", color = VaultColors.TextPrimary)
            }
        }

        // Delete Account Card
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = VaultColors.ErrorCoral.copy(alpha = 0.08f),
            border = BorderStroke(1.dp, VaultColors.ErrorCoral.copy(alpha = 0.45f)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "Delete Account",
                    style = MaterialTheme.typography.titleMedium,
                    color = VaultColors.ErrorCoral
                )
                Text(
                    text = "Permanently remove your vault, saved passwords, and password history from this device.",
                    style = MaterialTheme.typography.labelMedium
                )
                Button(
                    onClick = { showDeleteDialog = true },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = VaultColors.ErrorCoral,
                        contentColor = VaultColors.TextPrimary
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.DeleteForever, contentDescription = null)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Delete Account", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
