package com.onevault.app.ui

import android.app.Application
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.onevault.app.data.VaultDomain
import com.onevault.app.data.local.VaultStorage
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.data.model.VaultMetaConfig
import com.onevault.app.data.model.VaultPayload
import com.onevault.app.security.CryptoManager
import com.onevault.app.security.KeystoreHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class VaultTab { HOME, ADD, BACKUP, PROFILE }

data class VaultUiState(
    val isSetupComplete: Boolean = false,
    val isUnlocked: Boolean = false,
    val isUnlockSuccess: Boolean = false,
    val isBusy: Boolean = false,
    val meta: VaultMetaConfig = VaultMetaConfig(),
    val accounts: List<VaultAccount> = emptyList(),
    val searchQuery: String = "",
    val selectedGmailFilter: String? = null,
    val selectedCategoryFilter: AccountCategory? = null,
    val staleOnlyFilter: Boolean = false,
    val currentTab: VaultTab = VaultTab.HOME,
    val selectedAccountId: String? = null,
    val editingAccountId: String? = null,
    val pinError: String? = null,
    val toastMessage: String? = null,
    val clipboardSecondsLeft: Int = 0
) {
    val distinctGmails: List<String>
        get() = VaultDomain.distinctGmails(accounts)

    val staleCount: Int
        get() = accounts.count { it.isStale() }

    val reusedCount: Int
        get() = VaultDomain.reusedPasswordCount(accounts)

    val filteredAccounts: List<VaultAccount>
        get() = VaultDomain.filterAccounts(
            accounts = accounts,
            query = searchQuery,
            gmailFilter = selectedGmailFilter,
            categoryFilter = selectedCategoryFilter,
            staleOnly = staleOnlyFilter
        )

    val selectedAccount: VaultAccount?
        get() = accounts.find { it.id == selectedAccountId }

    val editingAccount: VaultAccount?
        get() = accounts.find { it.id == editingAccountId }
}

class VaultViewModel(application: Application) : AndroidViewModel(application) {
    private val storage = VaultStorage(application.applicationContext)
    private var activePin: String? = null
    private var currentPayload: VaultPayload? = null
    private var backgroundTimestampMillis: Long? = null

    private var toastJob: Job? = null
    private var clipboardJob: Job? = null

    private val _uiState = MutableStateFlow(VaultUiState())
    val uiState: StateFlow<VaultUiState> = _uiState.asStateFlow()

    init {
        val meta = storage.loadMeta()
        val hasVault = storage.hasVault()
        _uiState.update {
            it.copy(
                isSetupComplete = meta.isSetupComplete && hasVault,
                meta = meta
            )
        }
    }

    fun setupVault(
        mainGmail: String,
        pin: String,
        enableBiometric: Boolean
    ) {
        val cleanGmail = mainGmail.trim().lowercase()
        val cleanPin = pin.trim()
        if (!cleanGmail.contains("@") || !cleanGmail.contains(".")) {
            showToast("Please enter a valid Gmail address.")
            return
        }
        if (cleanPin.length < 4) {
            showToast("Master PIN must be at least 4 digits.")
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, pinError = null) }
            val now = System.currentTimeMillis()
            val payload = VaultPayload(
                mainGmail = cleanGmail,
                accounts = emptyList(),
                updatedAtMillis = now
            )
            val meta = VaultMetaConfig(
                isSetupComplete = true,
                mainGmail = cleanGmail,
                biometricEnabled = enableBiometric,
                autoLockSeconds = 60
            )

            withContext(Dispatchers.IO) {
                val envelope = CryptoManager.encryptVault(payload, cleanPin)
                storage.saveEnvelope(envelope)
                storage.saveMeta(meta)
                if (enableBiometric) {
                    KeystoreHelper.storePinForBiometric(getApplication(), cleanPin)
                } else {
                    KeystoreHelper.clearBiometricPin(getApplication())
                }
            }

