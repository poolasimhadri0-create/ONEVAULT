import React, { lazy, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Cloud, Fingerprint, Lock, Plus, Shield, ShieldCheck, Sparkles, User } from 'lucide-react';
import { SafeThreeViewport } from './three/ThreeSceneBoundary';

const PinShield3DCanvas = lazy(() => import('./three/PinShield3DCanvas'));
const HeroKey3DCanvas = lazy(() => import('./three/HeroKey3DCanvas'));

export function Vault3DBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 bg-[#05070F]">
      <div
        className="ov-aurora-orb absolute -top-36 -left-24 w-[32rem] h-[32rem] rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(46,229,157,0.16) 0%, transparent 70%)' }}
      />
      <div
        className="ov-aurora-orb-slow absolute top-1/4 -right-32 w-[34rem] h-[34rem] rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.17) 0%, transparent 70%)' }}
      />
      <div
        className="ov-aurora-orb absolute -bottom-40 left-1/4 w-[30rem] h-[30rem] rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.14) 0%, transparent 70%)' }}
      />
    </div>
  );
}

function CssShieldFallback({ isError = false, isUnlocking = false, isUnlockedBurst = false, typingEnergy = 0 }) {
  const accent = isError
    ? 'border-[#FB7185] text-[#FB7185] shadow-[0_0_36px_rgba(251,113,133,0.4)]'
    : isUnlockedBurst || typingEnergy > 0
      ? 'border-[#2EE59D] text-[#2EE59D] shadow-[0_0_40px_rgba(46,229,157,0.4)]'
      : 'border-[#38BDF8]/50 text-[#2EE59D] shadow-[0_0_24px_rgba(56,189,248,0.2)]';

  return (
    <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
      {[0, 1, 2, 3].map((idx) => {
        const lit = isUnlockedBurst || idx < typingEnergy;
        return (
          <span
            key={idx}
            style={{ width: `${76 + idx * 14}px`, height: `${76 + idx * 14}px` }}
            className={`absolute rounded-full border transition-colors duration-200 ${
              isError
                ? 'border-[#FB7185]/60'
                : lit
                  ? 'border-[#2EE59D]/70'
                  : 'border-slate-700/45'
            }`}
          />
        );
      })}
      <div
        className={`relative w-16 h-16 rounded-2xl bg-gradient-to-br from-[#192848] to-[#0B1222] border flex items-center justify-center ${accent}`}
      >
        {isUnlockedBurst ? (
          <ShieldCheck className="w-8 h-8" />
        ) : isUnlocking ? (
          <Fingerprint className="w-8 h-8 animate-pulse" />
        ) : (
          <Lock className="w-7 h-7" />
        )}
      </div>
    </div>
  );
}

export function Vault3DShieldOrb({
  isError = false,
  isUnlocking = false,
  isUnlockedBurst = false,
  typingEnergy = 0
}) {
  const fallback = (
    <CssShieldFallback
      isError={isError}
      isUnlocking={isUnlocking}
      isUnlockedBurst={isUnlockedBurst}
      typingEnergy={typingEnergy}
    />
  );

  return (
    <div className="relative w-40 h-40 mx-auto flex items-center justify-center select-none pointer-events-none">
      <SafeThreeViewport fallback={fallback}>
        <PinShield3DCanvas
          litRings={Math.min(typingEnergy, 4)}
          isError={isError}
          isUnlocked={isUnlockedBurst || isUnlocking}
        />
      </SafeThreeViewport>
    </div>
  );
}

export function Vault3DUnlockTransition({ mainGmail, method = 'Master Key' }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-[#05070F]/92 backdrop-blur-2xl flex items-center justify-center p-6"
    >
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1.04, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="text-center space-y-4 max-w-xs"
      >
        <Vault3DShieldOrb isUnlockedBurst />
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2EE59D]/15 border border-[#2EE59D]/45 text-xs font-semibold text-[#2EE59D]">
            <Sparkles className="w-3.5 h-3.5" />
            {method} Verified
          </div>
          <h2 className="font-display text-2xl font-bold text-[#F4F7FF]">Unlocking Vault...</h2>
          <p className="text-xs text-[#94A3B8] truncate">{mainGmail}</p>
        </div>
      </motion.div>
    </motion.div>
  );
}

function CountUpNumber({ value }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = Number(value) || 0;
    if (start === end) {
      setDisplay(end);
      return undefined;
    }
    const duration = 360;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else prevRef.current = end;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span>{display}</span>;
}

