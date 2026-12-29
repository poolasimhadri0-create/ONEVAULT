import React, { useState } from 'react';
import { Dices, Eye, EyeOff, Sparkles } from 'lucide-react';
import { Password3DStrengthMeter } from '../components/Vault3D';
import {
  CATEGORIES,
  generateEasyPassphrase,
  generateStrongPassword
} from '../security/cryptoVault';

export function AddEditAccount({ mainGmail, knownGmails, editingAccount, onSave, onCancel }) {
  const [appName, setAppName] = useState(editingAccount?.appName || '');
  const [category, setCategory] = useState(editingAccount?.category || 'Other');
  const [gmail, setGmail] = useState(editingAccount?.gmail || mainGmail || '');
  const [username, setUsername] = useState(editingAccount?.username || '');
  const [password, setPassword] = useState(editingAccount?.password || '');
  const [notes, setNotes] = useState(editingAccount?.notes || '');
  const [showPass, setShowPass] = useState(true);

  const quickGmails = Array.from(
    new Set([mainGmail, ...knownGmails].map((g) => (g || '').trim().toLowerCase()).filter(Boolean))
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      id: editingAccount?.id,
      appName,
      category,
      gmail,
      username,
      password,
      notes
    });
  };

  return (
    <form onSubmit={handleSubmit} className="h-full overflow-y-auto vault-scroll p-4 sm:p-5 space-y-4 pb-10">
      <div>
        <h1 className="text-xl font-bold text-[#F3F6FC]">
          {editingAccount ? `Edit ${editingAccount.appName}` : 'Save New Account'}
        </h1>
        <p className="text-xs text-[#94A3B8]">
          Save it once here — never waste time with Forgot Password &amp; OTP again.
        </p>
      </div>

      <div className="rounded-3xl bg-[#151E32]/90 border border-[#283655] p-4 space-y-3.5">
        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">App / Website Name *</label>
          <input
            type="text"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="e.g., Instagram, Flipkart, HDFC"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
          />
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1.5">Category</label>
          <div className="flex gap-1.5 overflow-x-auto pb-1 whitespace-nowrap">
            {CATEGORIES.filter((c) => c !== 'Banking').map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  category === cat
                    ? 'bg-[#2EE59D]/20 text-[#2EE59D] border-[#2EE59D]/60'
                    : 'bg-[#070B14]/70 text-[#94A3B8] border-[#283655]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Gmail Used *</label>
          <input
            type="email"
            value={gmail}
            onChange={(e) => setGmail(e.target.value)}
            placeholder="Which Gmail did you use?"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
          />
          {quickGmails.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pt-2 whitespace-nowrap">
              {quickGmails.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGmail(g)}
                  className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                    gmail.toLowerCase() === g
                      ? 'bg-[#6C8CFF]/25 text-[#F3F6FC] border-[#6C8CFF]'
                      : 'bg-[#070B14]/60 text-[#94A3B8] border-[#283655]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Username / Phone (optional)</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="@username or 98xxxxxxx"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
          />
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Password *</label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter or generate password"
              className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl bg-[#070B14]/70 border border-[#283655] font-mono text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D] focus:shadow-[0_0_20px_rgba(46,229,157,0.2)] transition"
            />
            <button
              type="button"
              onClick={() => setShowPass((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <Password3DStrengthMeter password={password} />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button
              type="button"
              onClick={() => setPassword(generateStrongPassword())}
              className="py-2 rounded-xl border border-[#2EE59D]/50 text-xs font-medium text-[#2EE59D] inline-flex items-center justify-center gap-1.5 hover:bg-[#2EE59D]/10 cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              Strong Random
            </button>
            <button
              type="button"
              onClick={() => setPassword(generateEasyPassphrase())}
              className="py-2 rounded-xl border border-[#6C8CFF]/50 text-xs font-medium text-[#F3F6FC] inline-flex items-center justify-center gap-1.5 hover:bg-[#6C8CFF]/10 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#6C8CFF]" />
              Easy Phrase
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Recovery Hint / Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Linked to Jio number / 2FA backup"
            className="w-full px-3.5 py-2 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-sm text-[#F3F6FC] focus:outline-none focus:border-[#2EE59D]"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="py-3 rounded-2xl border border-[#283655] text-xs font-semibold text-[#94A3B8] hover:text-[#F3F6FC] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="col-span-2 py-3 rounded-2xl bg-[#2EE59D] hover:bg-[#25cf8d] text-[#06291C] text-sm font-bold cursor-pointer"
        >
          {editingAccount ? 'Update Account' : 'Encrypt & Save'}
        </button>
      </div>
    </form>
  );
}