            activePin = cleanPin
            currentPayload = payload
            _uiState.update {
                it.copy(
                    isBusy = false,
                    isSetupComplete = true,
                    isUnlockSuccess = true,
                    meta = meta,
                    accounts = payload.accounts,
                    currentTab = VaultTab.HOME
                )
            }
            delay(450L)
            _uiState.update { it.copy(isUnlockSuccess = false, isUnlocked = true) }
            showToast("Vault ready! Your Main Gmail & encrypted vault are set up.")
        }
    }

    fun unlockWithPin(pin: String) {
        val envelope = storage.loadEnvelope()
        if (envelope == null) {
            _uiState.update { it.copy(isSetupComplete = false, pinError = "No vault found.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, pinError = null) }
            val result = withContext(Dispatchers.IO) {
                runCatching { CryptoManager.decryptVault(envelope, pin) }
            }
            result.onSuccess { payload ->
                activePin = pin
                currentPayload = payload
                if (_uiState.value.meta.biometricEnabled) {
                    withContext(Dispatchers.IO) {
                        KeystoreHelper.storePinForBiometric(getApplication(), pin)
                    }
                }
                _uiState.update {
                    it.copy(
                        isBusy = false,
                        isUnlockSuccess = true,
                        accounts = payload.accounts,
                        pinError = null
                    )
                }
                delay(450L)
                _uiState.update {
                    it.copy(
                        isUnlockSuccess = false,
                        isUnlocked = true
                    )
                }
            }.onFailure {
                _uiState.update {
                    it.copy(
                        isBusy = false,
                        pinError = "Wrong PIN. Please try again."
                    )
                }
            }
        }
    }

    fun unlockWithBiometricSuccess() {
        viewModelScope.launch {
            val wrappedPin = withContext(Dispatchers.IO) {
                KeystoreHelper.readPinAfterBiometric(getApplication())
            }
            if (wrappedPin != null) {
                unlockWithPin(wrappedPin)
            } else {
                _uiState.update {
                    it.copy(pinError = "Unlock with PIN once to activate biometric unlock.")
                }
            }
        }
    }

    fun lockVault() {
        activePin = null
        currentPayload = null
        _uiState.update {
            it.copy(
                isUnlocked = false,
                accounts = emptyList(),
                selectedAccountId = null,
                editingAccountId = null,
                pinError = null
            )
        }
    }

    fun onAppBackgrounded() {
        if (_uiState.value.isUnlocked) {
            backgroundTimestampMillis = System.currentTimeMillis()
        }
    }

    fun onAppForegrounded() {
        val bgAt = backgroundTimestampMillis ?: return
        backgroundTimestampMillis = null
        val timeoutMs = _uiState.value.meta.autoLockSeconds * 1000L
        if (_uiState.value.isUnlocked && System.currentTimeMillis() - bgAt >= timeoutMs) {
            lockVault()
            showToast("Vault auto-locked for your security.")
        }
    }

    fun setSearchQuery(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun setGmailFilter(gmail: String?) {
        _uiState.update {
            it.copy(
                selectedGmailFilter = if (it.selectedGmailFilter == gmail) null else gmail,
                staleOnlyFilter = false
            )
        }
    }

    fun setCategoryFilter(category: AccountCategory?) {
        _uiState.update {
            it.copy(selectedCategoryFilter = if (it.selectedCategoryFilter == category) null else category)
        }
    }

    fun toggleStaleOnlyFilter() {
        _uiState.update {
            it.copy(
                staleOnlyFilter = !it.staleOnlyFilter,
                selectedGmailFilter = null
            )
        }
    }

    fun selectTab(tab: VaultTab) {
        _uiState.update {
            it.copy(
                currentTab = tab,
                selectedAccountId = null,
                editingAccountId = if (tab == VaultTab.ADD) it.editingAccountId else null
            )
        }
    }

    fun openAccount(accountId: String) {
        _uiState.update { it.copy(selectedAccountId = accountId) }
    }

    fun closeAccountDetail() {
        _uiState.update { it.copy(selectedAccountId = null) }
    }

    fun startAddAccount() {
        _uiState.update {
            it.copy(
                currentTab = VaultTab.ADD,
                selectedAccountId = null,
                editingAccountId = null
            )
        }
    }

    fun startEditAccount(accountId: String) {
        _uiState.update {
            it.copy(
                currentTab = VaultTab.ADD,
                selectedAccountId = null,
                editingAccountId = accountId
            )
        }
    }

    fun saveAccount(
        appName: String,
        category: AccountCategory,
        gmail: String,
        username: String,
        password: String,
        notes: String,
        editingId: String?
    ) {
        val payload = currentPayload ?: return
        val pin = activePin ?: return
        if (appName.isBlank() || gmail.isBlank() || password.isBlank()) {
            showToast("Please fill in App Name, Gmail, and Password.")
            return
        }

        val incoming = VaultAccount(
            id = editingId ?: java.util.UUID.randomUUID().toString(),
            appName = appName,
            category = category,
            gmail = gmail,
            username = username,
            password = password,
            notes = notes
        )
        val updated = VaultDomain.upsertAccount(payload, incoming)
        persistUnlockedPayload(updated, pin)
        _uiState.update {
            it.copy(
                accounts = updated.accounts,
                currentTab = VaultTab.HOME,
                editingAccountId = null,
                selectedAccountId = incoming.id
            )
        }
        showToast(if (editingId == null) "$appName saved and encrypted!" else "$appName updated!")
    }

    fun quickUpdatePassword(accountId: String, newPassword: String) {
        val payload = currentPayload ?: return
        val pin = activePin ?: return
        val existing = payload.accounts.find { it.id == accountId } ?: return
        if (newPassword.isBlank()) {
            showToast("New password cannot be empty.")
            return
        }
        if (existing.password == newPassword) {
            showToast("New password is the same as the current one.")
            return
        }

        val updated = VaultDomain.upsertAccount(
            current = payload,
            incoming = existing.copy(password = newPassword)
        )
        persistUnlockedPayload(updated, pin)
        _uiState.update { it.copy(accounts = updated.accounts) }
        showToast("New password saved! Previous password moved to History.")
    }

    fun deleteAccount(accountId: String) {
        val payload = currentPayload ?: return
        val pin = activePin ?: return
        val updated = VaultDomain.deleteAccount(payload, accountId)
        persistUnlockedPayload(updated, pin)
        _uiState.update {
            it.copy(
                accounts = updated.accounts,
                selectedAccountId = null
            )
        }
        showToast("Account deleted from vault.")
    }

    private fun persistUnlockedPayload(payload: VaultPayload, pin: String) {
        currentPayload = payload
        viewModelScope.launch(Dispatchers.IO) {
            val envelope = CryptoManager.encryptVault(payload, pin)
            storage.saveEnvelope(envelope)
        }
    }

    fun copyToClipboard(label: String, value: String, sensitive: Boolean) {
        val context = getApplication<Application>()
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = ClipData.newPlainText(label, value).apply {
            if (sensitive && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                description.extras = PersistableBundle().apply {
                    putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
                }
            }
        }
        clipboard.setPrimaryClip(clip)

        if (!sensitive) {
            showToast("$label copied!")
            return
        }

        clipboardJob?.cancel()
        clipboardJob = viewModelScope.launch {
            for (sec in 30 downTo 1) {
                _uiState.update { it.copy(clipboardSecondsLeft = sec) }
                delay(1000L)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                clipboard.clearPrimaryClip()
            } else {
                clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
            }
            _uiState.update { it.copy(clipboardSecondsLeft = 0) }
            showToast("Clipboard cleared for your security.")
        }
        showToast("$label copied! Clipboard will auto-clear in 30s.")
    }

    fun exportEncryptedBackupJson(): String? {
        val payload = currentPayload ?: return null
        val pin = activePin ?: return null
        val envelope = CryptoManager.encryptVault(payload, pin)
        return storage.serializeEnvelope(envelope)
    }

    fun importEncryptedBackupJson(rawJson: String, backupPin: String) {
        viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val envelope = storage.parseEnvelope(rawJson)
                    val imported = CryptoManager.decryptVault(envelope, backupPin)
                    envelope to imported
                }
            }
            result.onSuccess { (_, imported) ->
                val activePinNow = activePin ?: backupPin
                val current = currentPayload
                val mergedAccounts = if (current == null) {
                    imported.accounts
                } else {
                    val existingIds = current.accounts.map { it.id }.toSet()
                    current.accounts + imported.accounts.filterNot { it.id in existingIds }
                }
                val mergedPayload = VaultPayload(
                    mainGmail = current?.mainGmail ?: imported.mainGmail,
                    accounts = mergedAccounts,
                    updatedAtMillis = System.currentTimeMillis()
                )
                val updatedMeta = _uiState.value.meta.copy(
                    isSetupComplete = true,
                    mainGmail = mergedPayload.mainGmail
                )
                withContext(Dispatchers.IO) {
                    storage.saveEnvelope(CryptoManager.encryptVault(mergedPayload, activePinNow))
                    storage.saveMeta(updatedMeta)
                }
                activePin = activePinNow
                currentPayload = mergedPayload
                _uiState.update {
                    it.copy(
                        isSetupComplete = true,
                        isUnlocked = true,
                        meta = updatedMeta,
                        accounts = mergedPayload.accounts
                    )
                }
                showToast("Backup restored (${imported.accounts.size} accounts)!")
            }.onFailure {
                showToast("Restore failed: Wrong PIN or invalid .vault file.")
            }
        }
    }

    fun updateSecurityPreferences(
        biometricEnabled: Boolean,
        autoLockSeconds: Int,
        backendBaseUrl: String
    ) {
        val updatedMeta = _uiState.value.meta.copy(
            biometricEnabled = biometricEnabled,
            autoLockSeconds = autoLockSeconds,
            backendBaseUrl = backendBaseUrl.trim()
        )
        viewModelScope.launch(Dispatchers.IO) {
            storage.saveMeta(updatedMeta)
            val pin = activePin
            if (biometricEnabled && pin != null) {
                KeystoreHelper.storePinForBiometric(getApplication(), pin)
            } else if (!biometricEnabled) {
                KeystoreHelper.clearBiometricPin(getApplication())
            }
        }
        _uiState.update { it.copy(meta = updatedMeta) }
        showToast("Settings saved!")
    }

    fun toggleBiometric(enabled: Boolean) {
        val current = _uiState.value.meta
        updateSecurityPreferences(enabled, current.autoLockSeconds, current.backendBaseUrl)
    }

    fun deleteVaultAccount() {
        activePin = null
        currentPayload = null
        viewModelScope.launch(Dispatchers.IO) {
            storage.deleteAllData()
            KeystoreHelper.clearBiometricPin(getApplication())
        }
        _uiState.value = VaultUiState(isSetupComplete = false, isUnlocked = false)
        showToast("Account deleted permanently.")
    }

    fun showToast(message: String) {
        toastJob?.cancel()
        _uiState.update { it.copy(toastMessage = message) }
        toastJob = viewModelScope.launch {
            delay(2800L)
            _uiState.update { it.copy(toastMessage = null) }
        }
    }
}
