import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ChevronDown,
  Dices,
  Eye,
  EyeOff,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { CATEGORIES } from '../security/cryptoVault.js';
import {
  AnimatedStrengthMeter,
  SlotMachineGenerator,
} from '../components/PasswordVisuals.jsx';
import { BrandAvatar } from '../components/BrandAvatar.jsx';

const SAFE_CATEGORIES = CATEGORIES.filter((c) => c !== 'Banking');

export function AddEditAccount({ mainGmail, knownGmails = [], editingAccount, onSave, onCancel }) {
  const isEditing = Boolean(editingAccount);
  const initialCategory =
    editingAccount?.category && SAFE_CATEGORIES.includes(editingAccount.category)
      ? editingAccount.category
      : 'Social';

  const [appName, setAppName] = useState(editingAccount?.appName || '');
  const [category, setCategory] = useState(initialCategory);
  const [gmail, setGmail] = useState(editingAccount?.gmail || mainGmail || '');
  const [username, setUsername] = useState(editingAccount?.username || '');
  const [password, setPassword] = useState(editingAccount?.password || '');
  const [notes, setNotes] = useState(editingAccount?.notes || '');
  const [showPassword, setShowPassword] = useState(true);
  const [showGenerator, setShowGenerator] = useState(!isEditing);
  const [showExtras, setShowExtras] = useState(
    Boolean(editingAccount?.username || editingAccount?.notes)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const blockedBankHint = useMemo(() => {
    const low = `${appName} ${notes}`.toLowerCase();
    return /\b(bank|hdfc|icici|sbi|axis|kotak|upi|credit card|debit card|netbanking)\b/.test(low);
  }, [appName, notes]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!appName.trim()) {
      setError('Enter an App Name.');
      return;
    }
    if (!gmail.trim()) {
      setError('Enter the Gmail associated with this account.');
      return;
    }
    if (!password) {
      setError('Enter or generate a Password.');
      return;
    }
    if (blockedBankHint) {
      setError('Banking and payment accounts cannot be saved in OneVault.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: editingAccount?.id,
        appName: appName.trim(),
        category,
        gmail: gmail.trim().toLowerCase(),
        username: username.trim(),
        password,
        notes: notes.trim(),
      });
    } catch (err) {
      setError(err?.message || 'Could not save account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 pb-6"
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-3 rounded-2xl bg-[#0D1326]/85 border border-white/10 text-xs font-semibold text-[#F3F6FC] inline-flex items-center gap-1.5 hover:border-white/25 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#2EE59D]" />
          Back
        </button>

        <div className="flex items-center gap-2.5">
          <BrandAvatar appName={appName || 'New'} category={category} size="md" />
          <h1 className="font-heading text-base font-bold text-[#F3F6FC]">
            {isEditing ? 'Edit Account' : 'Save Password'}
          </h1>
        </div>
      </div>

      {/* Main glass card */}
      <div className="glass-card rounded-[24px] p-5 space-y-4">
        {/* App Name */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#F3F6FC]">
            App Name
          </label>
          <input
            type="text"
            required
            value={appName}
            onChange={(e) => {
              setAppName(e.target.value);
              setError('');
            }}
            placeholder="Instagram, GitHub, Amazon..."
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
          />
        </div>

        {/* Category (NO Banking) */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#F3F6FC]">
            Category
          </label>
          <div className="flex flex-wrap gap-2">
            {SAFE_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-[#2EE59D]/18 border-[#2EE59D]/65 text-[#2EE59D]'
                      : 'bg-[#070B14]/75 border-white/10 text-[#94A3B8] hover:text-[#F3F6FC]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gmail */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#F3F6FC]">
            Gmail
          </label>
          <input
            type="email"
            required
            value={gmail}
            onChange={(e) => {
              setGmail(e.target.value);
              setError('');
            }}
            placeholder="name@gmail.com"
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
          />
          {knownGmails.length > 1 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {knownGmails.slice(0, 4).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGmail(g)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                    gmail.toLowerCase() === g.toLowerCase()
                      ? 'bg-[#38BDF8]/18 border-[#38BDF8]/60 text-[#38BDF8]'
                      : 'bg-[#070B14]/65 border-white/10 text-[#94A3B8] hover:text-[#F3F6FC]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Password + Reveal + Generator toggle */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-[#F3F6FC]">
              Password
            </label>
            <button
              type="button"
              onClick={() => setShowGenerator((v) => !v)}
              className="text-xs font-semibold text-[#38BDF8] hover:text-[#2EE59D] inline-flex items-center gap-1 cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              {showGenerator ? 'Hide Generator' : 'Generate'}
            </button>
          </div>

          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="Enter or roll password"
              className="w-full min-h-[48px] pl-3.5 pr-12 rounded-2xl bg-[#070B14]/85 border border-white/12 font-mono text-sm text-[#F3F6FC] placeholder:font-sans placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <AnimatedStrengthMeter password={password} />

          <AnimatePresence>
            {showGenerator && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden pt-1"
              >
                <SlotMachineGenerator
                  onSelect={(generated) => {
                    setPassword(generated);
                    setShowPassword(true);
                    setError('');
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Collapsible Username & Notes */}
        <div className="pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={() => setShowExtras((v) => !v)}
            className="w-full min-h-[44px] flex items-center justify-between text-xs font-semibold text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
          >
            <span>Optional: Username & Notes</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showExtras ? 'rotate-180 text-[#2EE59D]' : ''}`}
            />
          </button>

          <AnimatePresence>
            {showExtras && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden space-y-3 pt-2"
              >
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#F3F6FC]">
                    Username
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="@handle or login ID"
                    className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#F3F6FC]">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      setError('');
                    }}
                    placeholder="Encrypted recovery notes..."
                    className="w-full p-3.5 rounded-2xl bg-[#070B14]/85 border border-white/12 text-sm text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {blockedBankHint && (
          <div className="rounded-2xl bg-[#FB7185]/12 border border-[#FB7185]/40 p-3 flex items-start gap-2 text-xs text-[#FB7185]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Banking and financial passwords are excluded from OneVault by policy.</span>
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-[#FB7185]/12 border border-[#FB7185]/35 px-3 py-2 text-xs font-medium text-[#FB7185]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || blockedBankHint}
          className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] hover:brightness-105 disabled:opacity-50 text-[#05070F] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#2EE59D]/20"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Encrypting & Saving...' : isEditing ? 'Save Changes' : 'Encrypt & Save'}
        </button>
      </div>
    </form>
  );
}
