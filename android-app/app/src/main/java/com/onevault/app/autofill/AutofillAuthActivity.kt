package com.onevault.app.autofill

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.service.autofill.Dataset
import android.view.WindowManager
import android.view.autofill.AutofillId
import android.view.autofill.AutofillManager
import android.view.autofill.AutofillValue
import android.widget.RemoteViews
import android.widget.Toast
import androidx.activity.compose.setContent
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.onevault.app.R
import com.onevault.app.data.VaultDomain
import com.onevault.app.data.local.VaultStorage
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.data.remote.AccountUpsertDto
import com.onevault.app.data.remote.LoginRequestDto
import com.onevault.app.data.remote.VaultApiClient
import com.onevault.app.security.CryptoManager
import com.onevault.app.security.KeystoreHelper
import com.onevault.app.ui.components.AppBrandAvatar
import com.onevault.app.ui.screens.vaultTextFieldColors
import com.onevault.app.ui.theme.OneVaultTheme
import com.onevault.app.ui.theme.VaultColors

class AutofillAuthActivity : FragmentActivity() {

    companion object {
        const val EXTRA_USERNAME_ID = "extra_username_id"
        const val EXTRA_PASSWORD_ID = "extra_password_id"
        const val EXTRA_PACKAGE_NAME = "extra_package_name"
        const val EXTRA_WEB_DOMAIN = "extra_web_domain"
        const val EXTRA_SAVE_MODE = "extra_save_mode"
        const val EXTRA_SAVE_USERNAME = "extra_save_username"
        const val EXTRA_SAVE_PASSWORD = "extra_save_password"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )

        val isSaveMode = intent.getBooleanExtra(EXTRA_SAVE_MODE, false)
        val pkgName = intent.getStringExtra(EXTRA_PACKAGE_NAME)
        val webDomain = intent.getStringExtra(EXTRA_WEB_DOMAIN)
        val appLabel = AutofillMatcher.resolveAppName(pkgName, webDomain, applicationContext)
        if (AutofillMatcher.isBlockedBankingSiteOrApp(pkgName, webDomain, appLabel)) {
            Toast.makeText(applicationContext, "Banking passwords are protected and cannot be saved.", Toast.LENGTH_SHORT).show()
            setResult(Activity.RESULT_CANCELED)
            finish()
            return
        }

        val usernameId = getParcelableExtraCompat(EXTRA_USERNAME_ID, AutofillId::class.java)
        val passwordId = getParcelableExtraCompat(EXTRA_PASSWORD_ID, AutofillId::class.java)

        val saveUsername = intent.getStringExtra(EXTRA_SAVE_USERNAME).orEmpty()
        val savePassword = intent.getStringExtra(EXTRA_SAVE_PASSWORD).orEmpty()

        val storage = VaultStorage(applicationContext)
        val meta = storage.loadMeta()

