package com.onevault.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.MailOutline
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Pin
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Sms
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.onevault.app.data.remote.OtpChallengeResponseDto
import com.onevault.app.ui.components.Vault3DShieldOrb
import com.onevault.app.ui.theme.VaultColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun SetupVaultScreen(
    isBusy: Boolean,
    onRequestOtp: suspend (
        purpose: String,
        channel: String,
        mainGmail: String,
        phoneNumber: String,
        pin: String
    ) -> Result<OtpChallengeResponseDto>,
    onSetupComplete: suspend (
        mainGmail: String,
        phoneNumber: String,
        pin: String,
        enableBiometric: Boolean,
        challengeId: String,
        otpCode: String
    ) -> String?,
    onLoginExisting: suspend (
        mainGmail: String,
        phoneNumber: String,
        pin: String,
        enableBiometric: Boolean,
        challengeId: String,
        otpCode: String
    ) -> String?
) {
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf("create") } // "create" | "login"
    var otpChannel by remember { mutableStateOf("sms") } // "sms" | "email"
    var step by remember { mutableStateOf("credentials") } // "credentials" | "otp"

    var mainGmail by remember { mutableStateOf("") }
    var phoneNumber by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    var enableBiometric by remember { mutableStateOf(true) }

    var otpChallenge by remember { mutableStateOf<OtpChallengeResponseDto?>(null) }
    var otpCode by remember { mutableStateOf("") }
    var secondsLeft by remember { mutableIntStateOf(0) }
    var resendCooldown by remember { mutableIntStateOf(0) }
    var sendingOtp by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }

    val working = isBusy || sendingOtp
    val isSms = otpChannel == "sms"

    LaunchedEffect(step, otpChallenge?.challengeId) {
        if (step != "otp") return@LaunchedEffect
        while (secondsLeft > 0 || resendCooldown > 0) {
            delay(1000L)
            if (secondsLeft > 0) secondsLeft -= 1
            if (resendCooldown > 0) resendCooldown -= 1
        }
    }

    fun triggerRequestOtp() {
        val needEmailInput = mode == "create" || otpChannel == "email"
        val needPhoneInput = otpChannel == "sms"

        if (needEmailInput && (!mainGmail.contains("@") || !mainGmail.contains("."))) {
            localError = "Please enter a valid Gmail address."
            return
        }
        if (needPhoneInput && phoneNumber.filter(Char::isDigit).length < 10) {
            localError = "Please enter a valid 10-digit mobile number for SMS OTP."
            return
        }
        if (pin.length < 4) {
            localError = "Master PIN must be at least 4 digits."
            return
        }
        if (mode == "create" && pin != confirmPin) {
            localError = "PINs do not match."
            return
        }

        localError = null
        sendingOtp = true
        scope.launch {
            val res = onRequestOtp(
                if (mode == "create") "setup" else "login",
                otpChannel,
                if (needEmailInput) mainGmail else "",
                if (needPhoneInput) phoneNumber else "",
                pin
            )
            sendingOtp = false
            res.onSuccess { challenge ->
                otpChallenge = challenge
                otpCode = ""
                secondsLeft = challenge.expiresInSeconds
                resendCooldown = 15
                step = "otp"
            }.onFailure { err ->
                localError = err.message ?: "Could not send OTP."
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(VaultColors.ObsidianBg, VaultColors.SurfaceDark, VaultColors.ObsidianBg)
                )
            )
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(10.dp))
        Vault3DShieldOrb(
            isError = localError != null,
            isUnlocking = working,
            typingEnergy = if (step == "otp") otpCode.length else pin.length
        )
        Spacer(modifier = Modifier.height(14.dp))

        Text(
            text = when {
                step == "otp" && isSms -> "Verify Mobile OTP"
                step == "otp" -> "Verify Email OTP"
                else -> "Welcome to OneVault"
            },
            style = MaterialTheme.typography.headlineMedium,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = if (step == "otp") {
                "One-time verification for initial login. After this, unlock anytime with your 4-digit PIN."
            } else {
                "Choose Mobile Number OTP or Email OTP for initial login — after that, use your 4-digit PIN."
            },
            style = MaterialTheme.typography.bodyMedium,
            color = VaultColors.TextMuted,
            textAlign = TextAlign.Center
        )

        Spacer(modifier = Modifier.height(18.dp))

        if (step == "credentials") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = mode == "create",
                    onClick = { mode = "create"; localError = null },
                    label = { Text("New Vault", modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center) },
                    colors = authChipColors(),
                    modifier = Modifier.weight(1f)
                )
                FilterChip(
                    selected = mode == "login",
                    onClick = { mode = "login"; localError = null },
                    label = { Text("Existing Login", modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center) },
                    colors = authChipColors(),
                    modifier = Modifier.weight(1f)
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            Surface(
                shape = RoundedCornerShape(24.dp),
                color = VaultColors.CardSurface,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "Choose Verification Option",
                        style = MaterialTheme.typography.labelMedium
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = isSms,
                            onClick = { otpChannel = "sms"; localError = null },
                            leadingIcon = { Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            label = { Text("Mobile OTP") },
                            colors = authChipColors(VaultColors.SkyCyan),
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = !isSms,
                            onClick = { otpChannel = "email"; localError = null },
                            leadingIcon = { Icon(Icons.Rounded.MailOutline, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            label = { Text("Email OTP") },
                            colors = authChipColors(VaultColors.EmeraldPrimary),
                            modifier = Modifier.weight(1f)
                        )
                    }

                    if (mode == "create" || !isSms) {
                        OutlinedTextField(
                            value = mainGmail,
                            onValueChange = { mainGmail = it; localError = null },
                            label = { Text("Your 1 Main Gmail *") },
                            placeholder = { Text("e.g., ravi.personal@gmail.com") },
                            leadingIcon = { Icon(Icons.Rounded.MailOutline, contentDescription = null) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            colors = vaultTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (isSms) {
                        OutlinedTextField(
                            value = phoneNumber,
                            onValueChange = { phoneNumber = it; localError = null },
                            label = { Text("Mobile Number (SMS OTP) *") },
                            placeholder = { Text("e.g., 9876543210 or +919876543210") },
                            leadingIcon = { Icon(Icons.Rounded.Phone, contentDescription = null) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            colors = vaultTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    OutlinedTextField(
                        value = pin,
                        onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { pin = it; localError = null } },
                        label = { Text("Master PIN (4-6 digits) *") },
                        leadingIcon = { Icon(Icons.Rounded.Pin, contentDescription = null) },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        colors = vaultTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (mode == "create") {
                        OutlinedTextField(
                            value = confirmPin,
                            onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { confirmPin = it; localError = null } },
                            label = { Text("Confirm Master PIN *") },
                            leadingIcon = { Icon(Icons.Rounded.Pin, contentDescription = null) },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            colors = vaultTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Fingerprint / Face Unlock", style = MaterialTheme.typography.titleMedium)
                            Text("Daily 1-second fast unlock", style = MaterialTheme.typography.labelMedium)
                        }
                        Switch(
                            checked = enableBiometric,
                            onCheckedChange = { enableBiometric = it },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = VaultColors.ObsidianBg,
                                checkedTrackColor = VaultColors.EmeraldPrimary
                            )
                        )
                    }

                    AnimatedVisibility(visible = localError != null) {
                        Text(
                            text = localError.orEmpty(),
                            color = VaultColors.ErrorCoral,
                            style = MaterialTheme.typography.labelMedium
                        )
                    }

                    Button(
                        onClick = { triggerRequestOtp() },
                        enabled = !working,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = VaultColors.EmeraldPrimary,
                            contentColor = VaultColors.EmeraldDark
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                    ) {
                        Text(
                            text = when {
                                working -> "Sending OTP..."
                                isSms -> "Send Mobile SMS OTP"
                                else -> "Send Email OTP"
                            },
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                    }
                }
            }
        } else {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = VaultColors.CardSurface,
                border = BorderStroke(1.dp, VaultColors.CardBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        TextButton(onClick = { step = "credentials"; localError = null }) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Back")
                        }
                        Text(
                            text = "Expires ${secondsLeft / 60}:${(secondsLeft % 60).toString().padStart(2, '0')}",
                            style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                            color = if (secondsLeft > 30) VaultColors.EmeraldPrimary else VaultColors.ErrorCoral
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = VaultColors.ObsidianBg.copy(alpha = 0.7f),
                        border = BorderStroke(1.dp, VaultColors.CardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = if (isSms) {
                                "SMS OTP sent to: ${otpChallenge?.maskedPhone.orEmpty()}"
                            } else {
                                "Email OTP sent to: ${otpChallenge?.mainGmail.orEmpty()}"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = if (isSms) VaultColors.SkyCyan else VaultColors.EmeraldPrimary,
                            modifier = Modifier.padding(12.dp)
                        )
                    }

                    otpChallenge?.devOtp?.let { previewCode ->
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = VaultColors.WarningAmber.copy(alpha = 0.12f),
                            border = BorderStroke(1.dp, VaultColors.WarningAmber.copy(alpha = 0.45f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Dev OTP: $previewCode",
                                    style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                    color = VaultColors.WarningAmber
                                )
                                TextButton(onClick = { otpCode = previewCode }) {
                                    Text("Auto-fill", color = VaultColors.EmeraldPrimary)
                                }
                            }
                        }
                    }

                    OutlinedTextField(
                        value = otpCode,
                        onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) { otpCode = it; localError = null } },
                        label = { Text(if (isSms) "Mobile SMS OTP (6 digits)" else "Email OTP (6 digits)") },
                        leadingIcon = {
                            Icon(
                                if (isSms) Icons.Rounded.Sms else Icons.Rounded.MailOutline,
                                contentDescription = null
                            )
                        },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        colors = vaultTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )

                    AnimatedVisibility(visible = localError != null) {
                        Text(
                            text = localError.orEmpty(),
                            color = VaultColors.ErrorCoral,
                            style = MaterialTheme.typography.labelMedium
                        )
                    }

                    Button(
                        onClick = {
                            if (otpCode.length != 6) {
                                localError = "Please enter the 6-digit OTP."
                                return@Button
                            }
                            val cid = otpChallenge?.challengeId
                            if (cid.isNullOrBlank()) {
                                localError = "OTP session expired. Request again."
                                return@Button
                            }
                            localError = null
                            scope.launch {
                                val err = if (mode == "login") {
                                    onLoginExisting(
                                        otpChallenge?.mainGmail ?: mainGmail,
                                        if (isSms) phoneNumber else "",
                                        pin,
                                        enableBiometric,
                                        cid,
                                        otpCode
                                    )
                                } else {
                                    onSetupComplete(
                                        mainGmail,
                                        if (isSms) phoneNumber else "",
                                        pin,
                                        enableBiometric,
                                        cid,
                                        otpCode
                                    )
                                }
                                if (err != null) localError = err
                            }
                        },
                        enabled = !working && secondsLeft > 0,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = VaultColors.EmeraldPrimary,
                            contentColor = VaultColors.EmeraldDark
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                    ) {
                        Text(
                            text = when {
                                working -> "Verifying OTP..."
                                mode == "login" -> "Verify & Login Vault"
                                else -> "Verify & Create Vault"
                            },
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                    }

                    OutlinedButton(
                        onClick = { triggerRequestOtp() },
                        enabled = !working && resendCooldown == 0,
                        border = BorderStroke(1.dp, VaultColors.CardBorder),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (resendCooldown > 0) "Resend OTP in ${resendCooldown}s" else "Resend OTP",
                            color = VaultColors.TextMuted
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun LockVaultScreen(
    mainGmail: String,
    biometricEnabled: Boolean,
    pinError: String?,
    isBusy: Boolean,
    isUnlockSuccess: Boolean,
    onUnlockPin: (String) -> Unit,
    onRequestBiometric: () -> Unit,
    onSwitchAccount: () -> Unit
) {
    var enteredPin by remember { mutableStateOf("") }
    val density = LocalDensity.current.density

    LaunchedEffect(pinError) {
        if (pinError != null) {
            enteredPin = ""
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(VaultColors.ObsidianBg, VaultColors.SurfaceDark, VaultColors.ObsidianBg)
                )
            )
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(top = 14.dp)
        ) {
            Vault3DShieldOrb(
                isError = pinError != null,
                isUnlocking = isBusy,
                isUnlockedBurst = isUnlockSuccess,
                typingEnergy = enteredPin.length
            )
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = if (isUnlockSuccess) "Opening Vault..." else "OneVault Locked",
                style = MaterialTheme.typography.headlineMedium,
                color = if (isUnlockSuccess) VaultColors.EmeraldPrimary else VaultColors.TextPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = mainGmail,
                style = MaterialTheme.typography.bodyMedium,
                color = VaultColors.EmeraldPrimary
            )
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "Enter your 4–6 digit Master PIN",
                style = MaterialTheme.typography.labelMedium
            )
            Spacer(modifier = Modifier.height(14.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                repeat(4) { idx ->
                    val filled = idx < enteredPin.length
                    val dotRot by animateFloatAsState(
                        targetValue = if (filled) 180f else 0f,
                        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
                        label = "dotFlip$idx"
                    )
                    val dotScale by animateFloatAsState(
                        targetValue = if (filled) 1.22f else 1f,
                        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
                        label = "dotScale$idx"
                    )
                    Box(
                        modifier = Modifier
                            .size(16.dp)
                            .graphicsLayer {
                                cameraDistance = 12f * density
                                rotationY = dotRot
                                scaleX = dotScale
                                scaleY = dotScale
                            }
                            .clip(CircleShape)
                            .background(if (filled) VaultColors.EmeraldPrimary else VaultColors.CardSurface)
                            .border(
                                width = 1.5.dp,
                                color = if (pinError != null) VaultColors.ErrorCoral else VaultColors.EmeraldPrimary,
                                shape = CircleShape
                            )
                    )
                }
                if (enteredPin.length > 4) {
                    repeat(enteredPin.length - 4) {
                        Box(
                            modifier = Modifier
                                .size(16.dp)
                                .clip(CircleShape)
                                .background(VaultColors.EmeraldPrimary)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = pinError ?: " ",
                color = VaultColors.ErrorCoral,
                style = MaterialTheme.typography.labelMedium
            )
            Spacer(modifier = Modifier.height(12.dp))

            val rows = listOf(
                listOf("1", "2", "3"),
                listOf("4", "5", "6"),
                listOf("7", "8", "9")
            )
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                rows.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        row.forEach { digit ->
                            KeypadButton(label = digit) {
                                if (!isBusy && enteredPin.length < 6) {
                                    enteredPin += digit
                                    if (enteredPin.length == 4) {
                                        onUnlockPin(enteredPin)
                                    }
                                }
                            }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                    KeypadIconButton(
                        enabled = biometricEnabled,
                        onClick = onRequestBiometric
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Fingerprint,
                            contentDescription = "Fingerprint Unlock",
                            tint = if (biometricEnabled) VaultColors.EmeraldPrimary else VaultColors.TextMuted
                        )
                    }
                    KeypadButton(label = "0") {
                        if (!isBusy && enteredPin.length < 6) {
                            enteredPin += "0"
                            if (enteredPin.length == 4) {
                                onUnlockPin(enteredPin)
                            }
                        }
                    }
                    KeypadIconButton(enabled = enteredPin.isNotEmpty(), onClick = {
                        if (enteredPin.isNotEmpty()) enteredPin = enteredPin.dropLast(1)
                    }) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.Backspace,
                            contentDescription = "Delete",
                            tint = VaultColors.TextPrimary
                        )
                    }
                }
            }
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (enteredPin.length >= 4) {
                Button(
                    onClick = { onUnlockPin(enteredPin) },
                    enabled = !isBusy,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = VaultColors.EmeraldPrimary,
                        contentColor = VaultColors.EmeraldDark
                    ),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Text(if (isBusy) "Unlocking..." else "Unlock Vault", fontWeight = FontWeight.Bold)
                }
            }
            if (biometricEnabled) {
                OutlinedButton(
                    onClick = onRequestBiometric,
                    border = BorderStroke(1.dp, VaultColors.EmeraldPrimary.copy(alpha = 0.6f)),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(46.dp)
                ) {
                    Icon(Icons.Rounded.Fingerprint, contentDescription = null, tint = VaultColors.EmeraldPrimary)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Unlock with Fingerprint", color = VaultColors.EmeraldPrimary)
                }
            }
            TextButton(
                onClick = onSwitchAccount,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            ) {
                Text("Switch Account / Login with OTP", color = VaultColors.TextMuted)
            }
        }
    }
}

@Composable
private fun authChipColors(accent: androidx.compose.ui.graphics.Color = VaultColors.EmeraldPrimary) =
    FilterChipDefaults.filterChipColors(
        containerColor = VaultColors.ObsidianBg.copy(alpha = 0.7f),
        labelColor = VaultColors.TextMuted,
        selectedContainerColor = accent.copy(alpha = 0.2f),
        selectedLabelColor = accent
    )

@Composable
private fun KeypadButton(label: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = VaultColors.CardSurface,
        border = BorderStroke(1.dp, VaultColors.CardBorder),
        modifier = Modifier.size(68.dp)
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = label,
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                color = VaultColors.TextPrimary
            )
        }
    }
}

@Composable
private fun KeypadIconButton(
    enabled: Boolean,
    onClick: () -> Unit,
    icon: @Composable () -> Unit
) {
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        color = VaultColors.CardSurface.copy(alpha = if (enabled) 1f else 0.4f),
        border = BorderStroke(1.dp, VaultColors.CardBorder),
        modifier = Modifier.size(68.dp)
    ) {
        Box(contentAlignment = Alignment.Center) {
            icon()
        }
    }
}

@Composable
fun vaultTextFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = VaultColors.EmeraldPrimary,
    unfocusedBorderColor = VaultColors.CardBorder,
    focusedLabelColor = VaultColors.EmeraldPrimary,
    unfocusedLabelColor = VaultColors.TextMuted,
    focusedTextColor = VaultColors.TextPrimary,
    unfocusedTextColor = VaultColors.TextPrimary,
    cursorColor = VaultColors.EmeraldPrimary,
    focusedContainerColor = VaultColors.ObsidianBg.copy(alpha = 0.55f),
    unfocusedContainerColor = VaultColors.ObsidianBg.copy(alpha = 0.45f)
)
