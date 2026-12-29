package com.onevault.app.autofill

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
import com.onevault.app.R
import com.onevault.app.data.VaultDomain
import com.onevault.app.data.local.VaultStorage
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.security.CryptoManager
import com.onevault.app.security.KeystoreHelper

class OneVaultAutofillService : AutofillService() {

    override fun onFillRequest(
        request: FillRequest,
        cancellationSignal: CancellationSignal,
        callback: FillCallback
    ) {
        val structure = request.fillContexts.lastOrNull()?.structure
        if (structure == null) {
            callback.onSuccess(null)
            return
        }

        val parsed = AutofillStructureParser.parse(structure)
        if (!parsed.hasAnyField) {
            callback.onSuccess(null)
            return
        }

        val appLabel = AutofillMatcher.resolveAppName(parsed.packageName, parsed.webDomain)
        val responseBuilder = FillResponse.Builder()

        // Always attach SaveInfo so Android shows "Save to OneVault?" when the user creates/updates an account
        val requiredIds = listOfNotNull(parsed.passwordId ?: parsed.usernameId).toTypedArray()
        if (requiredIds.isNotEmpty()) {
            var saveType = 0
            if (parsed.passwordId != null) saveType = saveType or SaveInfo.SAVE_DATA_TYPE_PASSWORD
            if (parsed.usernameId != null) saveType = saveType or SaveInfo.SAVE_DATA_TYPE_USERNAME
            if (saveType == 0) saveType = SaveInfo.SAVE_DATA_TYPE_GENERIC

            val saveInfoBuilder = SaveInfo.Builder(saveType, requiredIds)
            if (parsed.passwordId != null && parsed.usernameId != null) {
                saveInfoBuilder.setOptionalIds(arrayOf(parsed.usernameId))
            }
            responseBuilder.setSaveInfo(saveInfoBuilder.build())
        }

        // If user has a vault set up, offer an unlock chip for filling saved credentials
        val storage = VaultStorage(applicationContext)
        if (storage.hasVault()) {
            val presentation = RemoteViews(packageName, R.layout.autofill_suggestion_item).apply {
                setTextViewText(R.id.autofill_title, "OneVault • $appLabel")
                setTextViewText(R.id.autofill_subtitle, "Tap to unlock & fill saved Gmail / password")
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
        val structure = request.fillContexts.lastOrNull()?.structure
        if (structure == null) {
            callback.onSuccess()
            return
        }

        val parsed = AutofillStructureParser.parse(structure)
        if (!parsed.hasSaveableCredentials) {
            callback.onSuccess()
            return
        }

        val appName = AutofillMatcher.resolveAppName(parsed.packageName, parsed.webDomain)
        val category = AutofillMatcher.resolveCategory(parsed.packageName, parsed.webDomain)
        val storage = VaultStorage(applicationContext)
        val envelope = storage.loadEnvelope()
        val wrappedPin = KeystoreHelper.readPinAfterBiometric(applicationContext)

        if (envelope != null && wrappedPin != null) {
            val saved = runCatching {
                val payload = CryptoManager.decryptVault(envelope, wrappedPin)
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
                    notes = existing?.notes ?: listOfNotNull(parsed.webDomain, parsed.packageName).joinToString(" • ")
                )

                val updatedPayload = VaultDomain.upsertAccount(payload, incoming)
                storage.saveEnvelope(CryptoManager.encryptVault(updatedPayload, wrappedPin))
            }

            if (saved.isSuccess) {
                Handler(Looper.getMainLooper()).post {
                    Toast.makeText(applicationContext, "Saved $appName to OneVault!", Toast.LENGTH_SHORT).show()
                }
                callback.onSuccess()
                return
            }
        }

        // Fallback: open OneVault Save confirmation screen if Keystore PIN isn't unlocked yet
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
            callback.onFailure("Open OneVault and enable Fingerprint Unlock for automatic saving.")
        }
    }
}
