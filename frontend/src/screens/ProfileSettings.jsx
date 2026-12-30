import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { checkBiometricAvailability, hasRegisteredFingerprint } from '../security/biometricWebAuthn.js';

export function ProfileSettings({
  meta,
  accountCount,
  onToggleFingerprint,
  onChangeMasterPin,
  onLockVault,
  onSwitchAccount,
  onDeleteAccount,
  onShowToast,
}) {
  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fpEnabled, setFpEnabled] = useState(() =>
    Boolean(meta?.fingerprintEnabled || hasRegisteredFingerprint())
  );
  const [fpSupported, setFpSupported] = useState(true);
  const [fpReason, setFpReason] = useState('');

  React.useEffect(() => {
    checkBiometricAvailability().then(({ supported, reason }) => {
      setFpSupported(supported);
      setFpReason(reason || '');
    });
  }, []);

  const handleToggleFp = async () => {
    const nextState = await onToggleFingerprint?.(!fpEnabled);
    setFpEnabled(Boolean(nextState));
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    setPinError('');
    if (currentPin.length < 4 || newPin.length < 4) {
      setPinError('PIN must be 4 to 6 digits.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError('New PIN and Confirm PIN do not match.');
      return;
    }
    setPinBusy(true);
    try {
      const err = await onChangeMasterPin(currentPin, newPin);
      if (err) {
        setPinError(err);
      } else {
        setCurrentPin('');
        setNewPin('');
        setConfirmNewPin('');
        setShowPinForm(false);
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAccount();
    } catch (err) {
      onShowToast?.(err?.message || 'Could not delete account.');
      setDeleting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 pb-8"
    >
      {/* Profile Hero */}
      <div className="glass-card rounded-[26px] p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#2EE59D]/25 via-[#38BDF8]/20 to-[#8B5CF6]/25 border border-[#2EE59D]/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-[#2EE59D]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2EE59D]">
              Active Vault
            </p>
            <h1 className="font-heading text-base font-bold text-[#F3F6FC] truncate flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-[#38BDF8] shrink-0" />
              {meta?.mainGmail || 'vault@gmail.com'}
            </h1>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {accountCount} encrypted accounts • Zero-Knowledge AES-256-GCM
            </p>
          </div>
        </div>
      </div>

      {/* Security Controls */}
      <div className="glass-card rounded-[24px] p-4 space-y-3">
        <h2 className="font-heading text-sm font-bold text-[#F3F6FC] px-1">
          Security & Access
        </h2>

        {/* Fingerprint toggle */}
        <button
          type="button"
          onClick={handleToggleFp}
          disabled={!fpSupported}
          className="w-full min-h-[52px] rounded-2xl bg-[#070B14]/75 border border-white/10 hover:border-[#2EE59D]/45 px-4 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50"
        >
          <div className="flex items-center gap-3 text-left">
            <Fingerprint className={`w-5 h-5 ${fpEnabled ? 'text-[#2EE59D]' : 'text-[#94A3B8]'}`} />
            <div>
              <p className="text-xs font-semibold text-[#F3F6FC]">Fingerprint Unlock</p>
              <p className="text-[11px] text-[#94A3B8]">
                {fpSupported ? (fpEnabled ? 'Enabled via WebAuthn' : 'Tap to register biometric') : (fpReason || 'Unsupported on this browser')}
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
              fpEnabled
                ? 'bg-[#2EE59D]/18 text-[#2EE59D] border border-[#2EE59D]/45'
                : 'bg-white/8 text-[#94A3B8] border border-white/10'
            }`}
          >
            {fpEnabled && <CheckCircle2 className="w-3 h-3" />}
            {fpEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        {/* Change PIN collapsible */}
        <button
          type="button"
          onClick={() => {
            setShowPinForm((v) => !v);
            setPinError('');
          }}
          className="w-full min-h-[52px] rounded-2xl bg-[#070B14]/75 border border-white/10 hover:border-[#38BDF8]/45 px-4 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 text-left">
            <KeyRound className="w-5 h-5 text-[#38BDF8]" />
            <div>
              <p className="text-xs font-semibold text-[#F3F6FC]">Change Master PIN</p>
              <p className="text-[11px] text-[#94A3B8]">
                Re-encrypts every vault entry with a new key
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#38BDF8]">
            {showPinForm ? 'Close' : 'Update'}
          </span>
        </button>

        {showPinForm && (
          <form onSubmit={handlePinSubmit} className="rounded-2xl bg-[#070B14]/85 border border-white/10 p-4 space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#F3F6FC]">Current PIN</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => {
                  setCurrentPin(e.target.value.replace(/\D/g, ''));
                  setPinError('');
                }}
                placeholder="••••"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#0D1326] border border-white/12 font-mono text-sm tracking-widest text-[#F3F6FC] focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F3F6FC]">New PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => {
                    setNewPin(e.target.value.replace(/\D/g, ''));
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#0D1326] border border-white/12 font-mono text-sm tracking-widest text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F3F6FC]">Confirm PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmNewPin}
                  onChange={(e) => {
                    setConfirmNewPin(e.target.value.replace(/\D/g, ''));
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#0D1326] border border-white/12 font-mono text-sm tracking-widest text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
                />
              </div>
            </div>

            {pinError && <p className="text-xs font-medium text-[#FB7185]">{pinError}</p>}

            <button
              type="submit"
              disabled={pinBusy}
              className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] text-[#05070F] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {pinBusy ? 'Re-encrypting Vault...' : 'Save New Master PIN'}
            </button>
          </form>
        )}
      </div>

      {/* Session Actions */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onLockVault}
          className="min-h-[48px] rounded-2xl glass-card hover:border-[#2EE59D]/55 text-xs font-semibold text-[#F3F6FC] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Lock className="w-4 h-4 text-[#2EE59D]" />
          Lock Vault
        </button>
        <button
          type="button"
          onClick={onSwitchAccount}
          className="min-h-[48px] rounded-2xl glass-card hover:border-[#38BDF8]/55 text-xs font-semibold text-[#F3F6FC] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-[#38BDF8]" />
          Switch Account
        </button>
      </div>

      {/* Delete Account Zone */}
      <div className="rounded-[24px] bg-[#FB7185]/8 border border-[#FB7185]/35 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#FB7185] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-[#FB7185]">Delete Account</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
              Permanently remove your vault, encrypted passwords, and history from this device and backend server.
            </p>
          </div>
        </div>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="w-full min-h-[44px] rounded-2xl border border-[#FB7185]/60 text-[#FB7185] hover:bg-[#FB7185]/15 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete Account
          </button>
        ) : (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-[#F3F6FC]">
              Are you sure? This action cannot be undone.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] rounded-2xl border border-white/15 bg-[#0D1326] text-xs font-semibold text-[#94A3B8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[44px] rounded-2xl bg-[#FB7185] hover:bg-[#f45b74] text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