        setContent {
            OneVaultTheme {
                var unlockedAccounts by remember { mutableStateOf<List<VaultAccount>?>(null) }
                var pinInput by remember { mutableStateOf("") }
                var errorText by remember { mutableStateOf<String?>(null) }
                var showAllAccounts by remember { mutableStateOf(false) }

                fun handlePinSubmit(pin: String) {
                    val env = storage.loadEnvelope()
                    if (env == null) {
                        errorText = "First open OneVault app and create your vault."
                        return
                    }
                    runCatching { CryptoManager.decryptVault(env, pin) }
                        .onSuccess { payload ->
                            if (meta.biometricEnabled) {
                                KeystoreHelper.storePinForBiometric(applicationContext, pin)
                            }
                            if (isSaveMode) {
                                val category = AutofillMatcher.resolveCategory(pkgName, webDomain)
                                val inferredGmail = if ("@" in saveUsername) saveUsername else payload.mainGmail
                                val incoming = VaultAccount(
                                    appName = appLabel,
                                    category = category,
                                    gmail = inferredGmail,
                                    username = saveUsername,
                                    password = savePassword,
                                    notes = listOfNotNull(webDomain, pkgName).joinToString(" • "),
                                    packageName = pkgName.orEmpty()
                                )
                                val updated = VaultDomain.upsertAccount(payload, incoming)
                                storage.saveEnvelope(CryptoManager.encryptVault(updated, pin))
                                if (meta.deviceTrustToken.isNotBlank() && meta.saltBase64.isNotBlank() && meta.mainGmail.isNotBlank()) {
                                    Thread {
                                        runCatching {
                                            val verifier = CryptoManager.deriveAuthVerifier(pin, meta.mainGmail, meta.saltBase64)
                                            val auth = VaultApiClient.login(
                                                meta.backendBaseUrl,
                                                LoginRequestDto(
                                                    mainGmail = meta.mainGmail,
                                                    authVerifier = verifier,
                                                    deviceTrustToken = meta.deviceTrustToken
                                                )
                                            )
                                            val key = CryptoManager.deriveKey(pin, meta.mainGmail, auth.saltBase64)
                                            val (encPass, passIv) = CryptoManager.encryptFieldWithKey(incoming.password, key)
                                            val (encNotes, notesIv) = CryptoManager.encryptFieldWithKey(incoming.notes, key)
                                            VaultApiClient.createAccount(
                                                meta.backendBaseUrl,
                                                auth.accessToken,
                                                AccountUpsertDto(
                                                    id = incoming.id,
                                                    appName = incoming.appName,
                                                    category = incoming.category.label,
                                                    gmail = incoming.gmail,
                                                    username = incoming.username,
                                                    encryptedPassword = encPass,
                                                    passwordIv = passIv,
                                                    encryptedNotes = encNotes,
                                                    notesIv = notesIv,
                                                    createdAtMs = incoming.createdAtMillis,
                                                    updatedAtMs = incoming.updatedAtMillis
                                                )
                                            )
                                        }
                                    }.start()
                                }
                                Toast.makeText(applicationContext, "Saved $appLabel to OneVault!", Toast.LENGTH_LONG).show()
                                setResult(Activity.RESULT_OK)
                                finish()
                            } else {
                                errorText = null
                                unlockedAccounts = payload.accounts
                            }
                        }
                        .onFailure {
                            errorText = "Wrong Master PIN. Try again."
                        }
                }

                LaunchedEffect(Unit) {
                    if (meta.biometricEnabled && KeystoreHelper.readPinAfterBiometric(applicationContext) != null) {
                        launchBiometric {
                            val wrapped = KeystoreHelper.readPinAfterBiometric(applicationContext)
                            if (wrapped != null) handlePinSubmit(wrapped)
                        }
                    }
                }

                AutofillModalContent(
                    appLabel = appLabel,
                    isSaveMode = isSaveMode,
                    mainGmail = meta.mainGmail,
                    biometricReady = meta.biometricEnabled,
                    pinInput = pinInput,
                    onPinChange = { if (it.length <= 6 && it.all(Char::isDigit)) { pinInput = it; errorText = null } },
                    errorText = errorText,
                    unlockedAccounts = unlockedAccounts,
                    showAllAccounts = showAllAccounts,
                    onToggleShowAll = { showAllAccounts = !showAllAccounts },
                    pkgName = pkgName,
                    webDomain = webDomain,
                    onUnlockWithPin = { handlePinSubmit(pinInput) },
                    onRequestBiometric = {
                        launchBiometric {
                            val wrapped = KeystoreHelper.readPinAfterBiometric(applicationContext)
                            if (wrapped != null) handlePinSubmit(wrapped)
                        }
                    },
                    onSelectAccount = { acc ->
                        fillAndFinish(acc, usernameId, passwordId)
                    },
                    onCancel = {
                        setResult(Activity.RESULT_CANCELED)
                        finish()
                    }
                )
            }
        }
    }

    private fun fillAndFinish(
        account: VaultAccount,
        usernameId: AutofillId?,
        passwordId: AutofillId?
    ) {
        val presentation = RemoteViews(packageName, R.layout.autofill_suggestion_item).apply {
            setTextViewText(R.id.autofill_title, account.appName)
            setTextViewText(R.id.autofill_subtitle, account.gmail)
        }
        val builder = Dataset.Builder(presentation)
        usernameId?.let { id ->
            val userText = account.username.ifBlank { account.gmail }
            builder.setValue(id, AutofillValue.forText(userText))
        }
        passwordId?.let { id ->
            builder.setValue(id, AutofillValue.forText(account.password))
        }
        val reply = Intent().apply {
            putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, builder.build())
        }
        setResult(Activity.RESULT_OK, reply)
        finish()
    }

    private fun launchBiometric(onSuccess: () -> Unit) {
        val manager = BiometricManager.from(this)
        if (manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) {
            return
        }
        val prompt = BiometricPrompt(
            this,
            ContextCompat.getMainExecutor(this),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    onSuccess()
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("OneVault Autofill")
            .setSubtitle("Verify fingerprint to unlock credentials")
            .setNegativeButtonText("Use PIN")
            .build()
        prompt.authenticate(info)
    }

    @Suppress("DEPRECATION")
    private fun <T> getParcelableExtraCompat(name: String, clazz: Class<T>): T? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(name, clazz)
        } else {
            intent.getParcelableExtra(name)
        }
    }
}

