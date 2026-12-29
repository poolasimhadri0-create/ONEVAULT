import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import {
  checkBiometricAvailability,
  hasRegisteredFingerprint,
  unlockWithFingerprint
} from '../security/biometricWebAuthn';

export function ProfileSettings({
  meta,
  accountCount,
  onToggleFingerprint,
  onChangeMasterPin,
  onLockVault,
  onSwitchAccount,
  onDeleteAccount,
  onShowToast
}) {
  const [bioSupport, setBioSupport] = useState({ supported: false, reason: '' });
  const [fpRegistered, setFpRegistered] = useState(() => hasRegisteredFingerprint());
  const [fpBusy, setFpBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  useEffect(() => {
    checkBiometricAvailability().then(setBioSupport);
  }, []);

  const avatarLetter = (meta.mainGmail || 'U').trim().charAt(0).toUpperCase();

  const handleToggleFp = async () => {
    setFpBusy(true);
    try {
      const next = await onToggleFingerprint(!fpRegistered);
      setFpRegistered(next);
    } finally {
      setFpBusy(false);
    }
  };

  const handleTestFingerprint = async () => {
    setFpBusy(true);
    try {
      await unlockWithFingerprint();
      onShowToast('Fingerprint verified! Ready for instant login.');
    } catch (err) {
      onShowToast(err?.message || 'Fingerprint test cancelled.');
    } finally {
      setFpBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAccount();
    } finally {
      setDeleting(false);
    }
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    if (currentPin.length < 4) {
      setPinError('Enter your current Master PIN.');
      return;
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinError('New Master PIN must be 4 to 6 digits.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError('New PINs do not match.');
      return;
    }
    setPinError('');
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

  return (
    <div className="h-full overflow-y-auto vault-scroll p-4 sm:p-5 space-y-4 pb-10 animate-vault-enter">
      <div>
        <h1 className="text-xl font-bold text-[#F3F6FC]">Profile Settings</h1>
        <p className="text-xs text-[#94A3B8]">
          Manage your primary Gmail identity, fingerprint login, and account.
        </p>
      </div>

      {/* User Profile Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#13293D] via-[#151E32] to-[#0E2925] border border-[#2EE59D]/35 p-4 flex items-center gap-3.5 shadow-lg">
        <div className="w-13 h-13 rounded-2xl bg-[#2EE59D]/20 border border-[#2EE59D]/55 flex items-center justify-center text-xl font-bold text-[#2EE59D] shrink-0">
          {avatarLetter}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs text-[#2EE59D] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Primary Vault Profile
          </div>
          <p className="text-sm font-semibold text-[#F3F6FC] truncate mt-0.5 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
            <span className="truncate">{meta.mainGmail}</span>
          </p>
          {meta.phoneNumber && (
            <p className="text-xs text-[#38BDF8] truncate mt-0.5 flex items-center gap-1.5">
              <Phone className="w-3 h-3 shrink-0" />
              <span>{meta.phoneNumber}</span>
            </p>
          )}
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            {accountCount} saved accounts • AES-256-GCM encrypted
          </p>
        </div>
      </div>

      {/* Fingerprint Login Setup Card */}
      <div className="rounded-3xl bg-[#151E32]/95 border border-[#283655] p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              fpRegistered ? 'bg-[#2EE59D]/18 text-[#2EE59D]' : 'bg-[#6C8CFF]/15 text-[#6C8CFF]'
            }`}
          >
            <Fingerprint className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#F3F6FC]">Fingerprint Login</h2>
              {fpRegistered && (
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#2EE59D]/15 text-[#2EE59D] font-medium">
                  <CheckCircle2 className="w-3 h-3" />
                  Active
                </span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {!bioSupport.supported
                ? bioSupport.reason
                : fpRegistered
                  ? 'Touch your fingerprint sensor on the lock screen to open the app instantly.'
                  : 'Add your fingerprint so you can unlock and open the app with one touch.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!bioSupport.supported || fpBusy}
            onClick={handleToggleFp}
            className={`py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer ${
              !bioSupport.supported
                ? 'bg-[#070B14] text-[#64748B] cursor-not-allowed col-span-2'
                : fpRegistered
                  ? 'border border-[#FB7185]/60 text-[#FB7185] hover:bg-[#FB7185]/10'
                  : 'bg-[#2EE59D] hover:bg-[#25cf8d] text-[#06291C] col-span-2'
            }`}
          >
            {fpBusy
              ? 'Verifying...'
              : fpRegistered
                ? 'Remove Fingerprint'
                : 'Add Fingerprint Now'}
          </button>

          {fpRegistered && bioSupport.supported && (
            <button
              type="button"
              disabled={fpBusy}
              onClick={handleTestFingerprint}
              className="py-2.5 rounded-2xl border border-[#2EE59D]/55 bg-[#2EE59D]/10 text-[#2EE59D] text-xs font-semibold hover:bg-[#2EE59D]/18 transition cursor-pointer"
            >
              Test Fingerprint
            </button>
          )}
        </div>
      </div>

      {/* Update Master PIN Card */}
      <div className="rounded-3xl bg-[#151E32]/95 border border-[#283655] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#2EE59D]/15 text-[#2EE59D] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F3F6FC]">Update Master PIN</h2>
              <p className="text-[11px] text-[#94A3B8]">
                Change your 4–6 digit vault unlock PIN &amp; re-encrypt all passwords
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowPinForm((v) => !v);
              setPinError('');
            }}
            className="px-3 py-1.5 rounded-xl bg-[#070B14]/70 border border-[#283655] hover:border-[#2EE59D]/60 text-xs font-semibold text-[#2EE59D] shrink-0 cursor-pointer"
          >
            {showPinForm ? 'Close' : 'Update'}
          </button>
        </div>

        {showPinForm && (
          <form onSubmit={handlePinSubmit} className="space-y-2.5 pt-1">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={currentPin}
              onChange={(e) => { setCurrentPin(e.target.value.replace(/\D/g, '')); setPinError(''); }}
              placeholder="Current Master PIN"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm tracking-widest text-[#F3F6FC] placeholder:tracking-normal focus:outline-none focus:border-[#2EE59D]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => { setNewPin(e.target.value.replace(/\D/g, '')); setPinError(''); }}
                placeholder="New PIN (4-6)"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm tracking-widest text-[#F3F6FC] placeholder:tracking-normal focus:outline-none focus:border-[#2EE59D]"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmNewPin}
                onChange={(e) => { setConfirmNewPin(e.target.value.replace(/\D/g, '')); setPinError(''); }}
                placeholder="Confirm PIN"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm tracking-widest text-[#F3F6FC] placeholder:tracking-normal focus:outline-none focus:border-[#2EE59D]"
              />
            </div>
            {pinError && <p className="text-xs text-[#FB7185] font-medium">{pinError}</p>}
            <button
              type="submit"
              disabled={pinBusy}
              className="w-full py-2.5 rounded-2xl bg-[#2EE59D] hover:bg-[#25cf8d] disabled:opacity-50 text-[#06291C] text-xs font-bold cursor-pointer"
            >
              {pinBusy ? 'Re-encrypting Vault...' : 'Save New Master PIN'}
            </button>
          </form>
        )}
      </div>

      {/* Session Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onLockVault}
          className="py-2.5 rounded-2xl border border-[#283655] bg-[#151E32] hover:border-[#2EE59D]/55 text-xs font-semibold text-[#F3F6FC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5 text-[#2EE59D]" />
          Lock App
        </button>
        <button
          type="button"
          onClick={onSwitchAccount}
          className="py-2.5 rounded-2xl border border-[#283655] bg-[#151E32] hover:border-[#6C8CFF]/55 text-xs font-semibold text-[#F3F6FC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-[#6C8CFF]" />
          Switch Gmail
        </button>
      </div>

      {/* Delete Account Card */}
      <div className="rounded-3xl bg-[#FB7185]/8 border border-[#FB7185]/35 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#FB7185] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[#FB7185]">Delete Account</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Permanently delete your vault, saved passwords, and history from this device and MySQL.
            </p>
          </div>
        </div>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="w-full py-2.5 rounded-2xl border border-[#FB7185]/60 text-[#FB7185] hover:bg-[#FB7185]/15 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Account
          </button>
        ) : (
          <div className="space-y-2 pt-1">
            <p className="text-xs text-[#F3F6FC] font-medium">
              Are you sure? This action cannot be undone.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="py-2 rounded-xl border border-[#283655] bg-[#151E32] text-xs font-semibold text-[#94A3B8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="py-2 rounded-xl bg-[#FB7185] hover:bg-[#f45b74] text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
