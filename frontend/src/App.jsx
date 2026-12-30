import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, Maximize2, Smartphone } from 'lucide-react';
import { FloatingGlassDock, Vault3DBackground, Vault3DUnlockTransition } from './components/Vault3D';
import { PREVIEW_FAKE_ACCOUNTS, PREVIEW_SAMPLE_META } from './design/tokens';
import { ParticleBurst } from './components/PasswordVisuals.jsx';
import { AccountDetail } from './screens/AccountDetail';
import { AddEditAccount } from './screens/AddEditAccount';
import { BackupSync } from './screens/BackupSync';
import { ProfileSettings } from './screens/ProfileSettings';
import { LockVaultScreen } from './screens/SetupLockScreen';
import { SetupVaultScreen } from './screens/SetupVaultScreen.jsx';
import { VaultHome } from './screens/VaultHome';
import { VaultApi } from './security/apiClient';
import {
  clearFingerprintUnlock,
  hasRegisteredFingerprint,
  registerFingerprintUnlock,
  unlockWithFingerprint
} from './security/biometricWebAuthn';
import {
  VaultStorage,
  decryptFieldWithKey,
  decryptVault,
  deleteAccountById,
  deriveAesKeyCached,
  deriveAuthVerifier,
  encryptField,
  encryptVault,
  generateSaltBase64,
  isAccountStale,
  reusedPasswordCount,
  upsertAccount
} from './security/cryptoVault';

