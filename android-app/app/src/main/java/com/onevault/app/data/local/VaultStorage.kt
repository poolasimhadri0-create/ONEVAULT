package com.onevault.app.data.local

import android.content.Context
import com.onevault.app.data.model.EncryptedVaultEnvelope
import com.onevault.app.data.model.VaultMetaConfig
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File

class VaultStorage(private val context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = false
    }

    private val vaultFile: File
        get() = File(context.filesDir, "onevault_encrypted.vault")

    private val metaFile: File
        get() = File(context.filesDir, "onevault_meta.json")

    fun hasVault(): Boolean = vaultFile.exists()

    fun saveEnvelope(envelope: EncryptedVaultEnvelope) {
        vaultFile.writeText(json.encodeToString(envelope))
    }

    fun deleteAllData() {
        vaultFile.delete()
        metaFile.delete()
    }

    fun loadEnvelope(): EncryptedVaultEnvelope? {
        if (!vaultFile.exists()) return null
        return runCatching {
            json.decodeFromString<EncryptedVaultEnvelope>(vaultFile.readText())
        }.getOrNull()
    }

    fun serializeEnvelope(envelope: EncryptedVaultEnvelope): String =
        json.encodeToString(envelope)

    fun parseEnvelope(rawJson: String): EncryptedVaultEnvelope =
        json.decodeFromString(rawJson)

    fun saveMeta(meta: VaultMetaConfig) {
        metaFile.writeText(json.encodeToString(meta))
    }

    fun loadMeta(): VaultMetaConfig {
        if (!metaFile.exists()) return VaultMetaConfig()
        return runCatching {
            json.decodeFromString<VaultMetaConfig>(metaFile.readText())
        }.getOrDefault(VaultMetaConfig())
    }
}
