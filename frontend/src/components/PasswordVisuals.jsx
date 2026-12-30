import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Copy, Dices, KeyRound, RefreshCw, Sparkles } from 'lucide-react';
import { generateEasyPassphrase, generateStrongPassword } from '../security/cryptoVault.js';

const SCRAMBLE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%&*?';

export function evaluatePasswordStrength(pwd) {
  const s = String(pwd || '');
  if (!s) {
    return { score: 0, segments: 0, label: 'Empty', color: '#64748B' };
  }
  let score = Math.min(44, s.length * 2.5);
  if (/[a-z]/.test(s)) score += 12;
  if (/[A-Z]/.test(s)) score += 14;
  if (/[0-9]/.test(s)) score += 14;
  if (/[^a-zA-Z0-9]/.test(s)) score += 16;
  const clamped = Math.min(100, Math.round(score));

  if (s.length < 6) return { score: Math.min(clamped, 24), segments: 1, label: 'Too Short', color: '#FB7185' };
  if (clamped < 48) return { score: clamped, segments: 1, label: 'Weak', color: '#FB7185' };
  if (clamped < 70) return { score: clamped, segments: 2, label: 'Fair', color: '#FBBF24' };
  if (clamped < 88) return { score: clamped, segments: 3, label: 'Strong', color: '#38BDF8' };
  return { score: clamped, segments: 4, label: 'Vault Grade', color: '#2EE59D' };
}

function classifyCharColor(ch) {
  if (/[0-9]/.test(ch)) return '#38BDF8'; // cyan digits
  if (/[^a-zA-Z0-9]/.test(ch)) return '#2EE59D'; // emerald symbols
  return '#F3F6FC'; // ice-white letters
}

/**
 * Large monospace password display with color-coded letters/digits/symbols
 * and scramble-then-decode reveal animation.
 */
export function ColorCodedPassword({ value = '', revealed = false, className = '' }) {
  const prefersReduced = useReducedMotion();
  const [displayChars, setDisplayChars] = useState([]);
  const prevRevealedRef = useRef(revealed);

  useEffect(() => {
    const target = Array.from(String(value || ''));
    if (!revealed) {
      prevRevealedRef.current = false;
      setDisplayChars(target.map(() => '•'));
      return;
    }

    const justRevealed = !prevRevealedRef.current;
    prevRevealedRef.current = true;

    if (prefersReduced || !justRevealed || target.length === 0) {
      setDisplayChars(target);
      return;
    }

    let step = 0;
    const totalSteps = Math.max(8, target.length + 4);
    const interval = window.setInterval(() => {
      step += 1;
      const unlockedCount = Math.floor((step / totalSteps) * target.length);
      setDisplayChars(
        target.map((ch, idx) => {
          if (idx < unlockedCount) return ch;
          return SCRAMBLE_ALPHABET[Math.floor(Math.random() * SCRAMBLE_ALPHABET.length)];
        })
      );
      if (step >= totalSteps) {
        window.clearInterval(interval);
        setDisplayChars(target);
      }
    }, 28);

    return () => window.clearInterval(interval);
  }, [value, revealed, prefersReduced]);

  if (!value) {
    return <span className={`font-mono text-sm text-[#64748B] ${className}`}>••••••••••••</span>;
  }

  if (!revealed) {
    const bulletCount = Math.min(18, Math.max(8, String(value).length));
    return (
      <span className={`font-mono tracking-[0.26em] text-[#94A3B8] select-none ${className}`}>
        {'•'.repeat(bulletCount)}
      </span>
    );
  }

  return (
    <span className={`font-mono tracking-[0.04em] break-all leading-relaxed ${className}`}>
      {displayChars.map((ch, idx) => (
        <span key={`${idx}-${ch}`} style={{ color: classifyCharColor(ch) }}>
          {ch}
        </span>
      ))}
    </span>
  );
}

/**
 * Animated SVG ring + 4-segment coral->amber->emerald bar strength meter.
 */
