package com.onevault.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddCircle
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    private val notifPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        lifecycle.addObserver(LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> activeViewModel?.onAppBackgrounded()
                Lifecycle.Event.ON_START -> {
                    activeViewModel?.onAppForegrounded()
                    activeViewModel?.refreshFromLocalCache()
                }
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

    LaunchedEffect(state.isSetupComplete, state.isUnlocked, state.meta.biometricEnabled) {
        if (state.isSetupComplete && !state.isUnlocked && !state.isUnlockSuccess && state.meta.biometricEnabled) {
            onLaunchBiometric()
        }
    }

    val authStage = when {
        !state.isSetupComplete -> "setup"
        !state.isUnlocked -> "lock"
        else -> "main"
    }

    Scaffold(
        containerColor = VaultColors.ObsidianBg,
        bottomBar = {
            if (authStage == "main" && state.selectedAccount == null) {
                VaultCompactBottomBar(
                    currentTab = state.currentTab,
                    onSelectVault = { viewModel.selectTab(VaultTab.HOME) },
                    onSelectAdd = { viewModel.startAddAccount() },
                    onSelectBackup = { viewModel.selectTab(VaultTab.BACKUP) },
                    onSelectProfile = { viewModel.selectTab(VaultTab.PROFILE) }
                )
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            Crossfade(
                targetState = authStage,
                animationSpec = tween(140),
                label = "authStageFade"
            ) { stage ->
                when (stage) {
                    "setup" -> SetupVaultScreen(
                        isBusy = state.isBusy,
                        onRequestOtp = viewModel::requestOtp,
                        onSetupComplete = viewModel::setupVaultWithOtp,
                        onLoginExisting = viewModel::loginExistingWithOtp
                    )

                    "lock" -> LockVaultScreen(
                        mainGmail = state.meta.mainGmail,
                        biometricEnabled = state.meta.biometricEnabled,
                        pinError = state.pinError,
                        isBusy = state.isBusy,
                        isUnlockSuccess = state.isUnlockSuccess,
                        onUnlockPin = viewModel::unlockWithPin,
                        onRequestBiometric = onLaunchBiometric,
                        onSwitchAccount = viewModel::switchVaultAccount
                    )

                    else -> {
                        val selectedAcc = state.selectedAccount
                        when {
                            selectedAcc != null -> AccountDetailScreen(
                                account = selectedAcc,
                                clipboardSecondsLeft = state.clipboardSecondsLeft,
                                onBack = viewModel::closeAccountDetail,
                                onEditFull = { viewModel.startEditAccount(selectedAcc.id) },
                                onDelete = { viewModel.deleteAccount(selectedAcc.id) },
                                onCopy = { label, value, sensitive ->
                                    viewModel.copyToClipboard(label, value, sensitive)
                                },
                                onQuickUpdatePassword = { newPass ->
                                    viewModel.quickUpdatePassword(selectedAcc.id, newPass)
                                },
                                onRemoveHistoryEntry = { idx, histId ->
                                    viewModel.removeHistoryEntry(selectedAcc.id, idx, histId)
                                }
                            )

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
private fun VaultCompactBottomBar(
    currentTab: VaultTab,
    onSelectVault: () -> Unit,
    onSelectAdd: () -> Unit,
    onSelectBackup: () -> Unit,
    onSelectProfile: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(VaultColors.SurfaceDark)
            .navigationBarsPadding()
    ) {
        HorizontalDivider(color = VaultColors.CardBorder, thickness = 1.dp)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(58.dp)
                .padding(horizontal = 8.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CompactNavItem(
                label = "Vault",
                icon = Icons.Rounded.Shield,
                selected = currentTab == VaultTab.HOME,
                onClick = onSelectVault,
                modifier = Modifier.weight(1f)
            )
            CompactNavItem(
                label = "Add",
                icon = Icons.Rounded.AddCircle,
                selected = currentTab == VaultTab.ADD,
                onClick = onSelectAdd,
                modifier = Modifier.weight(1f)
            )
            CompactNavItem(
                label = "Backup",
                icon = Icons.Rounded.CloudDone,
                selected = currentTab == VaultTab.BACKUP,
                onClick = onSelectBackup,
                modifier = Modifier.weight(1f)
            )
            CompactNavItem(
                label = "Profile",
                icon = Icons.Rounded.Person,
                selected = currentTab == VaultTab.PROFILE,
                onClick = onSelectProfile,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun CompactNavItem(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tint = if (selected) VaultColors.EmeraldPrimary else VaultColors.TextMuted
    val interactionSource = remember { MutableInteractionSource() }

    Box(
        modifier = modifier
            .padding(horizontal = 4.dp, vertical = 5.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) VaultColors.EmeraldPrimary.copy(alpha = 0.14f) else VaultColors.SurfaceDark)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(vertical = 5.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = tint,
                modifier = Modifier.size(20.dp)
            )
            Text(
                text = label,
                color = tint,
                fontSize = 11.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1
            )
        }
    }
}
