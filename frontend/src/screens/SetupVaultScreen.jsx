import React, { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Fingerprint,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { SafeThreeViewport } from '../components/three/ThreeSceneBoundary.jsx';
import { Vault3DShieldOrb } from '../components/Vault3D';

const AuthDoor3DCanvas = lazy(() => import('../components/three/AuthDoor3DCanvas.jsx'));

const OTP_BOX_COUNT = 6;

export function SetupVaultScreen({ isBusy, onRequestOtp, onSetupComplete, onLoginExisting }) {
  const [mode, setMode] = useState('setup'); // 'setup' | 'login'
  const [otpChannel, setOtpChannel] = useState('sms'); // 'sms' | 'email'
  const [step, setStep] = useState('form'); // 'form' | 'otp'
  const [mainGmail, setMainGmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('+91 ');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [enableFingerprint, setEnableFingerprint] = useState(true);
  const [otpDigits, setOtpDigits] = useState(Array(OTP_BOX_COUNT).fill(''));
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [error, setError] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const otpInputRefs = useRef([]);
  const typingTimerRef = useRef(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const t = window.setInterval(() => {
      setResendSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendSeconds]);

  useEffect(() => {
    return () => window.clearTimeout(typingTimerRef.current);
  }, []);

  const markTyping = () => {
    setIsTyping(true);
    window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setIsTyping(false), 650);
  };

  const otpCode = otpDigits.join('');

  // Ring rotation progress based on completed fields & current step
  const stepProgress = useMemo(() => {
    let score = 0;
    if (otpChannel === 'sms') {
      if (phoneNumber.replace(/\D/g, '').length >= 10) score += 1;
      if (mode === 'setup' && mainGmail.includes('@')) score += 0.5;
    } else if (mainGmail.includes('@')) {
      score += 1;
    }
    if (pin.length >= 4) score += 1;
    if (mode === 'setup' && confirmPin.length >= 4 && confirmPin === pin) score += 0.7;
    if (step === 'otp') score += 1 + otpCode.length / OTP_BOX_COUNT;
    return score;
  }, [otpChannel, phoneNumber, mainGmail, pin, confirmPin, mode, step, otpCode.length]);

  const handleRequestCode = async (e) => {
    if (e) e.preventDefault();
    setError('');

    const cleanGmail = mainGmail.trim().toLowerCase();
    const digitsOnlyPhone = phoneNumber.replace(/\D/g, '');

    if (otpChannel === 'sms') {
      if (digitsOnlyPhone.length < 10) {
        setError('Enter a valid Mobile Number with country code.');
        return;
      }
      if (mode === 'setup' && (!cleanGmail || !cleanGmail.includes('@'))) {
        setError('Enter a valid Gmail address for your vault.');
        return;
      }
    } else if (!cleanGmail || !cleanGmail.includes('@')) {
      setError('Enter a valid Gmail address.');
      return;
    }

    if (pin.length < 4 || pin.length > 6) {
      setError('Enter a 4-Digit PIN (4 to 6 digits allowed).');
      return;
    }
    if (mode === 'setup' && pin !== confirmPin) {
      setError('4-Digit PIN and Confirm PIN do not match.');
      return;
    }

    const res = await onRequestOtp({
      purpose: mode,
      channel: otpChannel,
      mainGmail: cleanGmail,
      phoneNumber: phoneNumber.trim(),
      pin,
    });

    if (res?.error) {
      setError(res.error);
      return;
    }

    setOtpChallenge(res.challenge);
    setOtpDigits(Array(OTP_BOX_COUNT).fill(''));
    setStep('otp');
    setResendSeconds(30);
    window.setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 80);
  };

  const handleOtpBoxChange = (idx, raw) => {
    const clean = raw.replace(/\D/g, '');
    markTyping();
    setError('');

    if (clean.length > 1) {
      // Paste multi-digit OTP
      const next = Array(OTP_BOX_COUNT).fill('');
      for (let i = 0; i < OTP_BOX_COUNT && i < clean.length; i++) {
        next[i] = clean[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(clean.length, OTP_BOX_COUNT - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < OTP_BOX_COUNT - 1) {
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyAndFinish = async (e) => {
    e.preventDefault();
    setError('');
    if (otpCode.length < OTP_BOX_COUNT) {
      setError('Enter the full 6-digit OTP.');
      return;
    }
    const cleanGmail = (otpChallenge?.main_gmail || mainGmail).trim().toLowerCase();
    const otpData = {
      challengeId: otpChallenge?.challenge_id,
      otpCode,
      resolvedGmail: cleanGmail,
    };

    const errMsg =
      mode === 'setup'
        ? await onSetupComplete(cleanGmail, phoneNumber.trim(), pin, enableFingerprint, otpData)
        : await onLoginExisting(cleanGmail, pin, enableFingerprint, otpData, phoneNumber.trim());

    if (errMsg) {
      setError(errMsg);
    }
  };

  const isSms = otpChannel === 'sms';

  return (
    <div className="h-full overflow-y-auto vault-scroll px-5 pt-4 pb-8 space-y-5">
      {/* 3D Vault Door Header (pauses WebGL frame ticks while typing into inputs) */}
      <div className="text-center space-y-2">
        <div className="mx-auto w-32 h-32 relative flex items-center justify-center">
          <div className="w-full h-full">
            <SafeThreeViewport
              fallback={
                <Vault3DShieldOrb
                  isError={Boolean(error)}
                  isUnlocking={isBusy}
                  typingEnergy={stepProgress}
                />
              }
            >
              <AuthDoor3DCanvas
                stepProgress={stepProgress}
                channel={otpChannel}
                isError={Boolean(error)}
                isUnlocking={isBusy}
                paused={isTyping}
              />
            </SafeThreeViewport>
          </div>
          <div className="pointer-events-none absolute -bottom-1 inline-flex items-center gap-1 rounded-full bg-[#0D1326]/90 border border-[#2EE59D]/30 px-2.5 py-0.5 text-[10px] font-semibold text-[#2EE59D]">
            <ShieldCheck className="w-3 h-3" />
            Zero-Knowledge
          </div>
        </div>

        <h1 className="font-heading text-2xl font-bold tracking-tight text-[#F3F6FC]">
          OneVault
        </h1>
        <p className="text-xs text-[#94A3B8]">
          {step === 'otp'
            ? isSms
              ? `Verification code sent to ${phoneNumber}`
              : `Verification code sent to ${mainGmail}`
            : 'End-to-end encrypted Gmail & password vault'}
        </p>
      </div>

      {/* Mode Switch: New Vault vs Login */}
      {step === 'form' && (
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0B1020]/90 border border-white/10 p-1">
          {[
            { id: 'setup', label: 'New Vault' },
            { id: 'login', label: 'Login' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                setError('');
              }}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition cursor-pointer ${
                mode === item.id
                  ? 'bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] text-[#05070F] shadow-md shadow-[#2EE59D]/20'
                  : 'text-[#94A3B8] hover:text-[#F3F6FC]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Channel Toggle: Mobile SMS OTP vs Email OTP */}
      {step === 'form' && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setOtpChannel('sms');
              setError('');
            }}
            className={`min-h-[46px] rounded-2xl border px-3 flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer ${
              isSms
                ? 'bg-[#2EE59D]/14 border-[#2EE59D]/60 text-[#2EE59D] shadow-[0_0_20px_rgba(46,229,157,0.12)]'
                : 'bg-[#0D1326]/75 border-white/10 text-[#94A3B8] hover:text-[#F3F6FC]'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            Mobile SMS OTP
          </button>
          <button
            type="button"
            onClick={() => {
              setOtpChannel('email');
              setError('');
            }}
            className={`min-h-[46px] rounded-2xl border px-3 flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer ${
              !isSms
                ? 'bg-[#38BDF8]/14 border-[#38BDF8]/60 text-[#38BDF8] shadow-[0_0_20px_rgba(56,189,248,0.12)]'
                : 'bg-[#0D1326]/75 border-white/10 text-[#94A3B8] hover:text-[#F3F6FC]'
            }`}
          >
            <Mail className="w-4 h-4" />
            Email OTP
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === 'form' ? (
          <motion.form
            key="auth-form"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            onSubmit={handleRequestCode}
            className="glass-card rounded-[24px] p-5 space-y-4"
          >
            {/* Mobile Number (visible in SMS mode, or optional on Login SMS) */}
            {isSms && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F3F6FC]">
                  Mobile Number
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-[#2EE59D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      markTyping();
                      setError('');
                    }}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] font-mono placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
                  />
                </div>
              </div>
            )}

            {/* Gmail (shown in Email OTP mode OR always during New Vault Setup) */}
            {(!isSms || mode === 'setup') && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F3F6FC]">
                  Gmail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#38BDF8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={mainGmail}
                    onChange={(e) => {
                      setMainGmail(e.target.value);
                      markTyping();
                      setError('');
                    }}
                    placeholder="name@gmail.com"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
              </div>
            )}

            {/* 4-Digit PIN */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#F3F6FC]">
                4-Digit PIN
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8B5CF6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, ''));
                    markTyping();
                    setError('');
                  }}
                  placeholder="••••"
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] font-mono tracking-[0.35em] placeholder:tracking-normal placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
                />
              </div>
            </div>

            {/* Confirm PIN (New Vault Setup only) */}
            {mode === 'setup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F3F6FC]">
                  Confirm PIN
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#2EE59D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value.replace(/\D/g, ''));
                      markTyping();
                      setError('');
                    }}
                    placeholder="••••"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] font-mono tracking-[0.35em] placeholder:tracking-normal placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
                  />
                </div>
              </div>
            )}

            {/* Fingerprint opt-in */}
            <button
              type="button"
              onClick={() => setEnableFingerprint((v) => !v)}
              className="w-full min-h-[46px] rounded-2xl bg-[#070B14]/65 border border-white/10 px-3.5 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[#F3F6FC]">
                <Fingerprint className="w-4 h-4 text-[#2EE59D]" />
                Enable Fingerprint Unlock
              </span>
              <span
                className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition ${
                  enableFingerprint
                    ? 'bg-[#2EE59D] text-[#05070F]'
                    : 'bg-white/10 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </span>
            </button>

            {error && (
              <p className="rounded-xl bg-[#FB7185]/12 border border-[#FB7185]/35 px-3 py-2 text-xs font-medium text-[#FB7185]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] hover:brightness-105 disabled:opacity-50 text-[#05070F] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#2EE59D]/25"
            >
              <Sparkles className="w-4 h-4" />
              {isBusy ? 'Sending OTP...' : isSms ? 'Send SMS OTP' : 'Send Email OTP'}
            </button>
          </motion.form>
        ) : (
          <motion.form
            key="otp-step"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            onSubmit={handleVerifyAndFinish}
            className="glass-card rounded-[24px] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setError('');
                }}
                className="min-h-[44px] px-2.5 -ml-2 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-[#F3F6FC] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <span className="text-[11px] font-semibold text-[#38BDF8]">
                {isSms ? 'SMS Verification' : 'Email Verification'}
              </span>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#F3F6FC]">
                Enter OTP
              </label>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <motion.input
                    key={idx}
                    ref={(el) => (otpInputRefs.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    animate={{
                      scale: digit ? 1.04 : 1,
                      borderColor: digit ? '#2EE59D' : 'rgba(255,255,255,0.14)',
                    }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    onChange={(e) => handleOtpBoxChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`OTP digit ${idx + 1}`}
                    className="h-12 w-full rounded-2xl bg-[#070B14]/90 border text-center font-mono text-lg font-bold text-[#F3F6FC] focus:outline-none focus:border-[#38BDF8]"
                  />
                ))}
              </div>
            </div>

            {otpChallenge?.dev_preview_otp && (
              <div className="rounded-2xl bg-[#FBBF24]/10 border border-[#FBBF24]/35 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-xs text-[#FBBF24] font-mono">
                  Dev OTP: {otpChallenge.dev_preview_otp}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const chars = String(otpChallenge.dev_preview_otp).slice(0, OTP_BOX_COUNT).split('');
                    setOtpDigits([...chars, ...Array(Math.max(0, OTP_BOX_COUNT - chars.length)).fill('')]);
                  }}
                  className="text-xs font-bold text-[#FBBF24] underline cursor-pointer"
                >
                  Auto-fill
                </button>
              </div>
            )}

            {error && (
              <p className="rounded-xl bg-[#FB7185]/12 border border-[#FB7185]/35 px-3 py-2 text-xs font-medium text-[#FB7185]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] hover:brightness-105 disabled:opacity-50 text-[#05070F] text-sm font-bold cursor-pointer shadow-lg shadow-[#2EE59D]/25"
            >
              {isBusy ? 'Unlocking Vault...' : mode === 'setup' ? 'Create Encrypted Vault' : 'Verify & Unlock'}
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={resendSeconds > 0 || isBusy}
                onClick={handleRequestCode}
                className="min-h-[40px] px-3 text-xs font-semibold text-[#94A3B8] hover:text-[#2EE59D] disabled:opacity-50 cursor-pointer"
              >
                {resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : 'Resend OTP'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
