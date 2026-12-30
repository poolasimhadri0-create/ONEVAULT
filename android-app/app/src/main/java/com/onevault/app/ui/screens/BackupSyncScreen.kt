package com.onevault.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudDownload
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.onevault.app.autofill.AutofillMatcher
import com.onevault.app.data.model.VaultMetaConfig
import com.onevault.app.ui.theme.VaultColors

@Composable
fun BackupSyncScreen(
    meta: VaultMetaConfig,
    accountCount: Int,
    onExportBackupJson: () -> String?,
    onImportBackupJson: (rawJson: String, pin: String) -> Unit,
    onTestBackendConnection: () -> Unit,
    onUpdateSecurityPreferences: (biometricEnabled: Boolean, autoLockSeconds: Int, backendBaseUrl: String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var biometricEnabled by remember(meta.biometricEnabled) { mutableStateOf(meta.biometricEnabled) }
    var autoLockSeconds by remember(meta.autoLockSeconds) { mutableIntStateOf(meta.autoLockSeconds) }
    var backendBaseUrl by remember(meta.backendBaseUrl) { mutableStateOf(meta.backendBaseUrl) }

    var pendingImportJson by remember { mutableStateOf<String?>(null) }
    var importPin by remember { mutableStateOf("") }

    val createBackupLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/json")
    ) { uri: Uri? ->
        if (uri != null) {
            val payload = onExportBackupJson()
            if (payload != null) {
                runCatching {
                    context.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(payload.toByteArray())
                    }
                }.onSuccess {
                    onShowMessage("Encrypted .vault backup exported successfully!")
                }.onFailure {
                    onShowMessage("Backup export failed.")
                }
            }
        }
    }

    val openBackupLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
            }.onSuccess { raw ->
                if (!raw.isNullOrBlank()) {
                    pendingImportJson = raw
                    importPin = ""
                }
            }.onFailure {
                onShowMessage("Could not read backup file.")
            }
        }
    }

    if (pendingImportJson != null) {
        AlertDialog(
            onDismissRequest = { pendingImportJson = null },
            containerColor = VaultColors.CardSurface,
            title = { Text("Enter Backup Master PIN") },
            text = {
                OutlinedTextField(
                    value = importPin,
                    onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) importPin = it },
                    label = { Text("Master PIN") },
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    singleLine = true,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    val raw = pendingImportJson
                    pendingImportJson = null
                    if (raw != null) onImportBackupJson(raw, importPin)
                }) {
                    Text("Restore", color = VaultColors.EmeraldPrimary, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingImportJson = null }) {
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
        Text("Backup & Security", style = MaterialTheme.typography.headlineMedium)
        Text(
            text = "Encrypted backup & security settings so you never lose your accounts even if you change phones.",
            style = MaterialTheme.typography.labelMedium
        )

        val autofillActive = remember {
            AutofillMatcher.isAutofillEnabled(context)
        }
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, if (autofillActive) VaultColors.EmeraldPrimary.copy(alpha = 0.55f) else VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = if (autofillActive) "Autofill Active (Save to OneVault ON)" else "System Autofill Service",
                    style = MaterialTheme.typography.titleMedium,
                    color = if (autofillActive) VaultColors.EmeraldPrimary else VaultColors.TextPrimary
                )
                Text(
                    text = "Select OneVault as your default Autofill service to get 'Save to OneVault?' prompts and auto-fill across apps.",
                    style = MaterialTheme.typography.labelMedium
                )
                OutlinedButton(
                    onClick = {
                        if (!AutofillMatcher.openAutofillSettings(context)) {
                            onShowMessage("Select OneVault in Settings -> Passwords & Autofill.")
                        }
                    },
                    border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.65f)),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (autofillActive) "Autofill Settings" else "Enable Save to OneVault",
                        color = VaultColors.EmeraldPrimary
                    )
                }
            }
        }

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
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Security, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Encrypted .vault File ($accountCount accounts)", style = MaterialTheme.typography.titleMedium)
                }
                Text(
                    text = "Protected with AES-256-GCM encryption. Nobody can open this file without your Master PIN.",
                    style = MaterialTheme.typography.labelMedium
                )
                Button(
                    onClick = { createBackupLauncher.launch("OneVault_Backup.vault") },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = VaultColors.EmeraldPrimary,
                        contentColor = VaultColors.EmeraldDark
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.CloudDownload, contentDescription = null)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Export Encrypted Backup", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = { openBackupLauncher.launch(arrayOf("*/*")) },
                    border = BorderStroke(1.dp, VaultColors.CardBorder),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.CloudUpload, contentDescription = null, tint = VaultColors.TextPrimary)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Restore from .vault File", color = VaultColors.TextPrimary)
                }
            }
        }

        Surface(
            shape = RoundedCornerShape(22.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Text("Vault Protection", style = MaterialTheme.typography.titleMedium)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Fingerprint Unlock", style = MaterialTheme.typography.bodyMedium)
                        Text("Quick biometric unlock", style = MaterialTheme.typography.labelMedium)
                    }
                    Switch(
                        checked = biometricEnabled,
                        onCheckedChange = { biometricEnabled = it },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = VaultColors.ObsidianBg,
                            checkedTrackColor = VaultColors.EmeraldPrimary
                        )
                    )
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Auto-Lock After Background", style = MaterialTheme.typography.bodyMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(0 to "Instant", 30 to "30s", 60 to "1 min", 300 to "5 min").forEach { (sec, label) ->
                            FilterChip(
                                selected = autoLockSeconds == sec,
                                onClick = { autoLockSeconds = sec },
                                label = { Text(label) },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = VaultColors.ObsidianBg,
                                    labelColor = VaultColors.TextMuted,
                                    selectedContainerColor = VaultColors.EmeraldPrimary.copy(alpha = 0.2f),
                                    selectedLabelColor = VaultColors.EmeraldPrimary
                                )
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = backendBaseUrl,
                    onValueChange = { backendBaseUrl = it },
                    label = { Text("Sync Server URL (AWS EC2 Backend)") },
                    singleLine = true,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedButton(
                    onClick = onTestBackendConnection,
                    border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.5f)),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Test Cloud / MySQL Connection", color = VaultColors.EmeraldPrimary)
                }

                Button(
                    onClick = {
                        onUpdateSecurityPreferences(biometricEnabled, autoLockSeconds, backendBaseUrl)
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = VaultColors.IndigoAccent,
                        contentColor = VaultColors.TextPrimary
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Save Security Settings", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}
