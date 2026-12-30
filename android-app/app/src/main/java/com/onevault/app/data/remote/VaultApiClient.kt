package com.onevault.app.data.remote

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

@Serializable
data class SaltResponseDto(
    val exists: Boolean,
    @SerialName("main_gmail") val mainGmail: String = "",
    @SerialName("salt_base64") val saltBase64: String? = null,
    @SerialName("has_phone") val hasPhone: Boolean = false,
    @SerialName("masked_phone") val maskedPhone: String? = null
)

@Serializable
data class OtpRequestDto(
    val purpose: String,
    val channel: String,
    @SerialName("main_gmail") val mainGmail: String? = null,
    @SerialName("phone_number") val phoneNumber: String? = null,
    @SerialName("auth_verifier") val authVerifier: String? = null
)

@Serializable
data class OtpChallengeResponseDto(
    @SerialName("challenge_id") val challengeId: String? = null,
    val purpose: String,
    val channel: String,
    @SerialName("main_gmail") val mainGmail: String,
    @SerialName("masked_phone") val maskedPhone: String? = null,
    @SerialName("normalized_phone") val normalizedPhone: String? = null,
    @SerialName("expires_in_seconds") val expiresInSeconds: Int = 300,
    val delivery: String = "",
    @SerialName("dev_otp") val devOtp: String? = null
)

@Serializable
data class SetupRequestDto(
    @SerialName("main_gmail") val mainGmail: String,
    @SerialName("phone_number") val phoneNumber: String? = null,
    @SerialName("auth_verifier") val authVerifier: String,
    @SerialName("salt_base64") val saltBase64: String,
    @SerialName("otp_challenge_id") val otpChallengeId: String? = null,
    @SerialName("otp_code") val otpCode: String? = null
)

@Serializable
data class LoginRequestDto(
    @SerialName("main_gmail") val mainGmail: String,
    @SerialName("auth_verifier") val authVerifier: String,
    @SerialName("phone_number") val phoneNumber: String? = null,
    @SerialName("otp_challenge_id") val otpChallengeId: String? = null,
    @SerialName("otp_code") val otpCode: String? = null,
    @SerialName("device_trust_token") val deviceTrustToken: String? = null
)

@Serializable
data class AuthResponseDto(
    @SerialName("access_token") val accessToken: String,
    @SerialName("device_trust_token") val deviceTrustToken: String,
    @SerialName("main_gmail") val mainGmail: String,
    @SerialName("phone_number") val phoneNumber: String? = null,
    @SerialName("salt_base64") val saltBase64: String
)

@Serializable
data class PasswordHistoryDto(
    val id: String,
    @SerialName("encrypted_password") val encryptedPassword: String,
    @SerialName("password_iv") val passwordIv: String,
    @SerialName("changed_at_ms") val changedAtMs: Long
)

@Serializable
data class AccountUpsertDto(
    val id: String? = null,
    @SerialName("app_name") val appName: String,
    val category: String = "Other",
    val gmail: String,
    val username: String = "",
    @SerialName("encrypted_password") val encryptedPassword: String,
    @SerialName("password_iv") val passwordIv: String,
    @SerialName("encrypted_notes") val encryptedNotes: String = "",
    @SerialName("notes_iv") val notesIv: String = "",
    @SerialName("created_at_ms") val createdAtMs: Long? = null,
    @SerialName("updated_at_ms") val updatedAtMs: Long? = null
)

@Serializable
data class AccountOutDto(
    val id: String,
    @SerialName("app_name") val appName: String,
    val category: String,
    val gmail: String,
    val username: String = "",
    @SerialName("encrypted_password") val encryptedPassword: String,
    @SerialName("password_iv") val passwordIv: String,
    @SerialName("encrypted_notes") val encryptedNotes: String = "",
    @SerialName("notes_iv") val notesIv: String = "",
    @SerialName("created_at_ms") val createdAtMs: Long,
    @SerialName("updated_at_ms") val updatedAtMs: Long,
    val history: List<PasswordHistoryDto> = emptyList()
)

@Serializable
data class BulkImportRequestDto(
    val accounts: List<AccountUpsertDto>
)

@Serializable
data class ChangePinHistoryDto(
    val id: String,
    @SerialName("encrypted_password") val encryptedPassword: String,
    @SerialName("password_iv") val passwordIv: String,
    @SerialName("changed_at_ms") val changedAtMs: Long
)

@Serializable
data class ChangePinAccountDto(
    val id: String,
    @SerialName("encrypted_password") val encryptedPassword: String,
    @SerialName("password_iv") val passwordIv: String,
    @SerialName("encrypted_notes") val encryptedNotes: String = "",
    @SerialName("notes_iv") val notesIv: String = "",
    val history: List<ChangePinHistoryDto> = emptyList()
)

@Serializable
data class ChangePinRequestDto(
    @SerialName("current_auth_verifier") val currentAuthVerifier: String,
    @SerialName("new_auth_verifier") val newAuthVerifier: String,
    @SerialName("new_salt_base64") val newSaltBase64: String,
    val accounts: List<ChangePinAccountDto> = emptyList()
)

