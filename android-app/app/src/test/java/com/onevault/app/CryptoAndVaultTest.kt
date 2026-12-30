package com.onevault.app

import com.onevault.app.autofill.AutofillMatcher
import com.onevault.app.data.VaultDomain
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.data.model.VaultPayload
import com.onevault.app.security.CryptoManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import javax.crypto.AEADBadTagException

class CryptoAndVaultTest {

    @Test
    fun encryptAndDecryptRoundTrip_preservesAccounts() {
        val payload = VaultPayload(
            mainGmail = "ravi.main@gmail.com",
            accounts = listOf(
                VaultAccount(
                    id = "acc-1",
                    appName = "Instagram",
                    category = AccountCategory.SOCIAL,
                    gmail = "ravi.main@gmail.com",
                    username = "@ravi_k",
                    password = "Insta@2026#Safe"
                )
            ),
            updatedAtMillis = 1_700_000_000_000L
        )

        val envelope = CryptoManager.encryptVault(payload, pin = "1234")
        val decrypted = CryptoManager.decryptVault(envelope, pin = "1234")

        assertEquals("ravi.main@gmail.com", decrypted.mainGmail)
        assertEquals(1, decrypted.accounts.size)
        assertEquals("Insta@2026#Safe", decrypted.accounts.first().password)
    }

    @Test
    fun decryptWithWrongPin_throwsAeadBadTag() {
        val payload = VaultPayload(
            mainGmail = "ravi.main@gmail.com",
            accounts = emptyList()
        )
        val envelope = CryptoManager.encryptVault(payload, pin = "1234")

        try {
            CryptoManager.decryptVault(envelope, pin = "9999")
            fail("Expected AEADBadTagException for wrong PIN")
        } catch (_: AEADBadTagException) {
            // Expected
        }
    }

    @Test
    fun updatingPassword_savesPreviousPasswordToHistory() {
        val initial = VaultAccount(
            id = "insta-1",
            appName = "Instagram",
            category = AccountCategory.SOCIAL,
            gmail = "ravi.main@gmail.com",
            username = "@ravi",
            password = "OldPassword@1",
            createdAtMillis = 1000L,
            updatedAtMillis = 1000L
        )
        val vault0 = VaultPayload(mainGmail = "ravi.main@gmail.com", accounts = listOf(initial))

        val vault1 = VaultDomain.upsertAccount(
            current = vault0,
            incoming = initial.copy(password = "NewPassword@2"),
            nowMillis = 5000L
        )

        val updated = vault1.accounts.first()
        assertEquals("NewPassword@2", updated.password)
        assertEquals(1, updated.history.size)
        assertEquals("OldPassword@1", updated.history.first().password)
        assertEquals(5000L, updated.history.first().changedAtMillis)

        // Updating only notes must not add duplicate history
        val vault2 = VaultDomain.upsertAccount(
            current = vault1,
            incoming = updated.copy(notes = "Added 2FA"),
            nowMillis = 6000L
        )
        assertEquals(1, vault2.accounts.first().history.size)
    }

    @Test
    fun filterAccounts_supportsGmailAndStaleFiltering() {
        val now = 40L * 24L * 60L * 60L * 1000L
        val staleAcc = VaultAccount(
            id = "1",
            appName = "Flipkart",
            category = AccountCategory.SHOPPING,
            gmail = "shop@gmail.com",
            password = "SamePass@1",
            updatedAtMillis = 0L
        )
        val freshAcc = VaultAccount(
            id = "2",
            appName = "HDFC",
            category = AccountCategory.BANKING,
            gmail = "main@gmail.com",
            password = "SamePass@1",
            updatedAtMillis = now - 5L * 24L * 60L * 60L * 1000L
        )
        val all = listOf(staleAcc, freshAcc)

        assertEquals(1, VaultDomain.filterAccounts(all, "", "shop@gmail.com", null, false, now).size)
        assertEquals(1, VaultDomain.filterAccounts(all, "", null, null, true, now).size)
        assertEquals(2, VaultDomain.reusedPasswordCount(all))

        val generated = CryptoManager.generateStrongPassword(14)
        assertTrue(generated.length == 14)
        assertNotEquals(generated, CryptoManager.generateEasyPassphrase())
    }

