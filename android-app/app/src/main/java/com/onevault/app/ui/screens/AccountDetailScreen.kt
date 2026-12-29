package com.onevault.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.FlipCameraAndroid
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.security.CryptoManager
import com.onevault.app.ui.components.Vault3DFlipCard
import com.onevault.app.ui.components.categoryAccent
import com.onevault.app.ui.components.categoryIcon
import com.onevault.app.ui.theme.VaultColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun AccountDetailScreen(
    account: VaultAccount,
    clipboardSecondsLeft: Int,
    onBack: () -> Unit,
    onEditFull: () -> Unit,
    onDelete: () -> Unit,
    onCopy: (label: String, value: String, sensitive: Boolean) -> Unit,
    onQuickUpdatePassword: (newPassword: String) -> Unit,
    onRemoveHistoryEntry: (index: Int, historyId: String) -> Unit
) {
    var flippedToHistory by remember { mutableStateOf(false) }
    var showPassword by remember { mutableStateOf(false) }
    var showUpdateSheet by remember { mutableStateOf(false) }
    var newPasswordText by remember(account.password) { mutableStateOf(account.password) }
    var showDeleteDialog by remember { mutableStateOf(false) }

    val dateFormatter = remember { SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault()) }
    val daysAgo = account.daysSinceUpdate()

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            containerColor = VaultColors.CardSurface,
            title = { Text("Delete ${account.appName}?") },
            text = { Text("Ee account & password history vault nunchi remove avutayi.") },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteDialog = false
                    onDelete()
                }) {
                    Text("Delete", color = VaultColors.ErrorCoral)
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
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = VaultColors.TextPrimary)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                IconButton(onClick = { flippedToHistory = !flippedToHistory }) {
                    Icon(
                        imageVector = Icons.Rounded.FlipCameraAndroid,
                        contentDescription = "Flip 3D Card",
                        tint = VaultColors.EmeraldPrimary
                    )
                }
                IconButton(onClick = onEditFull) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Edit Account", tint = VaultColors.TextPrimary)
                }
                IconButton(onClick = { showDeleteDialog = true }) {
                    Icon(Icons.Rounded.DeleteOutline, contentDescription = "Delete Account", tint = VaultColors.ErrorCoral)
                }
            }
        }

        if (clipboardSecondsLeft > 0) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = VaultColors.EmeraldPrimary.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.45f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "Clipboard auto-clears in ${clipboardSecondsLeft}s • Screenshot block ON",
                    style = MaterialTheme.typography.labelMedium,
                    color = VaultColors.EmeraldPrimary,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        }

        Vault3DFlipCard(
            flipped = flippedToHistory,
            frontContent = {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(46.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(categoryAccent(account.category).copy(alpha = 0.18f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = categoryIcon(account.category),
                                    contentDescription = null,
                                    tint = categoryAccent(account.category)
                                )
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column {
                                Text(account.appName, style = MaterialTheme.typography.titleLarge)
                                Text(
                                    text = if (daysAgo == 0) "Updated today" else "Updated $daysAgo days ago",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (account.isStale()) VaultColors.WarningAmber else VaultColors.TextMuted
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = VaultColors.ObsidianBg
                        ) {
                            Text(
                                text = account.category.label,
                                style = MaterialTheme.typography.labelMedium,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }

                    HorizontalDivider(color = VaultColors.CardBorder)

                    CredentialFieldCard(
                        label = "Gmail Used",
                        value = account.gmail,
                        onCopy = { onCopy("Gmail", account.gmail, false) }
                    )

                    if (account.username.isNotBlank()) {
                        CredentialFieldCard(
                            label = "Username / Phone",
                            value = account.username,
                            onCopy = { onCopy("Username", account.username, false) }
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = VaultColors.ObsidianBg.copy(alpha = 0.7f),
                        border = BorderStroke(1.dp, VaultColors.CardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text("Password", style = MaterialTheme.typography.labelMedium)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (showPassword) account.password else "•".repeat(account.password.length.coerceIn(8, 14)),
                                    style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                    color = if (showPassword) VaultColors.EmeraldPrimary else VaultColors.TextPrimary,
                                    modifier = Modifier.weight(1f)
                                )
                                Row {
                                    IconButton(onClick = { showPassword = !showPassword }) {
                                        Icon(
                                            imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                            contentDescription = if (showPassword) "Hide password" else "View password",
                                            tint = VaultColors.TextPrimary
                                        )
                                    }
                                    IconButton(onClick = { onCopy("Password", account.password, true) }) {
                                        Icon(
                                            imageVector = Icons.Rounded.ContentCopy,
                                            contentDescription = "Copy password",
                                            tint = VaultColors.EmeraldPrimary
                                        )
                                    }
                                }
                            }
                        }
                    }

                    if (account.notes.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = VaultColors.ObsidianBg.copy(alpha = 0.55f),
                            border = BorderStroke(1.dp, VaultColors.CardBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Text("Recovery Hint / Notes", style = MaterialTheme.typography.labelMedium)
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(account.notes, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }

                    AnimatedVisibility(visible = showUpdateSheet) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(VaultColors.ObsidianBg.copy(alpha = 0.8f))
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "Update Password (Old password automatically saved to History)",
                                style = MaterialTheme.typography.labelMedium,
                                color = VaultColors.EmeraldPrimary
                            )
                            OutlinedTextField(
                                value = newPasswordText,
                                onValueChange = { newPasswordText = it },
                                label = { Text("New Password") },
                                trailingIcon = {
                                    IconButton(onClick = { newPasswordText = CryptoManager.generateStrongPassword() }) {
                                        Icon(Icons.Rounded.Casino, contentDescription = "Generate", tint = VaultColors.EmeraldPrimary)
                                    }
                                },
                                singleLine = true,
                                colors = vaultTextFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        onQuickUpdatePassword(newPasswordText)
                                        showUpdateSheet = false
                                        showPassword = true
                                    },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = VaultColors.EmeraldPrimary,
                                        contentColor = VaultColors.EmeraldDark
                                    ),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Save Update", fontWeight = FontWeight.Bold)
                                }
                                OutlinedButton(onClick = { showUpdateSheet = false }) {
                                    Text("Cancel", color = VaultColors.TextMuted)
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedButton(
                            onClick = { showUpdateSheet = !showUpdateSheet },
                            border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.65f)),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Update Password", color = VaultColors.EmeraldPrimary)
                        }

                        Button(
                            onClick = { flippedToHistory = true },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = VaultColors.CardElevated,
                                contentColor = VaultColors.TextPrimary
                            ),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.History, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("History (${account.history.size})")
                        }
                    }
                }
            },
            backContent = {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text("Password History", style = MaterialTheme.typography.titleLarge)
                            Text(
                                text = "${account.appName} • Old passwords saved automatically",
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                        Icon(
                            imageVector = Icons.Rounded.History,
                            contentDescription = null,
                            tint = VaultColors.EmeraldPrimary
                        )
                    }

                    HorizontalDivider(color = VaultColors.CardBorder)

                    if (account.history.isEmpty()) {
                        Text(
                            text = "No previous passwords yet. Whenever you update a password, the old one is automatically saved here with a timestamp.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = VaultColors.TextMuted
                        )
                    } else {
                        account.history.forEachIndexed { idx, entry ->
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = VaultColors.ObsidianBg.copy(alpha = 0.7f),
                                border = BorderStroke(1.dp, VaultColors.CardBorder),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = entry.password,
                                            style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                            color = VaultColors.TextPrimary
                                        )
                                        Text(
                                            text = "Changed: ${dateFormatter.format(Date(entry.changedAtMillis))}",
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }
                                    Row {
                                        IconButton(onClick = { onCopy("Old Password", entry.password, true) }) {
                                            Icon(
                                                imageVector = Icons.Rounded.ContentCopy,
                                                contentDescription = "Copy old password",
                                                tint = VaultColors.EmeraldPrimary
                                            )
                                        }
                                        IconButton(onClick = { onRemoveHistoryEntry(idx, entry.id) }) {
                                            Icon(
                                                imageVector = Icons.Rounded.DeleteOutline,
                                                contentDescription = "Remove from history",
                                                tint = VaultColors.ErrorCoral
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Button(
                        onClick = { flippedToHistory = false },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = VaultColors.EmeraldPrimary,
                            contentColor = VaultColors.EmeraldDark
                        ),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.FlipCameraAndroid, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Flip 3D Back to Login Info", fontWeight = FontWeight.Bold)
                    }
                }
            }
        )
    }
}

@Composable
private fun CredentialFieldCard(
    label: String,
    value: String,
    onCopy: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = VaultColors.ObsidianBg.copy(alpha = 0.7f),
        border = BorderStroke(1.dp, VaultColors.CardBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(label, style = MaterialTheme.typography.labelMedium)
                Spacer(modifier = Modifier.height(2.dp))
                Text(value, style = MaterialTheme.typography.titleMedium)
            }
            IconButton(onClick = onCopy) {
                Icon(
                    imageVector = Icons.Rounded.ContentCopy,
                    contentDescription = "Copy $label",
                    tint = VaultColors.EmeraldPrimary
                )
            }
        }
    }
}
