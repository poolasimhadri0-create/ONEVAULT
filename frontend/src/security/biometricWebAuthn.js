const BIO_CRED_KEY = 'onevault_bio_cred_v1';
const BIO_WRAPPED_KEY = 'onevault_bio_wrapped_v1';
const IDB_NAME = 'onevault_biometric_keystore';
const IDB_STORE = 'keys';
const IDB_KEY_ID = 'platform_wrap_key';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function openKeyDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveCryptoKey(key) {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(key, IDB_KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadCryptoKey() {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY_ID);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function checkBiometricAvailability() {
  if (!window.isSecureContext || !window.PublicKeyCredential) {
    return {
      supported: false,
      reason: 'Fingerprint works on localhost or HTTPS.'
    };
  }
  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    return {
      supported: available,
      reason: available ? '' : 'No device fingerprint/biometric sensor detected.'
    };
  } catch {
    return { supported: false, reason: 'Biometric check unavailable.' };
  }
}

export function hasRegisteredFingerprint() {
  return Boolean(localStorage.getItem(BIO_CRED_KEY) && localStorage.getItem(BIO_WRAPPED_KEY));
}

export async function registerFingerprintUnlock(mainGmail, pin) {
  const { supported, reason } = await checkBiometricAvailability();
  if (!supported) {
    throw new Error(reason || 'Biometric unavailable');
  }

  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const userId = textEncoder.encode(mainGmail.trim().toLowerCase());

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'OneVault' },
      user: {
        id: userId,
        name: mainGmail.trim().toLowerCase(),
        displayName: mainGmail.trim().toLowerCase()
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'discouraged',
        userVerification: 'required'
      },
      hints: ['client-device'],
      timeout: 30000
    }
  });

  if (!credential) {
    throw new Error('Fingerprint registration cancelled.');
  }

  const wrapKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  await saveCryptoKey(wrapKey);

  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrapKey,
    textEncoder.encode(pin)
  );

  localStorage.setItem(BIO_CRED_KEY, bytesToB64(new Uint8Array(credential.rawId)));
  localStorage.setItem(
    BIO_WRAPPED_KEY,
    JSON.stringify({
      iv: bytesToB64(iv),
      cipher: bytesToB64(new Uint8Array(cipher))
    })
  );
}

export async function unlockWithFingerprint() {
  const credB64 = localStorage.getItem(BIO_CRED_KEY);
  const wrappedRaw = localStorage.getItem(BIO_WRAPPED_KEY);
  if (!credB64 || !wrappedRaw) {
    throw new Error('Fingerprint not set up yet. Unlock with PIN and enable it in Backup settings.');
  }

  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: b64ToBytes(credB64),
          type: 'public-key',
          transports: ['internal']
        }
      ],
      hints: ['client-device'],
      userVerification: 'required',
      timeout: 30000
    }
  });

  if (!assertion) {
    throw new Error('Fingerprint verification cancelled.');
  }

  const wrapKey = await loadCryptoKey();
  if (!wrapKey) {
    throw new Error('Biometric key was reset. Please unlock using your Master PIN.');
  }

  const wrapped = JSON.parse(wrappedRaw);
  const plainBuf = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(wrapped.iv) },
    wrapKey,
    b64ToBytes(wrapped.cipher)
  );
  return textDecoder.decode(plainBuf);
}

export async function clearFingerprintUnlock() {
  localStorage.removeItem(BIO_CRED_KEY);
  localStorage.removeItem(BIO_WRAPPED_KEY);
  try {
    const db = await openKeyDb();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup failures
  }
}
