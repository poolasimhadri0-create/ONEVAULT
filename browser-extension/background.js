importScripts('shared/bankingGuard.js', 'shared/vaultCrypto.js');

const DEFAULT_BASE_URL = 'http://16.176.133.45';
const PENDING_TTL_MS = 5 * 60 * 1000;
const AUTO_LOCK_ALARM = 'onevault_idle_lock';
const AUTO_LOCK_MINUTES = 15;

async function getMeta() {
  const res = await chrome.storage.local.get(['ov_meta']);
  return (
    res.ov_meta || {
      mainGmail: '',
      phoneNumber: '',
      saltBase64: '',
      deviceTrustToken: '',
      backendBaseUrl: DEFAULT_BASE_URL
    }
  );
}

async function saveMeta(meta) {
  await chrome.storage.local.set({ ov_meta: meta });
}

function resetAutoLockAlarm() {
  chrome.alarms.clear(AUTO_LOCK_ALARM, () => {
    chrome.alarms.create(AUTO_LOCK_ALARM, { delayInMinutes: AUTO_LOCK_MINUTES });
  });
}

async function getSession() {
  const res = await chrome.storage.session.get([
    'ov_unlocked',
    'ov_key_b64',
    'ov_token',
    'ov_accounts',
    'ov_pending_save'
  ]);
  return {
    unlocked: Boolean(res.ov_unlocked && res.ov_key_b64 && res.ov_token),
    keyBase64: res.ov_key_b64 || '',
    token: res.ov_token || '',
    accounts: Array.isArray(res.ov_accounts) ? res.ov_accounts : [],
    pendingSave: res.ov_pending_save || null
  };
}

async function clearSession() {
  await chrome.alarms.clear(AUTO_LOCK_ALARM);
  await chrome.storage.session.remove([
    'ov_unlocked',
    'ov_key_b64',
    'ov_token',
    'ov_accounts',
    'ov_pending_save',
    'ov_recent_submit',
    'ov_staged_user'
  ]);
  await chrome.action.setBadgeText({ text: '' });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name === AUTO_LOCK_ALARM) {
    clearSession();
  }
});

