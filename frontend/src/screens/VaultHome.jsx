import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AtSign,
  Briefcase,
  ChevronRight,
  Dices,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  X
} from 'lucide-react';
import { Password3DStrengthMeter, Vault3DTiltHeroCard } from '../components/Vault3D';
import { CATEGORIES, daysSinceUpdate, generateStrongPassword, isAccountStale } from '../security/cryptoVault';

const CATEGORY_ICON = {
  Gmail: { icon: Mail, color: 'text-[#FB7185] bg-[#FB7185]/15' },
  Social: { icon: AtSign, color: 'text-[#6C8CFF] bg-[#6C8CFF]/15' },
  Shopping: { icon: ShoppingBag, color: 'text-[#FBBF24] bg-[#FBBF24]/15' },
  Banking: { icon: Landmark, color: 'text-[#2EE59D] bg-[#2EE59D]/15' },
  Work: { icon: Briefcase, color: 'text-[#38BDF8] bg-[#38BDF8]/15' },
  Other: { icon: KeyRound, color: 'text-[#F3F6FC] bg-white/10' }
};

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
  const accountsListRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const progressBarRef = useRef(null);
  const scrollRafRef = useRef(0);
  const cardRefs = useRef({});

  const update3DScrollCards = () => {
    scrollRafRef.current = 0;
    const container = scrollContainerRef.current;
    if (!container) return;

    const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
    const progress = container.scrollHeight > container.clientHeight ? container.scrollTop / maxScroll : 0;
    if (progressBarRef.current) {
      progressBarRef.current.style.width = `${Math.max(12, Math.round(progress * 100))}%`;
    }

    const containerRect = container.getBoundingClientRect();
    const centerY = containerRect.top + containerRect.height / 2;
    const halfH = Math.max(1, containerRect.height * 0.65);

    // Batch layout reads before style writes to prevent layout thrashing
    const measurements = [];
    for (const el of Object.values(cardRefs.current)) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.bottom < containerRect.top - 80 || rect.top > containerRect.bottom + 80) {
        continue;
      }
      const cardCenter = rect.top + rect.height / 2;
      const norm = Math.max(-1, Math.min(1, (cardCenter - centerY) / halfH));
      measurements.push([el, norm]);
    }

    for (const [el, norm] of measurements) {
      const absNorm = Math.abs(norm);
      const scale = 1 - absNorm * 0.045;
      const rotateX = -norm * 6;
      const opacity = 1 - absNorm * 0.2;
      el.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    }
  };

  const handleContainerScroll = () => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(update3DScrollCards);
  };

  useEffect(() => {
    const id = requestAnimationFrame(update3DScrollCards);
    return () => {
      cancelAnimationFrame(id);
      if (scrollRafRef.current) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = 0;
      }
    };
  }, [filteredAccounts.length, selectedGmail, searchQuery, selectedCategory, staleOnly]);

  const scrollToAccounts = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="relative h-full min-h-0 flex flex-col overflow-hidden">
      {/* Fixed Top Dashboard Chrome (Compact so All Saved Accounts has maximum space) */}
      <div className="shrink-0 px-4 sm:px-5 pt-3.5 pb-2 space-y-2.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-[#F3F6FC] leading-tight">OneVault</h1>
            <p className="text-[11px] text-[#94A3B8]">All your accounts &amp; Gmails safe</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              title="Profile &amp; Fingerprint Settings"
              className="w-8 h-8 rounded-xl bg-[#151E32] border border-[#283655] hover:border-[#2EE59D]/60 flex items-center justify-center text-[#2EE59D] transition cursor-pointer"
            >
              <User className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLockClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#151E32] border border-[#283655] hover:border-[#2EE59D]/60 text-xs font-medium text-[#F3F6FC] transition cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#2EE59D]" />
              Lock
            </button>
          </div>
        </div>

      {/* 3D Interactive Hero Card */}
      <Vault3DTiltHeroCard
        mainGmail={mainGmail}
        totalAccounts={accounts.length}
        gmailCount={distinctGmails.length}
        staleCount={staleCount}
        onClickAccounts={() => {
          onResetFilters?.();
          setTimeout(scrollToAccounts, 50);
        }}
        onClickGmails={() => setGmailPickerOpen(true)}
        onClickStale={() => {
          if (!staleOnly) onToggleStaleOnly();
          setTimeout(scrollToAccounts, 50);
        }}
      />

      {/* Gmail Picker Modal (Only shown when user clicks Gmails) */}
      {gmailPickerOpen && (
        <div className="fixed inset-0 z-50 bg-[#060913]/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md max-h-[80vh] rounded-t-3xl sm:rounded-3xl bg-[#0F1626] border border-[#283655] shadow-2xl flex flex-col overflow-hidden animate-vault-enter">
            <div className="px-4 py-3.5 border-b border-[#283655] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#F3F6FC]">
                  Select Gmail ({distinctGmails.length})
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Click a Gmail to show only accounts linked to it
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGmailPickerOpen(false)}
                className="p-1.5 rounded-xl bg-[#151E32] border border-[#283655] text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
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
                        setTimeout(scrollToAccounts, 60);
                      }}
                      className="w-full text-left rounded-2xl bg-[#151E32] border border-[#283655] hover:border-[#2EE59D]/60 p-3.5 flex items-center justify-between gap-2 cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-[#060913]/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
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
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0F1626] border border-[#283655] shadow-2xl p-5 space-y-3.5 animate-vault-enter"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#F3F6FC] truncate">
                  Update {updatingAccount.appName} Password
                </h2>
                <p className="text-xs text-[#94A3B8] truncate">
                  {updatingAccount.gmail} • Old password saved to History
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpdatingAccount(null)}
                className="p-1.5 rounded-xl bg-[#151E32] border border-[#283655] text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showQuickPass ? 'text' : 'password'}
                  autoFocus
                  value={quickNewPass}
                  onChange={(e) => setQuickNewPass(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-2xl bg-[#151E32] border border-[#283655] font-mono text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
                />
                <button
                  type="button"
                  onClick={() => setShowQuickPass((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
                >
                  {showQuickPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setQuickNewPass(generateStrongPassword())}
                title="Generate Strong Password"
                className="px-3 rounded-2xl bg-[#151E32] border border-[#2EE59D]/50 text-[#2EE59D] hover:bg-[#2EE59D]/10 cursor-pointer"
              >
                <Dices className="w-4 h-4" />
              </button>
            </div>

            <Password3DStrengthMeter password={quickNewPass} />

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUpdatingAccount(null)}
                className="py-2.5 rounded-2xl border border-[#283655] text-xs font-semibold text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!quickNewPass.trim() || quickPassBusy}
                className="col-span-2 py-2.5 rounded-2xl bg-[#2EE59D] hover:bg-[#25cf8d] disabled:opacity-50 text-[#06291C] text-xs font-bold cursor-pointer"
              >
                {quickPassBusy ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reused password alert */}
      {reusedCount > 0 && (
        <div className="rounded-2xl bg-[#FBBF24]/10 border border-[#FBBF24]/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F3F6FC]">
          <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0" />
          <span>{reusedCount} accounts share the same password — consider using unique passwords.</span>
        </div>
      )}

      {/* Search + Compact Filter Row */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search Instagram, Gmail, Bank..."
          className="w-full pl-9 pr-9 py-2 rounded-xl bg-[#151E32] border border-[#283655] text-xs text-[#F3F6FC] placeholder:text-[#64748B] focus:outline-none focus:border-[#2EE59D]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Single Compact Filter Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
        <button
          type="button"
          onClick={() => onResetFilters?.()}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
            !selectedGmail && !selectedCategory && !staleOnly && !searchQuery
              ? 'bg-[#2EE59D]/20 text-[#2EE59D] border-[#2EE59D]/50'
              : 'bg-[#151E32] text-[#94A3B8] border-[#283655]'
          }`}
        >
          All ({accounts.length})
        </button>

        <button
          type="button"
          onClick={onToggleStaleOnly}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
            staleOnly
              ? 'bg-[#FBBF24]/20 text-[#FBBF24] border-[#FBBF24]/50'
              : 'bg-[#151E32] text-[#94A3B8] border-[#283655]'
          }`}
        >
          30+ Days ({staleCount})
        </button>

        <button
          type="button"
          onClick={() => setShowCategories((s) => !s)}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
            selectedCategory || showCategories
              ? 'bg-[#6C8CFF]/20 text-[#F3F6FC] border-[#6C8CFF]/60'
              : 'bg-[#151E32] text-[#94A3B8] border-[#283655]'
          }`}
        >
          {selectedCategory ? `Category: ${selectedCategory}` : 'Categories ▾'}
        </button>

        {distinctGmails.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => onSelectGmail(selectedGmail === g ? null : g)}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
              selectedGmail === g
                ? 'bg-[#2EE59D]/20 text-[#2EE59D] border-[#2EE59D]/50'
                : 'bg-[#151E32] text-[#94A3B8] border-[#283655]'
            }`}
          >
            {g.split('@')[0]}
          </button>
        ))}
      </div>

      {showCategories && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(selectedCategory === cat ? null : cat)}
              className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#6C8CFF]/25 text-[#F3F6FC] border-[#6C8CFF]'
                  : 'bg-[#0F1626] text-[#94A3B8] border-[#283655]/70'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* All Saved Accounts Header (Fixed Above Scrollable List) */}
      <div ref={accountsListRef} className="flex items-center justify-between gap-2 pt-0.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
          {selectedGmail
            ? `${selectedGmail} (${filteredAccounts.length})`
            : `All Saved Accounts (${filteredAccounts.length})`}
        </h2>
        {(selectedGmail || selectedCategory || staleOnly || searchQuery) && (
          <button
            type="button"
            onClick={() => onResetFilters?.()}
            className="text-xs font-medium text-[#2EE59D] hover:underline cursor-pointer"
          >
            Show All ({accounts.length})
          </button>
        )}
      </div>
      </div>

      {/* Thin Scroll Progress Glow Bar */}
      {filteredAccounts.length > 0 && (
        <div className="mx-4 sm:mx-5 h-0.5 rounded-full bg-[#151E32] overflow-hidden shrink-0">
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-[#2EE59D] to-[#6C8CFF] transition-[width] duration-100"
            style={{ width: '12%' }}
          />
        </div>
      )}

      {/* Scrollable Area ONLY for All Saved Accounts (3D Perspective Scroll Effect) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleContainerScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain vault-scroll px-4 sm:px-5 pt-2 pb-20 space-y-2.5"
      >
        {filteredAccounts.length === 0 ? (
          <div className="rounded-3xl bg-[#151E32]/80 border border-[#283655] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#F3F6FC]">No matching accounts</p>
            <p className="text-xs text-[#94A3B8]">
              Tap the + button below to save your Gmail, social, and banking logins.
            </p>
          </div>
        ) : (
          filteredAccounts.map((acc) => {
            const cfg = CATEGORY_ICON[acc.category] || CATEGORY_ICON.Other;
            const IconComp = cfg.icon;
            const days = daysSinceUpdate(acc);
            const stale = isAccountStale(acc);

            const isConfirmingRemove = confirmRemoveId === acc.id;

            return (
              <div
                key={acc.id}
                ref={(node) => {
                  if (node) cardRefs.current[acc.id] = node;
                  else delete cardRefs.current[acc.id];
                }}
                onClick={() => {
                  if (!isConfirmingRemove) onOpenAccount(acc.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isConfirmingRemove) {
                    e.preventDefault();
                    onOpenAccount(acc.id);
                  }
                }}
                className="w-full text-left rounded-2xl bg-[#151E32]/90 hover:bg-[#1A243C] border border-[#283655] hover:border-[#2EE59D]/55 p-3.5 transition-colors duration-200 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)] space-y-2.5 cursor-pointer will-change-transform"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${cfg.color}`}>
                    <IconComp className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#F3F6FC] truncate">{acc.appName}</span>
                      {stale && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-[#FBBF24]/15 text-[#FBBF24] font-medium shrink-0">
                          {days}d
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#94A3B8] truncate">{acc.gmail}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      title="Update Password"
                      aria-label={`Update ${acc.appName} password`}
                      onClick={() => {
                        setConfirmRemoveId(null);
                        setUpdatingAccount(acc);
                        setQuickNewPass(acc.password);
                        setShowQuickPass(true);
                      }}
                      className="p-2 rounded-xl bg-[#070B14]/65 hover:bg-[#2EE59D]/15 border border-[#283655] hover:border-[#2EE59D]/60 text-[#2EE59D] transition cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Remove Account"
                      aria-label={`Remove ${acc.appName}`}
                      onClick={() => setConfirmRemoveId(isConfirmingRemove ? null : acc.id)}
                      className="p-2 rounded-xl bg-[#070B14]/65 hover:bg-[#FB7185]/15 border border-[#283655] hover:border-[#FB7185]/60 text-[#FB7185] transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <ChevronRight className="w-4 h-4 text-[#64748B] ml-0.5" />
                  </div>
                </div>

                {isConfirmingRemove && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="rounded-xl bg-[#FB7185]/10 border border-[#FB7185]/40 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-[#F3F6FC] truncate">Remove {acc.appName}?</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="px-2.5 py-1 rounded-lg border border-[#283655] text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setConfirmRemoveId(null);
                          await onRemoveAccount?.(acc.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#FB7185] hover:bg-[#f45b74] text-white font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Floating Add Button */}
      <button
        type="button"
        onClick={onAddClick}
        aria-label="Add Account"
        className="absolute bottom-4 right-4 w-13 h-13 rounded-full bg-[#2EE59D] hover:bg-[#25cf8d] text-[#06291C] shadow-[0_10px_30px_rgba(46,229,157,0.4)] flex items-center justify-center transition hover:scale-105 active:scale-95 cursor-pointer z-20"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
