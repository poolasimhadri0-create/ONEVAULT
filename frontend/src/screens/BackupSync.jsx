import React, { useEffect, useRef, useState } from 'react';
import { Activity, Download, Fingerprint, Shield, Smartphone, Upload } from 'lucide-react';
import { checkBiometricAvailability, hasRegisteredFingerprint } from '../security/biometricWebAuthn';
import { VaultApi } from '../security/apiClient';

export function BackupSync({
  meta,
  accountCount,
  backendConnected,
  onExportBackup,
  onImportBackup,
  onToggleFingerprint,
  onUpdateSettings
}) {
  const fileRef = useRef(null);
  const [autoLockSeconds, setAutoLockSeconds] = useState(meta.autoLockSeconds ?? 60);
  const [backendBaseUrl, setBackendBaseUrl] = useState(meta.backendBaseUrl || 'http://localhost:8000');
  const [pendingRaw, setPendingRaw] = useState(null);
  const [importPin, setImportPin] = useState('');
  const [bioSupport, setBioSupport] = useState({ supported: false, reason: '' });
  const [fpRegistered, setFpRegistered] = useState(() => hasRegisteredFingerprint());
  const [healthStatus, setHealthStatus] = useState(backendConnected ? 'MySQL Connected' : 'Not checked');

  useEffect(() => {
    checkBiometricAvailability().then(setBioSupport);
  }, []);

  const testBackendConnection = async () => {
    setHealthStatus('Checking...');
    try {
      const res = await VaultApi.health(backendBaseUrl);
      setHealthStatus(`${res.status.toUpperCase()} — DB ${res.database}`);
    } catch (err) {
      setHealthStatus(`Error: ${err.message}`);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPendingRaw(text);
    setImportPin('');
    e.target.value = '';
  };

  return (
    <div className="h-full overflow-y-auto vault-scroll p-4 sm:p-5 space-y-4 pb-10">
      <div>
        <h1 className="text-xl font-bold text-[#F3F6FC]">Backup &amp; Security</h1>
        <p className="text-xs text-[#94A3B8]">
          AES-256-GCM encrypted `.vault` backup &amp; sync, fully compatible with the Android app.
        </p>
      </div>

      <div className="rounded-3xl bg-[#151E32]/90 border border-[#283655] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#2EE59D]" />
          <h2 className="text-sm font-semibold text-[#F3F6FC]">
            Encrypted .vault File ({accountCount} accounts)
          </h2>
        </div>
        <p className="text-xs text-[#94A3B8]">
          No one can open this file without your Master PIN. You can restore the same `.vault` file in the Android app.
        </p>

        <button
          type="button"
          onClick={onExportBackup}
          className="w-full py-2.5 rounded-2xl bg-[#2EE59D] hover:bg-[#25cf8d] text-[#06291C] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Encrypted .vault Backup
        </button>

        <input
          ref={fileRef}
          type="file"
          accept=".vault,.json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full py-2.5 rounded-2xl border border-[#283655] bg-[#070B14]/60 text-xs font-semibold text-[#F3F6FC] inline-flex items-center justify-center gap-2 hover:border-[#2EE59D]/50 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          Restore from .vault File
        </button>

        {pendingRaw && (
          <div className="rounded-2xl bg-[#070B14]/80 border border-[#2EE59D]/40 p-3 space-y-2">
            <p className="text-xs text-[#2EE59D] font-medium">Enter Backup Master PIN:</p>
            <input
              type="password"
              inputMode="numeric"
              value={importPin}
              onChange={(e) => setImportPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Master PIN"
              className="w-full px-3 py-2 rounded-xl bg-[#151E32] border border-[#283655] text-sm text-[#F3F6FC]"
            />
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const raw = pendingRaw;
                  setPendingRaw(null);
                  onImportBackup(raw, importPin);
                }}
                className="flex-1 py-2 rounded-xl bg-[#2EE59D] text-[#06291C] font-bold cursor-pointer"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={() => setPendingRaw(null)}
                className="px-3 py-2 rounded-xl border border-[#283655] text-[#94A3B8] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-[#151E32]/90 border border-[#283655] p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#F3F6FC]">Protection &amp; Sync</h2>

        <div className="rounded-2xl bg-[#070B14]/70 border border-[#283655] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Fingerprint className={`w-5 h-5 shrink-0 ${fpRegistered ? 'text-[#2EE59D]' : 'text-[#94A3B8]'}`} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F3F6FC]">Fingerprint / Biometric Unlock</p>
              <p className="text-[11px] text-[#94A3B8] truncate">
                {!bioSupport.supported
                  ? bioSupport.reason
                  : fpRegistered
                    ? 'Active on this browser/device'
                    : 'Tap Enable to scan fingerprint'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!bioSupport.supported}
            onClick={async () => {
              const nextEnabled = await onToggleFingerprint(!fpRegistered);
              setFpRegistered(nextEnabled);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition cursor-pointer ${
              !bioSupport.supported
                ? 'bg-[#151E32] text-[#64748B] cursor-not-allowed'
                : fpRegistered
                  ? 'border border-[#FB7185]/60 text-[#FB7185] hover:bg-[#FB7185]/10'
                  : 'bg-[#2EE59D] text-[#06291C]'
            }`}
          >
            {fpRegistered ? 'Disable' : 'Enable'}
          </button>
        </div>

        <div>
          <p className="text-xs text-[#94A3B8] mb-2">Auto-Lock When Tab Hidden</p>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              [0, 'Instant'],
              [30, '30s'],
              [60, '1 min'],
              [300, '5 min']
            ].map(([sec, label]) => (
              <button
                key={sec}
                type="button"
                onClick={() => setAutoLockSeconds(sec)}
                className={`py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                  autoLockSeconds === sec
                    ? 'bg-[#2EE59D]/20 text-[#2EE59D] border-[#2EE59D]/55'
                    : 'bg-[#070B14]/70 text-[#94A3B8] border-[#283655]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs text-[#94A3B8]">Backend Sync Server URL</label>
            <button
              type="button"
              onClick={testBackendConnection}
              className="inline-flex items-center gap-1 text-[11px] text-[#2EE59D] hover:underline cursor-pointer"
            >
              <Activity className="w-3 h-3" />
              Test MySQL API
            </button>
          </div>
          <input
            type="text"
            value={backendBaseUrl}
            onChange={(e) => setBackendBaseUrl(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-[#070B14]/70 border border-[#283655] text-xs text-[#F3F6FC]"
          />
          <p className="text-[11px] text-[#94A3B8] mt-1">Status: {healthStatus}</p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({ autoLockSeconds, backendBaseUrl })}
          className="w-full py-2.5 rounded-2xl bg-[#6C8CFF] hover:bg-[#5b7bf5] text-white text-xs font-semibold cursor-pointer"
        >
          Save Settings
        </button>

        <a
          href="/OneVault.apk"
          download="OneVault.apk"
          className="w-full py-2.5 rounded-2xl border border-[#2EE59D]/55 bg-[#2EE59D]/10 hover:bg-[#2EE59D]/18 text-[#2EE59D] text-xs font-bold inline-flex items-center justify-center gap-2 transition"
        >
          <Smartphone className="w-4 h-4" />
          Download Android App (OneVault.apk)
        </a>
      </div>
    </div>
  );
}
