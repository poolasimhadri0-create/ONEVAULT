package com.onevault.app

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddCircle
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.viewmodel.compose.viewModel
import com.onevault.app.ui.VaultTab
import com.onevault.app.ui.VaultViewModel
import com.onevault.app.ui.components.VaultToastBanner
import com.onevault.app.ui.screens.AccountDetailScreen
import com.onevault.app.ui.screens.AddEditAccountScreen
import com.onevault.app.ui.screens.BackupSyncScreen
import com.onevault.app.ui.screens.LockVaultScreen
import com.onevault.app.ui.screens.ProfileSettingsScreen
import com.onevault.app.ui.screens.SetupVaultScreen
import com.onevault.app.ui.screens.VaultHomeScreen
import com.onevault.app.ui.theme.OneVaultTheme
import com.onevault.app.ui.theme.VaultColors

class MainActivity : FragmentActivity() {

    private var activeViewModel: VaultViewModel? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        // Block screenshots and screen recording when sensitive credentials are displayed
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )

        lifecycle.addObserver(LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> activeViewModel?.onAppBackgrounded()
                Lifecycle.Event.ON_START -> activeViewModel?.onAppForegrounded()
                else -> Unit
            }
        })

        setContent {
            val vm: VaultViewModel = viewModel()
            activeViewModel = vm
            OneVaultTheme {
                OneVaultRoot(
                    viewModel = vm,
                    onLaunchBiometric = { triggerBiometricPrompt(vm, onVerified = { vm.unlockWithBiometricSuccess() }) },
                    onTestBiometric = {
                        triggerBiometricPrompt(vm, onVerified = {
                            vm.showToast("Fingerprint verified! Ready for 1-tap login.")
                        })
                    }
                )
            }
        }
    }

    private fun triggerBiometricPrompt(vm: VaultViewModel, onVerified: () -> Unit) {
        val manager = BiometricManager.from(this)
        val canAuth = manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            vm.showToast("Biometric sensor not ready — please use your Master PIN.")
            return
        }

        val executor = ContextCompat.getMainExecutor(this)
        val prompt = BiometricPrompt(
            this,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    super.onAuthenticationSucceeded(result)
                    onVerified()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    super.onAuthenticationError(errorCode, errString)
                    vm.showToast("Biometric cancelled — please enter your Master PIN.")
                }
            }
        )

        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock OneVault")
            .setSubtitle("Use your fingerprint to view your saved Gmails & passwords")
            .setNegativeButtonText("Use PIN")
            .build()

        prompt.authenticate(info)
    }
}