    @Test
    fun autofillMatcher_resolvesFriendlyAppAndMatchesAccounts() {
        assertEquals("Instagram", AutofillMatcher.resolveAppName("com.instagram.android", null))
        assertEquals("Facebook", AutofillMatcher.resolveAppName("com.facebook.katana", null))
        assertEquals("Flipkart", AutofillMatcher.resolveAppName(null, "www.flipkart.com"))
        assertEquals(
            "com.facebook.katana",
            AutofillMatcher.resolvePackageForAccount(
                VaultAccount(appName = "Facebook", gmail = "a@gmail.com", password = "p")
            )
        )
        assertEquals(AccountCategory.BANKING, AutofillMatcher.resolveCategory("com.snapwork.hdfc", null))
        assertTrue(AutofillMatcher.isBlockedBankingSiteOrApp("com.snapwork.hdfc", null))
        assertTrue(AutofillMatcher.isBlockedBankingSiteOrApp("com.android.chrome", "netbanking.hdfcbank.com"))
        assertTrue(AutofillMatcher.isBlockedBankingSiteOrApp(null, null, "SBI YONO", AccountCategory.OTHER))
        assertFalse(AutofillMatcher.isBlockedBankingSiteOrApp("com.instagram.android", "www.instagram.com", "Instagram", AccountCategory.SOCIAL))
        assertFalse(AutofillMatcher.isBlockedBankingSiteOrApp("com.android.chrome", "discord.com", "Discord", AccountCategory.SOCIAL))

        val accounts = listOf(
            VaultAccount(id = "1", appName = "Instagram", gmail = "a@gmail.com", password = "p1"),
            VaultAccount(id = "2", appName = "Flipkart", gmail = "a@gmail.com", password = "p2")
        )
        val matched = AutofillMatcher.findMatchingAccounts(accounts, "com.instagram.android", null)
        assertEquals(1, matched.size)
        assertEquals("Instagram", matched.first().appName)
    }

    @Test
    fun fieldEncryptionAndAuthVerifier_workCrossPlatform() {
        val saltB64 = CryptoManager.generateSaltBase64()
        val key = CryptoManager.deriveKey("1234", "Ravi@gmail.com", saltB64)
        val (cipher, iv) = CryptoManager.encryptFieldWithKey("Secret@2026", key)
        val plain = CryptoManager.decryptFieldWithKey(cipher, iv, key)
        assertEquals("Secret@2026", plain)

        val v1 = CryptoManager.deriveAuthVerifier("1234", "Ravi@gmail.com", saltB64)
        val v2 = CryptoManager.deriveAuthVerifier("1234", "ravi@gmail.com", saltB64)
        assertEquals(v1, v2)
        assertTrue(v1.length >= 16)
    }

    @Test
    fun fastKeyCacheAndPinDigest_encryptDecryptRoundTrip() {
        val saltB64 = CryptoManager.generateSaltBase64()
        val saltBytes = java.util.Base64.getDecoder().decode(saltB64)
        val payload = VaultPayload(
            mainGmail = "fast@gmail.com",
            accounts = listOf(VaultAccount(appName = "Instagram", gmail = "fast@gmail.com", password = "Pass@123"))
        )
        val key = CryptoManager.deriveKey("4321", payload.mainGmail, saltBytes)
        val keyCopy = CryptoManager.keyFromBase64(CryptoManager.keyToBase64(key))
        val envelope = CryptoManager.encryptVaultWithKey(payload, keyCopy, saltBytes)
        val decrypted = CryptoManager.decryptVaultWithKey(envelope, keyCopy)
        assertEquals(payload.accounts, decrypted.accounts)

        val digest1 = CryptoManager.fastPinDigestBase64("4321", saltB64)
        val digest2 = CryptoManager.fastPinDigestBase64("4321", saltB64)
        val digestWrong = CryptoManager.fastPinDigestBase64("9999", saltB64)
        assertEquals(digest1, digest2)
        assertNotEquals(digest1, digestWrong)
    }
}
