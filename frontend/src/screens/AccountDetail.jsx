import React, { useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Dices,
  Edit3,
  Eye,
  EyeOff,
  History,
  RotateCw,
  Trash2
} from 'lucide-react';
import { Password3DStrengthMeter, Vault3DFlipCard } from '../components/Vault3D';
import { daysSinceUpdate, generateStrongPassword, isAccountStale } from '../security/cryptoVault';

export function AccountDetail({
  account,
  clipboardSecondsLeft,
  onBack,
  onEditFull,
  onDelete,
  onCopy,
  onQuickUpdatePassword,
  onRemoveHistoryEntry
}) {
  const [flipped, setFlipped] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [editingPass, setEditingPass] = useState(false);
  const [newPassword, setNewPassword] = useState(account.password);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const days = daysSinceUpdate(account);
  const stale = isAccountStale(account);
  const history = account.history || [];

  const handleSaveUpdate = (e) => {
    e.preventDefault();
    if (!newPassword.trim()) return;
    onQuickUpdatePassword(newPassword);
    setEditingPass(false);
    setShowPassword(true);
  };

  return (
    <div className="h-full overflow-y-auto vault-scroll p-4 sm:p-5 space-y-4 pb-8">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            title="Flip 3D Card"
            className="p-2 rounded-xl bg-[#151E32] border border-[#283655] hover:border-[#2EE59D]/60 text-[#2EE59D] transition cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onEditFull}
            title="Edit Account"
            className="p-2 rounded-xl bg-[#151E32] border border-[#283655] hover:border-[#6C8CFF]/60 text-[#F3F6FC] transition cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            title="Delete Account"
            className="p-2 rounded-xl bg-[#151E32] border border-[#283655] hover:border-[#FB7185]/60 text-[#FB7185] transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="rounded-2xl bg-[#FB7185]/12 border border-[#FB7185]/45 p-3.5 flex items-center justify-between gap-3 text-xs">
          <span>Delete {account.appName}?</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-1 rounded-lg border border-[#283655] text-[#94A3B8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="px-3 py-1 rounded-lg bg-[#FB7185] text-white font-semibold cursor-pointer"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {clipboardSecondsLeft > 0 && (
        <div className="rounded-xl bg-[#2EE59D]/12 border border-[#2EE59D]/40 px-3.5 py-2 text-xs text-[#2EE59D] font-medium">
          Clipboard auto-clears in {clipboardSecondsLeft}s
        </div>
      )}

      {/* 3D Flip Card */}
      <Vault3DFlipCard
        flipped={flipped}
        front={
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#283655] pb-3.5">
              <div>
                <h2 className="text-xl font-bold text-[#F3F6FC]">{account.appName}</h2>
                <p className={`text-xs mt-0.5 ${stale ? 'text-[#FBBF24]' : 'text-[#94A3B8]'}`}>
                  {days === 0 ? 'Updated today' : `Updated ${days} days ago`}
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-xl bg-[#070B14] border border-[#283655] text-[#94A3B8]">
                {account.category}
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="rounded-2xl bg-[#070B14]/70 border border-[#283655] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-[#94A3B8]">Gmail Used</p>
                  <p className="text-sm font-medium text-[#F3F6FC] truncate">{account.gmail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onCopy('Gmail', account.gmail, false)}
                  className="p-2 rounded-xl hover:bg-[#1D2842] text-[#2EE59D] cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>

              {account.username && (
                <div className="rounded-2xl bg-[#070B14]/70 border border-[#283655] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-[#94A3B8]">Username / Phone</p>
                    <p className="text-sm font-medium text-[#F3F6FC] truncate">{account.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopy('Username', account.username, false)}
                    className="p-2 rounded-xl hover:bg-[#1D2842] text-[#2EE59D] cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="rounded-2xl bg-[#070B14]/70 border border-[#283655] px-3.5 py-3">
                <p className="text-xs text-[#94A3B8] mb-1">Password</p>
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`font-mono text-sm font-semibold truncate ${
                      showPassword ? 'text-[#2EE59D]' : 'text-[#F3F6FC]'
                    }`}
                  >
                    {showPassword ? account.password : '•'.repeat(Math.min(14, Math.max(8, account.password.length)))}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="p-2 rounded-xl hover:bg-[#1D2842] text-[#F3F6FC] cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopy('Password', account.password, true)}
                      className="p-2 rounded-xl hover:bg-[#1D2842] text-[#2EE59D] cursor-pointer"
                      aria-label="Copy password"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {account.notes && (
                <div className="rounded-2xl bg-[#070B14]/55 border border-[#283655] px-3.5 py-2.5">
                  <p className="text-xs text-[#94A3B8]">Recovery Hint / Notes</p>
                  <p className="text-xs text-[#F3F6FC] mt-0.5">{account.notes}</p>
                </div>
              )}
            </div>

            {editingPass && (
              <form
                onSubmit={handleSaveUpdate}
                className="rounded-2xl bg-[#070B14]/85 border border-[#2EE59D]/40 p-3.5 space-y-2.5"
              >
                <p className="text-xs text-[#2EE59D] font-medium">
                  Update Password (Old password automatically saved to History)
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#151E32] border border-[#283655] font-mono text-xs text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D] focus:shadow-[0_0_16px_rgba(46,229,157,0.2)] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setNewPassword(generateStrongPassword())}
                    className="px-2.5 py-2 rounded-xl bg-[#1D2842] text-[#2EE59D] cursor-pointer"
                    title="Generate strong password"
                  >
                    <Dices className="w-4 h-4" />
                  </button>
                </div>
                <Password3DStrengthMeter password={newPassword} />
                <div className="flex gap-2 text-xs">
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-[#2EE59D] text-[#06291C] font-bold cursor-pointer"
                  >
                    Save Update
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingPass(false)}
                    className="px-3 py-2 rounded-xl border border-[#283655] text-[#94A3B8] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setNewPassword(account.password);
                  setEditingPass((v) => !v);
                }}
                className="py-2.5 rounded-2xl border border-[#2EE59D]/60 text-xs font-semibold text-[#2EE59D] hover:bg-[#2EE59D]/10 transition cursor-pointer"
              >
                Update Password
              </button>
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="py-2.5 rounded-2xl bg-[#1D2842] hover:bg-[#253354] text-xs font-semibold text-[#F3F6FC] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <History className="w-4 h-4 text-[#2EE59D]" />
                History ({history.length})
              </button>
            </div>
          </div>
        }
        back={
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#283655] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#F3F6FC]">Password History</h2>
                <p className="text-xs text-[#94A3B8]">{account.appName} • Old passwords saved</p>
              </div>
              <History className="w-5 h-5 text-[#2EE59D]" />
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4 leading-relaxed">
                No previous passwords yet. Whenever you update a password, the old one is automatically saved here with a timestamp.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((entry, idx) => (
                  <div
                    key={`${entry.changedAtMillis}-${idx}`}
                    className="rounded-2xl bg-[#070B14]/70 border border-[#283655] px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium text-[#F3F6FC] truncate">
                        {entry.password}
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        {new Date(entry.changedAtMillis).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCopy('Old Password', entry.password, true)}
                        className="p-2 rounded-xl hover:bg-[#1D2842] text-[#2EE59D] cursor-pointer"
                        title="Copy old password"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveHistoryEntry?.(idx, entry.id)}
                        className="p-2 rounded-xl hover:bg-[#FB7185]/15 text-[#FB7185] cursor-pointer"
                        title="Remove from history"
                        aria-label="Remove old password"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setFlipped(false)}
              className="w-full py-2.5 rounded-2xl bg-[#2EE59D] text-[#06291C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              Flip 3D Back to Login Info
            </button>
          </div>
        }
      />
    </div>
  );
}
