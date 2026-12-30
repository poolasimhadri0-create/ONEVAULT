import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Delete,
  Fingerprint,
  KeyRound,
  LogIn,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone
} from 'lucide-react';
import { Vault3DShieldOrb } from '../components/Vault3D';
import { checkBiometricAvailability } from '../security/biometricWebAuthn';

function formatCountdown(seconds) {
  const s = Math.max(0, seconds);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function SetupVaultScreen({
  isBusy,
  onRequestOtp,
  onSetupComplete,
  onLoginExisting
}) {
  const [mode, setMode] = useState('create'); // 'create' | 'login'
  const [otpChannel, setOtpChannel] = useState('sms'); // 'sms' | 'email'
  const [step, setStep] = useState('credentials'); // 'credentials' | 'otp'
  const [mainGmail, setMainGmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [enableFingerprint, setEnableFingerprint] = useState(true);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioReason, setBioReason] = useState('');

  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    checkBiometricAvailability().then((res) => {
      setBioAvailable(res.supported);
      setBioReason(res.reason);
      if (!res.supported) setEnableFingerprint(false);
    });
  }, []);

  useEffect(() => {
    if (step !== 'otp') return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const resetToCredentials = (nextMode = mode, nextChannel = otpChannel) => {
    setMode(nextMode);
    setOtpChannel(nextChannel);
    setStep('credentials');
    setOtpChallenge(null);
    setOtpCode('');
    setError('');
  };

  const requestChannelOtp = async () => {
    const needEmailInput = mode === 'create' || otpChannel === 'email';
    const needPhoneInput = otpChannel === 'sms';

    if (needEmailInput && (!mainGmail.includes('@') || !mainGmail.includes('.'))) {
      setError('Please enter a valid Gmail address.');
      return;
    }
    if (needPhoneInput && phoneNumber.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile number for SMS OTP.');
      return;
    }
    if (pin.length < 4) {
      setError('Master PIN must be at least 4 digits.');
      return;
    }
    if (mode === 'create' && pin !== confirmPin) {
      setError('PINs do not match.');
      return;
    }

    setError('');
    const result = await onRequestOtp({
      purpose: mode === 'create' ? 'setup' : 'login',
      channel: otpChannel,
      mainGmail: needEmailInput ? mainGmail : '',
      phoneNumber: needPhoneInput ? phoneNumber : '',
      pin
    });

    if (result?.error) {
      setError(result.error);
      return;
    }

    setOtpChallenge(result.challenge);
    setOtpCode('');
    setSecondsLeft(result.challenge.expires_in_seconds || 300);
    setResendCooldown(15);
    setStep('otp');
  };

  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    await requestChannelOtp();
  };

  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      setError('Please enter the 6-digit OTP.');
      return;
    }
    if (!otpChallenge?.challenge_id) {
      setError('OTP session missing. Please request OTP again.');
      return;
    }
    setError('');

    const otpData = {
      challengeId: otpChallenge.challenge_id,
      otpCode,
      resolvedGmail: otpChallenge.main_gmail
    };

    if (mode === 'login') {
      const errMsg = await onLoginExisting(
        otpChallenge.main_gmail || mainGmail,
        pin,
        enableFingerprint && bioAvailable,
        otpData,
        isSms ? phoneNumber : ''
      );
      if (errMsg) setError(errMsg);
    } else {
      const errMsg = await onSetupComplete(
        mainGmail,
        isSms ? phoneNumber : '',
        pin,
        enableFingerprint && bioAvailable,
        otpData
      );
      if (errMsg) setError(errMsg);
    }
  };

  const isSms = otpChannel === 'sms';

  return (
    <div className="h-full overflow-y-auto vault-scroll p-6 space-y-5 animate-vault-enter">
      <div className="text-center space-y-2 pt-2">
        <Vault3DShieldOrb
          isError={Boolean(error)}
          isUnlocking={isBusy}
          typingEnergy={step === 'otp' ? otpCode.length : pin.length}
        />
        <h1 className="text-2xl font-bold tracking-tight text-[#F3F6FC]">
          {step === 'otp'
            ? isSms
              ? 'Verify Mobile OTP'
              : 'Verify Email OTP'
            : 'Welcome to OneVault'}
        </h1>
        <p className="text-xs text-[#94A3B8] leading-relaxed max-w-xs mx-auto">
          {step === 'otp'
            ? 'One-time verification for initial login. After this, unlock anytime with your 4-digit PIN.'
            : 'Choose Mobile Number OTP or Email OTP for initial login — after that, use your 4-digit PIN.'}
        </p>
      </div>

      {step === 'credentials' ? (
        <>
          {/* Mode Switch: Create New vs Login Existing */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#151E32] border border-[#283655]">
            <button
              type="button"
              onClick={() => resetToCredentials('create', otpChannel)}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mode === 'create'
                  ? 'bg-[#2EE59D] text-[#06291C]'
                  : 'text-[#94A3B8] hover:text-[#F3F6FC]'
              }`}
            >
              New Vault
            </button>
            <button
              type="button"
              onClick={() => resetToCredentials('login', otpChannel)}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#2EE59D] text-[#06291C]'
                  : 'text-[#94A3B8] hover:text-[#F3F6FC]'
              }`}
            >
              Existing Login
            </button>
          </div>

          <form
            onSubmit={handleCredentialsSubmit}
            className="rounded-3xl bg-[#151E32]/90 border border-[#283655] p-5 space-y-3.5 shadow-xl"
          >
            {/* Two Separate OTP Login Options */}
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Choose Verification Option
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { setOtpChannel('sms'); setError(''); }}
                  className={`py-2.5 px-3 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isSms
                      ? 'bg-[#38BDF8]/18 border-[#38BDF8] text-[#38BDF8]'
                      : 'bg-[#070B14]/60 border-[#283655] text-[#94A3B8] hover:text-[#F3F6FC]'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  Mobile OTP
                </button>
                <button
                  type="button"
                  onClick={() => { setOtpChannel('email'); setError(''); }}
                  className={`py-2.5 px-3 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    !isSms
                      ? 'bg-[#2EE59D]/18 border-[#2EE59D] text-[#2EE59D]'
                      : 'bg-[#070B14]/60 border-[#283655] text-[#94A3B8] hover:text-[#F3F6FC]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email OTP
                </button>
              </div>
            </div>

            {(mode === 'create' || !isSms) && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Your 1 Main Gmail *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#2EE59D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={mainGmail}
                    onChange={(e) => { setMainGmail(e.target.value); setError(''); }}
                    placeholder="e.g., ravi.personal@gmail.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
                  />
                </div>
              </div>
            )}

            {isSms && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Mobile Number (SMS OTP) *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#38BDF8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phoneNumber}
                    onChange={(e) => { setPhoneNumber(e.target.value); setError(''); }}
                    placeholder="e.g., 9876543210 or +919876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
              </div>
            )}

            <div className={mode === 'create' ? 'grid grid-cols-2 gap-3' : ''}>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">Master PIN (4-6) *</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#6C8CFF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setPin(val);
                      setError('');
                    }}
                    placeholder="••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm tracking-widest text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
                  />
                </div>
              </div>

              {mode === 'create' && (
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">Confirm PIN *</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setConfirmPin(val);
                      setError('');
                    }}
                    placeholder="••••"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm tracking-widest text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
                  />
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#070B14]/60 border border-[#283655] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Fingerprint className={`w-5 h-5 shrink-0 ${bioAvailable ? 'text-[#2EE59D]' : 'text-[#64748B]'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F3F6FC]">Fingerprint / Biometric Unlock</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">
                    {bioAvailable ? 'Windows Hello / Touch ID / Fingerprint ready' : bioReason || 'Unavailable'}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!bioAvailable}
                checked={enableFingerprint && bioAvailable}
                onChange={(e) => setEnableFingerprint(e.target.checked)}
                className="rounded accent-[#2EE59D] w-4 h-4 shrink-0"
              />
            </div>

            {error && <p className="text-xs text-[#FB7185] font-medium">{error}</p>}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full py-3 rounded-2xl bg-[#2EE59D] hover:bg-[#25cf8d] active:scale-[0.99] transition text-[#06291C] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(46,229,157,0.28)] cursor-pointer"
            >
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
              {isBusy
                ? 'Sending OTP...'
                : isSms
                  ? 'Send Mobile SMS OTP'
                  : 'Send Email OTP'}
            </button>
          </form>
        </>
      ) : (
        <form
          onSubmit={handleVerifyOtpSubmit}
          className="rounded-3xl bg-[#151E32]/90 border border-[#283655] p-5 space-y-3.5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { setStep('credentials'); setError(''); }}
              className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
            <span className={`text-xs font-mono font-semibold ${secondsLeft > 30 ? 'text-[#2EE59D]' : 'text-[#FB7185]'}`}>
              Expires in {formatCountdown(secondsLeft)}
            </span>
          </div>

          <div className="rounded-2xl bg-[#070B14]/70 border border-[#283655] p-3 text-xs">
            {isSms ? (
              <p className="text-[#94A3B8] truncate">
                SMS OTP sent to: <span className="text-[#38BDF8] font-medium">{otpChallenge?.masked_phone}</span>
              </p>
            ) : (
              <p className="text-[#94A3B8] truncate">
                Email OTP sent to: <span className="text-[#2EE59D] font-medium">{otpChallenge?.main_gmail}</span>
              </p>
            )}
          </div>

          {otpChallenge?.dev_otp && (
            <div className="rounded-2xl bg-[#FBBF24]/10 border border-[#FBBF24]/40 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#FBBF24]">
                  {isSms ? 'SMS Dev Preview' : 'Gmail SMTP Not Set — Dev Preview'}
                </span>
                <button
                  type="button"
                  onClick={() => setOtpCode(otpChallenge.dev_otp)}
                  className="text-[11px] font-semibold text-[#2EE59D] hover:underline cursor-pointer"
                >
                  Auto-fill
                </button>
              </div>
              <p className="text-[#94A3B8] text-[11px]">
                {isSms
                  ? 'Add SMS credentials in backend/.env for live SMS.'
                  : 'Add SMTP_USER & SMTP_APP_PASSWORD in backend/.env to receive OTP in Gmail.'}
              </p>
              <div className="font-mono text-[#F3F6FC]">
                OTP: <b>{otpChallenge.dev_otp}</b>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              {isSms ? 'Mobile SMS OTP (6 digits) *' : 'Email OTP (6 digits) *'}
            </label>
            <div className="relative">
              {isSms ? (
                <MessageSquare className="w-4 h-4 text-[#38BDF8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              ) : (
                <Mail className="w-4 h-4 text-[#2EE59D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              )}
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={otpCode}
                onChange={(e) => { setOtpCode(e.target.value.replace(/\D/g, '')); setError(''); }}
                placeholder={isSms ? 'Enter 6-digit SMS OTP' : 'Enter 6-digit Email OTP'}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] font-mono text-sm tracking-[0.25em] text-[#F3F6FC] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
              />
            </div>
          </div>

          {error && <p className="text-xs text-[#FB7185] font-medium">{error}</p>}

          <button
            type="submit"
            disabled={isBusy || secondsLeft === 0}
            className="w-full py-3 rounded-2xl bg-[#2EE59D] hover:bg-[#25cf8d] disabled:opacity-50 active:scale-[0.99] transition text-[#06291C] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(46,229,157,0.28)] cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {isBusy
              ? 'Verifying OTP...'
              : mode === 'login'
                ? 'Verify & Login Vault'
                : 'Verify & Create Vault'}
          </button>

          <button
            type="button"
            disabled={isBusy || resendCooldown > 0}
            onClick={requestChannelOtp}
            className="w-full py-2 rounded-xl border border-[#283655] text-xs font-medium text-[#94A3B8] hover:text-[#F3F6FC] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
          </button>
        </form>
      )}
      <div className="pt-1 text-center">
        <a
          href="/OneVault.apk"
          download="OneVault.apk"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#151E32] border border-[#283655] hover:border-[#2EE59D]/60 text-xs font-semibold text-[#2EE59D] transition"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Download Android App (OneVault.apk)
        </a>
      </div>
    </div>
  );
}

