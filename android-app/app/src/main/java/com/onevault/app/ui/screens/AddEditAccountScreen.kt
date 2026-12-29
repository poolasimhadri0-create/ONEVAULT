package com.onevault.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.Casino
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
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

    val quickGmails = remember(mainGmail, knownGmails) {
        (listOf(mainGmail) + knownGmails).map { it.trim().lowercase() }.filter { it.isNotBlank() }.distinct()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(VaultColors.ObsidianBg)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = if (editingAccount == null) "Save New Account" else "Edit ${editingAccount.appName}",
            style = MaterialTheme.typography.headlineMedium
        )
        Text(
            text = "Save it once here — never waste time with Forgot Password & OTP again.",
            style = MaterialTheme.typography.labelMedium
        )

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
                OutlinedTextField(
                    value = appName,
                    onValueChange = { appName = it },
                    label = { Text("App / Website Name *") },
                    placeholder = { Text("e.g., Instagram, Flipkart, HDFC") },
                    singleLine = true,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Category", style = MaterialTheme.typography.labelMedium)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AccountCategory.entries.forEach { cat ->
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

                OutlinedTextField(
                    value = gmail,
                    onValueChange = { gmail = it },
                    label = { Text("Gmail Used *") },
                    placeholder = { Text("Which Gmail did you use?") },
                    singleLine = true,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                if (quickGmails.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        quickGmails.forEach { g ->
                            FilterChip(
                                selected = gmail.equals(g, ignoreCase = true),
                                onClick = { gmail = g },
                                label = { Text(g) },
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

                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    label = { Text("Username / Phone (optional)") },
                    placeholder = { Text("@username or 98xxxxxxx") },
                    singleLine = true,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password *") },
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        IconButton(onClick = { showPassword = !showPassword }) {
                            Icon(
                                imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                contentDescription = "Toggle visibility"
                            )
                        }
                    },
                    singleLine = true,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                Password3DStrengthMeter(password = password)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { password = CryptoManager.generateStrongPassword() },
                        border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.55f)),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Casino, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Strong", color = VaultColors.EmeraldPrimary)
                    }
                    OutlinedButton(
                        onClick = { password = CryptoManager.generateEasyPassphrase() },
                        border = BorderStroke(1.dp, VaultColors.IndigoAccent.copy(alpha = 0.6f)),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.AutoFixHigh, contentDescription = null, tint = VaultColors.IndigoAccent)
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Easy Phrase", color = VaultColors.TextPrimary)
                    }
                }

                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Recovery Hint / 2FA Notes") },
                    placeholder = { Text("e.g., Linked to Jio number / Backup code") },
                    minLines = 2,
                    maxLines = 3,
                    colors = vaultTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = onCancel,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(50.dp)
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
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .weight(2f)
                    .height(50.dp)
            ) {
                Text(
                    text = if (editingAccount == null) "Encrypt & Save" else "Update Account",
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}
