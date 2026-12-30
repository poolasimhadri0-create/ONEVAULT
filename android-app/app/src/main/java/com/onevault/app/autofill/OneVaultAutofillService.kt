package com.onevault.app.autofill

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.service.autofill.AutofillService
import android.service.autofill.Dataset
import android.service.autofill.FillCallback
import android.service.autofill.FillRequest
import android.service.autofill.FillResponse
import android.service.autofill.SaveCallback
import android.service.autofill.SaveInfo
import android.service.autofill.SaveRequest
import android.widget.RemoteViews
import android.widget.Toast
import androidx.core.app.NotificationCompat
import com.onevault.app.MainActivity
import com.onevault.app.R
import com.onevault.app.data.VaultDomain
import com.onevault.app.data.local.VaultStorage
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.data.remote.AccountUpsertDto
import com.onevault.app.data.remote.LoginRequestDto
import com.onevault.app.data.remote.VaultApiClient
import com.onevault.app.security.CryptoManager
import com.onevault.app.security.KeystoreHelper
import java.util.Base64
import javax.crypto.spec.SecretKeySpec

class OneVaultAutofillService : AutofillService() {

    override fun onFillRequest(
        request: FillRequest,
        cancellationSignal: CancellationSignal,
        callback: FillCallback
    ) {
        val structures = request.fillContexts.mapNotNull { it.structure }
        if (structures.isEmpty()) {
            callback.onSuccess(null)
            return
        }

        val parsed = AutofillStructureParser.parseAll(structures)
        if (!parsed.hasAnyField || AutofillMatcher.isBlockedBankingSiteOrApp(parsed.packageName, parsed.webDomain)) {
            callback.onSuccess(null)
            return
        }

        val appLabel = AutofillMatcher.resolveAppName(parsed.packageName, parsed.webDomain, applicationContext)
        val responseBuilder = FillResponse.Builder()

        // Attach SaveInfo when a password field is present (including multi-step flows like Instagram/Facebook)
        val requiredIds = when {
            parsed.passwordId != null -> arrayOf(parsed.passwordId)
            parsed.usernameId != null -> arrayOf(parsed.usernameId)
            else -> emptyArray()
        }
        if (requiredIds.isNotEmpty()) {
            var saveType = 0
            if (parsed.passwordId != null) saveType = saveType or SaveInfo.SAVE_DATA_TYPE_PASSWORD
            if (parsed.usernameId != null) saveType = saveType or SaveInfo.SAVE_DATA_TYPE_USERNAME
            if (saveType == 0) saveType = SaveInfo.SAVE_DATA_TYPE_GENERIC

            val saveInfoBuilder = SaveInfo.Builder(saveType, requiredIds)
                .setFlags(SaveInfo.FLAG_SAVE_ON_ALL_VIEWS_INVISIBLE)
            if (parsed.passwordId != null && parsed.usernameId != null) {
                saveInfoBuilder.setOptionalIds(arrayOf(parsed.usernameId))
            }
            responseBuilder.setSaveInfo(saveInfoBuilder.build())
        }

        val storage = VaultStorage(applicationContext)
        if (storage.hasVault()) {
            val presentation = RemoteViews(packageName, R.layout.autofill_suggestion_item).apply {
                setTextViewText(R.id.autofill_title, "OneVault • $appLabel")
                setTextViewText(R.id.autofill_subtitle, "Tap to fill saved $appLabel login")
            }

            val authIntent = Intent(this, AutofillAuthActivity::class.java).apply {
                putExtra(AutofillAuthActivity.EXTRA_USERNAME_ID, parsed.usernameId)
                putExtra(AutofillAuthActivity.EXTRA_PASSWORD_ID, parsed.passwordId)
                putExtra(AutofillAuthActivity.EXTRA_PACKAGE_NAME, parsed.packageName)
                putExtra(AutofillAuthActivity.EXTRA_WEB_DOMAIN, parsed.webDomain)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            val pendingIntent = PendingIntent.getActivity(this, 1001, authIntent, flags)

            val datasetBuilder = Dataset.Builder(presentation)
                .setAuthentication(pendingIntent.intentSender)
            parsed.usernameId?.let { datasetBuilder.setValue(it, null) }
            parsed.passwordId?.let { datasetBuilder.setValue(it, null) }
            responseBuilder.addDataset(datasetBuilder.build())
        }

        callback.onSuccess(responseBuilder.build())
    }

    override fun onSaveRequest(request: SaveRequest, callback: SaveCallback) {
        val structures = request.fillContexts.mapNotNull { it.structure }
        if (structures.isEmpty()) {
            callback.onSuccess()
            return
        }

        val parsed = AutofillStructureParser.parseAll(structures)
        if (!parsed.hasSaveableCredentials) {
            callback.onSuccess()
            return
        }

        val appName = AutofillMatcher.resolveAppName(parsed.packageName, parsed.webDomain, applicationContext)
        val category = AutofillMatcher.resolveCategory(parsed.packageName, parsed.webDomain)
        if (AutofillMatcher.isBlockedBankingSiteOrApp(parsed.packageName, parsed.webDomain, appName, category)) {
            callback.onSuccess()
            return
        }
        val storage = VaultStorage(applicationContext)
        val envelope = storage.loadEnvelope()
        val meta = storage.loadMeta()
        val wrappedPin = KeystoreHelper.readPinAfterBiometric(applicationContext)
        val quickRecord = KeystoreHelper.loadQuickUnlock(applicationContext)

        if (envelope != null && (quickRecord != null || wrappedPin != null)) {
            val saved = runCatching {
                val localKey: SecretKeySpec
                val localSalt: ByteArray
                if (quickRecord != null && quickRecord.localSaltBase64 == envelope.saltBase64) {
                    localKey = CryptoManager.keyFromBase64(quickRecord.localKeyBase64)
                    localSalt = Base64.getDecoder().decode(envelope.saltBase64)
                } else {
                    localSalt = Base64.getDecoder().decode(envelope.saltBase64)
                    localKey = CryptoManager.deriveKey(wrappedPin!!, envelope.mainGmail, localSalt)
                }

                val payload = CryptoManager.decryptVaultWithKey(envelope, localKey)
                val userInput = parsed.usernameValue.trim()
                val existing = AutofillMatcher.findMatchingAccounts(payload.accounts, parsed.packageName, parsed.webDomain)
                    .firstOrNull {
                        it.appName.equals(appName, ignoreCase = true) &&
                            (userInput.isBlank() ||
                                it.username.equals(userInput, ignoreCase = true) ||
                                it.gmail.equals(userInput, ignoreCase = true))
                    }

                val inferredGmail = if ("@" in userInput) userInput else existing?.gmail ?: payload.mainGmail
                val incoming = VaultAccount(
                    id = existing?.id ?: java.util.UUID.randomUUID().toString(),
                    appName = existing?.appName ?: appName,
                    category = existing?.category ?: category,
                    gmail = inferredGmail,
                    username = userInput.ifBlank { existing?.username.orEmpty() },
                    password = parsed.passwordValue.ifBlank { existing?.password.orEmpty() },
                    notes = existing?.notes ?: listOfNotNull(parsed.webDomain, parsed.packageName).joinToString(" • "),
                    packageName = parsed.packageName.orEmpty().ifBlank { existing?.packageName.orEmpty() }
                )

                val updatedPayload = VaultDomain.upsertAccount(payload, incoming)
                storage.saveEnvelope(CryptoManager.encryptVaultWithKey(updatedPayload, localKey, localSalt))
                incoming to (existing != null)
            }

            if (saved.isSuccess) {
                val (savedAccount, isEdit) = saved.getOrThrow()
                if (meta.deviceTrustToken.isNotBlank() && meta.saltBase64.isNotBlank() && meta.mainGmail.isNotBlank()) {
                    Thread {
                        runCatching {
                            val verifier = quickRecord?.authVerifier?.takeIf { it.isNotBlank() }
                                ?: wrappedPin?.let { CryptoManager.deriveAuthVerifier(it, meta.mainGmail, meta.saltBase64) }
                                ?: return@runCatching
                            val auth = VaultApiClient.login(
                                meta.backendBaseUrl,
                                LoginRequestDto(
                                    mainGmail = meta.mainGmail,
                                    authVerifier = verifier,
                                    deviceTrustToken = meta.deviceTrustToken
                                )
                            )
                            val key = quickRecord?.remoteKeyBase64
                                ?.takeIf { it.isNotBlank() && auth.saltBase64 == quickRecord.remoteSaltBase64 }
                                ?.let { CryptoManager.keyFromBase64(it) }
                                ?: wrappedPin?.let { CryptoManager.deriveKey(it, meta.mainGmail, auth.saltBase64) }
                                ?: return@runCatching

                            val (encPass, passIv) = CryptoManager.encryptFieldWithKey(savedAccount.password, key)
                            val (encNotes, notesIv) = CryptoManager.encryptFieldWithKey(savedAccount.notes, key)
                            val dto = AccountUpsertDto(
                                id = savedAccount.id,
                                appName = savedAccount.appName,
                                category = savedAccount.category.label,
                                gmail = savedAccount.gmail,
                                username = savedAccount.username,
                                encryptedPassword = encPass,
                                passwordIv = passIv,
                                encryptedNotes = encNotes,
                                notesIv = notesIv,
                                createdAtMs = savedAccount.createdAtMillis,
                                updatedAtMs = savedAccount.updatedAtMillis
                            )
                            if (isEdit) {
                                VaultApiClient.updateAccount(meta.backendBaseUrl, auth.accessToken, savedAccount.id, dto)
                            } else {
                                VaultApiClient.createAccount(meta.backendBaseUrl, auth.accessToken, dto)
                            }
                        }
                    }.start()
                }

                showSavedConfirmation(appName, savedAccount.username.ifBlank { savedAccount.gmail })
                callback.onSuccess()
                return
            }
        }

        // Fallback: open OneVault Save confirmation screen if Keystore keys aren't initialized yet
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val saveIntent = Intent(this, AutofillAuthActivity::class.java).apply {
                putExtra(AutofillAuthActivity.EXTRA_SAVE_MODE, true)
                putExtra(AutofillAuthActivity.EXTRA_SAVE_USERNAME, parsed.usernameValue)
                putExtra(AutofillAuthActivity.EXTRA_SAVE_PASSWORD, parsed.passwordValue)
                putExtra(AutofillAuthActivity.EXTRA_PACKAGE_NAME, parsed.packageName)
                putExtra(AutofillAuthActivity.EXTRA_WEB_DOMAIN, parsed.webDomain)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            val pendingIntent = PendingIntent.getActivity(this, 1002, saveIntent, flags)
            callback.onSuccess(pendingIntent.intentSender)
        } else {
            callback.onFailure("Open OneVault once to activate auto-save.")
        }
    }

    private fun showSavedConfirmation(appName: String, accountLabel: String) {
        Handler(Looper.getMainLooper()).post {
            Toast.makeText(applicationContext, "Saved $appName to OneVault!", Toast.LENGTH_LONG).show()
        }
        runCatching {
            val mgr = getSystemService(NotificationManager::class.java) ?: return
            val channelId = "onevault_autofill_save"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val ch = NotificationChannel(
                    channelId,
                    "OneVault Auto-Save",
                    NotificationManager.IMPORTANCE_HIGH
                )
                mgr.createNotificationChannel(ch)
            }
            val openIntent = PendingIntent.getActivity(
                this,
                2001,
                Intent(this, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notif = NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentTitle("$appName saved to OneVault")
                .setContentText("$accountLabel encrypted & backed up.")
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(openIntent)
                .build()
            mgr.notify((System.currentTimeMillis() % 10000).toInt(), notif)
        }
    }
}