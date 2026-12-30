package com.onevault.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.security.CryptoManager
import com.onevault.app.ui.components.Password3DStrengthMeter
import com.onevault.app.ui.theme.VaultColors

@Composable
fun AddEditAccountScreen(
    mainGmail: String,
    knownGmails: List<String>,
    editingAccount: VaultAccount?,
    onSave: (
        appName: String,
        category: AccountCategory,
        gmail: String,
        username: String,
        password: String,
        notes: String,
        editingId: String?
    ) -> Unit,
    onCancel: () -> Unit
) {
    var appName by remember(editingAccount?.id) { mutableStateOf(editingAccount?.appName.orEmpty()) }
    var category by remember(editingAccount?.id) { mutableStateOf(editingAccount?.category ?: AccountCategory.OTHER) }
    var gmail by remember(editingAccount?.id) { mutableStateOf(editingAccount?.gmail ?: mainGmail) }
    var username by remember(editingAccount?.id) { mutableStateOf(editingAccount?.username.orEmpty()) }
    var password by remember(editingAccount?.id) { mutableStateOf(editingAccount?.password.orEmpty()) }
    var notes by remember(editingAccount?.id) { mutableStateOf(editingAccount?.notes.orEmpty()) }
    var showPassword by remember { mutableStateOf(true) }
    var showOptional by remember(editingAccount?.id) {
        mutableStateOf(
            !editingAccount?.username.isNullOrBlank() || !editingAccount?.notes.isNullOrBlank()
        )
    }

    val quickGmails = remember(mainGmail, knownGmails) {
        (listOf(mainGmail) + knownGmails).map { it.trim().lowercase() }.filter { it.isNotBlank() }.distinct()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(VaultColors.ObsidianBg)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column {
            Text(
                text = if (editingAccount == null) "Save New Account" else "Edit ${editingAccount.appName}",
                style = MaterialTheme.typography.titleLarge
            )
            Text(
                text = "Encrypted & synced across phone and web.",
                style = MaterialTheme.typography.labelMedium
            )
        }

        Surface(
            shape = RoundedCornerShape(20.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                CompactVaultInput(
                    label = "App / Website",
                    value = appName,
                    onValueChange = { appName = it },
                    placeholder = "Instagram, Flipkart, HDFC"
                )

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Category", style = MaterialTheme.typography.labelMedium)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        AccountCategory.entries
                            .filter { it != AccountCategory.BANKING }
                            .forEach { cat ->
                                FilterChip(
                                selected = category == cat,
                                onClick = { category = cat },
                                label = { Text(cat.label) },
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

                CompactVaultInput(
                    label = "Gmail Used",
                    value = gmail,
                    onValueChange = { gmail = it },
                    placeholder = "Which Gmail did you use?"
                )

                if (quickGmails.size > 1) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        quickGmails.forEach { g ->
                            FilterChip(
                                selected = gmail.equals(g, ignoreCase = true),
                                onClick = { gmail = g },
                                label = { Text(g.substringBefore("@")) },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = VaultColors.ObsidianBg,
                                    labelColor = VaultColors.TextMuted,
                                    selectedContainerColor = VaultColors.IndigoAccent.copy(alpha = 0.22f),
                                    selectedLabelColor = VaultColors.TextPrimary
                                )
                            )
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Password", style = MaterialTheme.typography.labelMedium)
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = VaultColors.ObsidianBg.copy(alpha = 0.7f),
                        border = BorderStroke(1.dp, VaultColors.CardBorder),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(start = 12.dp, end = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                                if (password.isEmpty()) {
                                    Text(
                                        text = "Enter or generate password",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = VaultColors.TextMuted
                                    )
                                }
                                BasicTextField(
                                    value = password,
                                    onValueChange = { password = it },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Password,
                                        imeAction = ImeAction.Done
                                    ),
                                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                    textStyle = MaterialTheme.typography.bodyMedium.copy(
                                        fontFamily = FontFamily.Monospace,
                                        color = VaultColors.TextPrimary
                                    ),
                                    cursorBrush = SolidColor(VaultColors.EmeraldPrimary),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            IconButton(onClick = { showPassword = !showPassword }, modifier = Modifier.size(36.dp)) {
                                Icon(
                                    imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                    contentDescription = "Toggle visibility",
                                    tint = VaultColors.TextMuted,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }

                Password3DStrengthMeter(password = password)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { password = CryptoManager.generateStrongPassword() },
                        border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.55f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Casino, contentDescription = null, tint = VaultColors.EmeraldPrimary, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Strong", color = VaultColors.EmeraldPrimary)
                    }
                    OutlinedButton(
                        onClick = { password = CryptoManager.generateEasyPassphrase() },
                        border = BorderStroke(1.dp, VaultColors.IndigoAccent.copy(alpha = 0.6f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.AutoFixHigh, contentDescription = null, tint = VaultColors.IndigoAccent, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Easy Phrase", color = VaultColors.TextPrimary)
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showOptional = !showOptional }
                        .padding(vertical = 2.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Username & Recovery Notes (Optional)",
                        style = MaterialTheme.typography.labelMedium,
                        color = VaultColors.EmeraldPrimary
                    )
                    Icon(
                        imageVector = if (showOptional) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                        contentDescription = null,
                        tint = VaultColors.EmeraldPrimary,
                        modifier = Modifier.size(18.dp)
                    )
                }

                AnimatedVisibility(visible = showOptional) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        CompactVaultInput(
                            label = "Username / Phone",
                            value = username,
                            onValueChange = { username = it },
                            placeholder = "@username or 98xxxxxxx"
                        )
                        CompactVaultInput(
                            label = "Recovery Hint / Notes",
                            value = notes,
                            onValueChange = { notes = it },
                            placeholder = "Linked phone or backup hint"
                        )
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = onCancel,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(46.dp)
            ) {
                Text("Cancel", color = VaultColors.TextMuted)
            }

            Button(
                onClick = {
                    onSave(appName, category, gmail, username, password, notes, editingAccount?.id)
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = VaultColors.EmeraldPrimary,
                    contentColor = VaultColors.EmeraldDark
                ),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .weight(2f)
                    .height(46.dp)
            ) {
                Text(
                    text = if (editingAccount == null) "Encrypt & Save" else "Update Account",
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
private fun CompactVaultInput(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium)
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = VaultColors.ObsidianBg.copy(alpha = 0.7f),
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier
                .fillMaxWidth()
                .height(46.dp)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.CenterStart
            ) {
                if (value.isEmpty()) {
                    Text(
                        text = placeholder,
                        style = MaterialTheme.typography.bodyMedium,
                        color = VaultColors.TextMuted
                    )
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    textStyle = MaterialTheme.typography.bodyMedium.copy(color = VaultColors.TextPrimary),
                    cursorBrush = SolidColor(VaultColors.EmeraldPrimary),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
    }
}
