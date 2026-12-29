package com.onevault.app.security

import com.onevault.app.data.model.EncryptedVaultEnvelope
import com.onevault.app.data.model.VaultPayload
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Zero-knowledge AES-256-GCM encryption engine using PBKDF2-HMAC-SHA256 key derivation.
 * Uses java.util.Base64 (API 26+) so cryptographic logic is testable on standard JVM without mocks.
 */
object CryptoManager {
    private const val PBKDF2_ALGORITHM = "PBKDF2WithHmacSHA256"
    private const val AES_TRANSFORMATION = "AES/GCM/NoPadding"
    private const val PBKDF2_ITERATIONS = 120_000
    private const val KEY_LENGTH_BITS = 256
    private const val GCM_TAG_BITS = 128
    private const val SALT_BYTES = 16
    private const val IV_BYTES = 12

    private val secureRandom = SecureRandom()
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    fun generateSaltBase64(): String {
        val salt = ByteArray(SALT_BYTES).also { secureRandom.nextBytes(it) }
        return Base64.getEncoder().encodeToString(salt)
    }

    fun deriveKey(pin: String, mainGmail: String, salt: ByteArray): SecretKeySpec {
        val normalizedSecret = "${pin.trim()}:${mainGmail.trim().lowercase()}".toCharArray()
        val spec = PBEKeySpec(normalizedSecret, salt, PBKDF2_ITERATIONS, KEY_LENGTH_BITS)
        val factory = SecretKeyFactory.getInstance(PBKDF2_ALGORITHM)
        val encoded = factory.generateSecret(spec).encoded
        return SecretKeySpec(encoded, "AES")
    }

    fun deriveKey(pin: String, mainGmail: String, saltBase64: String): SecretKeySpec =
        deriveKey(pin, mainGmail, Base64.getDecoder().decode(saltBase64))

    fun keyFromBase64(keyBase64: String): SecretKeySpec =
        SecretKeySpec(Base64.getDecoder().decode(keyBase64), "AES")

    fun keyToBase64(key: SecretKeySpec): String =
        Base64.getEncoder().encodeToString(key.encoded)

    fun fastPinDigestBase64(pin: String, saltBase64: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update(Base64.getDecoder().decode(saltBase64))
        digest.update(pin.trim().toByteArray(StandardCharsets.UTF_8))
        return Base64.getEncoder().encodeToString(digest.digest())
    }

    fun deriveAuthVerifier(pin: String, mainGmail: String, saltBase64: String): String {
        val normalizedGmail = mainGmail.trim().lowercase()
        val secret = "auth:${pin.trim()}:$normalizedGmail".toCharArray()
        val salt = Base64.getDecoder().decode(saltBase64)
        val spec = PBEKeySpec(secret, salt, PBKDF2_ITERATIONS, KEY_LENGTH_BITS)
        val factory = SecretKeyFactory.getInstance(PBKDF2_ALGORITHM)
        val encoded = factory.generateSecret(spec).encoded
        return Base64.getEncoder().encodeToString(encoded)
    }

    fun encryptFieldWithKey(plainText: String, key: SecretKeySpec): Pair<String, String> {
        if (plainText.isEmpty()) return "" to ""
        val iv = ByteArray(IV_BYTES).also { secureRandom.nextBytes(it) }
        val cipher = Cipher.getInstance(AES_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        val cipherBytes = cipher.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
        val encoder = Base64.getEncoder()
        return encoder.encodeToString(cipherBytes) to encoder.encodeToString(iv)
    }

    fun decryptFieldWithKey(cipherText: String, ivBase64: String, key: SecretKeySpec): String {
        if (cipherText.isBlank() || ivBase64.isBlank()) return ""
        val decoder = Base64.getDecoder()
        val cipher = Cipher.getInstance(AES_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, decoder.decode(ivBase64)))
        val plainBytes = cipher.doFinal(decoder.decode(cipherText))
        return String(plainBytes, StandardCharsets.UTF_8)
    }

    fun encryptVaultWithKey(
        payload: VaultPayload,
        key: SecretKeySpec,
        salt: ByteArray
    ): EncryptedVaultEnvelope {
        val iv = ByteArray(IV_BYTES).also { secureRandom.nextBytes(it) }
        val plainBytes = json.encodeToString(payload).toByteArray(StandardCharsets.UTF_8)
        val cipher = Cipher.getInstance(AES_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        val cipherBytes = cipher.doFinal(plainBytes)

        val encoder = Base64.getEncoder()
        return EncryptedVaultEnvelope(
            version = 1,
            mainGmail = payload.mainGmail.trim().lowercase(),
            saltBase64 = encoder.encodeToString(salt),
            ivBase64 = encoder.encodeToString(iv),
            cipherTextBase64 = encoder.encodeToString(cipherBytes),
            updatedAtMillis = payload.updatedAtMillis
        )
    }

    fun decryptVaultWithKey(envelope: EncryptedVaultEnvelope, key: SecretKeySpec): VaultPayload {
        val decoder = Base64.getDecoder()
        val iv = decoder.decode(envelope.ivBase64)
        val cipherBytes = decoder.decode(envelope.cipherTextBase64)
        val cipher = Cipher.getInstance(AES_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        val plainBytes = cipher.doFinal(cipherBytes)
        return json.decodeFromString(String(plainBytes, StandardCharsets.UTF_8))
    }

    fun encryptVault(
        payload: VaultPayload,
        pin: String,
        existingSalt: ByteArray? = null
    ): EncryptedVaultEnvelope {
        val salt = existingSalt ?: ByteArray(SALT_BYTES).also { secureRandom.nextBytes(it) }
        val key = deriveKey(pin, payload.mainGmail, salt)
        return encryptVaultWithKey(payload, key, salt)
    }

    fun decryptVault(envelope: EncryptedVaultEnvelope, pin: String): VaultPayload {
        val salt = Base64.getDecoder().decode(envelope.saltBase64)
        val key = deriveKey(pin, envelope.mainGmail, salt)
        return decryptVaultWithKey(envelope, key)
    }

    fun generateStrongPassword(length: Int = 14): String {
        val upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
        val lower = "abcdefghijkmnopqrstuvwxyz"
        val digits = "23456789"
        val symbols = "@#&*!$"
        val all = upper + lower + digits + symbols

        val chars = mutableListOf(
            upper[secureRandom.nextInt(upper.length)],
            lower[secureRandom.nextInt(lower.length)],
            digits[secureRandom.nextInt(digits.length)],
            symbols[secureRandom.nextInt(symbols.length)]
        )
        while (chars.size < length.coerceAtLeast(8)) {
            chars.add(all[secureRandom.nextInt(all.length)])
        }
        chars.shuffle(secureRandom)
        return chars.joinToString("")
    }

    fun generateEasyPassphrase(): String {
        val words = listOf(
            "Mango", "River", "Tiger", "Cloud", "Lotus", "Metro",
            "Solar", "Spice", "Pearl", "Cedar", "Orbit", "Spark"
        )
        val symbols = listOf("@", "#", "!", "&")
        val w1 = words[secureRandom.nextInt(words.size)]
        val w2 = words[secureRandom.nextInt(words.size)]
        val num = 100 + secureRandom.nextInt(899)
        val sym = symbols[secureRandom.nextInt(symbols.size)]
        return "$w1-$w2-$num$sym"
    }
}