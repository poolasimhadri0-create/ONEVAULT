package com.onevault.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.onevault.app.autofill.AutofillMatcher
import com.onevault.app.data.model.AccountCategory
import com.onevault.app.data.model.VaultAccount
import com.onevault.app.security.CryptoManager
import com.onevault.app.ui.VaultUiState
import com.onevault.app.ui.components.Vault3DHeroSummaryCard
import com.onevault.app.ui.components.categoryAccent
import com.onevault.app.ui.components.categoryIcon
import com.onevault.app.ui.theme.VaultColors

@Composable
fun VaultHomeScreen(
    state: VaultUiState,
    onSearchChange: (String) -> Unit,
    onGmailFilterClick: (String?) -> Unit,
    onCategoryFilterClick: (AccountCategory?) -> Unit,
    onToggleStaleOnly: () -> Unit,
    onOpenAccount: (String) -> Unit,
    onQuickUpdatePassword: (accountId: String, newPassword: String) -> Unit,
    onRemoveAccount: (accountId: String) -> Unit,
    onAddClick: () -> Unit,
    onLockClick: () -> Unit,
    onOpenProfile: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var autofillEnabled by remember {
        mutableStateOf(AutofillMatcher.isAutofillEnabled(context))
    }
    var gmailPickerOpen by remember { mutableStateOf(false) }
    var showCategories by remember { mutableStateOf(false) }
    var updatingAccount by remember { mutableStateOf<VaultAccount?>(null) }
    var quickNewPass by remember { mutableStateOf("") }
    var removingAccount by remember { mutableStateOf<VaultAccount?>(null) }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()

    updatingAccount?.let { acc ->
        AlertDialog(
            onDismissRequest = { updatingAccount = null },
            containerColor = VaultColors.SurfaceDark,
            title = { Text("Update ${acc.appName} Password") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "${acc.gmail} • Old password moves to History",
                        style = MaterialTheme.typography.labelMedium
                    )
                    OutlinedTextField(
                        value = quickNewPass,
                        onValueChange = { quickNewPass = it },
                        label = { Text("New Password") },
                        trailingIcon = {
                            IconButton(onClick = { quickNewPass = CryptoManager.generateStrongPassword() }) {
                                Icon(Icons.Rounded.Casino, contentDescription = "Generate", tint = VaultColors.EmeraldPrimary)
                            }
                        },
                        singleLine = true,
                        colors = vaultTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    val np = quickNewPass
                    updatingAccount = null
                    if (np.isNotBlank()) onQuickUpdatePassword(acc.id, np)
                }) {
                    Text("Update", color = VaultColors.EmeraldPrimary, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { updatingAccount = null }) {
                    Text("Cancel", color = VaultColors.TextMuted)
                }
            }
        )
    }

    removingAccount?.let { acc ->
        AlertDialog(
            onDismissRequest = { removingAccount = null },
            containerColor = VaultColors.SurfaceDark,
            title = { Text("Remove ${acc.appName}?") },
            text = { Text("This account and its password history will be removed from your vault and cloud.") },
            confirmButton = {
                TextButton(onClick = {
                    removingAccount = null
                    onRemoveAccount(acc.id)
                }) {
                    Text("Remove", color = VaultColors.ErrorCoral, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { removingAccount = null }) {
                    Text("Cancel", color = VaultColors.TextMuted)
                }
            }
        )
    }

    if (gmailPickerOpen) {
        AlertDialog(
            onDismissRequest = { gmailPickerOpen = false },
            containerColor = VaultColors.SurfaceDark,
            title = { Text("Select Gmail (${state.distinctGmails.size})") },
            text = {
                LazyColumn(
                    modifier = Modifier.height(320.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (state.distinctGmails.isEmpty()) {
                        item {
                            Text(
                                text = "No Gmails saved yet.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = VaultColors.TextMuted
                            )
                        }
                    } else {
                        items(state.distinctGmails) { gmail ->
                            val linked = state.accounts.filter { it.gmail.equals(gmail, ignoreCase = true) }
                            Surface(
                                onClick = {
                                    onGmailFilterClick(gmail)
                                    gmailPickerOpen = false
                                },
                                shape = RoundedCornerShape(14.dp),
                                color = VaultColors.CardSurface,
                                border = BorderStroke(1.dp, VaultColors.CardBorder),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text(gmail, style = MaterialTheme.typography.titleMedium, color = VaultColors.EmeraldPrimary)
                                    Text(
                                        text = "${linked.size} accounts (${linked.joinToString(", ") { it.appName }})",
                                        style = MaterialTheme.typography.labelMedium,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { gmailPickerOpen = false }) {
                    Text("Close", color = VaultColors.EmeraldPrimary)
                }
            }
        )
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                autofillEnabled = AutofillMatcher.isAutofillEnabled(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(VaultColors.ObsidianBg)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(start = 16.dp, end = 16.dp, top = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("OneVault", style = MaterialTheme.typography.headlineMedium)
                    Text(
                        text = "No more Forgot Password • All Gmails safe",
                        style = MaterialTheme.typography.labelMedium
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(
                        onClick = onOpenProfile,
                        shape = RoundedCornerShape(14.dp),
                        color = VaultColors.CardSurface,
                        border = BorderStroke(1.dp, VaultColors.CardBorder)
                    ) {
                        Box(modifier = Modifier.padding(8.dp)) {
                            Icon(
                                imageVector = Icons.Rounded.Person,
                                contentDescription = "Profile Settings",
                                tint = VaultColors.EmeraldPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                    Surface(
                        onClick = onLockClick,
                        shape = RoundedCornerShape(14.dp),
                        color = VaultColors.CardSurface,
                        border = BorderStroke(1.dp, VaultColors.CardBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Lock,
                                contentDescription = "Lock Vault",
                                tint = VaultColors.EmeraldPrimary,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Lock", style = MaterialTheme.typography.labelMedium, color = VaultColors.TextPrimary)
                        }
                    }
                }
            }

            Vault3DHeroSummaryCard(
                mainGmail = state.meta.mainGmail,
                totalAccounts = state.accounts.size,
                gmailCount = state.distinctGmails.size,
                staleCount = state.staleCount,
                onClickAccounts = {
                    onSearchChange("")
                    if (state.selectedGmailFilter != null) onGmailFilterClick(null)
                    if (state.selectedCategoryFilter != null) onCategoryFilterClick(null)
                    if (state.staleOnlyFilter) onToggleStaleOnly()
                    scope.launch { listState.animateScrollToItem(0) }
                },
                onClickGmails = { gmailPickerOpen = true },
                onClickStale = {
                    if (!state.staleOnlyFilter) onToggleStaleOnly()
                    scope.launch { listState.animateScrollToItem(0) }
                }
            )

            if (!autofillEnabled) {
                Surface(
                    onClick = { AutofillMatcher.openAutofillSettings(context) },
                    shape = RoundedCornerShape(18.dp),
                    color = VaultColors.EmeraldPrimary.copy(alpha = 0.14f),
                    border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.55f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.AutoAwesome,
                            contentDescription = null,
                            tint = VaultColors.EmeraldPrimary,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Enable Auto-Save to OneVault",
                                style = MaterialTheme.typography.titleMedium,
                                color = VaultColors.EmeraldPrimary
                            )
                            Text(
                                text = "Get a 'Save to OneVault?' prompt whenever you create an account.",
                                style = MaterialTheme.typography.labelMedium,
                                color = VaultColors.TextPrimary
                            )
                        }
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = null,
                            tint = VaultColors.EmeraldPrimary
                        )
                    }
                }
            }

            if (state.reusedCount > 0) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = VaultColors.WarningAmber.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, VaultColors.WarningAmber.copy(alpha = 0.45f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.WarningAmber,
                            contentDescription = null,
                            tint = VaultColors.WarningAmber,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "${state.reusedCount} accounts share the same password — consider using unique passwords.",
                            style = MaterialTheme.typography.labelMedium,
                            color = VaultColors.TextPrimary
                        )
                    }
                }
            }

            // Compact 42dp Search Bar
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = VaultColors.CardSurface,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(42.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Search,
                        contentDescription = null,
                        tint = VaultColors.TextMuted,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Box(
                        modifier = Modifier.weight(1f),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        if (state.searchQuery.isEmpty()) {
                            Text(
                                text = "Search apps, Gmail, bank...",
                                style = MaterialTheme.typography.bodyMedium,
                                color = VaultColors.TextMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        BasicTextField(
                            value = state.searchQuery,
                            onValueChange = onSearchChange,
                            singleLine = true,
                            textStyle = MaterialTheme.typography.bodyMedium.copy(color = VaultColors.TextPrimary),
                            cursorBrush = SolidColor(VaultColors.EmeraldPrimary),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    if (state.searchQuery.isNotEmpty()) {
                        IconButton(onClick = { onSearchChange("") }, modifier = Modifier.size(28.dp)) {
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Clear search",
                                tint = VaultColors.TextMuted,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = state.selectedGmailFilter == null &&
                            state.selectedCategoryFilter == null &&
                            !state.staleOnlyFilter &&
                            state.searchQuery.isBlank(),
                        onClick = {
                            onSearchChange("")
                            if (state.staleOnlyFilter) onToggleStaleOnly()
                            if (state.selectedGmailFilter != null) onGmailFilterClick(null)
                            if (state.selectedCategoryFilter != null) onCategoryFilterClick(null)
                        },
                        label = { Text("All (${state.accounts.size})") },
                        colors = vaultChipColors()
                    )

                    FilterChip(
                        selected = state.staleOnlyFilter,
                        onClick = onToggleStaleOnly,
                        label = { Text("30+ Days (${state.staleCount})") },
                        colors = vaultChipColors()
                    )

                    FilterChip(
                        selected = state.selectedCategoryFilter != null || showCategories,
                        onClick = { showCategories = !showCategories },
                        label = {
                            Text(state.selectedCategoryFilter?.let { "Category: ${it.label}" } ?: "Categories ▾")
                        },
                        colors = vaultChipColors()
                    )

                    state.distinctGmails.forEach { gmail ->
                        FilterChip(
                            selected = state.selectedGmailFilter.equals(gmail, ignoreCase = true),
                            onClick = { onGmailFilterClick(gmail) },
                            label = { Text(gmail.substringBefore("@")) },
                            colors = vaultChipColors()
                        )
                    }
                }

                AnimatedVisibility(visible = showCategories) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AccountCategory.entries.forEach { cat ->
                            FilterChip(
                                selected = state.selectedCategoryFilter == cat,
                                onClick = { onCategoryFilterClick(cat) },
                                label = { Text(cat.label) },
                                colors = vaultChipColors()
                            )
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = state.selectedGmailFilter?.let { "$it (${state.filteredAccounts.size})" }
                        ?: "ALL SAVED ACCOUNTS (${state.filteredAccounts.size})",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold
                )
                if (state.selectedGmailFilter != null ||
                    state.selectedCategoryFilter != null ||
                    state.staleOnlyFilter ||
                    state.searchQuery.isNotBlank()
                ) {
                    TextButton(onClick = {
                        onSearchChange("")
                        if (state.staleOnlyFilter) onToggleStaleOnly()
                        if (state.selectedGmailFilter != null) onGmailFilterClick(null)
                        if (state.selectedCategoryFilter != null) onCategoryFilterClick(null)
                    }) {
                        Text("Show All (${state.accounts.size})", color = VaultColors.EmeraldPrimary)
                    }
                }
            }

            // ONLY the All Saved Accounts list scrolls (smooth 60fps without per-frame layout jitter)
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(bottom = 84.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (state.filteredAccounts.isEmpty()) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(20.dp),
                            color = VaultColors.CardSurface,
                            border = BorderStroke(1.dp, VaultColors.CardBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text("No accounts yet", style = MaterialTheme.typography.titleMedium)
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(
                                    text = "Tap the + button below to save your Gmail, social, and banking logins.",
                                    style = MaterialTheme.typography.labelMedium
                                )
                            }
                        }
                    }
                } else {
                    items(state.filteredAccounts, key = { it.id }) { account ->
                        AccountVaultRow(
                            account = account,
                            onClick = { onOpenAccount(account.id) },
                            onUpdatePasswordClick = {
                                quickNewPass = account.password
                                updatingAccount = account
                            },
                            onRemoveClick = { removingAccount = account }
                        )
                    }
                }
            }
        }

        FloatingActionButton(
            onClick = onAddClick,
            containerColor = VaultColors.EmeraldPrimary,
            contentColor = VaultColors.EmeraldDark,
            shape = CircleShape,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(18.dp)
        ) {
            Icon(Icons.Rounded.Add, contentDescription = "Add Account")
        }
    }
}

@Composable
private fun AccountVaultRow(
    account: VaultAccount,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
    onUpdatePasswordClick: () -> Unit,
    onRemoveClick: () -> Unit
) {
    val accent = categoryAccent(account.category)
    val days = account.daysSinceUpdate()

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        color = VaultColors.CardSurface,
        border = BorderStroke(1.dp, VaultColors.CardBorder),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(accent.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = categoryIcon(account.category),
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(22.dp)
                )
            }

            Spacer(modifier = Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = account.appName,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (account.isStale()) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = VaultColors.WarningAmber.copy(alpha = 0.18f)
                        ) {
                            Text(
                                text = "${days}d",
                                style = MaterialTheme.typography.labelMedium,
                                color = VaultColors.WarningAmber,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = account.gmail,
                    style = MaterialTheme.typography.labelMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            IconButton(onClick = onUpdatePasswordClick, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = Icons.Rounded.Key,
                    contentDescription = "Update Password",
                    tint = VaultColors.EmeraldPrimary,
                    modifier = Modifier.size(18.dp)
                )
            }

            IconButton(onClick = onRemoveClick, modifier = Modifier.size(34.dp)) {
                Icon(
                    imageVector = Icons.Rounded.DeleteOutline,
                    contentDescription = "Remove Account",
                    tint = VaultColors.ErrorCoral,
                    modifier = Modifier.size(18.dp)
                )
            }

            Icon(
                imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                contentDescription = "Open",
                tint = VaultColors.TextMuted
            )
        }
    }
}

@Composable
private fun vaultChipColors() = FilterChipDefaults.filterChipColors(
    containerColor = VaultColors.CardSurface,
    labelColor = VaultColors.TextMuted,
    selectedContainerColor = VaultColors.EmeraldPrimary.copy(alpha = 0.2f),
    selectedLabelColor = VaultColors.EmeraldPrimary
)