export function Vault3DTiltHeroCard({
  mainGmail,
  totalAccounts,
  gmailCount,
  staleCount,
  pause3D = false,
  onClickAccounts,
  onClickGmails,
  onClickStale
}) {
  const cssKeyFallback = (
    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2EE59D]/20 to-[#38BDF8]/15 border border-[#2EE59D]/40 flex items-center justify-center shadow-[0_0_24px_rgba(46,229,157,0.25)]">
      <ShieldCheck className="w-6 h-6 text-[#2EE59D]" />
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="ov-glass-gradient-border rounded-[24px] p-4 overflow-hidden"
    >
      <div className="relative z-10 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2EE59D]/12 border border-[#2EE59D]/30 text-[10px] font-bold uppercase tracking-wider text-[#2EE59D] mb-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2EE59D]" />
              Zero-Knowledge Key
            </div>
            <p className="font-display text-sm sm:text-base font-bold text-[#F4F7FF] truncate">
              {mainGmail || 'Not configured'}
            </p>
          </div>

          <div className="w-14 h-14 shrink-0 flex items-center justify-center">
            <SafeThreeViewport fallback={cssKeyFallback}>
              <HeroKey3DCanvas paused={pause3D} />
            </SafeThreeViewport>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onClickAccounts}
            className="min-h-[54px] text-left rounded-2xl bg-[#05070F]/65 hover:bg-[#05070F]/90 border border-white/10 hover:border-[#2EE59D]/60 px-3 py-2 transition active:scale-95 cursor-pointer"
          >
            <p className="font-display text-lg font-bold leading-tight text-[#2EE59D]">
              <CountUpNumber value={totalAccounts} />
            </p>
            <p className="text-[11px] text-[#94A3B8]">Accounts ›</p>
          </button>

          <button
            type="button"
            onClick={onClickGmails}
            className="min-h-[54px] text-left rounded-2xl bg-[#05070F]/65 hover:bg-[#05070F]/90 border border-white/10 hover:border-[#38BDF8]/60 px-3 py-2 transition active:scale-95 cursor-pointer"
          >
            <p className="font-display text-lg font-bold leading-tight text-[#38BDF8]">
              <CountUpNumber value={gmailCount} />
            </p>
            <p className="text-[11px] text-[#94A3B8]">Gmails ›</p>
          </button>

          <button
            type="button"
            onClick={onClickStale}
            className="min-h-[54px] text-left rounded-2xl bg-[#05070F]/65 hover:bg-[#05070F]/90 border border-white/10 hover:border-[#FBBF24]/60 px-3 py-2 transition active:scale-95 cursor-pointer"
          >
            <p className={`font-display text-lg font-bold leading-tight ${staleCount > 0 ? 'text-[#FBBF24]' : 'text-[#2EE59D]'}`}>
              <CountUpNumber value={staleCount} />
            </p>
            <p className="text-[11px] text-[#94A3B8]">30+ Days ›</p>
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export function FloatingGlassDock({ activeTab, onSelectTab }) {
  const items = [
    { id: 'home', label: 'Vault', icon: Shield },
    { id: 'add', label: 'Add', icon: Plus, raised: true },
    { id: 'backup', label: 'Sync', icon: Cloud },
    { id: 'profile', label: 'Profile', icon: User }
  ];

  return (
    <div className="shrink-0 px-3 pb-3 pt-1.5 bg-gradient-to-t from-[#05070F] via-[#05070F]/90 to-transparent z-30">
      <nav
        aria-label="Primary Navigation"
        className="ov-glass rounded-[24px] p-1.5 grid grid-cols-4 gap-1 items-center"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;

          if (item.raised) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className="relative min-h-[44px] -mt-3 rounded-2xl bg-gradient-to-br from-[#2EE59D] to-[#10B981] text-[#05261A] font-bold text-xs flex flex-col items-center justify-center gap-0.5 shadow-[0_10px_28px_rgba(46,229,157,0.45)] hover:brightness-105 active:scale-95 transition cursor-pointer"
              >
                <Icon className="w-4 h-4 stroke-[2.5]" />
                <span>{item.label}</span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative min-h-[44px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition cursor-pointer ${
                active ? 'text-[#2EE59D]' : 'text-[#94A3B8] hover:text-[#F4F7FF]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="dockGlow"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-2xl bg-[#2EE59D]/14 border border-[#2EE59D]/35 shadow-[0_0_16px_rgba(46,229,157,0.18)]"
                />
              )}
              <Icon className="w-4 h-4 relative z-10" />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function Password3DStrengthMeter({ password }) {
  const len = password?.length || 0;
  let score = 0;
  if (len >= 6) score += 1;
  if (len >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  const labels = ['Too Short', 'Weak', 'Fair', 'Strong', 'Vault Grade'];
  const colors = ['bg-[#FB7185]', 'bg-[#FB7185]', 'bg-[#FBBF24]', 'bg-[#38BDF8]', 'bg-[#2EE59D]'];

  return (
    <div className="space-y-1.5 pt-1">
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              idx < score ? colors[score] : 'bg-[#05070F] border border-white/10'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#94A3B8]">Strength</span>
        <span className={`font-semibold ${score >= 3 ? 'text-[#2EE59D]' : 'text-[#FBBF24]'}`}>
          {len === 0 ? 'Start typing...' : labels[score]}
        </span>
      </div>
    </div>
  );
}

export function Vault3DFlipCard({ flipped, front, back }) {
  return (
    <div className="perspective-1200 w-full">
      <div
        className={`relative w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] preserve-3d ${
          flipped ? 'rotate-y-180' : ''
        }`}
      >
        <div
          className={`w-full rounded-3xl ov-glass p-5 backface-hidden ${
            flipped ? 'pointer-events-none' : ''
          }`}
        >
          {front}
        </div>
        <div
          className={`absolute inset-0 w-full rounded-3xl ov-glass border-[#2EE59D]/40 p-5 backface-hidden rotate-y-180 overflow-y-auto ${
            !flipped ? 'pointer-events-none' : ''
          }`}
        >
          {back}
        </div>
      </div>
    </div>
  );
}
