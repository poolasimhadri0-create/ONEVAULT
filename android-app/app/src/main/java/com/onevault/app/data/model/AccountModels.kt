package com.onevault.app.data.model

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable
enum class AccountCategory(val label: String) {
    GMAIL("Gmail"),
    SOCIAL("Social"),
    SHOPPING("Shopping"),
    BANKING("Banking"),
    WORK("Work"),
    OTHER("Other")
}

@Serializable
data class PasswordHistoryEntry(
    val id: String = "",
    val password: String,
    val changedAtMillis: Long
)

@Serializable
data class VaultAccount(
    val id: String = UUID.randomUUID().toString(),
    val appName: String,
    val category: AccountCategory = AccountCategory.OTHER,
    val gmail: String,
    val username: String = "",
    val password: String,
    val notes: String = "",
    val packageName: String = "",
    val createdAtMillis: Long = System.currentTimeMillis(),
    val updatedAtMillis: Long = System.currentTimeMillis(),
    val history: List<PasswordHistoryEntry> = emptyList()
) {
    fun daysSinceUpdate(nowMillis: Long = System.currentTimeMillis()): Int {
        val diff = (nowMillis - updatedAtMillis).coerceAtLeast(0L)
        return (diff / (1000L * 60L * 60L * 24L)).toInt()
    }

    fun isStale(nowMillis: Long = System.currentTimeMillis()): Boolean =
        daysSinceUpdate(nowMillis) >= 30
}

@Serializable
data class VaultPayload(
    val mainGmail: String,
    val accounts: List<VaultAccount> = emptyList(),
    val updatedAtMillis: Long = System.currentTimeMillis()
)

@Serializable
data class EncryptedVaultEnvelope(
    val version: Int = 1,
    val mainGmail: String,
    val saltBase64: String,
    val ivBase64: String,
    val cipherTextBase64: String,
    val updatedAtMillis: Long = System.currentTimeMillis()
)

@Serializable
data class VaultMetaConfig(
    val isSetupComplete: Boolean = false,
    val mainGmail: String = "",
    val phoneNumber: String = "",
    val saltBase64: String = "",
    val deviceTrustToken: String = "",
    val biometricEnabled: Boolean = true,
    val autoLockSeconds: Int = 60,
    val backendBaseUrl: String = "http://16.176.133.45"
)
