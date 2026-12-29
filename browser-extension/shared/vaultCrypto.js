(function (root) {
  const PBKDF2_ITERATIONS = 120000;
  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder();

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async function deriveAesKey(pin, mainGmail, saltBase64) {
    const secret = `${pin.trim()}:${mainGmail.trim().toLowerCase()}`;
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(secret),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: base64ToBytes(saltBase64),
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  }

  async function exportAesKeyBase64(aesKey) {
    const raw = await crypto.subtle.exportKey('raw', aesKey);
    return bytesToBase64(new Uint8Array(raw));
  }

  async function importAesKeyBase64(keyBase64) {
    return crypto.subtle.importKey(
      'raw',
      base64ToBytes(keyBase64),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function deriveAuthVerifier(pin, mainGmail, saltBase64) {
    const secret = `auth:${pin.trim()}:${mainGmail.trim().toLowerCase()}`;
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(secret),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: base64ToBytes(saltBase64),
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    return bytesToBase64(new Uint8Array(bits));
  }

  async function encryptFieldWithKey(plainText, aesKey) {
    if (!plainText) return { cipherText: '', iv: '' };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      textEncoder.encode(plainText)
    );
    return {
      cipherText: bytesToBase64(new Uint8Array(cipherBuffer)),
      iv: bytesToBase64(iv)
    };
  }

  async function decryptFieldWithKey(cipherText, ivBase64, aesKey) {
    if (!cipherText || !ivBase64) return '';
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(ivBase64) },
      aesKey,
      base64ToBytes(cipherText)
    );
    return textDecoder.decode(plainBuffer);
  }

  root.OneVaultCrypto = {
    deriveAesKey,
    exportAesKeyBase64,
    importAesKeyBase64,
    deriveAuthVerifier,
    encryptFieldWithKey,
    decryptFieldWithKey
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
