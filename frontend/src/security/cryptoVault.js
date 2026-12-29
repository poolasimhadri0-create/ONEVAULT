const PBKDF2_ITERATIONS = 120000;
const ENVELOPE_STORAGE_KEY = 'onevault_encrypted_envelope_v2';
const META_STORAGE_KEY = 'onevault_meta_v2';

// Remove any pre-backend v1 cached sample data automatically
try {
  localStorage.removeItem('onevault_encrypted_envelope_v1');
  localStorage.removeItem('onevault_meta_v1');
} catch {
  // ignore in non-browser contexts
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const aesKeyCache = new Map();
const verifierCache = new Map();

export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64() {
  return bytesToBase64(window.crypto.getRandomValues(new Uint8Array(16)));
}

async function deriveAesKey(pin, mainGmail, saltBytes) {
  const secret = `${pin.trim()}:${mainGmail.trim().toLowerCase()}`;
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function deriveAesKeyCached(pin, mainGmail, saltBase64) {
  const normalizedGmail = mainGmail.trim().toLowerCase();
  const cacheKey = `${pin.trim()}|${normalizedGmail}|${saltBase64}`;
  if (aesKeyCache.has(cacheKey)) {
    return aesKeyCache.get(cacheKey);
  }
  const key = await deriveAesKey(pin, normalizedGmail, base64ToBytes(saltBase64));
  aesKeyCache.set(cacheKey, key);
  return key;
}

export async function deriveAuthVerifier(pin, mainGmail, saltBase64) {
  const normalizedGmail = mainGmail.trim().toLowerCase();
  const cacheKey = `${pin.trim()}|${normalizedGmail}|${saltBase64}`;
  if (verifierCache.has(cacheKey)) {
    return verifierCache.get(cacheKey);
  }
  const secret = `auth:${pin.trim()}:${normalizedGmail}`;
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(saltBase64),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  const verifier = bytesToBase64(new Uint8Array(bits));
  verifierCache.set(cacheKey, verifier);
  return verifier;
}

export async function encryptField(plainText, pin, mainGmail, saltBase64) {
  if (!plainText) {
    return { cipherText: '', iv: '' };
  }
  const key = await deriveAesKeyCached(pin, mainGmail, saltBase64);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(plainText)
  );
  return {
    cipherText: bytesToBase64(new Uint8Array(cipherBuffer)),
    iv: bytesToBase64(iv)
  };
}

export async function decryptField(cipherText, ivBase64, pin, mainGmail, saltBase64) {
  if (!cipherText || !ivBase64) return '';
  const key = await deriveAesKeyCached(pin, mainGmail, saltBase64);
  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivBase64) },
    key,
    base64ToBytes(cipherText)
  );
  return textDecoder.decode(plainBuffer);
}

export async function decryptFieldWithKey(cipherText, ivBase64, key) {
  if (!cipherText || !ivBase64) return '';
  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivBase64) },
    key,
    base64ToBytes(cipherText)
  );
  return textDecoder.decode(plainBuffer);
}

export async function encryptVault(payload, pin) {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const normalizedGmail = payload.mainGmail.trim().toLowerCase();
  const key = await deriveAesKey(pin, normalizedGmail, salt);

  const plainBytes = textEncoder.encode(JSON.stringify({ ...payload, mainGmail: normalizedGmail }));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes
  );

  return {
    version: 1,
    mainGmail: normalizedGmail,
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    cipherTextBase64: bytesToBase64(new Uint8Array(cipherBuffer)),
    updatedAtMillis: payload.updatedAtMillis || Date.now()
  };
}

export async function decryptVault(envelope, pin) {
  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const cipherBytes = base64ToBytes(envelope.cipherTextBase64);

  const key = await deriveAesKey(pin, envelope.mainGmail, salt);
  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    cipherBytes
  );

  return JSON.parse(textDecoder.decode(plainBuffer));
}

export function getDefaultBackendUrl() {
  if (import.meta.env?.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location) {
    if (['5173', '5174'].includes(window.location.port)) {
      return 'http://localhost:8000';
    }
    return window.location.origin;
  }
  return 'http://localhost:8000';
}