@Composable
private fun AutofillModalContent(
    appLabel: String,
    isSaveMode: Boolean,
    mainGmail: String,
    biometricReady: Boolean,
    pinInput: String,
    onPinChange: (String) -> Unit,
    errorText: String?,
    unlockedAccounts: List<VaultAccount>?,
    showAllAccounts: Boolean,
    onToggleShowAll: () -> Unit,
    pkgName: String?,
    webDomain: String?,
    onUnlockWithPin: () -> Unit,
    onRequestBiometric: () -> Unit,
    onSelectAccount: (VaultAccount) -> Unit,
    onCancel: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(VaultColors.ObsidianBg)
            .padding(20.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = VaultColors.CardSurface,
            border = BorderStroke(1.dp, VaultColors.CardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    AppBrandAvatar(
                        appName = appLabel,
                        category = AutofillMatcher.resolveCategory(pkgName, webDomain),
                        packageName = pkgName.orEmpty(),
                        size = 42.dp
                    )
                    Spacer(modifier = Modifier.width(12.dp))
                    Column {
                        Text(
                            text = if (isSaveMode) "Save $appLabel to OneVault" else "Fill $appLabel Login",
                            style = MaterialTheme.typography.titleLarge
                        )
                        if (mainGmail.isNotBlank()) {
                            Text(mainGmail, style = MaterialTheme.typography.labelMedium, color = VaultColors.EmeraldPrimary)
                        }
                    }
                }

                if (unlockedAccounts == null) {
                    OutlinedTextField(
                        value = pinInput,
                        onValueChange = onPinChange,
                        label = { Text("Master PIN") },
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        singleLine = true,
                        colors = vaultTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (errorText != null) {
                        Text(errorText, color = VaultColors.ErrorCoral, style = MaterialTheme.typography.labelMedium)
                    }

                    Button(
                        onClick = onUnlockWithPin,
                        enabled = pinInput.length >= 4,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = VaultColors.EmeraldPrimary,
                            contentColor = VaultColors.EmeraldDark
                        ),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (isSaveMode) "Unlock & Save Account" else "Unlock & Choose Account", fontWeight = FontWeight.Bold)
                    }

                    if (biometricReady) {
                        OutlinedButton(
                            onClick = onRequestBiometric,
                            border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.6f)),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.Fingerprint, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Use Fingerprint", color = VaultColors.EmeraldPrimary)
                        }
                    }
                } else {
                    val displayed = remember(unlockedAccounts, showAllAccounts, pkgName, webDomain) {
                        if (showAllAccounts) unlockedAccounts
                        else AutofillMatcher.findMatchingAccounts(unlockedAccounts, pkgName, webDomain)
                    }

                    if (displayed.isEmpty()) {
                        Text(
                            text = "No saved accounts yet in OneVault.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = VaultColors.TextMuted
                        )
                    } else {
                        LazyColumn(
                            modifier = Modifier.height(240.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            items(displayed, key = { it.id }) { acc ->
                                Surface(
                                    onClick = { onSelectAccount(acc) },
                                    shape = RoundedCornerShape(14.dp),
                                    color = VaultColors.ObsidianBg,
                                    border = BorderStroke(1.dp, VaultColors.CardBorder),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        AppBrandAvatar(
                                            appName = acc.appName,
                                            category = acc.category,
                                            packageName = acc.packageName,
                                            notes = acc.notes,
                                            size = 38.dp
                                        )
                                        Spacer(modifier = Modifier.width(10.dp))
                                        Column {
                                            Text(acc.appName, style = MaterialTheme.typography.titleMedium)
                                            Text(
                                                text = if (acc.username.isNotBlank()) "${acc.username} • ${acc.gmail}" else acc.gmail,
                                                style = MaterialTheme.typography.labelMedium,
                                                color = VaultColors.EmeraldPrimary
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    OutlinedButton(
                        onClick = onToggleShowAll,
                        border = BorderStroke(1.dp, VaultColors.CardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (showAllAccounts) "Show Matching Only" else "Show All Vault Accounts", color = VaultColors.TextPrimary)
                    }
                }

                OutlinedButton(
                    onClick = onCancel,
                    border = BorderStroke(1.dp, VaultColors.CardBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Cancel", color = VaultColors.TextMuted)
                }
            }
        }
    }
}
