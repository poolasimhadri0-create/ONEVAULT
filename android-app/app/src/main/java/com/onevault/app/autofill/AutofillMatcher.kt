package com.onevault.app.autofill

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.view.autofill.AutofillManager
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.VaultAccount

object AutofillMatcher {

    private val knownPackages = mapOf(
        "com.instagram.android" to ("Instagram" to AccountCategory.SOCIAL),
        "com.facebook.katana" to ("Facebook" to AccountCategory.SOCIAL),
        "com.whatsapp" to ("WhatsApp" to AccountCategory.SOCIAL),
        "com.snapchat.android" to ("Snapchat" to AccountCategory.SOCIAL),
        "com.twitter.android" to ("X (Twitter)" to AccountCategory.SOCIAL),
        "com.flipkart.android" to ("Flipkart" to AccountCategory.SHOPPING),
        "in.amazon.mShop.android.shopping" to ("Amazon" to AccountCategory.SHOPPING),
        "com.amazon.mShop.android.shopping" to ("Amazon" to AccountCategory.SHOPPING),
        "com.google.android.gm" to ("Gmail" to AccountCategory.GMAIL),
        "com.phonepe.app" to ("PhonePe" to AccountCategory.BANKING),
        "net.one97.paytm" to ("Paytm" to AccountCategory.BANKING),
        "com.google.android.apps.nbu.paisa.user" to ("Google Pay" to AccountCategory.BANKING),
        "com.sbi.lotusintouch" to ("SBI YONO" to AccountCategory.BANKING),
        "com.snapwork.hdfc" to ("HDFC Bank" to AccountCategory.BANKING),
        "com.netflix.mediaclient" to ("Netflix" to AccountCategory.OTHER)
    )

    fun resolveAppName(packageName: String?, webDomain: String?): String {
        if (!webDomain.isNullOrBlank()) {
            val host = webDomain.lowercase()
                .removePrefix("www.")
                .removePrefix("m.")
                .substringBefore(".")
            if (host.isNotBlank()) {
                return host.replaceFirstChar { it.uppercase() }
            }
        }
        val pkg = packageName?.trim().orEmpty()
        knownPackages[pkg]?.let { return it.first }

        val segments = pkg.split(".")
            .filterNot { it in setOf("com", "org", "net", "in", "io", "app", "android", "mobile", "client") }
        val candidate = segments.lastOrNull().orEmpty().ifBlank { "App Account" }
        return candidate.replaceFirstChar { it.uppercase() }
    }

    fun resolveCategory(packageName: String?, webDomain: String?): AccountCategory {
        knownPackages[packageName.orEmpty()]?.let { return it.second }
        val combined = "${packageName.orEmpty()} ${webDomain.orEmpty()}".lowercase()
        return when {
            "gmail" in combined || "mail" in combined -> AccountCategory.GMAIL
            "insta" in combined || "facebook" in combined || "twitter" in combined -> AccountCategory.SOCIAL
            "amazon" in combined || "flipkart" in combined || "shop" in combined || "myntra" in combined -> AccountCategory.SHOPPING
            "bank" in combined || "hdfc" in combined || "sbi" in combined || "icici" in combined || "pay" in combined -> AccountCategory.BANKING
            "slack" in combined || "zoom" in combined || "teams" in combined -> AccountCategory.WORK
            else -> AccountCategory.OTHER
        }
    }

    fun findMatchingAccounts(
        accounts: List<VaultAccount>,
        packageName: String?,
        webDomain: String?
    ): List<VaultAccount> {
        val targetName = resolveAppName(packageName, webDomain).lowercase()
        val cleanDomain = webDomain?.lowercase()?.removePrefix("www.").orEmpty()
        val exact = accounts.filter { acc ->
            val app = acc.appName.lowercase()
            val notes = acc.notes.lowercase()
            app.contains(targetName) ||
                targetName.contains(app) ||
                (cleanDomain.isNotBlank() && (app.contains(cleanDomain) || notes.contains(cleanDomain)))
        }
        return exact.ifEmpty { accounts }
    }

    fun isAutofillEnabled(context: Context): Boolean =
        context.getSystemService(AutofillManager::class.java)?.hasEnabledAutofillServices() == true

    fun openAutofillSettings(context: Context): Boolean =
        runCatching {
            val intent = Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE).apply {
                data = Uri.parse("package:${context.packageName}")
            }
            context.startActivity(intent)
        }.isSuccess
}
