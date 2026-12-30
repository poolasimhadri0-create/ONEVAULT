import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ChevronRight,
  Chrome,
  Dices,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X
} from 'lucide-react';
import { BrandAvatar } from '../components/BrandAvatar';
import { Password3DStrengthMeter, Vault3DTiltHeroCard } from '../components/Vault3D';
import { CATEGORIES, daysSinceUpdate, generateStrongPassword, isAccountStale } from '../security/cryptoVault';

const ALLOWED_WEB_CATEGORIES = CATEGORIES.filter((c) => c !== 'Banking');

function AccountVaultCard({
  account,
  index,
  wideMode,
  isConfirmingRemove,
  onOpen,
  onStartUpdate,
  onToggleRemove,
  onConfirmRemove
}) {
  const cardRef = useRef(null);
  const days = daysSinceUpdate(account);
  const stale = isAccountStale(account);
  const subLabel =
    account.username && account.username.toLowerCase() !== account.gmail.toLowerCase()
      ? `${account.username} • ${account.gmail}`
      : account.gmail;

  const handleMouseMove = (e) => {
    if (!cardRef.current || window.matchMedia?.('(pointer: coarse)')?.matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    cardRef.current.style.transform = `perspective(700px) rotateX(${(-py * 5).toFixed(2)}deg) rotateY(${(px * 6).toFixed(2)}deg)`;
  };

  const handleMouseLeave = () => {
    if (cardRef.current) cardRef.current.style.transform = '';
  };

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.04, 0.24) }}
      whileTap={{ scale: 0.985 }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={() => {
        if (!isConfirmingRemove) onOpen(account.id);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !isConfirmingRemove) {
          e.preventDefault();
          onOpen(account.id);
        }
      }}
      className={`rounded-[20px] ov-glass hover:border-[#2EE59D]/55 p-3.5 transition-colors cursor-pointer space-y-2.5 ${
        wideMode ? 'h-full flex flex-col justify-between' : 'w-full'
      }`}
    >
      <div className="flex items-center gap-3">
        <motion.div layoutId={`acc-avatar-${account.id}`}>
          <BrandAvatar appName={account.appName} category={account.category} />
        </motion.div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <motion.span
              layoutId={`acc-title-${account.id}`}
              className="font-display font-semibold text-sm text-[#F4F7FF] truncate"
            >
              {account.appName}
            </motion.span>
            {stale && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#FBBF24]/15 border border-[#FBBF24]/35 text-[#FBBF24] font-semibold shrink-0">
                {days}d
              </span>
            )}
          </div>
          <p className="text-xs text-[#94A3B8] truncate">{subLabel}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="Update Password"
            aria-label={`Update ${account.appName} password`}
            onClick={() => onStartUpdate(account)}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#05070F]/70 hover:bg-[#2EE59D]/15 border border-white/10 hover:border-[#2EE59D]/55 text-[#2EE59D] flex items-center justify-center transition cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Remove Account"
            aria-label={`Remove ${account.appName}`}
            onClick={() => onToggleRemove(account.id)}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#05070F]/70 hover:bg-[#FB7185]/15 border border-white/10 hover:border-[#FB7185]/55 text-[#FB7185] flex items-center justify-center transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <ChevronRight className="w-4 h-4 text-[#64748B]" />
        </div>
      </div>

      {isConfirmingRemove && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="rounded-xl bg-[#FB7185]/12 border border-[#FB7185]/45 px-3 py-2 flex items-center justify-between gap-2 text-xs"
        >
          <span className="text-[#F4F7FF] truncate">Remove {account.appName}?</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onToggleRemove(null)}
              className="px-2.5 py-1.5 rounded-lg border border-white/15 text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirmRemove(account.id)}
              className="px-2.5 py-1.5 rounded-lg bg-[#FB7185] hover:bg-[#f45b74] text-white font-semibold cursor-pointer"
            >
              Remove
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}