@Serializable
data class HealthResponseDto(
    val status: String,
    val database: String
)

@Serializable
private data class ErrorDetailDto(
    val detail: String? = null
)

class ApiException(message: String, val statusCode: Int = 0) : IOException(message)

object VaultApiClient {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        explicitNulls = false
    }

    private fun cleanBase(baseUrl: String): String =
        baseUrl.trim().ifBlank { "http://16.176.133.45" }.trimEnd('/')

    private fun enc(value: String): String =
        URLEncoder.encode(value, StandardCharsets.UTF_8.name())

    private fun requestRaw(
        baseUrl: String,
        path: String,
        method: String = "GET",
        token: String? = null,
        bodyJson: String? = null
    ): String {
        val url = URL("${cleanBase(baseUrl)}$path")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 10_000
            readTimeout = 20_000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Accept", "application/json")
            if (!token.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $token")
            }
            if (bodyJson != null) {
                doOutput = true
            }
        }
        try {
            if (bodyJson != null) {
                conn.outputStream.use { out ->
                    out.write(bodyJson.toByteArray(StandardCharsets.UTF_8))
                }
            }
            val code = conn.responseCode
            if (code == 204) return ""
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val detail = runCatching { json.decodeFromString<ErrorDetailDto>(text).detail }.getOrNull()
                throw ApiException(detail ?: "Server error ($code)", code)
            }
            return text
        } finally {
            conn.disconnect()
        }
    }

    fun health(baseUrl: String): HealthResponseDto {
        val raw = requestRaw(baseUrl, "/api/health")
        return json.decodeFromString(raw)
    }

    fun getSalt(baseUrl: String, mainGmail: String? = null, phoneNumber: String? = null): SaltResponseDto {
        val query = when {
            !mainGmail.isNullOrBlank() -> "main_gmail=${enc(mainGmail.trim().lowercase())}"
            !phoneNumber.isNullOrBlank() -> "phone_number=${enc(phoneNumber.trim())}"
            else -> throw ApiException("Enter Gmail or Mobile Number.")
        }
        val raw = requestRaw(baseUrl, "/api/auth/salt?$query")
        return json.decodeFromString(raw)
    }

    fun requestOtp(baseUrl: String, body: OtpRequestDto): OtpChallengeResponseDto {
        val raw = requestRaw(baseUrl, "/api/auth/otp/request", method = "POST", bodyJson = json.encodeToString(body))
        return json.decodeFromString(raw)
    }

    fun setup(baseUrl: String, body: SetupRequestDto): AuthResponseDto {
        val raw = requestRaw(baseUrl, "/api/auth/setup", method = "POST", bodyJson = json.encodeToString(body))
        return json.decodeFromString(raw)
    }

    fun login(baseUrl: String, body: LoginRequestDto): AuthResponseDto {
        val raw = requestRaw(baseUrl, "/api/auth/login", method = "POST", bodyJson = json.encodeToString(body))
        return json.decodeFromString(raw)
    }

    fun listAccounts(baseUrl: String, token: String): List<AccountOutDto> {
        val raw = requestRaw(baseUrl, "/api/accounts", token = token)
        return json.decodeFromString(raw)
    }

    fun createAccount(baseUrl: String, token: String, body: AccountUpsertDto): AccountOutDto {
        val raw = requestRaw(baseUrl, "/api/accounts", method = "POST", token = token, bodyJson = json.encodeToString(body))
        return json.decodeFromString(raw)
    }

    fun updateAccount(baseUrl: String, token: String, accountId: String, body: AccountUpsertDto): AccountOutDto {
        val raw = requestRaw(
            baseUrl,
            "/api/accounts/${enc(accountId)}",
            method = "PUT",
            token = token,
            bodyJson = json.encodeToString(body)
        )
        return json.decodeFromString(raw)
    }

    fun deleteAccount(baseUrl: String, token: String, accountId: String) {
        requestRaw(baseUrl, "/api/accounts/${enc(accountId)}", method = "DELETE", token = token)
    }

    fun deleteHistoryEntry(baseUrl: String, token: String, accountId: String, historyId: String) {
        requestRaw(
            baseUrl,
            "/api/accounts/${enc(accountId)}/history/${enc(historyId)}",
            method = "DELETE",
            token = token
        )
    }

    fun bulkImport(baseUrl: String, token: String, accounts: List<AccountUpsertDto>): List<AccountOutDto> {
        val raw = requestRaw(
            baseUrl,
            "/api/accounts/import",
            method = "POST",
            token = token,
            bodyJson = json.encodeToString(BulkImportRequestDto(accounts))
        )
        return json.decodeFromString(raw)
    }

    fun changePin(baseUrl: String, token: String, body: ChangePinRequestDto): AuthResponseDto {
        val raw = requestRaw(baseUrl, "/api/auth/pin", method = "PUT", token = token, bodyJson = json.encodeToString(body))
        return json.decodeFromString(raw)
    }

    fun deleteVaultAccount(baseUrl: String, token: String) {
        requestRaw(baseUrl, "/api/auth/account", method = "DELETE", token = token)
    }
}
