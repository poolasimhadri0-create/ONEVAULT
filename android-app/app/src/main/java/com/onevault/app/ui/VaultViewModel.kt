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
import com.onevault.app.autofill.AutofillMatcher
import com.onevault.app.data.VaultDomain
import com.onevault.app.data.local.VaultStorage
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.PasswordHistoryEntry
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.data.model.VaultMetaConfig
import com.onevault.app.data.model.VaultPayload
import com.onevault.app.data.remote.AccountOutDto
import com.onevault.app.data.remote.AccountUpsertDto
import com.onevault.app.data.remote.ApiException
import com.onevault.app.data.remote.ChangePinAccountDto
import com.onevault.app.data.remote.ChangePinHistoryDto
import com.onevault.app.data.remote.ChangePinRequestDto
import com.onevault.app.data.remote.LoginRequestDto
import com.onevault.app.data.remote.OtpChallengeResponseDto
import com.onevault.app.data.remote.OtpRequestDto
import com.onevault.app.data.remote.SetupRequestDto
import com.onevault.app.data.remote.VaultApiClient
import com.onevault.app.security.CryptoManager
import com.onevault.app.security.KeystoreHelper
import com.onevault.app.security.QuickUnlockRecord
import java.util.Base64
import javax.crypto.spec.SecretKeySpec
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
    val backendConnected: Boolean = false,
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
    private var activeSaltBase64: String? = null
    private var cachedLocalKey: SecretKeySpec? = null
    private var cachedLocalSalt: ByteArray? = null
    private var cachedRemoteKey: SecretKeySpec? = null
    private var cachedAuthVerifier: String? = null
    private var authToken: String? = null
    private var currentPayload: VaultPayload? = null
    private var backgroundTimestampMillis: Long? = null
    private var wrongPinAttempts: Int = 0
    private var pinLockoutUntilMillis: Long = 0L

    private var toastJob: Job? = null
    private var clipboardJob: Job? = null

    private val _uiState = MutableStateFlow(VaultUiState())
    val uiState: StateFlow<VaultUiState> = _uiState.asStateFlow()

    init {
        val loadedMeta = storage.loadMeta()
        val migratedMeta = if (loadedMeta.backendBaseUrl == "http://10.0.2.2:8000") {
            loadedMeta.copy(backendBaseUrl = "http://16.176.133.45").also { storage.saveMeta(it) }
        } else {
            loadedMeta
        }
        val hasVault = storage.hasVault() || migratedMeta.saltBase64.isNotBlank()
        activeSaltBase64 = migratedMeta.saltBase64.ifBlank { null }
        _uiState.update {
            it.copy(
                isSetupComplete = migratedMeta.isSetupComplete && hasVault,
                meta = migratedMeta
            )
        }
    }

    suspend fun requestOtp(
        purpose: String,
        channel: String,
        mainGmail: String,
        phoneNumber: String,
        pin: String
    ): Result<OtpChallengeResponseDto> = withContext(Dispatchers.IO) {
        runCatching {
            val baseUrl = _uiState.value.meta.backendBaseUrl
            val cleanGmail = mainGmail.trim().lowercase()
            val cleanPhone = phoneNumber.trim()

            if (purpose == "setup") {
                VaultApiClient.requestOtp(
                    baseUrl,
                    OtpRequestDto(
                        purpose = "setup",
                        channel = channel,
                        mainGmail = cleanGmail,
                        phoneNumber = cleanPhone.ifBlank { null }
                    )
                )
            } else {
                val saltInfo = VaultApiClient.getSalt(
                    baseUrl,
                    mainGmail = cleanGmail.ifBlank { null },
                    phoneNumber = cleanPhone.ifBlank { null }
                )
                if (!saltInfo.exists || saltInfo.saltBase64.isNullOrBlank()) {
                    throw ApiException(
                        if (channel == "sms") "No vault found for this mobile number. Create a new vault first."
                        else "No vault found for this Gmail. Please create a new vault first."
                    )
                }
                val resolvedGmail = saltInfo.mainGmail
                val verifier = CryptoManager.deriveAuthVerifier(pin, resolvedGmail, saltInfo.saltBase64)
                VaultApiClient.requestOtp(
                    baseUrl,
                    OtpRequestDto(
                        purpose = "login",
                        channel = channel,
                        mainGmail = resolvedGmail,
                        phoneNumber = cleanPhone.ifBlank { null },
                        authVerifier = verifier
                    )
                )
            }
        }
    }

    suspend fun setupVaultWithOtp(
        mainGmail: String,
        phoneNumber: String,
        pin: String,
        enableBiometric: Boolean,
        challengeId: String,
        otpCode: String
    ): String? {
        val cleanGmail = mainGmail.trim().lowercase()
        val cleanPin = pin.trim()
        val cleanPhone = phoneNumber.trim().ifBlank { null }
        val baseUrl = _uiState.value.meta.backendBaseUrl

        _uiState.update { it.copy(isBusy = true, pinError = null) }
        return try {
            val saltBase64 = CryptoManager.generateSaltBase64()
            val auth = withContext(Dispatchers.IO) {
                val verifier = CryptoManager.deriveAuthVerifier(cleanPin, cleanGmail, saltBase64)
                VaultApiClient.setup(
                    baseUrl,
                    SetupRequestDto(
                        mainGmail = cleanGmail,
                        phoneNumber = cleanPhone,
                        authVerifier = verifier,
                        saltBase64 = saltBase64,
                        otpChallengeId = challengeId,
                        otpCode = otpCode.trim()
                    )
                )
            }
            finishAuthSuccess(
                cleanGmail = auth.mainGmail,
                phoneNumber = auth.phoneNumber.orEmpty(),
                pin = cleanPin,
                saltBase64 = auth.saltBase64,
                accounts = emptyList(),
                enableBiometric = enableBiometric,
                token = auth.accessToken,
                deviceTrustToken = auth.deviceTrustToken,
                connected = true
            )
            showToast("Vault verified & synced with AWS cloud!")
            null
        } catch (e: Exception) {
            _uiState.update { it.copy(isBusy = false) }
            e.message ?: "Setup failed. Please check your OTP."
        }
    }

    suspend fun loginExistingWithOtp(
        mainGmail: String,
        phoneNumber: String,
        pin: String,
        enableBiometric: Boolean,
        challengeId: String,
        otpCode: String
    ): String? {
        val cleanGmail = mainGmail.trim().lowercase()
        val cleanPin = pin.trim()
        val cleanPhone = phoneNumber.trim().ifBlank { null }
        val baseUrl = _uiState.value.meta.backendBaseUrl

        _uiState.update { it.copy(isBusy = true, pinError = null) }
        return try {
            val (auth, accounts) = withContext(Dispatchers.IO) {
                val saltInfo = VaultApiClient.getSalt(baseUrl, mainGmail = cleanGmail)
                if (!saltInfo.exists || saltInfo.saltBase64.isNullOrBlank()) {
                    throw ApiException("No vault found for this account.")
                }
                val verifier = CryptoManager.deriveAuthVerifier(cleanPin, cleanGmail, saltInfo.saltBase64)
                val authResp = VaultApiClient.login(
                    baseUrl,
                    LoginRequestDto(
                        mainGmail = cleanGmail,
                        authVerifier = verifier,
                        phoneNumber = cleanPhone,
                        otpChallengeId = challengeId,
                        otpCode = otpCode.trim()
                    )
                )
                val rows = VaultApiClient.listAccounts(baseUrl, authResp.accessToken)
                val decrypted = decryptServerAccounts(rows, cleanPin, cleanGmail, authResp.saltBase64)
                authResp to decrypted
            }
            finishAuthSuccess(
                cleanGmail = auth.mainGmail,
                phoneNumber = auth.phoneNumber.orEmpty(),
                pin = cleanPin,
                saltBase64 = auth.saltBase64,
                accounts = accounts,
                enableBiometric = enableBiometric,
                token = auth.accessToken,
                deviceTrustToken = auth.deviceTrustToken,
                connected = true
            )
            showToast("Verified & unlocked! (${accounts.size} accounts synced)")
            null
        } catch (e: Exception) {
            _uiState.update { it.copy(isBusy = false) }
            e.message ?: "Login failed. Please check your OTP and PIN."
        }
    }

    private suspend fun finishAuthSuccess(
        cleanGmail: String,
        phoneNumber: String,
        pin: String,
        saltBase64: String,
        accounts: List<VaultAccount>,
        enableBiometric: Boolean,
        token: String?,
        deviceTrustToken: String?,
        connected: Boolean
    ) {
        val currentMeta = _uiState.value.meta
        val payload = VaultPayload(
            mainGmail = cleanGmail,
            accounts = accounts,
            updatedAtMillis = System.currentTimeMillis()
        )
        val updatedMeta = currentMeta.copy(
            isSetupComplete = true,
            mainGmail = cleanGmail,
            phoneNumber = phoneNumber.ifBlank { currentMeta.phoneNumber },
            saltBase64 = saltBase64,
            deviceTrustToken = deviceTrustToken ?: currentMeta.deviceTrustToken,
            biometricEnabled = enableBiometric
        )

        val cryptoReady = withContext(Dispatchers.Default) {
            val existingEnv = storage.loadEnvelope()
            val localSalt = if (existingEnv != null && existingEnv.mainGmail.equals(cleanGmail, ignoreCase = true)) {
                Base64.getDecoder().decode(existingEnv.saltBase64)
            } else {
                Base64.getDecoder().decode(CryptoManager.generateSaltBase64())
            }
            val localKey = CryptoManager.deriveKey(pin, cleanGmail, localSalt)
            val envelope = CryptoManager.encryptVaultWithKey(payload, localKey, localSalt)
            val rKey = if (saltBase64.isNotBlank()) CryptoManager.deriveKey(pin, cleanGmail, saltBase64) else null
            val verifier = if (saltBase64.isNotBlank()) CryptoManager.deriveAuthVerifier(pin, cleanGmail, saltBase64) else ""
            val checkSalt = CryptoManager.generateSaltBase64()
            val quickRecord = QuickUnlockRecord(
                mainGmail = cleanGmail,
                pinCheckSaltBase64 = checkSalt,
                pinDigestBase64 = CryptoManager.fastPinDigestBase64(pin, checkSalt),
                localSaltBase64 = envelope.saltBase64,
                localKeyBase64 = CryptoManager.keyToBase64(localKey),
                remoteSaltBase64 = saltBase64,
                remoteKeyBase64 = rKey?.let { CryptoManager.keyToBase64(it) }.orEmpty(),
                authVerifier = verifier
            )
            withContext(Dispatchers.IO) {
                storage.saveEnvelope(envelope)
                storage.saveMeta(updatedMeta)
                KeystoreHelper.storeQuickUnlock(getApplication(), quickRecord)
                if (enableBiometric) {
                    KeystoreHelper.storePinForBiometric(getApplication(), pin)
                } else {
                    KeystoreHelper.clearBiometricPin(getApplication())
                }
            }
            Triple(localKey, localSalt, Pair(rKey, verifier))
        }

        activePin = pin
        activeSaltBase64 = saltBase64
        cachedLocalKey = cryptoReady.first
        cachedLocalSalt = cryptoReady.second
        cachedRemoteKey = cryptoReady.third.first
        cachedAuthVerifier = cryptoReady.third.second.ifBlank { null }
        authToken = token
        currentPayload = payload
        _uiState.update {
            it.copy(
                isBusy = false,
                isSetupComplete = true,
                backendConnected = connected,
                isUnlockSuccess = false,
                isUnlocked = true,
                meta = updatedMeta,
                accounts = payload.accounts,
                currentTab = VaultTab.HOME,
                pinError = null
            )
        }
    }

    fun unlockWithPin(pin: String) {
        val nowMs = System.currentTimeMillis()
        if (nowMs < pinLockoutUntilMillis) {
            val secLeft = ((pinLockoutUntilMillis - nowMs) / 1000L).coerceAtLeast(1L)
            _uiState.update { it.copy(isBusy = false, pinError = "Too many wrong PINs. Wait ${secLeft}s.") }
            return
        }
        val cleanPin = pin.trim()
        val currentMeta = _uiState.value.meta
        val cleanGmail = currentMeta.mainGmail.trim().lowercase()
        val baseUrl = currentMeta.backendBaseUrl

        viewModelScope.launch {
            val envelope = storage.loadEnvelope()
            if (envelope != null) {
                // Fast hardware-Keystore unlock path (<30ms, zero PBKDF2 / network wait)
                val quick = withContext(Dispatchers.IO) { KeystoreHelper.loadQuickUnlock(getApplication()) }
                if (quick != null &&
                    quick.mainGmail.equals(envelope.mainGmail, ignoreCase = true) &&
                    quick.localSaltBase64 == envelope.saltBase64
                ) {
                    if (!KeystoreHelper.verifyQuickUnlock(quick, cleanPin)) {
                        wrongPinAttempts += 1
                        val msg = if (wrongPinAttempts >= 5) {
                            pinLockoutUntilMillis = System.currentTimeMillis() + 30_000L
                            wrongPinAttempts = 0
                            "Too many wrong PINs. Wait 30s."
                        } else {
                            "Wrong PIN. Please try again."
                        }
                        _uiState.update { it.copy(isBusy = false, pinError = msg) }
                        return@launch
                    }
                    val decrypted = withContext(Dispatchers.Default) {
                        runCatching {
                            val localKey = CryptoManager.keyFromBase64(quick.localKeyBase64)
                            localKey to CryptoManager.decryptVaultWithKey(envelope, localKey)
                        }
                    }
                    if (decrypted.isSuccess) {
                        wrongPinAttempts = 0
                        pinLockoutUntilMillis = 0L
                        val (localKey, payload) = decrypted.getOrThrow()
                        activePin = cleanPin
                        activeSaltBase64 = currentMeta.saltBase64.ifBlank { quick.remoteSaltBase64 }.ifBlank { envelope.saltBase64 }
                        cachedLocalKey = localKey
                        cachedLocalSalt = Base64.getDecoder().decode(envelope.saltBase64)
                        cachedRemoteKey = quick.remoteKeyBase64.takeIf { it.isNotBlank() }?.let { CryptoManager.keyFromBase64(it) }
                        cachedAuthVerifier = quick.authVerifier.ifBlank { null }
                        currentPayload = payload
                        _uiState.update {
                            it.copy(
                                isBusy = false,
                                isUnlockSuccess = false,
                                isUnlocked = true,
                                accounts = payload.accounts,
                                pinError = null
                            )
                        }
                        launchBackgroundCloudSync(cleanPin, currentMeta)
                        return@launch
                    }
                }

                // Cold local unlock fallback (runs PBKDF2 once without blocking on network, then caches Keystore key)
                _uiState.update { it.copy(isBusy = true, pinError = null) }
                val coldResult = withContext(Dispatchers.Default) {
                    runCatching {
                        val localSalt = Base64.getDecoder().decode(envelope.saltBase64)
                        val localKey = CryptoManager.deriveKey(cleanPin, envelope.mainGmail, localSalt)
                        val payload = CryptoManager.decryptVaultWithKey(envelope, localKey)
                        Triple(localKey, localSalt, payload)
                    }
                }
                coldResult.onSuccess { (localKey, localSalt, payload) ->
                    val rSalt = currentMeta.saltBase64.ifBlank { envelope.saltBase64 }
                    activePin = cleanPin
                    activeSaltBase64 = rSalt
                    cachedLocalKey = localKey
                    cachedLocalSalt = localSalt
                    currentPayload = payload
                    _uiState.update {
                        it.copy(
                            isBusy = false,
                            isUnlockSuccess = false,
                            isUnlocked = true,
                            accounts = payload.accounts,
                            pinError = null
                        )
                    }
                    viewModelScope.launch(Dispatchers.Default) {
                        val rKey = if (rSalt.isNotBlank()) CryptoManager.deriveKey(cleanPin, envelope.mainGmail, rSalt) else null
                        val verifier = if (rSalt.isNotBlank()) CryptoManager.deriveAuthVerifier(cleanPin, envelope.mainGmail, rSalt) else ""
                        cachedRemoteKey = rKey
                        cachedAuthVerifier = verifier.ifBlank { null }
                        val checkSalt = CryptoManager.generateSaltBase64()
                        KeystoreHelper.storeQuickUnlock(
                            getApplication(),
                            QuickUnlockRecord(
                                mainGmail = envelope.mainGmail.trim().lowercase(),
                                pinCheckSaltBase64 = checkSalt,
                                pinDigestBase64 = CryptoManager.fastPinDigestBase64(cleanPin, checkSalt),
                                localSaltBase64 = envelope.saltBase64,
                                localKeyBase64 = CryptoManager.keyToBase64(localKey),
                                remoteSaltBase64 = rSalt,
                                remoteKeyBase64 = rKey?.let { CryptoManager.keyToBase64(it) }.orEmpty(),
                                authVerifier = verifier
                            )
                        )
                        if (currentMeta.biometricEnabled) {
                            KeystoreHelper.storePinForBiometric(getApplication(), cleanPin)
                        }
                        launchBackgroundCloudSync(cleanPin, currentMeta)
                    }
                    return@launch
                }.onFailure {
                    _uiState.update { it.copy(isBusy = false, pinError = "Wrong PIN. Please try again.") }
                    return@launch
                }
            }

            // Remote fallback only when no local vault file exists yet
            if (cleanGmail.isBlank() || currentMeta.deviceTrustToken.isBlank()) {
                _uiState.update { it.copy(isBusy = false, isSetupComplete = false, pinError = "Please login with OTP.") }
                return@launch
            }
            _uiState.update { it.copy(isBusy = true, pinError = null) }
            val remoteAttempt = withContext(Dispatchers.IO) {
                runCatching {
                    val saltInfo = VaultApiClient.getSalt(baseUrl, mainGmail = cleanGmail)
                    if (!saltInfo.exists || saltInfo.saltBase64.isNullOrBlank()) {
                        throw ApiException("Account not found on server.", 404)
                    }
                    val verifier = CryptoManager.deriveAuthVerifier(cleanPin, cleanGmail, saltInfo.saltBase64)
                    val authResp = VaultApiClient.login(
                        baseUrl,
                        LoginRequestDto(
                            mainGmail = cleanGmail,
                            authVerifier = verifier,
                            deviceTrustToken = currentMeta.deviceTrustToken
                        )
                    )
                    val rows = VaultApiClient.listAccounts(baseUrl, authResp.accessToken)
                    val decrypted = decryptServerAccounts(rows, cleanPin, cleanGmail, authResp.saltBase64)
                    authResp to decrypted
                }
            }
            if (remoteAttempt.isSuccess) {
                val (auth, accounts) = remoteAttempt.getOrThrow()
                finishAuthSuccess(
                    cleanGmail = auth.mainGmail,
                    phoneNumber = auth.phoneNumber.orEmpty(),
                    pin = cleanPin,
                    saltBase64 = auth.saltBase64,
                    accounts = accounts,
                    enableBiometric = currentMeta.biometricEnabled,
                    token = auth.accessToken,
                    deviceTrustToken = auth.deviceTrustToken,
                    connected = true
                )
            } else {
                val err = remoteAttempt.exceptionOrNull()
                _uiState.update {
                    it.copy(
                        isBusy = false,
                        pinError = if (err is ApiException && err.statusCode == 401) {
                            "Wrong PIN. Please try again."
                        } else {
                            err?.message ?: "Could not connect to server."
                        }
                    )
                }
            }
        }
    }

    private fun launchBackgroundCloudSync(pin: String, metaSnapshot: VaultMetaConfig) {
        val cleanGmail = metaSnapshot.mainGmail.trim().lowercase()
        val trustToken = metaSnapshot.deviceTrustToken
        if (cleanGmail.isBlank() || trustToken.isBlank()) return

        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                val baseUrl = metaSnapshot.backendBaseUrl
                var saltToUse = metaSnapshot.saltBase64
                var verifierToUse = cachedAuthVerifier
                if (saltToUse.isBlank() || verifierToUse.isNullOrBlank()) {
                    val saltInfo = VaultApiClient.getSalt(baseUrl, mainGmail = cleanGmail)
                    if (!saltInfo.exists || saltInfo.saltBase64.isNullOrBlank()) return@runCatching
                    saltToUse = saltInfo.saltBase64
                    verifierToUse = CryptoManager.deriveAuthVerifier(pin, cleanGmail, saltToUse)
                }

                val authResp = VaultApiClient.login(
                    baseUrl,
                    LoginRequestDto(
                        mainGmail = cleanGmail,
                        authVerifier = verifierToUse,
                        deviceTrustToken = trustToken
                    )
                )
                if (!_uiState.value.isUnlocked || activePin != pin) return@runCatching

                val rKey = cachedRemoteKey?.takeIf { authResp.saltBase64 == saltToUse }
                    ?: CryptoManager.deriveKey(pin, cleanGmail, authResp.saltBase64)
                cachedRemoteKey = rKey
                cachedAuthVerifier = verifierToUse
                activeSaltBase64 = authResp.saltBase64
                authToken = authResp.accessToken

                val rows = VaultApiClient.listAccounts(baseUrl, authResp.accessToken)
                val serverAccounts = decryptServerAccountsWithKey(rows, rKey)
                val updatedMeta = metaSnapshot.copy(
                    phoneNumber = authResp.phoneNumber.orEmpty().ifBlank { metaSnapshot.phoneNumber },
                    saltBase64 = authResp.saltBase64,
                    deviceTrustToken = authResp.deviceTrustToken
                )
                storage.saveMeta(updatedMeta)

                if (!_uiState.value.isUnlocked || activePin != pin) return@runCatching
                val localAccounts = currentPayload?.accounts.orEmpty()
                if (serverAccounts != localAccounts) {
                    val syncedPayload = VaultPayload(
                        mainGmail = cleanGmail,
                        accounts = serverAccounts,
                        updatedAtMillis = System.currentTimeMillis()
                    )
                    val lKey = cachedLocalKey
                    val lSalt = cachedLocalSalt
                    val env = if (lKey != null && lSalt != null) {
                        CryptoManager.encryptVaultWithKey(syncedPayload, lKey, lSalt)
                    } else {
                        CryptoManager.encryptVault(syncedPayload, pin)
                    }
                    storage.saveEnvelope(env)
                    currentPayload = syncedPayload
                    _uiState.update {
                        it.copy(
                            backendConnected = true,
                            meta = updatedMeta,
                            accounts = serverAccounts
                        )
                    }
                } else {
                    _uiState.update { it.copy(backendConnected = true, meta = updatedMeta) }
                }
            }.onFailure { err ->
                if (err is ApiException && err.statusCode == 401 &&
                    err.message.orEmpty().contains("Invalid Main Gmail or Master PIN")
                ) {
                    lockVault()
                    _uiState.update { it.copy(pinError = "PIN changed on another device. Enter new PIN.") }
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
        cachedLocalKey = null
        cachedLocalSalt = null
        cachedRemoteKey = null
        cachedAuthVerifier = null
        authToken = null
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

    fun switchVaultAccount() {
        activePin = null
        activeSaltBase64 = null
        cachedLocalKey = null
        cachedLocalSalt = null
        cachedRemoteKey = null
        cachedAuthVerifier = null
        authToken = null
        currentPayload = null
        viewModelScope.launch(Dispatchers.IO) {
            storage.deleteAllData()
            KeystoreHelper.clearAll(getApplication())
        }
        _uiState.value = VaultUiState(isSetupComplete = false, isUnlocked = false)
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

    fun refreshFromLocalCache() {
        val pin = activePin ?: return
        val env = storage.loadEnvelope() ?: return
        val lKey = cachedLocalKey
        viewModelScope.launch {
            val res = withContext(Dispatchers.Default) {
                runCatching {
                    if (lKey != null) CryptoManager.decryptVaultWithKey(env, lKey)
                    else CryptoManager.decryptVault(env, pin)
                }
            }
            res.onSuccess { decrypted ->
                currentPayload = decrypted
                _uiState.update { it.copy(accounts = decrypted.accounts) }
            }
        }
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
        val existingPkg = editingId?.let { id -> payload.accounts.find { it.id == id }?.packageName }.orEmpty()
        if (AutofillMatcher.isBlockedBankingSiteOrApp(existingPkg, null, appName, category)) {
            showToast("Banking passwords are excluded and cannot be saved.")
            return
        }

        val assignedId = editingId ?: java.util.UUID.randomUUID().toString()
        val incoming = VaultAccount(
            id = assignedId,
            appName = appName,
            category = category,
            gmail = gmail,
            username = username,
            password = password,
            notes = notes,
            packageName = existingPkg
        )
        val updated = VaultDomain.upsertAccount(payload, incoming)
        val savedLocal = updated.accounts.find { it.id == assignedId } ?: return

        persistUnlockedPayload(updated, pin)
        _uiState.update {
            it.copy(
                accounts = updated.accounts,
                currentTab = VaultTab.HOME,
                editingAccountId = null,
                selectedAccountId = assignedId
            )
        }
        showToast(if (editingId == null) "$appName saved!" else "$appName updated!")

        val token = authToken
        val salt = activeSaltBase64
        if (token != null && salt != null) {
            viewModelScope.launch {
                val syncResult = withContext(Dispatchers.IO) {
                    runCatching {
                        val dto = encryptAccountForApi(savedLocal, pin, _uiState.value.meta.mainGmail, salt)
                        if (editingId != null) {
                            VaultApiClient.updateAccount(_uiState.value.meta.backendBaseUrl, token, assignedId, dto)
                        } else {
                            VaultApiClient.createAccount(_uiState.value.meta.backendBaseUrl, token, dto)
                        }
                    }
                }
                syncResult.onSuccess { serverRow ->
                    val latest = currentPayload ?: return@onSuccess
                    val syncedHistory = serverRow.history.mapIndexed { idx, h ->
                        PasswordHistoryEntry(
                            id = h.id,
                            password = savedLocal.history.getOrNull(idx)?.password.orEmpty(),
                            changedAtMillis = h.changedAtMs
                        )
                    }
                    val mergedAccounts = latest.accounts.map {
                        if (it.id == assignedId) it.copy(history = syncedHistory) else it
                    }
                    val syncedPayload = latest.copy(accounts = mergedAccounts, updatedAtMillis = System.currentTimeMillis())
                    persistUnlockedPayload(syncedPayload, pin)
                    _uiState.update { it.copy(accounts = syncedPayload.accounts, backendConnected = true) }
                }
            }
        }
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
        val updatedAcc = updated.accounts.find { it.id == accountId } ?: return

        persistUnlockedPayload(updated, pin)
        _uiState.update { it.copy(accounts = updated.accounts) }
        showToast("New password saved!")

        val token = authToken
        val salt = activeSaltBase64
        if (token != null && salt != null) {
            viewModelScope.launch {
                val syncResult = withContext(Dispatchers.IO) {
                    runCatching {
                        val dto = encryptAccountForApi(updatedAcc, pin, _uiState.value.meta.mainGmail, salt)
                        VaultApiClient.updateAccount(_uiState.value.meta.backendBaseUrl, token, accountId, dto)
                    }
                }
                syncResult.onSuccess { serverRow ->
                    val latest = currentPayload ?: return@onSuccess
                    val syncedHistory = serverRow.history.mapIndexed { idx, h ->
                        PasswordHistoryEntry(
                            id = h.id,
                            password = updatedAcc.history.getOrNull(idx)?.password.orEmpty(),
                            changedAtMillis = h.changedAtMs
                        )
                    }
                    val mergedAccounts = latest.accounts.map {
                        if (it.id == accountId) it.copy(history = syncedHistory) else it
                    }
                    val syncedPayload = latest.copy(accounts = mergedAccounts, updatedAtMillis = System.currentTimeMillis())
                    persistUnlockedPayload(syncedPayload, pin)
                    _uiState.update { it.copy(accounts = syncedPayload.accounts, backendConnected = true) }
                }
            }
        }
    }

    fun deleteAccount(accountId: String) {
        val payload = currentPayload ?: return
        val pin = activePin ?: return
        viewModelScope.launch {
            val token = authToken
            if (token != null) {
                withContext(Dispatchers.IO) {
                    runCatching {
                        VaultApiClient.deleteAccount(_uiState.value.meta.backendBaseUrl, token, accountId)
                    }
                }.onFailure { err ->
                    showToast("Cloud delete error: ${err.message}")
                }
            }
            val updated = VaultDomain.deleteAccount(payload, accountId)
            persistUnlockedPayload(updated, pin)
            _uiState.update {
                it.copy(
                    accounts = updated.accounts,
                    selectedAccountId = null
                )
            }
            showToast("Account removed from vault.")
        }
    }

    fun removeHistoryEntry(accountId: String, historyIndex: Int, historyId: String) {
        val payload = currentPayload ?: return
        val pin = activePin ?: return
        viewModelScope.launch {
            val token = authToken
            if (token != null && historyId.isNotBlank()) {
                val res = withContext(Dispatchers.IO) {
                    runCatching {
                        VaultApiClient.deleteHistoryEntry(
                            _uiState.value.meta.backendBaseUrl,
                            token,
                            accountId,
                            historyId
                        )
                    }
                }
                if (res.isFailure) {
                    showToast("Could not remove history entry: ${res.exceptionOrNull()?.message}")
                    return@launch
                }
            }

            val nextAccounts = payload.accounts.map { acc ->
                if (acc.id != accountId) acc
                else acc.copy(
                    history = acc.history.filterIndexed { idx, entry ->
                        if (historyId.isNotBlank()) entry.id != historyId else idx != historyIndex
                    }
                )
            }
            val updated = payload.copy(accounts = nextAccounts, updatedAtMillis = System.currentTimeMillis())
            persistUnlockedPayload(updated, pin)
            _uiState.update { it.copy(accounts = updated.accounts) }
            showToast("Old password removed from history.")
        }
    }

    suspend fun changeMasterPin(currentPin: String, newPin: String): String? {
        val active = activePin ?: return "Vault is locked."
        if (currentPin.trim() != active) return "Current Master PIN is incorrect."
        if (!newPin.matches(Regex("^\\d{4,6}$"))) return "New PIN must be 4 to 6 digits."
        if (newPin == currentPin) return "New PIN must be different from current PIN."

        val payload = currentPayload ?: return "Vault not loaded."
        val currentMeta = _uiState.value.meta
        val cleanGmail = currentMeta.mainGmail
        val newSaltBase64 = CryptoManager.generateSaltBase64()
        val token = authToken
        val currentSalt = activeSaltBase64 ?: currentMeta.saltBase64

        if (token != null && currentSalt.isNotBlank()) {
            val serverResult = withContext(Dispatchers.IO) {
                runCatching {
                    val curVerifier = CryptoManager.deriveAuthVerifier(currentPin, cleanGmail, currentSalt)
                    val newVerifier = CryptoManager.deriveAuthVerifier(newPin, cleanGmail, newSaltBase64)
                    val newKey = CryptoManager.deriveKey(newPin, cleanGmail, newSaltBase64)

                    val reEncrypted = payload.accounts.map { acc ->
                        val (encPass, passIv) = CryptoManager.encryptFieldWithKey(acc.password, newKey)
                        val (encNotes, notesIv) = CryptoManager.encryptFieldWithKey(acc.notes, newKey)
                        val reHist = acc.history.filter { it.id.isNotBlank() }.map { h ->
                            val (hPass, hIv) = CryptoManager.encryptFieldWithKey(h.password, newKey)
                            ChangePinHistoryDto(
                                id = h.id,
                                encryptedPassword = hPass,
                                passwordIv = hIv,
                                changedAtMs = h.changedAtMillis
                            )
                        }
                        ChangePinAccountDto(
                            id = acc.id,
                            encryptedPassword = encPass,
                            passwordIv = passIv,
                            encryptedNotes = encNotes,
                            notesIv = notesIv,
                            history = reHist
                        )
                    }

                    VaultApiClient.changePin(
                        currentMeta.backendBaseUrl,
                        token,
                        ChangePinRequestDto(
                            currentAuthVerifier = curVerifier,
                            newAuthVerifier = newVerifier,
                            newSaltBase64 = newSaltBase64,
                            accounts = reEncrypted
                        )
                    )
                }
            }
            if (serverResult.isFailure) {
                return serverResult.exceptionOrNull()?.message ?: "Could not update PIN on server."
            }
            val auth = serverResult.getOrThrow()
            authToken = auth.accessToken
            activeSaltBase64 = auth.saltBase64
            val updatedMeta = currentMeta.copy(
                saltBase64 = auth.saltBase64,
                deviceTrustToken = auth.deviceTrustToken
            )
            withContext(Dispatchers.IO) { storage.saveMeta(updatedMeta) }
            _uiState.update { it.copy(meta = updatedMeta) }
        }

        activePin = newPin
        cachedLocalKey = null
        cachedLocalSalt = null
        cachedRemoteKey = null
        cachedAuthVerifier = null
        withContext(Dispatchers.IO) {
            KeystoreHelper.clearAll(getApplication())
            val freshPayload = payload.copy(updatedAtMillis = System.currentTimeMillis())
            currentPayload = freshPayload
            storage.saveEnvelope(CryptoManager.encryptVault(freshPayload, newPin))
            if (currentMeta.biometricEnabled) {
                KeystoreHelper.storePinForBiometric(getApplication(), newPin)
            }
        }
        showToast("Master PIN updated and all passwords re-encrypted!")
        return null
    }

    private fun persistUnlockedPayload(payload: VaultPayload, pin: String) {
        currentPayload = payload
        val lKey = cachedLocalKey
        val lSalt = cachedLocalSalt
        viewModelScope.launch(Dispatchers.IO) {
            val envelope = if (lKey != null && lSalt != null) {
                CryptoManager.encryptVaultWithKey(payload, lKey, lSalt)
            } else {
                CryptoManager.encryptVault(payload, pin)
            }
            storage.saveEnvelope(envelope)
        }
    }

    private fun decryptServerAccounts(
        rows: List<AccountOutDto>,
        pin: String,
        mainGmail: String,
        saltBase64: String
    ): List<VaultAccount> {
        val key = cachedRemoteKey?.takeIf { saltBase64 == activeSaltBase64 }
            ?: CryptoManager.deriveKey(pin, mainGmail, saltBase64)
        return decryptServerAccountsWithKey(rows, key)
    }

    private fun decryptServerAccountsWithKey(
        rows: List<AccountOutDto>,
        key: SecretKeySpec
    ): List<VaultAccount> {
        return rows.mapNotNull { row ->
            val cat = AccountCategory.entries.find {
                it.label.equals(row.category, ignoreCase = true) || it.name.equals(row.category, ignoreCase = true)
            } ?: AccountCategory.OTHER
            if (AutofillMatcher.isBlockedBankingSiteOrApp(null, null, row.appName, cat)) {
                return@mapNotNull null
            }
            val password = CryptoManager.decryptFieldWithKey(row.encryptedPassword, row.passwordIv, key)
            val notes = if (row.encryptedNotes.isNotBlank() && row.notesIv.isNotBlank()) {
                CryptoManager.decryptFieldWithKey(row.encryptedNotes, row.notesIv, key)
            } else {
                ""
            }
            val history = row.history.map { h ->
                PasswordHistoryEntry(
                    id = h.id,
                    password = CryptoManager.decryptFieldWithKey(h.encryptedPassword, h.passwordIv, key),
                    changedAtMillis = h.changedAtMs
                )
            }
            VaultAccount(
                id = row.id,
                appName = row.appName,
                category = cat,
                gmail = row.gmail,
                username = row.username,
                password = password,
                notes = notes,
                createdAtMillis = row.createdAtMs,
                updatedAtMillis = row.updatedAtMs,
                history = history
            )
        }
    }

    private fun encryptAccountForApi(
        acc: VaultAccount,
        pin: String,
        mainGmail: String,
        saltBase64: String
    ): AccountUpsertDto {
        val key = cachedRemoteKey?.takeIf { saltBase64 == activeSaltBase64 }
            ?: CryptoManager.deriveKey(pin, mainGmail, saltBase64)
        val (encPass, passIv) = CryptoManager.encryptFieldWithKey(acc.password, key)
        val (encNotes, notesIv) = CryptoManager.encryptFieldWithKey(acc.notes, key)
        return AccountUpsertDto(
            id = acc.id,
            appName = acc.appName.trim(),
            category = acc.category.label,
            gmail = acc.gmail.trim().lowercase(),
            username = acc.username.trim(),
            encryptedPassword = encPass,
            passwordIv = passIv,
            encryptedNotes = encNotes,
            notesIv = notesIv,
            createdAtMs = acc.createdAtMillis,
            updatedAtMs = acc.updatedAtMillis
        )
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
                val existingIds = current?.accounts?.map { it.id }?.toSet().orEmpty()
                val newOnes = imported.accounts.filterNot { it.id in existingIds }

                val token = authToken
                val salt = activeSaltBase64
                if (token != null && salt != null && newOnes.isNotEmpty()) {
                    withContext(Dispatchers.IO) {
                        runCatching {
                            val dtos = newOnes.map {
                                encryptAccountForApi(it, activePinNow, _uiState.value.meta.mainGmail, salt)
                            }
                            VaultApiClient.bulkImport(_uiState.value.meta.backendBaseUrl, token, dtos)
                        }
                    }
                }

                val mergedAccounts = if (current == null) imported.accounts else current.accounts + newOnes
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

    fun testBackendConnection() {
        val url = _uiState.value.meta.backendBaseUrl
        viewModelScope.launch {
            val res = withContext(Dispatchers.IO) { runCatching { VaultApiClient.health(url) } }
            res.onSuccess { h ->
                _uiState.update { it.copy(backendConnected = true) }
                showToast("Cloud Connected: ${h.status.uppercase()} (DB ${h.database})")
            }.onFailure { err ->
                _uiState.update { it.copy(backendConnected = false) }
                showToast("Connection failed: ${err.message}")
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
        val token = authToken
        val baseUrl = _uiState.value.meta.backendBaseUrl
        viewModelScope.launch {
            if (token != null) {
                val res = withContext(Dispatchers.IO) {
                    runCatching { VaultApiClient.deleteVaultAccount(baseUrl, token) }
                }
                if (res.isFailure) {
                    showToast("Could not delete server account: ${res.exceptionOrNull()?.message}")
                    return@launch
                }
            }
            activePin = null
            activeSaltBase64 = null
            cachedLocalKey = null
            cachedLocalSalt = null
            cachedRemoteKey = null
            cachedAuthVerifier = null
            authToken = null
            currentPayload = null
            withContext(Dispatchers.IO) {
                storage.deleteAllData()
                KeystoreHelper.clearAll(getApplication())
            }
            _uiState.value = VaultUiState(isSetupComplete = false, isUnlocked = false)
            showToast("Account deleted permanently.")
        }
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
