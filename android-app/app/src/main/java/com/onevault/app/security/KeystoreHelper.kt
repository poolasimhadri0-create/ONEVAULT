package com.onevault.app.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.security.MessageDigest
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@Serializable
data class QuickUnlockRecord(
    val mainGmail: String,
    val pinCheckSaltBase64: String,
    val pinDigestBase64: String,
    val localSaltBase64: String,
    val localKeyBase64: String,
    val remoteSaltBase64: String = "",
    val remoteKeyBase64: String = "",
    val authVerifier: String = ""
)

/**
 * Wraps the user's unlock PIN and derived AES keys inside Android hardware-backed Keystore
 * so both PIN and Biometric unlocks open the vault in <30ms without re-running 120k PBKDF2 rounds.
 */
object KeystoreHelper {
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
    private const val KEY_ALIAS = "OneVaultBiometricPinKey"
    private const val PREFS_NAME = "onevault_keystore_prefs"
    private const val KEY_WRAPPED_PIN = "wrapped_pin"
    private const val KEY_WRAPPED_IV = "wrapped_iv"
    private const val KEY_QUICK_BLOB = "wrapped_quick_blob"
    private const val KEY_QUICK_IV = "wrapped_quick_iv"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    fun storePinForBiometric(context: Context, pin: String) {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val encrypted = cipher.doFinal(pin.toByteArray(StandardCharsets.UTF_8))

        val encoder = Base64.getEncoder()
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_WRAPPED_PIN, encoder.encodeToString(encrypted))
            .putString(KEY_WRAPPED_IV, encoder.encodeToString(cipher.iv))
            .apply()
    }

    fun readPinAfterBiometric(context: Context): String? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val wrapped = prefs.getString(KEY_WRAPPED_PIN, null) ?: return null
        val ivStr = prefs.getString(KEY_WRAPPED_IV, null) ?: return null

        return runCatching {
            val decoder = Base64.getDecoder()
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(
                Cipher.DECRYPT_MODE,
                getOrCreateKey(),
                GCMParameterSpec(128, decoder.decode(ivStr))
            )
            val plain = cipher.doFinal(decoder.decode(wrapped))
            String(plain, StandardCharsets.UTF_8)
        }.getOrNull()
    }

    fun storeQuickUnlock(context: Context, record: QuickUnlockRecord) {
        runCatching {
            val raw = json.encodeToString(record).toByteArray(StandardCharsets.UTF_8)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
            val encrypted = cipher.doFinal(raw)
            val encoder = Base64.getEncoder()
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_QUICK_BLOB, encoder.encodeToString(encrypted))
                .putString(KEY_QUICK_IV, encoder.encodeToString(cipher.iv))
                .apply()
        }
    }

    fun loadQuickUnlock(context: Context): QuickUnlockRecord? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val blob = prefs.getString(KEY_QUICK_BLOB, null) ?: return null
        val ivStr = prefs.getString(KEY_QUICK_IV, null) ?: return null
        return runCatching {
            val decoder = Base64.getDecoder()
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(
                Cipher.DECRYPT_MODE,
                getOrCreateKey(),
                GCMParameterSpec(128, decoder.decode(ivStr))
            )
            val plain = cipher.doFinal(decoder.decode(blob))
            json.decodeFromString<QuickUnlockRecord>(String(plain, StandardCharsets.UTF_8))
        }.getOrNull()
    }

    fun verifyQuickUnlock(record: QuickUnlockRecord, pin: String): Boolean {
        val candidate = CryptoManager.fastPinDigestBase64(pin, record.pinCheckSaltBase64)
        return MessageDigest.isEqual(
            candidate.toByteArray(StandardCharsets.UTF_8),
            record.pinDigestBase64.toByteArray(StandardCharsets.UTF_8)
        )
    }

    fun clearBiometricPin(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_WRAPPED_PIN)
            .remove(KEY_WRAPPED_IV)
            .apply()
    }

    fun clearAll(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply()
    }
}