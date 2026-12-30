package com.onevault.app.data

import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.PasswordHistoryEntry
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.data.model.VaultPayload

/**
 * Pure business logic for managing accounts inside an unlocked vault,
 * including automatic Password History tracking whenever a password is updated.
 */
object VaultDomain {

    fun upsertAccount(
        current: VaultPayload,
        incoming: VaultAccount,
        nowMillis: Long = System.currentTimeMillis()
    ): VaultPayload {
        val existing = current.accounts.find { it.id == incoming.id }
        val updatedList = if (existing == null) {
            val fresh = incoming.copy(
                appName = incoming.appName.trim(),
                gmail = incoming.gmail.trim().lowercase(),
                username = incoming.username.trim(),
                notes = incoming.notes.trim(),
                createdAtMillis = nowMillis,
                updatedAtMillis = nowMillis
            )
            listOf(fresh) + current.accounts
        } else {
            val passwordChanged = existing.password != incoming.password
            val updatedHistory = if (passwordChanged) {
                listOf(
                    PasswordHistoryEntry(
                        password = existing.password,
                        changedAtMillis = nowMillis
                    )
                ) + existing.history
            } else {
                existing.history
            }
            val merged = existing.copy(
                appName = incoming.appName.trim(),
                category = incoming.category,
                gmail = incoming.gmail.trim().lowercase(),
                username = incoming.username.trim(),
                password = incoming.password,
                notes = incoming.notes.trim(),
                updatedAtMillis = nowMillis,
                history = updatedHistory.take(15)
            )
            current.accounts.map { if (it.id == existing.id) merged else it }
        }

        return current.copy(
            accounts = updatedList,
            updatedAtMillis = nowMillis
        )
    }

    fun deleteAccount(
        current: VaultPayload,
        accountId: String,
        nowMillis: Long = System.currentTimeMillis()
    ): VaultPayload = current.copy(
        accounts = current.accounts.filterNot { it.id == accountId },
        updatedAtMillis = nowMillis
    )

    fun distinctGmails(accounts: List<VaultAccount>): List<String> =
        accounts.map { it.gmail.trim().lowercase() }
            .filter { it.isNotBlank() }
            .distinct()
            .sorted()

    fun filterAccounts(
        accounts: List<VaultAccount>,
        query: String,
        gmailFilter: String?,
        categoryFilter: AccountCategory?,
        staleOnly: Boolean,
        nowMillis: Long = System.currentTimeMillis()
    ): List<VaultAccount> {
        val q = query.trim().lowercase()
        return accounts.filter { acc ->
            val matchesQuery = q.isEmpty() ||
                acc.appName.lowercase().contains(q) ||
                acc.gmail.lowercase().contains(q) ||
                acc.username.lowercase().contains(q) ||
                acc.notes.lowercase().contains(q)
            val matchesGmail = gmailFilter.isNullOrBlank() ||
                acc.gmail.equals(gmailFilter, ignoreCase = true)
            val matchesCat = categoryFilter == null || acc.category == categoryFilter
            val matchesStale = !staleOnly || acc.isStale(nowMillis)
            matchesQuery && matchesGmail && matchesCat && matchesStale
        }
    }

    fun reusedPasswordCount(accounts: List<VaultAccount>): Int {
        val counts = accounts.groupingBy { it.password }.eachCount()
        return accounts.count { (counts[it.password] ?: 0) > 1 }
    }
}