export default function App() {
  const [meta, setMeta] = useState(() => VaultStorage.loadMeta());
  const [isSetupComplete, setIsSetupComplete] = useState(
    () => VaultStorage.loadMeta().isSetupComplete && (VaultStorage.hasVault() || Boolean(VaultStorage.loadMeta().saltBase64))
  );
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const [backendConnected, setBackendConnected] = useState(false);

  const [payload, setPayload] = useState(null);
  const activePinRef = useRef(null);
  const authTokenRef = useRef(null);
  const activeSaltRef = useRef(meta.saltBase64 || '');
  const hiddenAtRef = useRef(null);

  const [tab, setTab] = useState('home');
  const [selectedAccountId, setSelectedAccountId] = useState(null);
  const [editingAccountId, setEditingAccountId] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGmail, setSelectedGmail] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [staleOnly, setStaleOnly] = useState(false);
  const [wideMode, setWideMode] = useState(false);
  const [fingerprintReady, setFingerprintReady] = useState(() => hasRegisteredFingerprint());
  const [unlockBurstMethod, setUnlockBurstMethod] = useState(null);
  const [previewMode, setPreviewMode] = useState(() => {
    if (typeof window === 'undefined') return null;
    const p = new URLSearchParams(window.location.search).get('preview');
    return p === 'pin' || p === 'home' ? p : null;
  });

  const [toast, setToast] = useState(null);
  const [burstKey, setBurstKey] = useState(0);
  const [clipboardSecondsLeft, setClipboardSecondsLeft] = useState(0);
  const toastTimerRef = useRef(null);
  const clipTimerRef = useRef(null);

  const triggerBurst = () => setBurstKey((k) => k + 1);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && isUnlocked) {
        hiddenAtRef.current = Date.now();
      } else if (!document.hidden && hiddenAtRef.current && isUnlocked) {
        const elapsed = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (elapsed >= (meta.autoLockSeconds ?? 60) * 1000) {
          handleLock();
          showToast('Vault auto-locked for your security.');
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [isUnlocked, meta.autoLockSeconds]);

  // Idle inactivity auto-lock timer (defaults to 60s when > 0)
  useEffect(() => {
    if (!isUnlocked) return undefined;
    const timeoutSeconds = meta.autoLockSeconds ?? 60;
    if (timeoutSeconds <= 0) return undefined;

    let idleTimer = null;
    const resetIdleTimer = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        handleLock();
        showToast('Vault locked after inactivity.');
      }, timeoutSeconds * 1000);
    };

    const events = ['pointerdown', 'keydown', 'mousemove', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    return () => {
      window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [isUnlocked, meta.autoLockSeconds]);

  const decryptServerAccounts = async (rows, pin, mainGmail, saltBase64) => {
    const aesKey = await deriveAesKeyCached(pin, mainGmail, saltBase64);
    const webAllowedRows = rows.filter((r) => r.category !== 'Banking');
    return Promise.all(
      webAllowedRows.map(async (row) => {
        const [password, notes, history] = await Promise.all([
          decryptFieldWithKey(row.encrypted_password, row.password_iv, aesKey),
          row.encrypted_notes
            ? decryptFieldWithKey(row.encrypted_notes, row.notes_iv, aesKey)
            : Promise.resolve(''),
          Promise.all(
            (row.history || []).map(async (h) => ({
              id: h.id,
              password: await decryptFieldWithKey(h.encrypted_password, h.password_iv, aesKey),
              changedAtMillis: h.changed_at_ms
            }))
          )
        ]);
        return {
          id: row.id,
          appName: row.app_name,
          category: row.category,
          gmail: row.gmail,
          username: row.username,
          password,
          notes,
          createdAtMillis: row.created_at_ms,
          updatedAtMillis: row.updated_at_ms,
          history
        };
      })
    );
  };

  const encryptAccountForApi = async (acc, pin, mainGmail, saltBase64) => {
    const encPass = await encryptField(acc.password, pin, mainGmail, saltBase64);
    const encNotes = await encryptField(acc.notes || '', pin, mainGmail, saltBase64);
    return {
      id: acc.id,
      app_name: acc.appName,
      category: acc.category || 'Other',
      gmail: acc.gmail,
      username: acc.username || '',
      encrypted_password: encPass.cipherText,
      password_iv: encPass.iv,
      encrypted_notes: encNotes.cipherText,
      notes_iv: encNotes.iv,
      created_at_ms: acc.createdAtMillis,
      updated_at_ms: acc.updatedAtMillis
    };
  };

  const finishAuthSuccess = async ({
    cleanGmail,
    phoneNumber,
    pin,
    saltBase64,
    accounts,
    enableFingerprint,
    token,
    deviceTrustToken,
    connected,
    methodLabel
  }) => {
    const nextPayload = { mainGmail: cleanGmail, accounts, updatedAtMillis: Date.now() };
    const nextMeta = {
      ...meta,
      isSetupComplete: true,
      mainGmail: cleanGmail,
      phoneNumber: phoneNumber || meta.phoneNumber || '',
      saltBase64,
      deviceTrustToken: deviceTrustToken || meta.deviceTrustToken || ''
    };

    activePinRef.current = pin;
    activeSaltRef.current = saltBase64;
    authTokenRef.current = token;
    setBackendConnected(connected);
    setPayload(nextPayload);
    setMeta(nextMeta);
    VaultStorage.saveMeta(nextMeta);
    setIsSetupComplete(true);

    // Save local encrypted backup after unlock transition so UI stays at 60fps
    setTimeout(() => {
      encryptVault(nextPayload, pin).then((env) => VaultStorage.saveEnvelope(env)).catch(() => {});
    }, 250);

    setUnlockBurstMethod(methodLabel || (enableFingerprint ? 'Fingerprint & Vault' : 'Master Key'));
    await new Promise((r) => setTimeout(r, 180));
    setUnlockBurstMethod(null);
    setIsUnlocked(true);
    setTab('home');

    if (enableFingerprint) {
      try {
        await registerFingerprintUnlock(cleanGmail, pin);
        setFingerprintReady(true);
      } catch {
        setFingerprintReady(false);
      }
    }
  };

  const handleRequestOtp = async ({ purpose, channel, mainGmail, phoneNumber, pin }) => {
    setIsBusy(true);
    const cleanGmail = (mainGmail || '').trim().toLowerCase();
    const cleanPhone = (phoneNumber || '').trim();
    const baseUrl = meta.backendBaseUrl;

    try {
      if (purpose === 'setup') {
        const challenge = await VaultApi.requestOtp(baseUrl, {
          purpose: 'setup',
          channel,
          mainGmail: cleanGmail,
          phoneNumber: cleanPhone || null
        });
        if (challenge.delivery === 'firebase') {
          return { error: 'Please restart backend server once so Twilio SMS mode activates.' };
        }
        return { challenge };
      }

      const saltInfo = await VaultApi.getSalt(baseUrl, {
        mainGmail: cleanGmail || null,
        phoneNumber: cleanPhone || null
      });
      if (!saltInfo.exists || !saltInfo.salt_base64) {
        return {
          error:
            channel === 'sms'
              ? 'No vault found for this mobile number. Create a new vault first.'
              : 'No vault found for this Gmail. Please create a new vault first.'
        };
      }

      const resolvedGmail = saltInfo.main_gmail;
      const verifier = await deriveAuthVerifier(pin, resolvedGmail, saltInfo.salt_base64);
      const challenge = await VaultApi.requestOtp(baseUrl, {
        purpose: 'login',
        channel,
        mainGmail: resolvedGmail,
        phoneNumber: cleanPhone || null,
        authVerifier: verifier
      });
      if (challenge.delivery === 'firebase') {
        return { error: 'Please restart backend server once so Twilio SMS mode activates.' };
      }
      return { challenge };
    } catch (err) {
      return {
        error: err?.message || 'Could not send OTP. Check that the backend server is running.'
      };
    } finally {
      setIsBusy(false);
    }
  };

  const handleSetupComplete = async (mainGmail, phoneNumber, pin, enableFingerprint, otpData) => {
    setIsBusy(true);
    const cleanGmail = mainGmail.trim().toLowerCase();
    const saltBase64 = generateSaltBase64();
    const baseUrl = meta.backendBaseUrl;

    try {
      const verifier = await deriveAuthVerifier(pin, cleanGmail, saltBase64);
      const auth = await VaultApi.setup(baseUrl, {
        mainGmail: cleanGmail,
        phoneNumber: phoneNumber.trim() || null,
        authVerifier: verifier,
        saltBase64,
        otpChallengeId: otpData.challengeId,
        otpCode: otpData.otpCode
      });
      await finishAuthSuccess({
        cleanGmail,
        phoneNumber: auth.phone_number,
        pin,
        saltBase64: auth.salt_base64,
        accounts: [],
        enableFingerprint,
        token: auth.access_token,
        deviceTrustToken: auth.device_trust_token,
        connected: true
      });
      showToast('Vault verified via OTP and connected to MySQL!');
      return '';
    } catch (err) {
      return err?.message || 'Vault setup failed. Please verify your OTP.';
    } finally {
      setIsBusy(false);
    }
  };

  const handleLoginExisting = async (mainGmail, pin, enableFingerprint, otpData, phoneNumber = '') => {
    setIsBusy(true);
    const cleanGmail = (otpData?.resolvedGmail || mainGmail).trim().toLowerCase();
    const baseUrl = meta.backendBaseUrl;

    try {
      const saltInfo = await VaultApi.getSalt(baseUrl, { mainGmail: cleanGmail });
      if (!saltInfo.exists || !saltInfo.salt_base64) {
        return 'No vault found for this account. Please create a new vault first.';
      }
      const verifier = await deriveAuthVerifier(pin, cleanGmail, saltInfo.salt_base64);
      const auth = await VaultApi.login(baseUrl, {
        mainGmail: cleanGmail,
        authVerifier: verifier,
        phoneNumber: phoneNumber.trim() || null,
        otpChallengeId: otpData.challengeId,
        otpCode: otpData.otpCode
      });
      const rows = await VaultApi.listAccounts(baseUrl, auth.access_token);
      const accounts = await decryptServerAccounts(rows, pin, cleanGmail, auth.salt_base64);

      await finishAuthSuccess({
        cleanGmail,
        phoneNumber: auth.phone_number,
        pin,
        saltBase64: auth.salt_base64,
        accounts,
        enableFingerprint,
        token: auth.access_token,
        deviceTrustToken: auth.device_trust_token,
        connected: true
      });
      showToast(`Verified & unlocked! (${accounts.length} accounts loaded)`);
      return '';
    } catch (err) {
      return err?.message || 'Login failed. Please check your OTP and PIN.';
    } finally {
      setIsBusy(false);
    }
  };

  const handleUnlockPin = async (pin, methodLabel = 'Master PIN') => {
    setIsBusy(true);
    setPinError('');
    const baseUrl = meta.backendBaseUrl;
    const cleanGmail = meta.mainGmail;

    // Try backend MySQL vault first using trusted device token (normal 4-digit PIN unlock, no OTP)
    if (cleanGmail && meta.deviceTrustToken) {
      try {
        const [saltInfo, preVerifier] = await Promise.all([
          VaultApi.getSalt(baseUrl, { mainGmail: cleanGmail }),
          meta.saltBase64 ? deriveAuthVerifier(pin, cleanGmail, meta.saltBase64) : Promise.resolve(null)
        ]);
        if (saltInfo.exists && saltInfo.salt_base64) {
          const verifier =
            preVerifier && saltInfo.salt_base64 === meta.saltBase64
              ? preVerifier
              : await deriveAuthVerifier(pin, cleanGmail, saltInfo.salt_base64);
          const auth = await VaultApi.login(baseUrl, {
            mainGmail: cleanGmail,
            authVerifier: verifier,
            deviceTrustToken: meta.deviceTrustToken
          });
          const rows = await VaultApi.listAccounts(baseUrl, auth.access_token);
          const accounts = await decryptServerAccounts(rows, pin, cleanGmail, auth.salt_base64);
          await finishAuthSuccess({
            cleanGmail,
            phoneNumber: auth.phone_number,
            pin,
            saltBase64: auth.salt_base64,
            accounts,
            enableFingerprint: false,
            token: auth.access_token,
            deviceTrustToken: auth.device_trust_token,
            connected: true,
            methodLabel
          });
          setIsBusy(false);
          return;
        }
      } catch (err) {
        if (String(err?.message || '').includes('Invalid Main Gmail or Master PIN')) {
          setIsBusy(false);
          setPinError('Wrong PIN. Please try again.');
          return;
        }
        // If server unreachable or device token expired, fall through to local encrypted cache
      }
    }

    const envelope = VaultStorage.loadEnvelope();
    if (!envelope) {
      setIsBusy(false);
      setIsSetupComplete(false);
      return;
    }

    try {
      const decrypted = await decryptVault(envelope, pin);
      activePinRef.current = pin;
      activeSaltRef.current = meta.saltBase64 || envelope.saltBase64;
      authTokenRef.current = null;
      setBackendConnected(false);
      setPayload(decrypted);
      setUnlockBurstMethod(methodLabel);
      await new Promise((r) => setTimeout(r, 180));
      setUnlockBurstMethod(null);
      setIsUnlocked(true);
      setPinError('');
    } catch {
      setPinError('Wrong PIN. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleUnlockFingerprint = async () => {
    setIsBusy(true);
    setPinError('');
    try {
      const recoveredPin = await unlockWithFingerprint();
      await handleUnlockPin(recoveredPin, 'Fingerprint');
    } catch (err) {
      setIsBusy(false);
      setPinError(err?.message || 'Fingerprint verification failed. Please enter your PIN.');
    }
  };

  const handleToggleFingerprint = async (enable) => {
    if (!enable) {
      await clearFingerprintUnlock();
      setFingerprintReady(false);
      showToast('Fingerprint unlock disabled.');
      return false;
    }
    if (!activePinRef.current || !meta.mainGmail) return false;
    try {
      await registerFingerprintUnlock(meta.mainGmail, activePinRef.current);
      setFingerprintReady(true);
      showToast('Fingerprint registered successfully!');
      return true;
    } catch (err) {
      showToast(err?.message || 'Fingerprint setup cancelled.');
      return false;
    }
  };

  const handleLock = () => {
    activePinRef.current = null;
    authTokenRef.current = null;
    setPayload(null);
    setIsUnlocked(false);
    setSelectedAccountId(null);
    setEditingAccountId(null);
    setPinError('');
  };

  const handleSwitchAccount = async () => {
    await clearFingerprintUnlock();
    VaultStorage.clearAll();
    setFingerprintReady(false);
    activePinRef.current = null;
    authTokenRef.current = null;
    setPayload(null);
    setMeta(VaultStorage.loadMeta());
    setIsUnlocked(false);
    setIsSetupComplete(false);
    setPinError('');
  };

  const handleDeleteVaultAccount = async () => {
    if (authTokenRef.current) {
      try {
        await VaultApi.deleteVaultAccount(meta.backendBaseUrl, authTokenRef.current);
      } catch (err) {
        showToast(`Could not delete server account: ${err.message}`);
        return;
      }
    }
    await clearFingerprintUnlock();
    VaultStorage.clearAll();
    setFingerprintReady(false);
    activePinRef.current = null;
    authTokenRef.current = null;
    setBackendConnected(false);
    setPayload(null);
    setMeta(VaultStorage.loadMeta());
    setSelectedAccountId(null);
    setEditingAccountId(null);
    setIsUnlocked(false);
    setIsSetupComplete(false);
    setPinError('');
    showToast('Your OneVault account and all saved data were deleted.');
  };

  const persistLocalCache = async (nextPayload) => {
    setPayload(nextPayload);
    if (activePinRef.current) {
      const envelope = await encryptVault(nextPayload, activePinRef.current);
      VaultStorage.saveEnvelope(envelope);
    }
  };

  const handleSaveAccount = async (incoming) => {
    if (incoming.category === 'Banking') {
      showToast('Banking passwords are Mobile-App Only and excluded from the website.');
      return;
    }
    if (!incoming.appName?.trim() || !incoming.gmail?.trim() || !incoming.password) {
      showToast('Please fill in App Name, Gmail, and Password.');
      return;
    }
    const isEdit = Boolean(incoming.id);
    const assignedId = incoming.id || crypto.randomUUID();
    const next = upsertAccount(payload, { ...incoming, id: assignedId });
    const savedLocal = next.accounts.find((a) => a.id === assignedId);

    if (authTokenRef.current && activePinRef.current && activeSaltRef.current) {
      try {
        const apiBody = await encryptAccountForApi(
          savedLocal,
          activePinRef.current,
          meta.mainGmail,
          activeSaltRef.current
        );
        if (isEdit) {
          await VaultApi.updateAccount(meta.backendBaseUrl, authTokenRef.current, assignedId, apiBody);
        } else {
          await VaultApi.createAccount(meta.backendBaseUrl, authTokenRef.current, apiBody);
        }
        setBackendConnected(true);
      } catch (err) {
        showToast(`MySQL sync error: ${err.message}`);
      }
    }

    await persistLocalCache(next);
    setEditingAccountId(null);
    setTab('home');
    setSelectedAccountId(assignedId);
    showToast(isEdit ? `${incoming.appName} updated!` : `${incoming.appName} saved and encrypted!`);
  };

  const handleQuickUpdatePassword = async (accountId, newPassword) => {
    const existing = payload.accounts.find((a) => a.id === accountId);
    if (!existing) return;
    if (existing.password === newPassword) {
      showToast('New password is the same as the current one.');
      return;
    }
    const next = upsertAccount(payload, { ...existing, password: newPassword });
    const updatedAcc = next.accounts.find((a) => a.id === accountId);

    if (authTokenRef.current && activePinRef.current && activeSaltRef.current) {
      try {
        const apiBody = await encryptAccountForApi(
          updatedAcc,
          activePinRef.current,
          meta.mainGmail,
          activeSaltRef.current
        );
        const serverRow = await VaultApi.updateAccount(
          meta.backendBaseUrl,
          authTokenRef.current,
          accountId,
          apiBody
        );
        if (serverRow?.history?.length) {
          const decryptedHistory = await Promise.all(
            serverRow.history.map(async (h, idx) => ({
              id: h.id,
              password: updatedAcc.history?.[idx]?.password ?? '',
              changedAtMillis: h.changed_at_ms
            }))
          );
          next.accounts = next.accounts.map((a) =>
            a.id === accountId ? { ...a, history: decryptedHistory } : a
          );
        }
        setBackendConnected(true);
      } catch (err) {
        showToast(`MySQL sync error: ${err.message}`);
      }
    }

    await persistLocalCache(next);
    triggerBurst();
    showToast('New password saved! Previous password moved to History.');
  };

  const handleRemoveHistoryEntry = async (accountId, historyIndex, historyId) => {
    if (authTokenRef.current && historyId) {
      try {
        await VaultApi.deleteHistoryEntry(
          meta.backendBaseUrl,
          authTokenRef.current,
          accountId,
          historyId
        );
      } catch (err) {
        showToast(`Could not remove history entry: ${err.message}`);
        return;
      }
    }
    const next = {
      ...payload,
      accounts: payload.accounts.map((acc) => {
        if (acc.id !== accountId) return acc;
        const nextHistory = (acc.history || []).filter((_, idx) =>
          historyId ? _.id !== historyId : idx !== historyIndex
        );
        return { ...acc, history: nextHistory };
      }),
      updatedAtMillis: Date.now()
    };
    await persistLocalCache(next);
    showToast('Old password removed from history.');
  };

  const handleChangeMasterPin = async (currentPin, newPin) => {
    if (!activePinRef.current || currentPin !== activePinRef.current) {
      return 'Current Master PIN is incorrect.';
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      return 'New Master PIN must be 4 to 6 digits.';
    }
    if (newPin === currentPin) {
      return 'New PIN must be different from your current PIN.';
    }

    const newSaltBase64 = generateSaltBase64();
    const accountsList = payload?.accounts || [];

    if (authTokenRef.current) {
      try {
        const currentSalt = activeSaltRef.current || meta.saltBase64;
        const [currentVerifier, newVerifier] = await Promise.all([
          deriveAuthVerifier(currentPin, meta.mainGmail, currentSalt),
          deriveAuthVerifier(newPin, meta.mainGmail, newSaltBase64)
        ]);

        const reEncryptedAccounts = await Promise.all(
          accountsList.map(async (acc) => {
            const [encPass, encNotes, encHistory] = await Promise.all([
              encryptField(acc.password, newPin, meta.mainGmail, newSaltBase64),
              encryptField(acc.notes || '', newPin, meta.mainGmail, newSaltBase64),
              Promise.all(
                (acc.history || [])
                  .filter((h) => Boolean(h.id))
                  .map(async (h) => {
                    const encH = await encryptField(h.password, newPin, meta.mainGmail, newSaltBase64);
                    return {
                      id: h.id,
                      encrypted_password: encH.cipherText,
                      password_iv: encH.iv,
                      changed_at_ms: h.changedAtMillis
                    };
                  })
              )
            ]);
            return {
              id: acc.id,
              encrypted_password: encPass.cipherText,
              password_iv: encPass.iv,
              encrypted_notes: encNotes.cipherText,
              notes_iv: encNotes.iv,
              history: encHistory
            };
          })
        );

        const auth = await VaultApi.changePin(meta.backendBaseUrl, authTokenRef.current, {
          current_auth_verifier: currentVerifier,
          new_auth_verifier: newVerifier,
          new_salt_base64: newSaltBase64,
          accounts: reEncryptedAccounts
        });

        authTokenRef.current = auth.access_token;
        activeSaltRef.current = auth.salt_base64;
        const nextMeta = {
          ...meta,
          saltBase64: auth.salt_base64,
          deviceTrustToken: auth.device_trust_token
        };
        setMeta(nextMeta);
        VaultStorage.saveMeta(nextMeta);
      } catch (err) {
        return err?.message || 'Could not update Master PIN on server.';
      }
    }

    activePinRef.current = newPin;
    await persistLocalCache({ ...payload, updatedAtMillis: Date.now() });

    if (hasRegisteredFingerprint()) {
      try {
        await registerFingerprintUnlock(meta.mainGmail, newPin);
      } catch {
        // user can re-enable fingerprint anytime in Settings
      }
    }

    showToast('Master PIN updated and all passwords re-encrypted!');
    return '';
  };

  const handleDeleteAccount = async (accountId) => {
    if (authTokenRef.current) {
      try {
        await VaultApi.deleteAccount(meta.backendBaseUrl, authTokenRef.current, accountId);
      } catch (err) {
        showToast(`MySQL delete error: ${err.message}`);
      }
    }
    const next = deleteAccountById(payload, accountId);
    await persistLocalCache(next);
    setSelectedAccountId(null);
    showToast('Account deleted from vault.');
  };

  const handleCopy = (label, value, sensitive) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    triggerBurst();
    if (!sensitive) {
      showToast(`${label} copied!`);
      return;
    }
    clearInterval(clipTimerRef.current);
    let sec = 30;
    setClipboardSecondsLeft(sec);
    showToast(`${label} copied! Clipboard will auto-clear in 30s.`);
    clipTimerRef.current = setInterval(() => {
      sec -= 1;
      setClipboardSecondsLeft(sec);
      if (sec <= 0) {
        clearInterval(clipTimerRef.current);
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
        showToast('Clipboard cleared for your security.');
      }
    }, 1000);
  };

  const handleExportBackup = async () => {
    if (!payload || !activePinRef.current) return;
    triggerBurst();
    const envelope = await encryptVault(payload, activePinRef.current);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'OneVault_Backup.vault';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Encrypted OneVault_Backup.vault downloaded!');
  };

  const handleImportBackup = async (rawJson, pin) => {
    try {
      const envelope = JSON.parse(rawJson);
      const imported = await decryptVault(envelope, pin);
      const existingIds = new Set((payload?.accounts || []).map((a) => a.id));
      const newOnes = (imported.accounts || []).filter((a) => !existingIds.has(a.id));

      if (authTokenRef.current && activePinRef.current && activeSaltRef.current && newOnes.length > 0) {
        const encryptedRows = [];
        for (const acc of newOnes) {
          encryptedRows.push(
            await encryptAccountForApi(acc, activePinRef.current, meta.mainGmail, activeSaltRef.current)
          );
        }
        await VaultApi.bulkImport(meta.backendBaseUrl, authTokenRef.current, encryptedRows);
      }

      const nextPayload = {
        mainGmail: payload?.mainGmail || imported.mainGmail,
        accounts: [...(payload?.accounts || []), ...newOnes],
        updatedAtMillis: Date.now()
      };
      await persistLocalCache(nextPayload);
      showToast(`Backup restored (${imported.accounts.length} accounts)!`);
    } catch {
      showToast('Restore failed: Wrong PIN or invalid .vault file.');
    }
  };

  const handleUpdateSettings = (updates) => {
    const nextMeta = { ...meta, ...updates };
    setMeta(nextMeta);
    VaultStorage.saveMeta(nextMeta);
    showToast('Security settings saved!');
  };

  const accounts = useMemo(
    () => (payload?.accounts || []).filter((a) => a.category !== 'Banking'),
    [payload]
  );
  const distinctGmails = useMemo(
    () => Array.from(new Set(accounts.map((a) => a.gmail.toLowerCase()).filter(Boolean))).sort(),
    [accounts]
  );
  const staleCount = useMemo(() => accounts.filter((a) => isAccountStale(a)).length, [accounts]);
  const reusedCount = useMemo(() => reusedPasswordCount(accounts), [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchSearch =
        !q ||
        acc.appName.toLowerCase().includes(q) ||
        acc.gmail.toLowerCase().includes(q) ||
        (acc.username || '').toLowerCase().includes(q) ||
        (acc.notes || '').toLowerCase().includes(q);
      const matchGmail = !selectedGmail || acc.gmail.toLowerCase() === selectedGmail.toLowerCase();
      const matchCat = !selectedCategory || acc.category === selectedCategory;
      const matchStale = !staleOnly || isAccountStale(acc);
      return matchSearch && matchGmail && matchCat && matchStale;
    });
  }, [accounts, searchQuery, selectedGmail, selectedCategory, staleOnly]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || null;
  const editingAccount = accounts.find((a) => a.id === editingAccountId) || null;

  const previewFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PREVIEW_FAKE_ACCOUNTS.filter((acc) => {
      const matchSearch =
        !q ||
        acc.appName.toLowerCase().includes(q) ||
        acc.gmail.toLowerCase().includes(q) ||
        (acc.username || '').toLowerCase().includes(q);
      const matchGmail = !selectedGmail || acc.gmail.toLowerCase() === selectedGmail.toLowerCase();
      const matchCat = !selectedCategory || acc.category === selectedCategory;
      const matchStale = !staleOnly || isAccountStale(acc);
      return matchSearch && matchGmail && matchCat && matchStale;
    });
  }, [searchQuery, selectedGmail, selectedCategory, staleOnly]);

  const previewGmails = useMemo(
    () => Array.from(new Set(PREVIEW_FAKE_ACCOUNTS.map((a) => a.gmail.toLowerCase()))).sort(),
    []
  );

  return (
    <div className="relative min-h-screen bg-[#05070F] text-[#F4F7FF] flex flex-col items-center justify-center p-0 sm:p-4">
      <Vault3DBackground />
      {unlockBurstMethod && (
        <Vault3DUnlockTransition
          mainGmail={previewMode ? PREVIEW_SAMPLE_META.mainGmail : meta.mainGmail}
          method={unlockBurstMethod}
        />
      )}

      {/* Desktop View & Phase 1 Preview Switcher */}
      <div className="hidden sm:flex items-center gap-2 mb-3 z-10">
        <button
          type="button"
          onClick={() => setWideMode((w) => !w)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ov-glass hover:border-[#2EE59D]/55 text-xs text-[#94A3B8] hover:text-[#F4F7FF] transition cursor-pointer"
        >
          {wideMode ? <Smartphone className="w-3.5 h-3.5 text-[#2EE59D]" /> : <Maximize2 className="w-3.5 h-3.5 text-[#2EE59D]" />}
          {wideMode ? 'Mobile App Frame' : 'Wide Dashboard'}
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode((m) => (m === 'pin' ? 'home' : m === 'home' ? null : 'pin'))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ov-glass hover:border-[#38BDF8]/55 text-xs text-[#38BDF8] transition cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          {previewMode === 'pin'
            ? 'Preview: Home Screen'
            : previewMode === 'home'
              ? 'Exit Preview'
              : 'Preview PIN / Home'}
        </button>
      </div>

      {/* Main Living Vault App Shell */}
      <div
        className={`relative z-10 w-full ${
          wideMode ? 'max-w-4xl' : 'max-w-[430px]'
        } h-[100dvh] sm:h-[min(92vh,840px)] sm:rounded-[28px] ov-glass-gradient-border overflow-hidden flex flex-col transition-[max-width] duration-200`}
      >
        {toast && (
          <div className="absolute top-3 inset-x-3 z-50 rounded-2xl ov-glass border-[#2EE59D]/60 px-3.5 py-2.5 shadow-xl flex items-center gap-2 text-xs text-[#F4F7FF]">
            <CheckCircle2 className="w-4 h-4 text-[#2EE59D] shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {previewMode === 'pin' ? (
            <LockVaultScreen
              mainGmail={PREVIEW_SAMPLE_META.mainGmail}
              pinError={pinError}
              isBusy={false}
              fingerprintReady={true}
              onUnlockPin={(entered) => {
                if (entered === '1234') {
                  setPinError('');
                  setUnlockBurstMethod('4-Digit PIN');
                  setTimeout(() => {
                    setUnlockBurstMethod(null);
                    setPreviewMode('home');
                  }, 520);
                } else {
                  setPinError('Wrong PIN (try 1234 in preview)');
                }
              }}
              onUnlockFingerprint={() => {
                setUnlockBurstMethod('Fingerprint');
                setTimeout(() => {
                  setUnlockBurstMethod(null);
                  setPreviewMode('home');
                }, 520);
              }}
              onSwitchAccount={() => setPreviewMode('home')}
            />
          ) : previewMode === 'home' ? (
            <VaultHome
              mainGmail={PREVIEW_SAMPLE_META.mainGmail}
              accounts={PREVIEW_FAKE_ACCOUNTS}
              filteredAccounts={previewFiltered}
              distinctGmails={previewGmails}
              staleCount={PREVIEW_FAKE_ACCOUNTS.filter((a) => isAccountStale(a)).length}
              reusedCount={0}
              searchQuery={searchQuery}
              selectedGmail={selectedGmail}
              selectedCategory={selectedCategory}
              staleOnly={staleOnly}
              wideMode={wideMode}
              onSearchChange={setSearchQuery}
              onSelectGmail={setSelectedGmail}
              onSelectCategory={setSelectedCategory}
              onResetFilters={() => {
                setSearchQuery('');
                setSelectedGmail(null);
                setSelectedCategory(null);
                setStaleOnly(false);
              }}
              onToggleStaleOnly={() => {
                setStaleOnly((s) => !s);
                setSelectedGmail(null);
              }}
              onOpenAccount={() => showToast('Detail screen comes in Phase 2 after your review.')}
              onQuickUpdatePassword={() => showToast('Preview password updated!')}
              onRemoveAccount={() => showToast('Preview remove action confirmed!')}
              onAddClick={() => showToast('Add screen comes in Phase 2 after your review.')}
              onLockClick={() => setPreviewMode('pin')}
              onOpenProfile={() => showToast('Profile screen comes in Phase 2 after your review.')}
            />
          ) : !isSetupComplete ? (
            <SetupVaultScreen
              isBusy={isBusy}
              onRequestOtp={handleRequestOtp}
              onSetupComplete={handleSetupComplete}
              onLoginExisting={handleLoginExisting}
            />
          ) : !isUnlocked ? (
            <LockVaultScreen
              mainGmail={meta.mainGmail}
              pinError={pinError}
              isBusy={isBusy}
              fingerprintReady={fingerprintReady}
              onUnlockPin={handleUnlockPin}
              onUnlockFingerprint={handleUnlockFingerprint}
              onSwitchAccount={handleSwitchAccount}
            />
          ) : selectedAccount ? (
            <AccountDetail
              account={selectedAccount}
              clipboardSecondsLeft={clipboardSecondsLeft}
              onBack={() => setSelectedAccountId(null)}
              onEditFull={() => {
                setEditingAccountId(selectedAccount.id);
                setSelectedAccountId(null);
                setTab('add');
              }}
              onDelete={() => handleDeleteAccount(selectedAccount.id)}
              onCopy={handleCopy}
              onQuickUpdatePassword={(np) => handleQuickUpdatePassword(selectedAccount.id, np)}
              onRemoveHistoryEntry={(idx, histId) =>
                handleRemoveHistoryEntry(selectedAccount.id, idx, histId)
              }
            />
          ) : tab === 'add' ? (
            <AddEditAccount
              mainGmail={meta.mainGmail}
              knownGmails={distinctGmails}
              editingAccount={editingAccount}
              onSave={handleSaveAccount}
              onCancel={() => {
                setEditingAccountId(null);
                setTab('home');
              }}
            />
          ) : tab === 'profile' ? (
            <ProfileSettings
              meta={meta}
              accountCount={accounts.length}
              onToggleFingerprint={handleToggleFingerprint}
              onChangeMasterPin={handleChangeMasterPin}
              onLockVault={handleLock}
              onSwitchAccount={handleSwitchAccount}
              onDeleteAccount={handleDeleteVaultAccount}
              onShowToast={showToast}
            />
          ) : tab === 'backup' ? (
            <BackupSync
              meta={meta}
              accountCount={accounts.length}
              backendConnected={backendConnected}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onToggleFingerprint={handleToggleFingerprint}
              onUpdateSettings={handleUpdateSettings}
            />
          ) : (
            <VaultHome
              mainGmail={meta.mainGmail}
              accounts={accounts}
              filteredAccounts={filteredAccounts}
              distinctGmails={distinctGmails}
              staleCount={staleCount}
              reusedCount={reusedCount}
              searchQuery={searchQuery}
              selectedGmail={selectedGmail}
              selectedCategory={selectedCategory}
              staleOnly={staleOnly}
              wideMode={wideMode}
              onSearchChange={setSearchQuery}
              onSelectGmail={setSelectedGmail}
              onSelectCategory={setSelectedCategory}
              onResetFilters={() => {
                setSearchQuery('');
                setSelectedGmail(null);
                setSelectedCategory(null);
                if (staleOnly) setStaleOnly(false);
              }}
              onToggleStaleOnly={() => {
                setStaleOnly((s) => !s);
                setSelectedGmail(null);
              }}
              onOpenAccount={(id) => setSelectedAccountId(id)}
              onQuickUpdatePassword={handleQuickUpdatePassword}
              onRemoveAccount={handleDeleteAccount}
              onAddClick={() => {
                setEditingAccountId(null);
                setTab('add');
              }}
              onLockClick={handleLock}
              onOpenProfile={() => {
                setEditingAccountId(null);
                setTab('profile');
              }}
            />
          )}
        </div>

        {((isSetupComplete && isUnlocked && !selectedAccount) || previewMode === 'home') && (
          <FloatingGlassDock
            activeTab={previewMode === 'home' ? 'home' : tab}
            onSelectTab={(nextTab) => {
              if (previewMode === 'home') {
                setTab(nextTab);
                return;
              }
              setEditingAccountId(null);
              setTab(nextTab);
            }}
          />
        )}
        <ParticleBurst burstKey={burstKey} />
      </div>
    </div>
  );
}
