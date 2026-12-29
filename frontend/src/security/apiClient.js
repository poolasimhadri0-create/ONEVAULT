export function resolveBackendBaseUrl(baseUrl) {
  if (typeof baseUrl === 'string') {
    const trimmed = baseUrl.trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    // Avoid stale localhost URL when app is served from an EC2/public host
    if (
      typeof window !== 'undefined' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed) &&
      !['localhost', '127.0.0.1'].includes(window.location.hostname)
    ) {
      return window.location.origin;
    }
    return trimmed;
  }
  if (typeof window !== 'undefined' && !['5173', '5174'].includes(window.location.port)) {
    return window.location.origin;
  }
  return 'http://localhost:8000';
}

async function requestJson(baseUrl, path, options = {}) {
  const cleanBase = resolveBackendBaseUrl(baseUrl);
  const res = await fetch(`${cleanBase}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Server error (${res.status})`);
  }
  return data;
}

export const VaultApi = {
  health(baseUrl) {
    return requestJson(baseUrl, '/api/health');
  },

  getSalt(baseUrl, query) {
    const params =
      typeof query === 'string'
        ? `main_gmail=${encodeURIComponent(query)}`
        : query?.mainGmail
          ? `main_gmail=${encodeURIComponent(query.mainGmail)}`
          : `phone_number=${encodeURIComponent(query?.phoneNumber || '')}`;
    return requestJson(baseUrl, `/api/auth/salt?${params}`);
  },

  requestOtp(baseUrl, { purpose, channel, mainGmail, phoneNumber, authVerifier }) {
    return requestJson(baseUrl, '/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({
        purpose,
        channel,
        main_gmail: mainGmail || null,
        phone_number: phoneNumber || null,
        auth_verifier: authVerifier || null
      })
    });
  },

  setup(baseUrl, { mainGmail, phoneNumber, authVerifier, saltBase64, otpChallengeId, otpCode, firebaseIdToken }) {
    return requestJson(baseUrl, '/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        main_gmail: mainGmail,
        phone_number: phoneNumber || null,
        auth_verifier: authVerifier,
        salt_base64: saltBase64,
        otp_challenge_id: otpChallengeId || null,
        otp_code: otpCode || null,
        firebase_id_token: firebaseIdToken || null
      })
    });
  },

  login(baseUrl, { mainGmail, authVerifier, phoneNumber, otpChallengeId, otpCode, firebaseIdToken, deviceTrustToken }) {
    return requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        main_gmail: mainGmail,
        auth_verifier: authVerifier,
        phone_number: phoneNumber || null,
        otp_challenge_id: otpChallengeId || null,
        otp_code: otpCode || null,
        firebase_id_token: firebaseIdToken || null,
        device_trust_token: deviceTrustToken || null
      })
    });
  },

  listAccounts(baseUrl, token) {
    return requestJson(baseUrl, '/api/accounts', {
      headers: { Authorization: `Bearer ${token}` }
    });
  },

  createAccount(baseUrl, token, body) {
    return requestJson(baseUrl, '/api/accounts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
  },

  updateAccount(baseUrl, token, accountId, body) {
    return requestJson(baseUrl, `/api/accounts/${encodeURIComponent(accountId)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
  },

  deleteAccount(baseUrl, token, accountId) {
    return requestJson(baseUrl, `/api/accounts/${encodeURIComponent(accountId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
  },

  bulkImport(baseUrl, token, accounts) {
    return requestJson(baseUrl, '/api/accounts/import', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ accounts })
    });
  },

  deleteVaultAccount(baseUrl, token) {
    return requestJson(baseUrl, '/api/auth/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
  },

  changePin(baseUrl, token, body) {
    return requestJson(baseUrl, '/api/auth/pin', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
  },

  deleteHistoryEntry(baseUrl, token, accountId, historyId) {
    return requestJson(
      baseUrl,
      `/api/accounts/${encodeURIComponent(accountId)}/history/${encodeURIComponent(historyId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }
    );
  }
};