export function AnimatedStrengthMeter({ password }) {
  const { score, segments, label, color } = useMemo(
    () => evaluatePasswordStrength(password),
    [password]
  );

  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;
  const segColors = ['#FB7185', '#FBBF24', '#38BDF8', '#2EE59D'];

  return (
    <div className="rounded-2xl bg-[#070B14]/70 border border-white/10 p-3 flex items-center gap-3">
      <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
        <svg className="w-10 h-10 -rotate-90" viewBox="0 0 38 38">
          <circle
            cx="19"
            cy="19"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="3.2"
          />
          <motion.circle
            cx="19"
            cy="19"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={circumference}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </svg>
        <span className="absolute text-[10px] font-mono font-bold text-[#F3F6FC] tabular-nums">
          {password ? password.length : 0}
        </span>
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#94A3B8]">Password Strength</span>
          <span className="text-xs font-bold" style={{ color }}>
            {label}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[0, 1, 2, 3].map((idx) => {
            const active = idx < segments;
            return (
              <div
                key={idx}
                className="h-1.5 rounded-full bg-white/10 overflow-hidden"
              >
                <motion.div
                  initial={false}
                  animate={{ scaleX: active ? 1 : 0 }}
                  transition={{ duration: 0.28, delay: idx * 0.04 }}
                  style={{
                    originX: 0,
                    backgroundColor: active ? segColors[Math.min(segments - 1, 3)] : 'transparent',
                  }}
                  className="h-full w-full rounded-full"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Copy button that morphs into a checkmark tick + 30s circular countdown ring.
 */
export function MorphCopyButton({
  copied = false,
  countdown = 0,
  onClick,
  label = 'Copy',
  compact = false,
}) {
  const pct = copied && countdown > 0 ? Math.max(0, Math.min(1, countdown / 30)) : 0;
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.94 }}
      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border font-semibold transition cursor-pointer ${
        compact ? 'px-3 text-xs' : 'px-3.5 text-xs'
      } ${
        copied
          ? 'bg-[#2EE59D]/18 border-[#2EE59D]/60 text-[#2EE59D]'
          : 'bg-[#11192E]/85 border-white/12 hover:border-[#2EE59D]/55 text-[#F3F6FC]'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="tick"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            className="inline-flex items-center gap-1.5"
          >
            <span className="relative w-5 h-5 inline-flex items-center justify-center">
              <svg className="w-5 h-5 -rotate-90" viewBox="0 0 22 22">
                <circle
                  cx="11"
                  cy="11"
                  r={radius}
                  fill="none"
                  stroke="rgba(46,229,157,0.22)"
                  strokeWidth="2"
                />
                <circle
                  cx="11"
                  cy="11"
                  r={radius}
                  fill="none"
                  stroke="#2EE59D"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <Check className="w-2.5 h-2.5 text-[#2EE59D] absolute" />
            </span>
            <span className="font-mono tabular-nums">{countdown > 0 ? `${countdown}s` : 'Copied'}</span>
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            className="inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5 text-[#2EE59D]" />
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/**
 * Interactive Slot-Machine Password Generator:
 * - Modes: "Strong Random" & "Easy Passphrase"
 * - Length slider (8-32 chars / 3-6 words)
 * - Toggle chips: Uppercase, Numbers, Symbols
 * - Rolling reel animation on roll
 */
export function SlotMachineGenerator({ onSelect }) {
  const prefersReduced = useReducedMotion();
  const [mode, setMode] = useState('random'); // 'random' | 'passphrase'
  const [length, setLength] = useState(16);
  const [wordCount, setWordCount] = useState(4);
  const [useUpper, setUseUpper] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useSymbols, setUseSymbols] = useState(true);
  const [candidate, setCandidate] = useState(() => generateStrongPassword(16));
  const [rollSeed, setRollSeed] = useState(0);
  const [isRolling, setIsRolling] = useState(false);

  const buildCustomRandom = (len) => {
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const digits = '23456789';
    const symbols = '!@#$%^&*-_+=';

    let pool = lower;
    const mandatory = [lower];
    if (useUpper) {
      pool += upper;
      mandatory.push(upper);
    }
    if (useNumbers) {
      pool += digits;
      mandatory.push(digits);
    }
    if (useSymbols) {
      pool += symbols;
      mandatory.push(symbols);
    }

    const bytes = new Uint32Array(len);
    crypto.getRandomValues(bytes);
    const chars = [];
    for (let i = 0; i < len; i++) {
      if (i < mandatory.length) {
        const set = mandatory[i];
        chars.push(set[bytes[i] % set.length]);
      } else {
        chars.push(pool[bytes[i] % pool.length]);
      }
    }
    // Fisher-Yates shuffle
    const shuffleBytes = new Uint32Array(len);
    crypto.getRandomValues(shuffleBytes);
    for (let i = len - 1; i > 0; i--) {
      const j = shuffleBytes[i] % (i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }
    return chars.join('');
  };

  const rollPassword = (nextMode = mode, nextLen = length, nextWords = wordCount) => {
    const nextVal =
      nextMode === 'passphrase'
        ? generateEasyPassphrase(nextWords)
        : buildCustomRandom(nextLen);

    setRollSeed((s) => s + 1);
    if (prefersReduced) {
      setCandidate(nextVal);
      return;
    }
    setIsRolling(true);
    window.setTimeout(() => {
      setCandidate(nextVal);
      setIsRolling(false);
    }, 220);
  };

  const reelChars = useMemo(() => {
    const chars = Array.from(candidate);
    if (chars.length <= 18) return chars;
    return chars.slice(0, 18);
  }, [candidate]);

  return (
    <div className="rounded-3xl bg-[#0D1326]/95 border border-[#38BDF8]/30 p-4 space-y-3.5 shadow-[0_14px_40px_rgba(4,8,20,0.65)]">
      {/* Mode switch */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#070B14] p-1 border border-white/10">
        <button
          type="button"
          onClick={() => {
            setMode('random');
            rollPassword('random', length, wordCount);
          }}
          className={`min-h-[40px] rounded-xl text-xs font-semibold transition cursor-pointer ${
            mode === 'random'
              ? 'bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] text-[#05070F] font-bold shadow'
              : 'text-[#94A3B8] hover:text-[#F3F6FC]'
          }`}
        >
          Strong Random
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('passphrase');
            rollPassword('passphrase', length, wordCount);
          }}
          className={`min-h-[40px] rounded-xl text-xs font-semibold transition cursor-pointer ${
            mode === 'passphrase'
              ? 'bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] text-white font-bold shadow'
              : 'text-[#94A3B8] hover:text-[#F3F6FC]'
          }`}
        >
          Easy Passphrase
        </button>
      </div>

      {/* Slot-machine reel window */}
      <div className="rounded-2xl bg-[#060913] border border-white/12 px-3.5 py-3 overflow-hidden">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8] inline-flex items-center gap-1">
            <Dices className="w-3 h-3" />
            Vault Generator
          </span>
          <button
            type="button"
            onClick={() => rollPassword()}
            className="text-xs font-semibold text-[#2EE59D] hover:text-[#38BDF8] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRolling ? 'animate-spin' : ''}`} />
            Roll
          </button>
        </div>

        <div className="min-h-[34px] flex flex-wrap items-center gap-[2px] font-mono text-base font-bold">
          {reelChars.map((ch, idx) => (
            <motion.span
              key={`${rollSeed}-${idx}`}
              initial={prefersReduced ? false : { y: -12, opacity: 0.25 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.22, delay: Math.min(idx * 0.014, 0.25), ease: 'easeOut' }}
              style={{ color: classifyCharColor(ch) }}
              className="inline-block"
            >
              {ch}
            </motion.span>
          ))}
          {candidate.length > 18 && (
            <span className="text-xs text-[#94A3B8] ml-1">+{candidate.length - 18}</span>
          )}
        </div>
      </div>

      {/* Length / Word count slider */}
      {mode === 'random' ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#94A3B8] font-medium">Length</span>
            <span className="font-mono font-bold text-[#2EE59D]">{length} chars</span>
          </div>
          <input
            type="range"
            min={8}
            max={32}
            value={length}
            onChange={(e) => {
              const next = Number(e.target.value);
              setLength(next);
              rollPassword('random', next, wordCount);
            }}
            className="w-full accent-[#2EE59D] cursor-pointer"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { id: 'upper', label: 'A-Z', active: useUpper, toggle: () => setUseUpper((v) => !v) },
              { id: 'nums', label: '0-9', active: useNumbers, toggle: () => setUseNumbers((v) => !v) },
              { id: 'syms', label: '!@#', active: useSymbols, toggle: () => setUseSymbols((v) => !v) },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  chip.toggle();
                  window.setTimeout(() => rollPassword(), 0);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                  chip.active
                    ? 'bg-[#2EE59D]/18 border-[#2EE59D]/60 text-[#2EE59D]'
                    : 'bg-[#070B14] border-white/10 text-[#64748B]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#94A3B8] font-medium">Words</span>
            <span className="font-mono font-bold text-[#38BDF8]">{wordCount} words</span>
          </div>
          <input
            type="range"
            min={3}
            max={6}
            value={wordCount}
            onChange={(e) => {
              const next = Number(e.target.value);
              setWordCount(next);
              rollPassword('passphrase', length, next);
            }}
            className="w-full accent-[#38BDF8] cursor-pointer"
          />
        </div>
      )}

      <AnimatedStrengthMeter password={candidate} />

      <button
        type="button"
        onClick={() => onSelect(candidate)}
        className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] hover:brightness-105 text-[#05070F] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-[#2EE59D]/20"
      >
        <KeyRound className="w-4 h-4" />
        Use This Password
      </button>
    </div>
  );
}

/**
 * Lightweight radial particle burst on save, copy, and backup actions.
 */
export function ParticleBurst({ burstKey = 0, color = '#2EE59D' }) {
  const prefersReduced = useReducedMotion();
  if (!burstKey || prefersReduced) return null;

  const particles = Array.from({ length: 12 }, (_, idx) => {
    const angle = (idx / 12) * Math.PI * 2;
    const dist = 34 + (idx % 3) * 16;
    return {
      id: `${burstKey}-${idx}`,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      dotColor: idx % 3 === 0 ? '#38BDF8' : idx % 3 === 1 ? '#8B5CF6' : color,
      size: idx % 2 === 0 ? 6 : 4,
    };
  });

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
      <div className="relative">
        {particles.map((p) => (
          <motion.span
            key={p.id}
            initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
            animate={{ x: p.x, y: p.y, scale: 0, opacity: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            style={{
              width: p.size,
              height: p.size,
              backgroundColor: p.dotColor,
              boxShadow: `0 0 10px ${p.dotColor}`,
            }}
            className="absolute rounded-full -translate-x-1/2 -translate-y-1/2"
          />
        ))}
        <motion.div
          key={`spark-${burstKey}`}
          initial={{ scale: 0.5, opacity: 0.9 }}
          animate={{ scale: 1.8, opacity: 0 }}
          transition={{ duration: 0.45 }}
          className="text-[#2EE59D]"
        >
          <Sparkles className="w-5 h-5" />
        </motion.div>
      </div>
    </div>
  );
}