export const VaultStorage = {
  hasVault() {
    return Boolean(localStorage.getItem(ENVELOPE_STORAGE_KEY));
  },
  loadEnvelope() {
    try {
      const raw = localStorage.getItem(ENVELOPE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  saveEnvelope(envelope) {
    localStorage.setItem(ENVELOPE_STORAGE_KEY, JSON.stringify(envelope, null, 2));
  },
  loadMeta() {
    const defaultBackend = getDefaultBackendUrl();
    const defaults = {
      isSetupComplete: false,
      mainGmail: '',
      phoneNumber: '',
      saltBase64: '',
      deviceTrustToken: '',
      autoLockSeconds: 60,
      backendBaseUrl: defaultBackend
    };
    try {
      const raw = localStorage.getItem(META_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = { ...defaults, ...JSON.parse(raw) };
      if (
        typeof window !== 'undefined' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsed.backendBaseUrl || '') &&
        !['localhost', '127.0.0.1'].includes(window.location.hostname)
      ) {
        parsed.backendBaseUrl = window.location.origin;
      }
      return parsed;
    } catch {
      return defaults;
    }
  },
  saveMeta(meta) {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  },
  clearAll() {
    localStorage.removeItem(ENVELOPE_STORAGE_KEY);
    localStorage.removeItem(META_STORAGE_KEY);
  }
};

export const CATEGORIES = ['Gmail', 'Social', 'Shopping', 'Banking', 'Work', 'Other'];

export function daysSinceUpdate(account, now = Date.now()) {
  const diff = Math.max(0, now - (account.updatedAtMillis || now));
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export function isAccountStale(account, now = Date.now()) {
  return daysSinceUpdate(account, now) >= 30;
}

export function upsertAccount(payload, incoming, now = Date.now()) {
  const existing = payload.accounts.find((a) => a.id === incoming.id);
  let nextAccounts;

  if (!existing) {
    const fresh = {
      id: incoming.id || crypto.randomUUID(),
      appName: incoming.appName.trim(),
      category: incoming.category || 'Other',
      gmail: incoming.gmail.trim().toLowerCase(),
      username: (incoming.username || '').trim(),
      password: incoming.password,
      notes: (incoming.notes || '').trim(),
      createdAtMillis: now,
      updatedAtMillis: now,
      history: []
    };
    nextAccounts = [fresh, ...payload.accounts];
  } else {
    const passwordChanged = existing.password !== incoming.password;
    const nextHistory = passwordChanged
      ? [{ password: existing.password, changedAtMillis: now }, ...(existing.history || [])].slice(0, 15)
      : existing.history || [];

    const merged = {
      ...existing,
      appName: incoming.appName.trim(),
      category: incoming.category || existing.category,
      gmail: incoming.gmail.trim().toLowerCase(),
      username: (incoming.username || '').trim(),
      password: incoming.password,
      notes: (incoming.notes || '').trim(),
      updatedAtMillis: now,
      history: nextHistory
    };
    nextAccounts = payload.accounts.map((a) => (a.id === existing.id ? merged : a));
  }

  return {
    ...payload,
    accounts: nextAccounts,
    updatedAtMillis: now
  };
}

export function deleteAccountById(payload, accountId, now = Date.now()) {
  return {
    ...payload,
    accounts: payload.accounts.filter((a) => a.id !== accountId),
    updatedAtMillis: now
  };
}

export function reusedPasswordCount(accounts) {
  const counts = {};
  for (const acc of accounts) {
    counts[acc.password] = (counts[acc.password] || 0) + 1;
  }
  return accounts.filter((a) => counts[a.password] > 1).length;
}

export function generateStrongPassword(length = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#&*!$';
  const all = upper + lower + digits + symbols;

  const pick = (pool) => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function generateEasyPassphrase() {
  const words = [
    'Mango', 'River', 'Tiger', 'Cloud', 'Lotus', 'Metro',
    'Solar', 'Spice', 'Pearl', 'Cedar', 'Orbit', 'Spark'
  ];
  const symbols = ['@', '#', '!', '&'];
  const pick = (arr) => {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return arr[buf[0] % arr.length];
  };
  const numBuf = new Uint32Array(1);
  window.crypto.getRandomValues(numBuf);
  const num = 100 + (numBuf[0] % 899);
  return `${pick(words)}-${pick(words)}-${num}${pick(symbols)}`;
}