export function LockVaultScreen({
  mainGmail,
  pinError,
  isBusy,
  fingerprintReady,
  onUnlockPin,
  onUnlockFingerprint,
  onSwitchAccount
}) {
  const [pin, setPin] = useState('');
  const [wrongCount, setWrongCount] = useState(0);
  const [lockoutLeft, setLockoutLeft] = useState(0);
  const keyStateRef = useRef({ pin: '', isBusy: false, lockoutLeft: 0, onUnlockPin });

  const appendDigit = (d) => {
    if (isBusy || lockoutLeft > 0 || pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      onUnlockPin(next);
    }
  };

  const handleBackspace = () => {
    if (lockoutLeft > 0) return;
    setPin((prev) => prev.slice(0, -1));
  };

  keyStateRef.current = { pin, isBusy, lockoutLeft, onUnlockPin, appendDigit, handleBackspace };

  useEffect(() => {
    const onKeyDown = (e) => {
      const state = keyStateRef.current;
      if (/^\d$/.test(e.key)) {
        state.appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        state.handleBackspace();
      } else if (e.key === 'Enter' && state.pin.length >= 4 && !state.isBusy && state.lockoutLeft === 0) {
        state.onUnlockPin(state.pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!pinError) return;
    setPin('');
    setWrongCount((prev) => {
      const next = prev + 1;
      if (next >= 5) {
        setLockoutLeft(30);
        return 0;
      }
      return next;
    });
  }, [pinError]);

  useEffect(() => {
    if (lockoutLeft <= 0) return undefined;
    const t = setInterval(() => {
      setLockoutLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutLeft]);

  const isErrorState = Boolean(pinError) || lockoutLeft > 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="h-full overflow-y-auto vault-scroll px-5 py-5 flex flex-col justify-between"
    >
      <div className="text-center space-y-1.5 pt-1">
        <Vault3DShieldOrb
          isError={isErrorState}
          isUnlocking={isBusy}
          typingEnergy={pin.length}
        />
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#F4F7FF]">
          OneVault Locked
        </h1>
        <p className="text-xs font-medium text-[#2EE59D] truncate px-4">
          {mainGmail || 'vault@onevault.app'}
        </p>
      </div>

      <div className="space-y-4 my-3">
        <p className="text-center text-xs text-[#94A3B8]">Enter 4-Digit PIN</p>

        <motion.div
          key={pinError || 'ok'}
          animate={pinError ? { x: [0, -10, 10, -7, 7, 0] } : { x: 0 }}
          transition={{ duration: 0.36 }}
          className="flex justify-center gap-4"
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <motion.span
                key={idx}
                animate={{ scale: filled ? 1.2 : 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                className={`w-4 h-4 rounded-full border-2 transition-colors ${
                  filled
                    ? 'bg-[#2EE59D] border-[#2EE59D] shadow-[0_0_18px_rgba(46,229,157,0.85)]'
                    : isErrorState
                      ? 'border-[#FB7185] bg-[#FB7185]/20 shadow-[0_0_14px_rgba(251,113,133,0.45)]'
                      : 'border-[#2EE59D]/45 bg-[#10182E]'
                }`}
              />
            );
          })}
          {pin.length > 4 &&
            Array.from({ length: pin.length - 4 }).map((_, i) => (
              <span
                key={`extra-${i}`}
                className="w-4 h-4 rounded-full bg-[#2EE59D] border-2 border-[#2EE59D] shadow-[0_0_16px_rgba(46,229,157,0.8)]"
              />
            ))}
        </motion.div>

        {lockoutLeft > 0 ? (
          <div className="rounded-2xl bg-[#FB7185]/12 border border-[#FB7185]/45 px-3 py-2 text-xs text-[#FB7185] flex items-center justify-center gap-2 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Too many wrong PIN attempts. Wait {lockoutLeft}s.
          </div>
        ) : (
          <p className="text-center text-xs text-[#FB7185] min-h-4 font-medium">
            {pinError || (wrongCount > 0 ? `${5 - wrongCount} attempts left before 30s lockout` : '')}
          </p>
        )}

        <div className="grid grid-cols-3 gap-3 max-w-[264px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <motion.button
              key={digit}
              type="button"
              disabled={lockoutLeft > 0 || isBusy}
              whileTap={{ scale: 0.91 }}
              onClick={() => appendDigit(digit)}
              className="min-h-[56px] rounded-[18px] ov-glass hover:border-[#2EE59D]/60 text-lg font-mono-code font-bold text-[#F4F7FF] disabled:opacity-40 transition-colors cursor-pointer"
            >
              {digit}
            </motion.button>
          ))}
          <motion.button
            type="button"
            disabled={!fingerprintReady || isBusy || lockoutLeft > 0}
            whileTap={{ scale: 0.91 }}
            onClick={onUnlockFingerprint}
            title={fingerprintReady ? 'Unlock with Fingerprint' : 'Enable Fingerprint in Profile'}
            className={`min-h-[56px] rounded-[18px] ov-glass flex items-center justify-center transition ${
              fingerprintReady
                ? 'hover:border-[#2EE59D]/65 text-[#2EE59D] cursor-pointer'
                : 'opacity-35 text-[#64748B] cursor-not-allowed'
            }`}
            aria-label="Fingerprint Unlock"
          >
            <Fingerprint className="w-5 h-5" />
          </motion.button>
          <motion.button
            type="button"
            disabled={lockoutLeft > 0 || isBusy}
            whileTap={{ scale: 0.91 }}
            onClick={() => appendDigit('0')}
            className="min-h-[56px] rounded-[18px] ov-glass hover:border-[#2EE59D]/60 text-lg font-mono-code font-bold text-[#F4F7FF] disabled:opacity-40 transition-colors cursor-pointer"
          >
            0
          </motion.button>
          <motion.button
            type="button"
            disabled={lockoutLeft > 0}
            whileTap={{ scale: 0.91 }}
            onClick={handleBackspace}
            className="min-h-[56px] rounded-[18px] ov-glass flex items-center justify-center text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
            aria-label="Backspace"
          >
            <Delete className="w-5 h-5" />
          </motion.button>
        </div>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          disabled={pin.length < 4 || isBusy || lockoutLeft > 0}
          onClick={() => onUnlockPin(pin)}
          className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#10B981] disabled:opacity-40 text-[#05261A] font-display font-bold text-sm shadow-[0_10px_28px_rgba(46,229,157,0.3)] cursor-pointer"
        >
          {isBusy ? 'Unlocking Vault...' : 'Unlock Vault'}
        </button>

        {fingerprintReady && (
          <button
            type="button"
            disabled={isBusy}
            onClick={onUnlockFingerprint}
            className="w-full min-h-[44px] rounded-2xl border border-[#2EE59D]/45 bg-[#2EE59D]/10 hover:bg-[#2EE59D]/18 text-[#2EE59D] font-semibold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Fingerprint className="w-4 h-4" />
            Unlock with Fingerprint
          </button>
        )}

        <button
          type="button"
          onClick={onSwitchAccount}
          className="w-full min-h-[38px] text-xs text-[#94A3B8] hover:text-[#F4F7FF] transition cursor-pointer"
        >
          Switch Account / Login with OTP
        </button>
      </div>
    </motion.div>
  );
}