@Composable
private fun OneVaultRoot(
    viewModel: VaultViewModel,
    onLaunchBiometric: () -> Unit,
    onTestBiometric: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()

    // Auto-open Fingerprint prompt when landing on the Lock screen
    LaunchedEffect(state.isSetupComplete, state.isUnlocked, state.meta.biometricEnabled) {
        if (state.isSetupComplete && !state.isUnlocked && !state.isUnlockSuccess && state.meta.biometricEnabled) {
            onLaunchBiometric()
        }
    }

    val routeKey = when {
        !state.isSetupComplete -> "setup"
        !state.isUnlocked -> "lock"
        state.selectedAccount != null -> "detail_${state.selectedAccount?.id}"
        else -> "tab_${state.currentTab.name}"
    }

    Scaffold(
        containerColor = VaultColors.ObsidianBg,
        bottomBar = {
            if (state.isSetupComplete && state.isUnlocked && state.selectedAccount == null) {
                NavigationBar(containerColor = VaultColors.SurfaceDark) {
                    NavigationBarItem(
                        selected = state.currentTab == VaultTab.HOME,
                        onClick = { viewModel.selectTab(VaultTab.HOME) },
                        icon = { Icon(Icons.Rounded.Shield, contentDescription = null) },
                        label = { Text("Vault") },
                        colors = navItemColors()
                    )
                    NavigationBarItem(
                        selected = state.currentTab == VaultTab.ADD,
                        onClick = { viewModel.startAddAccount() },
                        icon = { Icon(Icons.Rounded.AddCircle, contentDescription = null) },
                        label = { Text("Add") },
                        colors = navItemColors()
                    )
                    NavigationBarItem(
                        selected = state.currentTab == VaultTab.BACKUP,
                        onClick = { viewModel.selectTab(VaultTab.BACKUP) },
                        icon = { Icon(Icons.Rounded.CloudDone, contentDescription = null) },
                        label = { Text("Backup") },
                        colors = navItemColors()
                    )
                    NavigationBarItem(
                        selected = state.currentTab == VaultTab.PROFILE,
                        onClick = { viewModel.selectTab(VaultTab.PROFILE) },
                        icon = { Icon(Icons.Rounded.Person, contentDescription = null) },
                        label = { Text("Profile") },
                        colors = navItemColors()
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .statusBarsPadding()
        ) {
            AnimatedContent(
                targetState = routeKey,
                transitionSpec = {
                    (fadeIn(tween(260)) + scaleIn(initialScale = 0.96f, animationSpec = tween(260)))
                        .togetherWith(fadeOut(tween(180)))
                },
                label = "vaultNavigation"
            ) { key ->
                when {
                    key == "setup" -> SetupVaultScreen(
                        isBusy = state.isBusy,
                        onRequestOtp = viewModel::requestOtp,
                        onSetupComplete = viewModel::setupVaultWithOtp,
                        onLoginExisting = viewModel::loginExistingWithOtp
                    )

                    key == "lock" -> LockVaultScreen(
                        mainGmail = state.meta.mainGmail,
                        biometricEnabled = state.meta.biometricEnabled,
                        pinError = state.pinError,
                        isBusy = state.isBusy,
                        isUnlockSuccess = state.isUnlockSuccess,
                        onUnlockPin = viewModel::unlockWithPin,
                        onRequestBiometric = onLaunchBiometric,
                        onSwitchAccount = viewModel::switchVaultAccount
                    )

                    key.startsWith("detail_") && state.selectedAccount != null -> {
                        val acc = state.selectedAccount!!
                        AccountDetailScreen(
                            account = acc,
                            clipboardSecondsLeft = state.clipboardSecondsLeft,
                            onBack = viewModel::closeAccountDetail,
                            onEditFull = { viewModel.startEditAccount(acc.id) },
                            onDelete = { viewModel.deleteAccount(acc.id) },
                            onCopy = { label, value, sensitive ->
                                viewModel.copyToClipboard(label, value, sensitive)
                            },
                            onQuickUpdatePassword = { newPass ->
                                viewModel.quickUpdatePassword(acc.id, newPass)
                            },
                            onRemoveHistoryEntry = { idx, histId ->
                                viewModel.removeHistoryEntry(acc.id, idx, histId)
                            }
                        )
                    }

                    state.currentTab == VaultTab.ADD -> AddEditAccountScreen(
                        mainGmail = state.meta.mainGmail,
                        knownGmails = state.distinctGmails,
                        editingAccount = state.editingAccount,
                        onSave = viewModel::saveAccount,
                        onCancel = { viewModel.selectTab(VaultTab.HOME) }
                    )

                    state.currentTab == VaultTab.PROFILE -> ProfileSettingsScreen(
                        meta = state.meta,
                        accountCount = state.accounts.size,
                        onToggleBiometric = viewModel::toggleBiometric,
                        onTestFingerprint = onTestBiometric,
                        onChangeMasterPin = viewModel::changeMasterPin,
                        onLockVault = viewModel::lockVault,
                        onSwitchAccount = viewModel::switchVaultAccount,
                        onDeleteVaultAccount = viewModel::deleteVaultAccount
                    )

                    state.currentTab == VaultTab.BACKUP -> BackupSyncScreen(
                        meta = state.meta,
                        accountCount = state.accounts.size,
                        onExportBackupJson = viewModel::exportEncryptedBackupJson,
                        onImportBackupJson = viewModel::importEncryptedBackupJson,
                        onTestBackendConnection = viewModel::testBackendConnection,
                        onUpdateSecurityPreferences = viewModel::updateSecurityPreferences,
                        onShowMessage = viewModel::showToast
                    )

                    else -> VaultHomeScreen(
                        state = state,
                        onSearchChange = viewModel::setSearchQuery,
                        onGmailFilterClick = viewModel::setGmailFilter,
                        onCategoryFilterClick = viewModel::setCategoryFilter,
                        onToggleStaleOnly = viewModel::toggleStaleOnlyFilter,
                        onOpenAccount = viewModel::openAccount,
                        onQuickUpdatePassword = viewModel::quickUpdatePassword,
                        onRemoveAccount = viewModel::deleteAccount,
                        onAddClick = viewModel::startAddAccount,
                        onLockClick = viewModel::lockVault,
                        onOpenProfile = { viewModel.selectTab(VaultTab.PROFILE) }
                    )
                }
            }

            VaultToastBanner(
                message = state.toastMessage,
                modifier = Modifier.align(Alignment.TopCenter)
            )
        }
    }
}

@Composable
private fun navItemColors() = NavigationBarItemDefaults.colors(
    selectedIconColor = VaultColors.EmeraldPrimary,
    selectedTextColor = VaultColors.EmeraldPrimary,
    indicatorColor = VaultColors.EmeraldPrimary.copy(alpha = 0.16f),
    unselectedIconColor = VaultColors.TextMuted,
    unselectedTextColor = VaultColors.TextMuted
)
