import React, { useRef, useState } from 'react';
import { Fingerprint, Lock, ShieldCheck, Sparkles } from 'lucide-react';

export function Vault3DBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      <div
        className="absolute -top-32 -left-24 w-[28rem] h-[28rem] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(46,229,157,0.16) 0%, transparent 68%)' }}
      />
      <div
        className="absolute top-1/3 -right-28 w-[32rem] h-[32rem] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(108,140,255,0.18) 0%, transparent 68%)' }}
      />
      <div
        className="absolute -bottom-32 left-1/3 w-[28rem] h-[28rem] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.16) 0%, transparent 68%)' }}
      />

      <div
        className="absolute inset-x-0 bottom-0 h-[42vh] opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(46,229,157,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(108,140,255,0.22) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          transform: 'perspective(500px) rotateX(62deg)',
          transformOrigin: 'bottom center',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.88), transparent)'
        }}
      />
    </div>
  );
}

export function Vault3DShieldOrb({
  isError = false,
  isUnlocking = false,
  isUnlockedBurst = false,
  typingEnergy = 0
}) {
  const cubeRef = useRef(null);
  const rafRef = useRef(0);

  const energyBoost = 1 + Math.min(typingEnergy, 6) * 0.025;
  const baseScale = isUnlocking ? 1.12 : isError ? 0.94 : energyBoost;

  const handleMove = (e) => {
    if (isUnlockedBurst || !cubeRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!cubeRef.current) return;
      cubeRef.current.style.transform = `rotateX(${(-py * 26).toFixed(1)}deg) rotateY(${(px * 26 + typingEnergy * 12).toFixed(1)}deg) scale(${baseScale})`;
    });
  };

  const resetTilt = () => {
    if (isUnlockedBurst || !cubeRef.current) return;
    cancelAnimationFrame(rafRef.current);
    cubeRef.current.style.transform = `rotateX(0deg) rotateY(${typingEnergy * 12}deg) scale(${baseScale})`;
  };

  const accentBorder = isError
    ? 'border-[#FB7185]/80 shadow-[0_0_45px_rgba(251,113,133,0.45)]'
    : isUnlockedBurst
      ? 'border-[#2EE59D] shadow-[0_0_70px_rgba(46,229,157,0.75)]'
      : isUnlocking || typingEnergy > 0
        ? 'border-[#2EE59D] shadow-[0_0_52px_rgba(46,229,157,0.45)]'
        : 'border-[#2EE59D]/55 shadow-[0_0_38px_rgba(46,229,157,0.24)]';

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={resetTilt}
      className="relative w-40 h-40 mx-auto flex items-center justify-center perspective-1200 select-none"
    >
      {/* Shockwave burst when fingerprint/PIN unlocks */}
      {isUnlockedBurst && (
        <>
          <div className="absolute w-24 h-24 rounded-full border-2 border-[#2EE59D] animate-shockwave" />
          <div className="absolute w-20 h-20 rounded-full bg-[#2EE59D]/30 animate-shockwave" />
        </>
      )}

      {/* Orbiting 3D energy sparks while typing or unlocking */}
      {(typingEnergy > 0 || isUnlocking || isUnlockedBurst) && (
        <>
          <span className="absolute w-2.5 h-2.5 rounded-full bg-[#2EE59D] shadow-[0_0_12px_#2EE59D] animate-spark-1" />
          <span className="absolute w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_12px_#38BDF8] animate-spark-2" />
        </>
      )}

      {/* Outer 3D gyroscope rings */}
      <div
        className={`absolute w-34 h-34 rounded-full border-2 border-dashed ${
          isUnlockedBurst ? 'border-[#2EE59D]' : 'border-[#2EE59D]/50'
        } animate-ring-3d`}
        style={{ animationDuration: typingEnergy > 0 ? '4s' : '9s' }}
      />
      <div
        className={`absolute w-28 h-28 rounded-full border ${
          isUnlockedBurst ? 'border-[#38BDF8]' : 'border-[#6C8CFF]/55'
        } animate-ring-reverse-3d`}
        style={{ animationDuration: typingEnergy > 0 ? '6s' : '13s' }}
      />

      {/* Central 3D metallic shield cube */}
      <div
        ref={cubeRef}
        className={`relative w-21 h-21 rounded-3xl bg-gradient-to-br from-[#1F2C4A] via-[#131C33] to-[#091420] border ${accentBorder} flex items-center justify-center transition-transform duration-200 ease-out will-change-transform ${
          isUnlockedBurst ? 'animate-orb-unlock-3d' : 'animate-orb-3d'
        }`}
        style={
          isUnlockedBurst
            ? undefined
            : {
                transform: `rotateX(0deg) rotateY(${typingEnergy * 12}deg) scale(${baseScale})`
              }
        }
      >
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-transparent via-white/15 to-transparent pointer-events-none" />
        {isUnlockedBurst ? (
          <ShieldCheck className="w-10 h-10 text-[#2EE59D] drop-shadow-[0_0_16px_rgba(46,229,157,0.9)]" />
        ) : isUnlocking ? (
          <Fingerprint className="w-10 h-10 text-[#2EE59D] animate-pulse drop-shadow-[0_0_14px_rgba(46,229,157,0.8)]" />
        ) : (
          <Lock
            className={`w-9 h-9 ${
              isError ? 'text-[#FB7185]' : 'text-[#2EE59D]'
            } drop-shadow-[0_0_12px_rgba(46,229,157,0.55)]`}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Full-screen 3D Fingerprint / Vault Unlock Transition Overlay
 */
export function Vault3DUnlockTransition({ mainGmail, method = 'Fingerprint' }) {
  return (
    <div className="fixed inset-0 z-50 bg-[#060913]/92 backdrop-blur-2xl flex items-center justify-center p-6">
      <div className="text-center space-y-5 max-w-xs animate-vault-enter">
        <Vault3DShieldOrb isUnlockedBurst />
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2EE59D]/15 border border-[#2EE59D]/45 text-xs font-semibold text-[#2EE59D]">
            <Sparkles className="w-3.5 h-3.5" />
            {method} Verified
          </div>
          <h2 className="text-2xl font-bold text-[#F3F6FC]">Opening Your Vault...</h2>
          <p className="text-xs text-[#94A3B8] truncate">{mainGmail}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * 3D Password Strength & Typing Energy Meter
 */
export function Password3DStrengthMeter({ password }) {
  const len = password?.length || 0;
  let score = 0;
  if (len >= 6) score += 1;
  if (len >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  const labels = ['Too Short', 'Weak', 'Fair', 'Strong', 'Vault Grade'];
  const colors = [
    'bg-[#FB7185]',
    'bg-[#FB7185]',
    'bg-[#FBBF24]',
    'bg-[#38BDF8]',
    'bg-[#2EE59D]'
  ];

  return (
    <div className="space-y-1.5 pt-1">
      <div className="grid grid-cols-4 gap-1.5 perspective-1200">
        {[0, 1, 2, 3].map((idx) => {
          const active = idx < score;
          return (
            <div
              key={idx}
              className={`h-2 rounded-full transition-all duration-300 ${
                active
                  ? `${colors[score]} shadow-[0_0_12px_rgba(46,229,157,0.45)] scale-y-110`
                  : 'bg-[#070B14] border border-[#283655]'
              }`}
              style={{
                transform: active ? `rotateX(12deg) scaleY(1.08)` : 'rotateX(0deg)'
              }}
            />
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#94A3B8]">Password Strength</span>
        <span className={`font-semibold ${score >= 3 ? 'text-[#2EE59D]' : 'text-[#FBBF24]'}`}>
          {len === 0 ? 'Start typing...' : labels[score]}
        </span>
      </div>
    </div>
  );
}

export function Vault3DTiltHeroCard({
  mainGmail,
  totalAccounts,
  gmailCount,
  staleCount,
  onClickAccounts,
  onClickGmails,
  onClickStale
}) {
  const cardRef = useRef(null);
  const glowRef = useRef(null);
  const rafRef = useRef(0);

  const handleMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (cardRef.current) {
        cardRef.current.style.transform = `rotateX(${((0.5 - y) * 12).toFixed(2)}deg) rotateY(${((x - 0.5) * 14).toFixed(2)}deg)`;
      }
      if (glowRef.current) {
        glowRef.current.style.background = `radial-gradient(circle at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, rgba(46,229,157,0.24), transparent 55%)`;
      }
    });
  };

  const handleLeave = () => {
    cancelAnimationFrame(rafRef.current);
    if (cardRef.current) cardRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
    if (glowRef.current) {
      glowRef.current.style.background =
        'radial-gradient(circle at 50% 50%, rgba(46,229,157,0.2), transparent 55%)';
    }
  };

  return (
    <div className="perspective-1200 animate-vault-enter">
      <div
        ref={cardRef}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className="relative overflow-hidden rounded-2xl border border-[#2EE59D]/35 bg-gradient-to-br from-[#13293D] via-[#10192E] to-[#0E2925] p-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.42)] transition-transform duration-200 ease-out preserve-3d will-change-transform"
      >
        <div
          ref={glowRef}
          className="pointer-events-none absolute inset-0 opacity-60 transition-opacity"
          style={{
            background: 'radial-gradient(circle at 50% 50%, rgba(46,229,157,0.2), transparent 55%)'
          }}
        />
        <div className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />

        <div className="relative z-10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider font-bold text-[#2EE59D]">
                Primary Gmail Key
              </p>
              <p className="text-sm font-semibold text-[#F3F6FC] truncate">
                {mainGmail || 'Not configured'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-[#2EE59D]/15 border border-[#2EE59D]/35 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#2EE59D]" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onClickAccounts}
              className="text-left rounded-xl bg-[#070B14]/65 hover:bg-[#070B14]/90 border border-[#283655]/80 hover:border-[#2EE59D]/70 px-2.5 py-2 transition active:scale-95 cursor-pointer"
            >
              <p className="text-lg font-bold leading-tight text-[#2EE59D]">{totalAccounts}</p>
              <p className="text-[11px] text-[#94A3B8]">Accounts ›</p>
            </button>
            <button
              type="button"
              onClick={onClickGmails}
              className="text-left rounded-xl bg-[#070B14]/65 hover:bg-[#070B14]/90 border border-[#283655]/80 hover:border-[#38BDF8]/70 px-2.5 py-2 transition active:scale-95 cursor-pointer"
            >
              <p className="text-lg font-bold leading-tight text-[#38BDF8]">{gmailCount}</p>
              <p className="text-[11px] text-[#94A3B8]">Gmails ›</p>
            </button>
            <button
              type="button"
              onClick={onClickStale}
              className="text-left rounded-xl bg-[#070B14]/65 hover:bg-[#070B14]/90 border border-[#283655]/80 hover:border-[#FBBF24]/70 px-2.5 py-2 transition active:scale-95 cursor-pointer"
            >
              <p className={`text-lg font-bold leading-tight ${staleCount > 0 ? 'text-[#FBBF24]' : 'text-[#2EE59D]'}`}>
                {staleCount}
              </p>
              <p className="text-[11px] text-[#94A3B8]">30+ Days ›</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Vault3DFlipCard({ flipped, front, back }) {
  return (
    <div className="perspective-1200 w-full animate-vault-enter">
      <div
        className={`relative w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] preserve-3d ${
          flipped ? 'rotate-y-180' : ''
        }`}
      >
        <div
          className={`w-full rounded-3xl bg-[#151E32]/95 border border-[#283655] shadow-[0_20px_50px_rgba(0,0,0,0.45)] p-5 backface-hidden ${
            flipped ? 'pointer-events-none' : ''
          }`}
        >
          {front}
        </div>

        <div
          className={`absolute inset-0 w-full rounded-3xl bg-[#151E32]/95 border border-[#2EE59D]/40 shadow-[0_20px_50px_rgba(0,0,0,0.45)] p-5 backface-hidden rotate-y-180 overflow-y-auto ${
            !flipped ? 'pointer-events-none' : ''
          }`}
        >
          {back}
        </div>
      </div>
    </div>
  );
}
