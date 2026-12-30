import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Dices,
  Edit3,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Mail,
  StickyNote,
  Trash2,
  User,
} from 'lucide-react';
import { BrandAvatar } from '../components/BrandAvatar.jsx';
import { daysSinceUpdate, isAccountStale } from '../security/cryptoVault.js';
import {
  AnimatedStrengthMeter,
  ColorCodedPassword,
  MorphCopyButton,
  SlotMachineGenerator,
} from '../components/PasswordVisuals.jsx';

export function AccountDetail({
  account,
  clipboardSecondsLeft,
  onBack,
  onEditFull,
  onDelete,
  onCopy,
  onQuickUpdatePassword,
  onRemoveHistoryEntry,
}) {
  const [revealed, setRevealed] = useState(false);
  const [copiedField, setCopiedField] = useState(''); // 'gmail' | 'username' | 'password' | `hist-${idx}`
  const [editingPass, setEditingPass] = useState(false);
  const [showGen, setShowGen] = useState(true);
  const [newPassword, setNewPassword] = useState(account?.password || '');
  const [savingPass, setSavingPass] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setRevealed(false);
    setEditingPass(false);
    setConfirmDelete(false);
    setNewPassword(account?.password || '');
  }, [account?.id]);

  useEffect(() => {
    if (clipboardSecondsLeft <= 0 && copiedField === 'password') {
      setCopiedField('');
    }
  }, [clipboardSecondsLeft, copiedField]);

  if (!account) return null;

  const days = daysSinceUpdate(account);
  const stale = isAccountStale(account);
  const history = Array.isArray(account.history) ? account.history : [];

  const triggerCopy = (fieldKey, label, value, sensitive = false) => {
    if (!value) return;
    onCopy(label, value, sensitive);
    setCopiedField(fieldKey);
    if (!sensitive) {
      window.setTimeout(() => {
        setCopiedField((cur) => (cur === fieldKey ? '' : cur));
      }, 2200);
    }
  };

  const handleSaveNewPass = async (e) => {
    e.preventDefault();
    if (!newPassword) return;
    setSavingPass(true);
    try {
      await onQuickUpdatePassword(newPassword);
      setEditingPass(false);
      setRevealed(true);
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.22 }}
      className="space-y-4 pb-8"
    >
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3.5 rounded-2xl bg-[#0D1326]/85 border border-white/10 text-xs font-semibold text-[#F3F6FC] inline-flex items-center gap-1.5 hover:border-[#2EE59D]/50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#2EE59D]" />
          Vault
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEditFull}
            className="min-h-[44px] px-3.5 rounded-2xl bg-[#0D1326]/85 border border-white/10 hover:border-[#38BDF8]/55 text-xs font-semibold text-[#F3F6FC] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#38BDF8]" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete((v) => !v)}
            aria-label="Delete account"
            className="min-h-[44px] w-11 rounded-2xl bg-[#FB7185]/12 border border-[#FB7185]/35 hover:bg-[#FB7185]/22 text-[#FB7185] inline-flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Delete confirmation banner */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl bg-[#FB7185]/14 border border-[#FB7185]/45 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#F3F6FC]">
                <AlertTriangle className="w-4 h-4 text-[#FB7185] shrink-0" />
                <span>Delete {account.appName} permanently?</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-xl bg-[#070B14] text-xs font-semibold text-[#94A3B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  className="px-3 py-1.5 rounded-xl bg-[#FB7185] text-xs font-bold text-white cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shared-Element App Header Card */}
      <div className="glass-card rounded-[26px] p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <motion.div layoutId={`acc-avatar-${account.id}`}>
            <BrandAvatar appName={account.appName} category={account.category} size="lg" />
          </motion.div>
          <div className="min-w-0 flex-1">
            <motion.h1
              layoutId={`acc-title-${account.id}`}
              className="font-heading text-xl font-bold text-[#F3F6FC] truncate"
            >
              {account.appName}
            </motion.h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[#38BDF8]">
                {account.category}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border ${
                  stale
                    ? 'bg-[#FBBF24]/14 border-[#FBBF24]/45 text-[#FBBF24]'
                    : 'bg-[#2EE59D]/12 border-[#2EE59D]/30 text-[#2EE59D]'
                }`}
              >
                <Clock className="w-3 h-3" />
                {days === 0 ? 'Updated today' : `${days}d ago`}
              </span>
            </div>
          </div>
        </div>

        {/* Gmail row */}
        <div className="rounded-2xl bg-[#070B14]/75 border border-white/10 p-3 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#94A3B8]">Gmail</p>
              <p className="text-sm font-medium text-[#F3F6FC] truncate">{account.gmail}</p>
            </div>
          </div>
          <MorphCopyButton
            compact
            copied={copiedField === 'gmail'}
            onClick={() => triggerCopy('gmail', 'Gmail', account.gmail, false)}
            label="Copy"
          />
        </div>

        {/* Optional Username row */}
        {account.username && (
          <div className="rounded-2xl bg-[#070B14]/75 border border-white/10 p-3 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2.5">
              <User className="w-4 h-4 text-[#8B5CF6] shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#94A3B8]">Username</p>
                <p className="text-sm font-medium text-[#F3F6FC] truncate">{account.username}</p>
              </div>
            </div>
            <MorphCopyButton
              compact
              copied={copiedField === 'username'}
              onClick={() => triggerCopy('username', 'Username', account.username, false)}
              label="Copy"
            />
          </div>
        )}
      </div>

      {/* Password Highlight Card */}
      <div className="glass-card rounded-[26px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#2EE59D] inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" />
            Password
          </span>
          <button
            type="button"
            onClick={() => setEditingPass((v) => !v)}
            className="text-xs font-semibold text-[#38BDF8] hover:text-[#2EE59D] cursor-pointer"
          >
            {editingPass ? 'Close Quick Update' : 'Quick Update'}
          </button>
        </div>

        {/* Monospace scramble-decode display */}
        <div className="rounded-2xl bg-[#060913] border border-white/12 p-4 space-y-3">
          <div className="min-h-[36px] flex items-center">
            <ColorCodedPassword
              value={account.password}
              revealed={revealed}
              className="text-lg font-bold"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="min-h-[44px] px-3.5 rounded-2xl bg-[#11192E]/85 border border-white/12 hover:border-[#38BDF8]/55 text-xs font-semibold text-[#F3F6FC] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {revealed ? (
                <>
                  <EyeOff className="w-4 h-4 text-[#94A3B8]" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4 text-[#38BDF8]" />
                  Reveal
                </>
              )}
            </button>

            <MorphCopyButton
              copied={copiedField === 'password' && clipboardSecondsLeft > 0}
              countdown={clipboardSecondsLeft}
              onClick={() => triggerCopy('password', 'Password', account.password, true)}
              label="Copy Password"
            />
          </div>
        </div>

        <AnimatedStrengthMeter password={account.password} />

        {/* Quick Update Form + Generator */}
        <AnimatePresence>
          {editingPass && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleSaveNewPass}
              className="overflow-hidden pt-2 border-t border-white/10 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F3F6FC]">New Password</span>
                <button
                  type="button"
                  onClick={() => setShowGen((v) => !v)}
                  className="text-xs font-semibold text-[#38BDF8] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  {showGen ? 'Hide Generator' : 'Show Generator'}
                </button>
              </div>

              <input
                type="text"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Type or generate new password"
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#070B14]/90 border border-[#2EE59D]/45 font-mono text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
              />

              {showGen && (
                <SlotMachineGenerator onSelect={(pwd) => setNewPassword(pwd)} />
              )}

              <button
                type="submit"
                disabled={savingPass || !newPassword}
                className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] text-[#05070F] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingPass ? 'Rotating Encrypted Key...' : 'Update & Archive Old Password'}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {/* Optional Encrypted Notes */}
      {account.notes && (
        <div className="glass-card rounded-[24px] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#8B5CF6]">
            <StickyNote className="w-4 h-4" />
            Encrypted Notes
          </div>
          <p className="text-xs text-[#E2E8F0] leading-relaxed whitespace-pre-wrap">
            {account.notes}
          </p>
        </div>
      )}

      {/* Vertical Password History Timeline */}
      <div className="glass-card rounded-[26px] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#2EE59D]" />
            <h2 className="font-heading text-sm font-bold text-[#F3F6FC]">
              Password History ({history.length})
            </h2>
          </div>
          <span className="text-[11px] text-[#94A3B8]">Auto-archived</span>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            No previous passwords yet. Updating a password saves the old version here automatically.
          </p>
        ) : (
          <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gradient-to-b before:from-[#2EE59D]/70 before:via-[#38BDF8]/40 before:to-transparent">
            {history.map((entry, idx) => (
              <div
                key={`${entry.id || entry.changedAtMillis}-${idx}`}
                className="relative rounded-2xl bg-[#070B14]/75 border border-white/10 p-3 flex items-center justify-between gap-2"
              >
                <span className="w-3 h-3 rounded-full bg-[#2EE59D] border-2 border-[#05070F] absolute -left-[20px] top-4 shadow-[0_0_8px_#2EE59D]" />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-semibold text-[#F3F6FC] truncate">
                    {entry.password}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    {new Date(entry.changedAtMillis).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <MorphCopyButton
                    compact
                    copied={copiedField === `hist-${idx}`}
                    onClick={() => triggerCopy(`hist-${idx}`, 'Old Password', entry.password, true)}
                    label="Copy"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveHistoryEntry?.(idx, entry.id)}
                    aria-label="Delete history entry"
                    className="min-h-[44px] w-10 rounded-xl hover:bg-[#FB7185]/15 text-[#FB7185] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
