import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Fingerprint,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { VaultApi } from '../security/apiClient.js';
import { hasRegisteredFingerprint } from '../security/biometricWebAuthn.js';

const AUTO_LOCK_OPTIONS = [
  { label: 'Instant', value: 0 },
  { label: '30s', value: 30 },
  { label: '60s', value: 60 },
  { label: '5 min', value: 300 },
];

export function BackupSync({
  meta,
  accountCount,
  backendConnected,
  onExportBackup,
  onImportBackup,
  onToggleFingerprint,
  onUpdateSettings,
}) {
  const [healthState, setHealthState] = useState({
    checking: false,
    ok: backendConnected,
    latencyMs: null,
    checkedAt: null,
    detail: backendConnected ? 'Connected' : 'Checking...',
  });

  const checkHealth = async () => {
    setHealthState((s) => ({ ...s, checking: true }));
    const t0 = performance.now();
    try {
      const res = await VaultApi.health(meta?.backendBaseUrl);
      const ms = Math.round(performance.now() - t0);
      setHealthState({
        checking: false,
        ok: true,
        latencyMs: ms,
        checkedAt: new Date().toLocaleTimeString(),
        detail: res?.status || 'Healthy',
      });
    } catch (err) {
      setHealthState({
        checking: false,
        ok: false,
        latencyMs: null,
        checkedAt: new Date().toLocaleTimeString(),
        detail: err?.message || 'Offline',
      });
    }
  };

  useEffect(() => {
    checkHealth();
  }, [meta?.backendBaseUrl]);

  const currentAutoLock = meta?.autoLockSeconds ?? 60;
  const [fpEnabled, setFpEnabled] = useState(() =>
    Boolean(meta?.fingerprintEnabled || hasRegisteredFingerprint())
  );

  const handleToggleFp = async () => {
    const next = await onToggleFingerprint?.(!fpEnabled);
    setFpEnabled(Boolean(next));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 pb-8"
    >
      {/* Encrypted .vault Backup Card */}
      <div className="glass-card rounded-[26px] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2EE59D]">
              Encrypted Backup
            </p>
            <h1 className="font-heading text-lg font-bold text-[#F3F6FC]">
              .vault Export & Restore
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Creates a zero-knowledge AES-256-GCM encrypted file of all {accountCount} entries.
            </p>
          </div>
          <ShieldCheck className="w-6 h-6 text-[#2EE59D] shrink-0" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[46px] rounded-2xl bg-gradient-to-r from-[#2EE59D] to-[#38BDF8] hover:brightness-105 text-[#05070F] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-[#2EE59D]/20"
          >
            <Download className="w-4 h-4" />
            Export .vault
          </button>

          <label className="min-h-[46px] rounded-2xl bg-[#0D1326] border border-white/14 hover:border-[#38BDF8]/55 text-[#F3F6FC] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <FileUp className="w-4 h-4 text-[#38BDF8]" />
            Import .vault
            <input
              type="file"
              accept=".vault,.json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup?.(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {meta?.lastBackupAtMillis && (
          <p className="text-[11px] text-[#94A3B8]">
            Last backup: {new Date(meta.lastBackupAtMillis).toLocaleString()}
          </p>
        )}
      </div>

      {/* Live /api/health Card */}
      <div className="glass-card rounded-[24px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {healthState.ok ? (
              <Activity className="w-4 h-4 text-[#2EE59D]" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#FB7185]" />
            )}
            <div>
              <h2 className="text-xs font-bold text-[#F3F6FC]">Backend & Database Health</h2>
              <p className="text-[11px] text-[#94A3B8]">
                {healthState.ok
                  ? `${healthState.detail} • ${healthState.latencyMs ?? 0} ms`
                  : healthState.detail}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={checkHealth}
            disabled={healthState.checking}
            className="min-h-[40px] px-3 rounded-xl bg-[#070B14]/85 border border-white/10 hover:border-[#2EE59D]/50 text-xs font-semibold text-[#F3F6FC] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#38BDF8] ${healthState.checking ? 'animate-spin' : ''}`} />
            Check
          </button>
        </div>
      </div>

      {/* Auto-Lock Timer + Biometrics */}
      <div className="glass-card rounded-[24px] p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#38BDF8]" />
            <span className="text-xs font-bold text-[#F3F6FC]">Auto-Lock Inactivity Timer</span>
          </div>
          <span className="text-[11px] font-mono text-[#2EE59D]">
            {currentAutoLock === 0 ? 'Instant' : `${currentAutoLock}s`}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {AUTO_LOCK_OPTIONS.map((opt) => {
            const active = currentAutoLock === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSettings?.({ autoLockSeconds: opt.value })}
                className={`min-h-[42px] rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-[#2EE59D]/18 border-[#2EE59D]/60 text-[#2EE59D]'
                    : 'bg-[#070B14]/75 border-white/10 text-[#94A3B8] hover:text-[#F3F6FC]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleToggleFp}
          className="w-full min-h-[46px] rounded-2xl bg-[#070B14]/75 border border-white/10 px-3.5 flex items-center justify-between cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F3F6FC]">
            <Fingerprint className="w-4 h-4 text-[#2EE59D]" />
            Quick Biometric Unlock
          </span>
          <span className="text-xs font-bold text-[#2EE59D] inline-flex items-center gap-1">
            {fpEnabled && <CheckCircle2 className="w-3.5 h-3.5" />}
            {fpEnabled ? 'Enabled' : 'Setup'}
          </span>
        </button>
      </div>

      {/* Downloads Banner */}
      <div className="glass-card rounded-[24px] p-4 space-y-2.5">
        <p className="text-xs font-bold text-[#F3F6FC]">Companion Downloads</p>
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href="/OneVault.apk"
            download
            className="min-h-[44px] rounded-2xl bg-[#070B14]/85 border border-[#2EE59D]/35 hover:border-[#2EE59D] px-3 flex items-center justify-center gap-2 text-xs font-semibold text-[#2EE59D]"
          >
            <Smartphone className="w-4 h-4" />
            Android APK
          </a>
          <a
            href="/OneVault-Extension.zip"
            download
            className="min-h-[44px] rounded-2xl bg-[#070B14]/85 border border-[#38BDF8]/35 hover:border-[#38BDF8] px-3 flex items-center justify-center gap-2 text-xs font-semibold text-[#38BDF8]"
          >
            <Puzzle className="w-4 h-4" />
            Chrome Extension
          </a>
        </div>
      </div>
    </motion.div>
  );
}