async function apiJson(baseUrl, path, options = {}) {
  const cleanBase = String(baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const resp = await fetch(`${cleanBase}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (resp.status === 204) return null;
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.detail || `Server error (${resp.status})`);
  }
  return data;
}

function inferSiteAppAndCategory(hostname, rawTitle) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const known = {
    'instagram.com': { appName: 'Instagram', category: 'Social' },
    'facebook.com': { appName: 'Facebook', category: 'Social' },
    'messenger.com': { appName: 'Messenger', category: 'Social' },
    'web.whatsapp.com': { appName: 'WhatsApp', category: 'Social' },
    'x.com': { appName: 'X (Twitter)', category: 'Social' },
    'twitter.com': { appName: 'X (Twitter)', category: 'Social' },
    'linkedin.com': { appName: 'LinkedIn', category: 'Work' },
    'github.com': { appName: 'GitHub', category: 'Work' },
    'accounts.google.com': { appName: 'Gmail', category: 'Gmail' },
    'mail.google.com': { appName: 'Gmail', category: 'Gmail' },
    'youtube.com': { appName: 'YouTube', category: 'Other' },
    'flipkart.com': { appName: 'Flipkart', category: 'Shopping' },
    'amazon.in': { appName: 'Amazon', category: 'Shopping' },
    'amazon.com': { appName: 'Amazon', category: 'Shopping' },
    'myntra.com': { appName: 'Myntra', category: 'Shopping' },
    'meesho.com': { appName: 'Meesho', category: 'Shopping' },
    'zomato.com': { appName: 'Zomato', category: 'Shopping' },
    'swiggy.com': { appName: 'Swiggy', category: 'Shopping' },
    'netflix.com': { appName: 'Netflix', category: 'Other' },
    'spotify.com': { appName: 'Spotify', category: 'Other' },
    'chatgpt.com': { appName: 'ChatGPT', category: 'Work' },
    'discord.com': { appName: 'Discord', category: 'Social' }
  };

  for (const [domain, info] of Object.entries(known)) {
    if (host === domain || host.endsWith('.' + domain)) return info;
  }

  const label = host.split('.')[0] || rawTitle || 'Website';
  const cleanName = label.charAt(0).toUpperCase() + label.slice(1);
  return { appName: cleanName, category: 'Other' };
}

function accountMatchesHost(acc, hostRaw) {
  if (!acc || OneVaultBankingGuard.isBankingAccount(acc.category, acc.appName, acc.notes, '')) {
    return false;
  }
  const cleanHost = String(hostRaw || '').toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (!cleanHost) return false;
  const domainRoot = cleanHost.split('.')[0] || '';
  const app = String(acc.appName || '').toLowerCase();
  const notes = String(acc.notes || '').toLowerCase();
  return (
    notes === cleanHost ||
    notes.endsWith('.' + cleanHost) ||
    notes.includes(cleanHost) ||
    (domainRoot.length >= 3 && (app === domainRoot || app.includes(domainRoot) || domainRoot.includes(app)))
  );
}

async function decryptNonBankingWithKey(rows, aesKey) {
  const nonBankingRows = (rows || []).filter(
    (r) => !OneVaultBankingGuard.isBankingAccount(r.category, r.app_name, '', '')
  );
  const decrypted = [];
  for (const row of nonBankingRows) {
    const password = await OneVaultCrypto.decryptFieldWithKey(row.encrypted_password, row.password_iv, aesKey);
    const notes = row.encrypted_notes
      ? await OneVaultCrypto.decryptFieldWithKey(row.encrypted_notes, row.notes_iv, aesKey)
      : '';
    if (OneVaultBankingGuard.isBankingAccount(row.category, row.app_name, notes, '')) {
      continue;
    }
    decrypted.push({
      id: row.id,
      appName: row.app_name,
      category: row.category || 'Other',
      gmail: row.gmail,
      username: row.username || '',
      password,
      notes,
      createdAtMillis: row.created_at_ms,
      updatedAtMillis: row.updated_at_ms
    });
  }
  return decrypted;
}

async function saveCredentialInternal(entry, sessionOverride = null) {
  if (
    OneVaultBankingGuard.isBankingSite(entry.hostname, entry.url, entry.pageTitle) ||
    OneVaultBankingGuard.isBankingAccount(entry.category, entry.appName, entry.notes, entry.url)
  ) {
    return {
      ok: false,
      blockedBanking: true,
      error: 'Banking passwords are protected and never saved.'
    };
  }

  const meta = await getMeta();
  const sess = sessionOverride || (await getSession());
  if (!sess.unlocked) {
    await chrome.storage.session.set({
      ov_pending_save: { ...entry, savedAt: Date.now() }
    });
    await chrome.action.setBadgeText({ text: '1' });
    await chrome.action.setBadgeBackgroundColor({ color: '#2EE59D' });
    return { ok: false, needsUnlock: true };
  }

  resetAutoLockAlarm();
  const inferred = inferSiteAppAndCategory(entry.hostname, entry.pageTitle);
  const appName = (entry.appName || inferred.appName).trim().slice(0, 80);
  const category = entry.category && entry.category !== 'Banking' ? entry.category : inferred.category;
  const username = String(entry.username || '').trim().slice(0, 120);
  const gmail = username.includes('@') ? username.toLowerCase() : (entry.gmail || meta.mainGmail).trim().toLowerCase();
  const password = String(entry.password || '');
  const notes = String(entry.notes || entry.hostname || '').trim().slice(0, 240);

  if (!password || !gmail) {
    return { ok: false, error: 'Missing password or account email.' };
  }

  const existing = sess.accounts.find((a) => {
    const sameApp = a.appName.toLowerCase() === appName.toLowerCase() ||
      (entry.hostname && (a.notes || '').toLowerCase().includes(entry.hostname.toLowerCase()));
    const sameUser = !username || a.username.toLowerCase() === username.toLowerCase() || a.gmail.toLowerCase() === gmail;
    return sameApp && sameUser;
  });

  if (existing && existing.password === password) {
    return { ok: true, alreadySaved: true, account: existing };
  }

  const key = await OneVaultCrypto.importAesKeyBase64(sess.keyBase64);
  const encPass = await OneVaultCrypto.encryptFieldWithKey(password, key);
  const encNotes = await OneVaultCrypto.encryptFieldWithKey(notes, key);
  const now = Date.now();
  const id = existing ? existing.id : crypto.randomUUID();

  const apiBody = {
    id,
    app_name: appName,
    category,
    gmail,
    username,
    encrypted_password: encPass.cipherText,
    password_iv: encPass.iv,
    encrypted_notes: encNotes.cipherText,
    notes_iv: encNotes.iv,
    created_at_ms: existing ? existing.createdAtMillis : now,
    updated_at_ms: now
  };

  let serverRow;
  if (existing) {
    serverRow = await apiJson(meta.backendBaseUrl, `/api/accounts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${sess.token}` },
      body: JSON.stringify(apiBody)
    });
  } else {
    serverRow = await apiJson(meta.backendBaseUrl, '/api/accounts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sess.token}` },
      body: JSON.stringify(apiBody)
    });
  }

  const nextAccount = {
    id: serverRow.id,
    appName: serverRow.app_name,
    category: serverRow.category,
    gmail: serverRow.gmail,
    username: serverRow.username || '',
    password,
    notes,
    createdAtMillis: serverRow.created_at_ms,
    updatedAtMillis: serverRow.updated_at_ms
  };

  const nextAccounts = existing
    ? sess.accounts.map((a) => (a.id === id ? nextAccount : a))
    : [nextAccount, ...sess.accounts];

  await chrome.storage.session.set({ ov_accounts: nextAccounts });
  return { ok: true, updated: Boolean(existing), account: nextAccount };
}