export function VaultHome({
  mainGmail,
  accounts,
  filteredAccounts,
  distinctGmails,
  staleCount,
  reusedCount,
  searchQuery,
  selectedGmail,
  selectedCategory,
  staleOnly,
  wideMode = false,
  onSearchChange,
  onSelectGmail,
  onSelectCategory,
  onResetFilters,
  onToggleStaleOnly,
  onOpenAccount,
  onQuickUpdatePassword,
  onRemoveAccount,
  onAddClick,
  onLockClick,
  onOpenProfile
}) {
  const [gmailPickerOpen, setGmailPickerOpen] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [updatingAccount, setUpdatingAccount] = useState(null);
  const [quickNewPass, setQuickNewPass] = useState('');
  const [showQuickPass, setShowQuickPass] = useState(true);
  const [quickPassBusy, setQuickPassBusy] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const scrollRef = useRef(null);

  const hasFilters = Boolean(selectedGmail || selectedCategory || staleOnly || searchQuery);

  return (
    <div className="relative h-full min-h-0 flex flex-col overflow-hidden">
      {/* Top Bar + Hero */}
      <div className="shrink-0 px-4 sm:px-5 pt-3.5 pb-2 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-lg font-bold text-[#F4F7FF] leading-tight">
              OneVault
            </h1>
            <p className="text-[11px] text-[#94A3B8]">
              Encrypted Gmail &amp; Password Vault
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              title="Profile Settings"
              aria-label="Profile Settings"
              className="min-w-[40px] min-h-[40px] rounded-xl ov-glass hover:border-[#2EE59D]/55 flex items-center justify-center text-[#2EE59D] transition cursor-pointer"
            >
              <User className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLockClick}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl ov-glass hover:border-[#2EE59D]/55 text-xs font-semibold text-[#F4F7FF] transition cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#2EE59D]" />
              Lock
            </button>
          </div>
        </div>

        <Vault3DTiltHeroCard
          mainGmail={mainGmail}
          totalAccounts={accounts.length}
          gmailCount={distinctGmails.length}
          staleCount={staleCount}
          pause3D={searchFocused}
          onClickAccounts={() => onResetFilters?.()}
          onClickGmails={() => setGmailPickerOpen(true)}
          onClickStale={() => {
            if (!staleOnly) onToggleStaleOnly();
          }}
        />

        {/* Downloads Banner for Android APK & Chrome Extension */}
        <div className="rounded-2xl bg-gradient-to-r from-[#2EE59D]/10 via-[#38BDF8]/10 to-[#8B5CF6]/10 border border-[#2EE59D]/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#F4F7FF]">
            Auto-Save Apps &amp; Chrome
          </span>
          <div className="flex items-center gap-1.5">
            <a
              href="/OneVault.apk"
              download="OneVault.apk"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#2EE59D] hover:brightness-105 text-[#05261A] text-[11px] font-bold transition"
            >
              <Smartphone className="w-3 h-3" />
              APK
            </a>
            <a
              href="/OneVault-Extension.zip"
              download="OneVault-Extension.zip"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#05070F]/70 border border-white/15 hover:border-[#38BDF8]/60 text-[#38BDF8] text-[11px] font-semibold transition"
            >
              <Chrome className="w-3 h-3" />
              Extension
            </a>
          </div>
        </div>

        {reusedCount > 0 && (
          <div className="rounded-2xl bg-[#FBBF24]/10 border border-[#FBBF24]/35 px-3 py-2 flex items-center gap-2 text-xs text-[#F4F7FF]">
            <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <span>{reusedCount} accounts share a password — consider unique passwords.</span>
          </div>
        )}

        {/* Search Input (zero 3D behind input) */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search apps or Gmail"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-2xl bg-[#0B1020] border border-white/12 text-xs text-[#F4F7FF] placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Pills (Mobile / Compact; Sidebar handles filters cleanly in Wide Mode too) */}
        {!wideMode && (
          <>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
              <button
                type="button"
                onClick={() => onResetFilters?.()}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium border transition cursor-pointer ${
                  !hasFilters
                    ? 'bg-[#2EE59D]/20 text-[#2EE59D] border-[#2EE59D]/55'
                    : 'bg-[#0B1020] text-[#94A3B8] border-white/10'
                }`}
              >
                All ({accounts.length})
              </button>

              <button
                type="button"
                onClick={onToggleStaleOnly}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium border transition cursor-pointer ${
                  staleOnly
                    ? 'bg-[#FBBF24]/20 text-[#FBBF24] border-[#FBBF24]/55'
                    : 'bg-[#0B1020] text-[#94A3B8] border-white/10'
                }`}
              >
                30+ Days ({staleCount})
              </button>

              <button
                type="button"
                onClick={() => setShowCategories((s) => !s)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium border transition cursor-pointer ${
                  selectedCategory || showCategories
                    ? 'bg-[#8B5CF6]/20 text-[#F4F7FF] border-[#8B5CF6]/60'
                    : 'bg-[#0B1020] text-[#94A3B8] border-white/10'
                }`}
              >
                {selectedCategory ? selectedCategory : 'Categories ▾'}
              </button>

              {distinctGmails.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelectGmail(selectedGmail === g ? null : g)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-medium border transition cursor-pointer ${
                    selectedGmail === g
                      ? 'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/55'
                      : 'bg-[#0B1020] text-[#94A3B8] border-white/10'
                  }`}
                >
                  {g.split('@')[0]}
                </button>
              ))}
            </div>

            {showCategories && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
                {ALLOWED_WEB_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onSelectCategory(selectedCategory === cat ? null : cat)}
                    className={`min-h-[32px] px-3 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-[#8B5CF6]/25 text-[#F4F7FF] border-[#8B5CF6]'
                        : 'bg-[#0B1020] text-[#94A3B8] border-white/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Main Content Area: Sidebar + Grid in Wide Dashboard, Single List on Mobile */}
      <div className={`flex-1 min-h-0 flex ${wideMode ? 'px-5 pb-4 gap-4 overflow-hidden' : 'flex-col overflow-hidden'}`}>
        {wideMode && (
          <aside className="w-48 shrink-0 ov-glass rounded-[22px] p-3 overflow-y-auto vault-scroll space-y-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] px-2 mb-1.5">
                Views
              </p>
              <button
                type="button"
                onClick={() => onResetFilters?.()}
                className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  !hasFilters ? 'bg-[#2EE59D]/18 text-[#2EE59D]' : 'text-[#94A3B8] hover:text-[#F4F7FF]'
                }`}
              >
                All Saved ({accounts.length})
              </button>
              <button
                type="button"
                onClick={onToggleStaleOnly}
                className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  staleOnly ? 'bg-[#FBBF24]/18 text-[#FBBF24]' : 'text-[#94A3B8] hover:text-[#F4F7FF]'
                }`}
              >
                30+ Days Stale ({staleCount})
              </button>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] px-2 mb-1.5">
                Categories
              </p>
              {ALLOWED_WEB_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(selectedCategory === cat ? null : cat)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition cursor-pointer ${
                    selectedCategory === cat ? 'bg-[#8B5CF6]/20 text-[#F4F7FF]' : 'text-[#94A3B8] hover:text-[#F4F7FF]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] px-2 mb-1.5">
                Gmails
              </p>
              {distinctGmails.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelectGmail(selectedGmail === g ? null : g)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs truncate transition cursor-pointer ${
                    selectedGmail === g ? 'bg-[#38BDF8]/20 text-[#38BDF8]' : 'text-[#94A3B8] hover:text-[#F4F7FF]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </aside>
        )}

        <div
          ref={scrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain vault-scroll ${
            wideMode ? 'pr-1 pb-6' : 'px-4 sm:px-5 pt-1 pb-6'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
              {selectedGmail ? `${selectedGmail} (${filteredAccounts.length})` : `Saved Accounts (${filteredAccounts.length})`}
            </h2>
            {hasFilters && (
              <button
                type="button"
                onClick={() => onResetFilters?.()}
                className="text-xs font-semibold text-[#2EE59D] hover:underline cursor-pointer"
              >
                Show All ({accounts.length})
              </button>
            )}
          </div>

          {filteredAccounts.length === 0 ? (
            <div className="ov-glass rounded-[24px] p-8 text-center space-y-3 mt-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2EE59D]/14 border border-[#2EE59D]/35 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-[#2EE59D]" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-sm font-bold text-[#F4F7FF]">
                  {hasFilters ? 'No matching accounts' : 'Your Vault is Empty'}
                </p>
                <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                  {hasFilters
                    ? 'Try clearing your search or category filter to view all saved accounts.'
                    : 'Save your Gmail, social, and shopping logins once — encrypted in your browser.'}
                </p>
              </div>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={() => onResetFilters?.()}
                  className="min-h-[40px] px-4 rounded-xl bg-[#2EE59D]/15 border border-[#2EE59D]/45 text-xs font-semibold text-[#2EE59D] cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAddClick}
                  className="min-h-[42px] px-4 rounded-xl bg-[#2EE59D] text-[#05261A] text-xs font-bold cursor-pointer"
                >
                  Add First Account
                </button>
              )}
            </div>
          ) : (
            <div className={wideMode ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'space-y-2.5'}>
              {filteredAccounts.map((acc, idx) => (
                <AccountVaultCard
                  key={acc.id}
                  account={acc}
                  index={idx}
                  wideMode={wideMode}
                  isConfirmingRemove={confirmRemoveId === acc.id}
                  onOpen={onOpenAccount}
                  onStartUpdate={(a) => {
                    setConfirmRemoveId(null);
                    setUpdatingAccount(a);
                    setQuickNewPass(a.password);
                    setShowQuickPass(true);
                  }}
                  onToggleRemove={(id) => setConfirmRemoveId((cur) => (cur === id ? null : id))}
                  onConfirmRemove={async (id) => {
                    setConfirmRemoveId(null);
                    await onRemoveAccount?.(id);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Gmail Picker Modal */}
      {gmailPickerOpen && (
        <div className="fixed inset-0 z-50 bg-[#05070F]/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md max-h-[80vh] rounded-t-3xl sm:rounded-3xl ov-glass flex flex-col overflow-hidden">
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#F4F7FF]">
                  Select Gmail ({distinctGmails.length})
                </h2>
                <p className="text-xs text-[#94A3B8]">Filter vault accounts by Gmail</p>
              </div>
              <button
                type="button"
                onClick={() => setGmailPickerOpen(false)}
                className="p-2 rounded-xl bg-[#05070F]/60 border border-white/10 text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto vault-scroll space-y-2.5">
              {distinctGmails.length === 0 ? (
                <p className="text-xs text-[#94A3B8] text-center py-6">No Gmails saved yet.</p>
              ) : (
                distinctGmails.map((g) => {
                  const linked = accounts.filter((a) => a.gmail.toLowerCase() === g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        onSelectGmail(g);
                        setGmailPickerOpen(false);
                      }}
                      className="w-full text-left rounded-2xl bg-[#0B1020] border border-white/10 hover:border-[#2EE59D]/55 p-3.5 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2EE59D] truncate">{g}</p>
                        <p className="text-xs text-[#94A3B8] truncate">
                          {linked.length} accounts ({linked.map((a) => a.appName).join(', ')})
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Update Password Modal */}
      {updatingAccount && (
        <div className="fixed inset-0 z-50 bg-[#05070F]/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!quickNewPass.trim()) return;
              setQuickPassBusy(true);
              try {
                await onQuickUpdatePassword?.(updatingAccount.id, quickNewPass);
                setUpdatingAccount(null);
                setQuickNewPass('');
              } finally {
                setQuickPassBusy(false);
              }
            }}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl ov-glass p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[#F4F7FF] truncate">
                  Update {updatingAccount.appName}
                </h2>
                <p className="text-xs text-[#94A3B8] truncate">
                  {updatingAccount.gmail} • Old password moves to History
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpdatingAccount(null)}
                className="p-2 rounded-xl bg-[#05070F]/60 border border-white/10 text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showQuickPass ? 'text' : 'password'}
                  autoFocus
                  value={quickNewPass}
                  onChange={(e) => setQuickNewPass(e.target.value)}
                  placeholder="New Password"
                  className="w-full min-h-[44px] pl-3.5 pr-10 rounded-2xl bg-[#05070F] border border-white/15 font-mono-code text-sm text-[#F4F7FF] focus:outline-none focus:border-[#2EE59D]"
                />
                <button
                  type="button"
                  onClick={() => setShowQuickPass((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
                >
                  {showQuickPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setQuickNewPass(generateStrongPassword())}
                title="Generate Strong Password"
                className="px-3.5 rounded-2xl bg-[#05070F] border border-[#2EE59D]/50 text-[#2EE59D] hover:bg-[#2EE59D]/10 cursor-pointer"
              >
                <Dices className="w-4 h-4" />
              </button>
            </div>

            <Password3DStrengthMeter password={quickNewPass} />

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUpdatingAccount(null)}
                className="min-h-[44px] rounded-2xl border border-white/15 text-xs font-semibold text-[#94A3B8] hover:text-[#F4F7FF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!quickNewPass.trim() || quickPassBusy}
                className="col-span-2 min-h-[44px] rounded-2xl bg-[#2EE59D] hover:brightness-105 disabled:opacity-50 text-[#05261A] text-xs font-bold cursor-pointer"
              >
                {quickPassBusy ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
