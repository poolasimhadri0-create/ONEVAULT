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
        "com.instagram.lite" to ("Instagram" to AccountCategory.SOCIAL),
        "com.facebook.katana" to ("Facebook" to AccountCategory.SOCIAL),
        "com.facebook.lite" to ("Facebook" to AccountCategory.SOCIAL),
        "com.facebook.orca" to ("Messenger" to AccountCategory.SOCIAL),
        "com.whatsapp" to ("WhatsApp" to AccountCategory.SOCIAL),
        "com.whatsapp.w4b" to ("WhatsApp Business" to AccountCategory.SOCIAL),
        "com.snapchat.android" to ("Snapchat" to AccountCategory.SOCIAL),
        "com.twitter.android" to ("X (Twitter)" to AccountCategory.SOCIAL),
        "org.telegram.messenger" to ("Telegram" to AccountCategory.SOCIAL),
        "com.linkedin.android" to ("LinkedIn" to AccountCategory.WORK),
        "com.discord" to ("Discord" to AccountCategory.SOCIAL),
        "com.google.android.youtube" to ("YouTube" to AccountCategory.OTHER),
        "com.flipkart.android" to ("Flipkart" to AccountCategory.SHOPPING),
        "in.amazon.mShop.android.shopping" to ("Amazon" to AccountCategory.SHOPPING),
        "com.amazon.mShop.android.shopping" to ("Amazon" to AccountCategory.SHOPPING),
        "com.myntra.android" to ("Myntra" to AccountCategory.SHOPPING),
        "com.meesho.supply" to ("Meesho" to AccountCategory.SHOPPING),
        "com.application.zomato" to ("Zomato" to AccountCategory.SHOPPING),
        "in.swiggy.android" to ("Swiggy" to AccountCategory.SHOPPING),
        "com.google.android.gm" to ("Gmail" to AccountCategory.GMAIL),
        "com.phonepe.app" to ("PhonePe" to AccountCategory.BANKING),
        "net.one97.paytm" to ("Paytm" to AccountCategory.BANKING),
        "com.google.android.apps.nbu.paisa.user" to ("Google Pay" to AccountCategory.BANKING),
        "com.sbi.lotusintouch" to ("SBI YONO" to AccountCategory.BANKING),
        "com.snapwork.hdfc" to ("HDFC Bank" to AccountCategory.BANKING),
        "com.csam.icici.bank.imobile" to ("iMobile Pay" to AccountCategory.BANKING),
        "com.axis.mobile" to ("Axis Mobile" to AccountCategory.BANKING),
        "com.netflix.mediaclient" to ("Netflix" to AccountCategory.OTHER),
        "com.spotify.music" to ("Spotify" to AccountCategory.OTHER),
        "com.openai.chatgpt" to ("ChatGPT" to AccountCategory.WORK)
    )

    private val nameToPackageFallback = listOf(
        "instagram" to "com.instagram.android",
        "facebook" to "com.facebook.katana",
        "messenger" to "com.facebook.orca",
        "whatsapp" to "com.whatsapp",
        "snapchat" to "com.snapchat.android",
        "twitter" to "com.twitter.android",
        "telegram" to "org.telegram.messenger",
        "linkedin" to "com.linkedin.android",
        "discord" to "com.discord",
        "youtube" to "com.google.android.youtube",
        "flipkart" to "com.flipkart.android",
        "amazon" to "in.amazon.mShop.android.shopping",
        "myntra" to "com.myntra.android",
        "meesho" to "com.meesho.supply",
        "zomato" to "com.application.zomato",
        "swiggy" to "in.swiggy.android",
        "gmail" to "com.google.android.gm",
        "phonepe" to "com.phonepe.app",
        "paytm" to "net.one97.paytm",
        "google pay" to "com.google.android.apps.nbu.paisa.user",
        "gpay" to "com.google.android.apps.nbu.paisa.user",
        "sbi" to "com.sbi.lotusintouch",
        "hdfc" to "com.snapwork.hdfc",
        "icici" to "com.csam.icici.bank.imobile",
        "axis" to "com.axis.mobile",
        "netflix" to "com.netflix.mediaclient",
        "spotify" to "com.spotify.music",
        "chatgpt" to "com.openai.chatgpt"
    )

    private val blockedBankingPackages = setOf(
        "com.snapwork.hdfc",
        "com.sbi.lotusintouch",
        "com.sbi.SBIFreedomPlus",
        "com.csam.icici.bank.imobile",
        "com.axis.mobile",
        "com.msf.kbank.mobile",
        "com.bankofbaroda.mconnect",
        "com.Version1",
        "com.infrasofttech.CentralBank",
        "com.lcode.ucopay",
        "com.phonepe.app",
        "net.one97.paytm",
        "com.google.android.apps.nbu.paisa.user",
        "com.paypal.android.p2pmobile"
    )

    private val blockedBankingHostRe = Regex(
        """(^|[.-])(netbanking|internetbanking|ibanking|ebanking|mobilebanking|hdfcbank|icicibank|onlinesbi|sbi\.co\.in|axisbank|kotak|yesbank|indusind|idfcfirstbank|canarabank|bankofbaroda|pnbindia|paytm|phonepe|razorpay|paypal|yono)([.-]|$)|\.(bank|finance)$|\bbank\b""",
        RegexOption.IGNORE_CASE
    )

    private val blockedBankingNameRe = Regex(
        """\b(hdfc|icici|sbi|axis\s*bank|axisbank|kotak|bank|netbanking|phonepe|paytm|gpay|google\s*pay|paypal|yono|imobile|upi|citibank|hsbc|chase)\b""",
        RegexOption.IGNORE_CASE
    )

    fun isBlockedBankingSiteOrApp(
        packageName: String?,
        webDomain: String?,
        appName: String = "",
        category: AccountCategory = AccountCategory.OTHER
    ): Boolean {
        if (category == AccountCategory.BANKING) return true
        val pkg = packageName?.trim()?.lowercase().orEmpty()
        if (pkg.isNotBlank() && (pkg in blockedBankingPackages || blockedBankingHostRe.containsMatchIn(pkg))) {
            return true
        }
        val host = webDomain?.trim()?.lowercase().orEmpty()
        if (host.isNotBlank() && blockedBankingHostRe.containsMatchIn(host)) {
            return true
        }
        if (appName.isNotBlank() && blockedBankingNameRe.containsMatchIn(appName)) {
            return true
        }
        return false
    }

    fun resolveAppName(packageName: String?, webDomain: String?, context: Context? = null): String {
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

        if (context != null && pkg.isNotBlank()) {
            val installedLabel = runCatching {
                val info = context.packageManager.getApplicationInfo(pkg, 0)
                context.packageManager.getApplicationLabel(info).toString().trim()
            }.getOrNull()
            if (!installedLabel.isNullOrBlank() && installedLabel != pkg) {
                return installedLabel
            }
        }

        val segments = pkg.split(".")
            .filterNot { it in setOf("com", "org", "net", "in", "io", "app", "android", "mobile", "client") }
        val candidate = segments.lastOrNull().orEmpty().ifBlank { "App Account" }
        return candidate.replaceFirstChar { it.uppercase() }
    }

    fun resolvePackageForAccount(account: VaultAccount): String? {
        if (account.packageName.isNotBlank()) return account.packageName.trim()
        val notesTokens = account.notes.split("•", " ", "\n")
            .map { it.trim() }
            .firstOrNull { token -> token.contains(".") && !token.contains("@") && !token.startsWith("http") }
        if (!notesTokens.isNullOrBlank() && knownPackages.containsKey(notesTokens)) {
            return notesTokens
        }
        val nameLower = account.appName.trim().lowercase()
        return nameToPackageFallback.firstOrNull { (key, _) -> key in nameLower }?.second
    }

    fun resolveCategory(packageName: String?, webDomain: String?): AccountCategory {
        knownPackages[packageName.orEmpty()]?.let { return it.second }
        val combined = "${packageName.orEmpty()} ${webDomain.orEmpty()}".lowercase()
        return when {
            "gmail" in combined || "mail" in combined -> AccountCategory.GMAIL
            "insta" in combined || "facebook" in combined || "twitter" in combined ||
                "whatsapp" in combined || "snap" in combined || "telegram" in combined -> AccountCategory.SOCIAL
            "amazon" in combined || "flipkart" in combined || "shop" in combined ||
                "myntra" in combined || "meesho" in combined || "zomato" in combined || "swiggy" in combined -> AccountCategory.SHOPPING
            "bank" in combined || "hdfc" in combined || "sbi" in combined || "icici" in combined || "pay" in combined -> AccountCategory.BANKING
            "slack" in combined || "zoom" in combined || "teams" in combined || "linkedin" in combined -> AccountCategory.WORK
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
        val cleanPkg = packageName?.lowercase().orEmpty()
        val exact = accounts.filter { acc ->
            val app = acc.appName.lowercase()
            val notes = acc.notes.lowercase()
            val accPkg = acc.packageName.lowercase()
            (cleanPkg.isNotBlank() && accPkg == cleanPkg) ||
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