async function flushPendingSaveIfAny(sessionOverride) {
  const sess = sessionOverride || (await getSession());
  if (!sess.unlocked || !sess.pendingSave) return null;
  const pending = sess.pendingSave;
  await chrome.storage.session.remove(['ov_pending_save']);
  await chrome.action.setBadgeText({ text: '' });
  if (Date.now() - (pending.savedAt || 0) > PENDING_TTL_MS) return null;
  return saveCredentialInternal(pending, sess);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg?.type) {
        case 'GET_STATE': {
          const meta = await getMeta();
          const sess = await getSession();
          if (sess.unlocked) resetAutoLockAlarm();
          sendResponse({
            ok: true,
            isConfigured: Boolean(meta.mainGmail && meta.deviceTrustToken && meta.saltBase64),
            unlocked: sess.unlocked,
            meta,
            accounts: sess.accounts,
            hasPendingSave: Boolean(sess.pendingSave),
            pendingApp: sess.pendingSave?.hostname || sess.pendingSave?.appName || ''
          });
          return;
        }

        case 'REQUEST_OTP': {
          const meta = await getMeta();
          const baseUrl = meta.backendBaseUrl || DEFAULT_BASE_URL;
          const cleanGmail = String(msg.mainGmail || '').trim().toLowerCase();
          const cleanPhone = String(msg.phoneNumber || '').trim();
          const pin = String(msg.pin || '').trim();
          const channel = msg.channel === 'sms' ? 'sms' : 'email';

          const saltInfo = await apiJson(
            baseUrl,
            `/api/auth/salt?${
              cleanGmail ? `main_gmail=${encodeURIComponent(cleanGmail)}` : `phone_number=${encodeURIComponent(cleanPhone)}`
            }`
          );
          if (!saltInfo.exists || !saltInfo.salt_base64) {
            throw new Error('No OneVault account found. Create your vault first.');
          }
          const verifier = await OneVaultCrypto.deriveAuthVerifier(pin, saltInfo.main_gmail, saltInfo.salt_base64);
          const challenge = await apiJson(baseUrl, '/api/auth/otp/request', {
            method: 'POST',
            body: JSON.stringify({
              purpose: 'login',
              channel,
              main_gmail: saltInfo.main_gmail,
              phone_number: cleanPhone || null,
              auth_verifier: verifier
            })
          });
          sendResponse({ ok: true, challenge, saltBase64: saltInfo.salt_base64 });
          return;
        }

        case 'LOGIN_OTP': {
          const meta = await getMeta();
          const baseUrl = meta.backendBaseUrl || DEFAULT_BASE_URL;
          const cleanGmail = String(msg.mainGmail || '').trim().toLowerCase();
          const pin = String(msg.pin || '').trim();
          const saltBase64 = msg.saltBase64;
          const verifier = await OneVaultCrypto.deriveAuthVerifier(pin, cleanGmail, saltBase64);

          const auth = await apiJson(baseUrl, '/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              main_gmail: cleanGmail,
              auth_verifier: verifier,
              phone_number: msg.phoneNumber || null,
              otp_challenge_id: msg.challengeId,
              otp_code: String(msg.otpCode || '').trim()
            })
          });

          const aesKey = await OneVaultCrypto.deriveAesKey(pin, auth.main_gmail, auth.salt_base64);
          const keyBase64 = await OneVaultCrypto.exportAesKeyBase64(aesKey);
          const rows = await apiJson(baseUrl, '/api/accounts', {
            headers: { Authorization: `Bearer ${auth.access_token}` }
          });
          const accounts = await decryptNonBankingWithKey(rows, aesKey);
          const nextMeta = {
            mainGmail: auth.main_gmail,
            phoneNumber: auth.phone_number || '',
            saltBase64: auth.salt_base64,
            deviceTrustToken: auth.device_trust_token,
            backendBaseUrl: baseUrl
          };
          await saveMeta(nextMeta);
          const sessionObj = {
            unlocked: true,
            keyBase64,
            token: auth.access_token,
            accounts
          };
          await chrome.storage.session.set({
            ov_unlocked: true,
            ov_key_b64: keyBase64,
            ov_token: auth.access_token,
            ov_accounts: accounts
          });
          resetAutoLockAlarm();
          await flushPendingSaveIfAny({ ...sessionObj, pendingSave: (await getSession()).pendingSave });
          const freshSess = await getSession();
          sendResponse({ ok: true, meta: nextMeta, accounts: freshSess.accounts });
          return;
        }

        case 'UNLOCK_PIN': {
          const meta = await getMeta();
          const pin = String(msg.pin || '').trim();
          if (!meta.mainGmail || !meta.deviceTrustToken || !meta.saltBase64) {
            throw new Error('Please sign in once with OTP.');
          }
          const verifier = await OneVaultCrypto.deriveAuthVerifier(pin, meta.mainGmail, meta.saltBase64);
          const auth = await apiJson(meta.backendBaseUrl || DEFAULT_BASE_URL, '/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              main_gmail: meta.mainGmail,
              auth_verifier: verifier,
              device_trust_token: meta.deviceTrustToken
            })
          });
          const aesKey = await OneVaultCrypto.deriveAesKey(pin, auth.main_gmail, auth.salt_base64);
          const keyBase64 = await OneVaultCrypto.exportAesKeyBase64(aesKey);
          const rows = await apiJson(meta.backendBaseUrl || DEFAULT_BASE_URL, '/api/accounts', {
            headers: { Authorization: `Bearer ${auth.access_token}` }
          });
          const accounts = await decryptNonBankingWithKey(rows, aesKey);
          const nextMeta = {
            ...meta,
            saltBase64: auth.salt_base64,
            deviceTrustToken: auth.device_trust_token
          };
          await saveMeta(nextMeta);
          await chrome.storage.session.set({
            ov_unlocked: true,
            ov_key_b64: keyBase64,
            ov_token: auth.access_token,
            ov_accounts: accounts
          });
          resetAutoLockAlarm();
          await flushPendingSaveIfAny({
            unlocked: true,
            keyBase64,
            token: auth.access_token,
            accounts,
            pendingSave: (await getSession()).pendingSave
          });
          const freshSess = await getSession();
          sendResponse({ ok: true, meta: nextMeta, accounts: freshSess.accounts });
          return;
        }

        case 'SYNC_ACCOUNTS': {
          const meta = await getMeta();
          const sess = await getSession();
          if (!sess.unlocked) throw new Error('Extension is locked.');
          resetAutoLockAlarm();
          const aesKey = await OneVaultCrypto.importAesKeyBase64(sess.keyBase64);
          const rows = await apiJson(meta.backendBaseUrl || DEFAULT_BASE_URL, '/api/accounts', {
            headers: { Authorization: `Bearer ${sess.token}` }
          });
          const accounts = await decryptNonBankingWithKey(rows, aesKey);
          await chrome.storage.session.set({ ov_accounts: accounts });
          sendResponse({ ok: true, accounts });
          return;
        }

        case 'GET_PAGE_SUGGESTIONS': {
          const host = String(msg.hostname || '').toLowerCase();
          const href = String(msg.url || '');
          if (OneVaultBankingGuard.isBankingSite(host, href, msg.pageTitle || '')) {
            sendResponse({ ok: true, blockedBanking: true, unlocked: false, matches: [] });
            return;
          }
          const sess = await getSession();
          if (!sess.unlocked) {
            sendResponse({ ok: true, blockedBanking: false, unlocked: false, matches: [] });
            return;
          }
          resetAutoLockAlarm();
          // Security: NEVER send plaintext passwords until user explicitly clicks an item
          const matches = sess.accounts
            .filter((a) => accountMatchesHost(a, host))
            .map((a) => ({
              id: a.id,
              appName: a.appName,
              username: a.username,
              gmail: a.gmail
            }));
          sendResponse({ ok: true, blockedBanking: false, unlocked: true, matches });
          return;
        }

        case 'FILL_BY_ID': {
          const tabUrl = sender?.tab?.url || msg.url || '';
          let tabHost = '';
          try {
            tabHost = new URL(tabUrl).hostname.toLowerCase();
          } catch {
            sendResponse({ ok: false, error: 'Invalid tab URL' });
            return;
          }
          if (OneVaultBankingGuard.isBankingSite(tabHost, tabUrl, '')) {
            sendResponse({ ok: false, blockedBanking: true });
            return;
          }
          const sess = await getSession();
          if (!sess.unlocked) {
            sendResponse({ ok: false, error: 'Extension is locked.' });
            return;
          }
          resetAutoLockAlarm();
          const target = sess.accounts.find((a) => a.id === msg.id);
          if (!target || !accountMatchesHost(target, tabHost)) {
            sendResponse({ ok: false, error: 'Domain mismatch blocked for your security.' });
            return;
          }
          sendResponse({
            ok: true,
            username: target.username,
            gmail: target.gmail,
            password: target.password
          });
          return;
        }

        case 'SAVE_CREDENTIAL': {
          const result = await saveCredentialInternal(msg.payload || {});
          if (result?.ok) {
            await chrome.storage.session.remove(['ov_recent_submit', 'ov_staged_user']);
          }
          sendResponse(result);
          return;
        }

        case 'STAGE_USERNAME': {
          const host = String(msg.hostname || '').toLowerCase();
          if (OneVaultBankingGuard.isBankingSite(host, msg.url || '', '')) {
            sendResponse({ ok: false, blockedBanking: true });
            return;
          }
          const username = String(msg.username || '').trim().slice(0, 120);
          if (host && username) {
            await chrome.storage.session.set({
              ov_staged_user: { hostname: host, username, ts: Date.now() }
            });
          }
          sendResponse({ ok: true });
          return;
        }

        case 'GET_STAGED_USERNAME': {
          const host = String(msg.hostname || '').toLowerCase();
          const res = await chrome.storage.session.get(['ov_staged_user']);
          const s = res.ov_staged_user;
          if (s && s.hostname === host && Date.now() - (s.ts || 0) < 3 * 60 * 1000) {
            sendResponse({ ok: true, username: s.username });
          } else {
            sendResponse({ ok: true, username: '' });
          }
          return;
        }

        case 'STAGE_RECENT_SUBMIT': {
          const p = msg.payload || {};
          if (
            OneVaultBankingGuard.isBankingSite(p.hostname, p.url, p.pageTitle) ||
            OneVaultBankingGuard.isBankingAccount(p.category, p.appName, p.notes, p.url)
          ) {
            sendResponse({ ok: false, blockedBanking: true });
            return;
          }
          if (p.password && String(p.password).length >= 3) {
            const sess = await getSession();
            const inferred = inferSiteAppAndCategory(p.hostname, p.pageTitle);
            const already = sess.unlocked && sess.accounts.some(
              (a) => a.appName.toLowerCase() === inferred.appName.toLowerCase() &&
                a.password === p.password &&
                (!p.username || a.username === p.username || a.gmail === p.username)
            );
            if (!already) {
              await chrome.storage.session.set({
                ov_recent_submit: { ...p, ts: Date.now() }
              });
            }
          }
          sendResponse({ ok: true });
          return;
        }

        case 'GET_RECENT_SUBMIT': {
          const host = String(msg.hostname || '').toLowerCase();
          if (OneVaultBankingGuard.isBankingSite(host, msg.url || '', '')) {
            sendResponse({ ok: true, pending: null });
            return;
          }
          const res = await chrome.storage.session.get(['ov_recent_submit']);
          const item = res.ov_recent_submit;
          if (item && item.hostname === host && Date.now() - (item.ts || 0) < 45 * 1000) {
            sendResponse({ ok: true, pending: item });
          } else {
            sendResponse({ ok: true, pending: null });
          }
          return;
        }

        case 'CLEAR_RECENT_SUBMIT': {
          await chrome.storage.session.remove(['ov_recent_submit']);
          sendResponse({ ok: true });
          return;
        }

        case 'LOCK': {
          await clearSession();
          sendResponse({ ok: true });
          return;
        }

        case 'LOGOUT': {
          await clearSession();
          await chrome.storage.local.remove(['ov_meta']);
          sendResponse({ ok: true });
          return;
        }

        default:
          sendResponse({ ok: false, error: 'Unknown message' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Unexpected error' });
    }
  })();
  return true;
});
