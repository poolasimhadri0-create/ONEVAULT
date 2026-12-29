const Guard = globalThis.OneVaultBankingGuard;

let currentTab = { id: null, url: '', hostname: '', isBanking: false };
let activeState = { accounts: [], meta: {} };
let otpChannel = 'sms';
let otpSession = { challengeId: '', saltBase64: '', mainGmail: '', phoneNumber: '', pin: '' };
let clipClearTimer = null;

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 2400);
}

function sendBg(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

async function detectActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;
  try {
    const u = new URL(tab.url);
    const isBanking = Guard.isBankingSite(u.hostname, tab.url, tab.title || '');
    currentTab = { id: tab.id, url: tab.url, hostname: u.hostname, isBanking };
    $('banking-banner').style.display = isBanking ? 'block' : 'none';
  } catch {
    currentTab = { id: tab.id, url: '', hostname: '', isBanking: false };
  }
}

function renderAccounts() {
  const q = $('search-input').value.trim().toLowerCase();
  const host = currentTab.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const keyword = host.split('.')[0] || '';

  const list = activeState.accounts.filter((a) => {
    if (!q) return true;
    return (
      a.appName.toLowerCase().includes(q) ||
      a.gmail.toLowerCase().includes(q) ||
      (a.username || '').toLowerCase().includes(q)
    );
  });

  const sorted = [...list].sort((a, b) => {
    const am = keyword.length >= 3 && (a.appName.toLowerCase().includes(keyword) || (a.notes || '').toLowerCase().includes(host));
    const bm = keyword.length >= 3 && (b.appName.toLowerCase().includes(keyword) || (b.notes || '').toLowerCase().includes(host));
    return Number(bm) - Number(am);
  });

  const container = $('accounts-list');
  container.replaceChildren();
  if (!sorted.length) {
    const empty = el('div', 'muted', 'No saved accounts match.');
    empty.style.cssText = 'padding:14px;text-align:center;';
    container.appendChild(empty);
    return;
  }

  for (const acc of sorted) {
    const isMatch =
      !currentTab.isBanking &&
      keyword.length >= 3 &&
      (acc.appName.toLowerCase().includes(keyword) || (acc.notes || '').toLowerCase().includes(host));

    const row = el('div', `acc ${isMatch ? 'match' : ''}`);
    const info = el('div', 'acc-info');
    info.appendChild(el('div', 'acc-name', acc.appName));
    info.appendChild(el('div', 'acc-sub', acc.username ? `${acc.username} • ${acc.gmail}` : acc.gmail));

    const btns = el('div', 'acc-btns');
    if (!currentTab.isBanking && currentTab.id) {
      const fillBtn = el('button', 'chip-btn fill', 'Fill');
      fillBtn.onclick = () => {
        chrome.tabs.sendMessage(
          currentTab.id,
          { type: 'FILL_ACTIVE_TAB', username: acc.username, gmail: acc.gmail, password: acc.password },
          (res) => {
            if (res?.ok) showToast(`Filled ${acc.appName}!`);
            else showToast(res?.error || 'Open a login page to fill.');
          }
        );
      };
      btns.appendChild(fillBtn);
    }

    const copyBtn = el('button', 'chip-btn', 'Copy');
    copyBtn.onclick = async () => {
      const copiedVal = acc.password;
      await navigator.clipboard.writeText(copiedVal);
      showToast(`${acc.appName} password copied (auto-clears in 25s)`);
      clearTimeout(clipClearTimer);
      clipClearTimer = setTimeout(async () => {
        try {
          const cur = await navigator.clipboard.readText().catch(() => '');
          if (cur === copiedVal || !cur) {
            await navigator.clipboard.writeText('');
          }
        } catch {
          // ignore if popup closed
        }
      }, 25000);
    };
    btns.appendChild(copyBtn);

    row.append(info, btns);
    container.appendChild(row);
  }
}

function showView(name) {
  $('view-login').style.display = name === 'login' ? 'block' : 'none';
  $('view-lock').style.display = name === 'lock' ? 'block' : 'none';
  $('view-vault').style.display = name === 'vault' ? 'block' : 'none';
  $('top-actions').style.display = name === 'vault' ? 'flex' : 'none';
}

async function refreshUI() {
  await detectActiveTab();
  const state = await sendBg({ type: 'GET_STATE' });
  activeState = state || {};

  if (!state?.isConfigured) {
    $('sub-status').textContent = 'Sign in with OTP';
    showView('login');
  } else if (!state.unlocked) {
    $('sub-status').textContent = 'Locked (15m auto-lock)';
    $('lock-gmail').textContent = state.meta.mainGmail;
    if (state.hasPendingSave) {
      $('pending-note').style.display = 'block';
      $('pending-note').textContent = `Enter PIN to save ${state.pendingApp} password`;
    } else {
      $('pending-note').style.display = 'none';
    }
    showView('lock');
  } else {
    $('sub-status').textContent = `${state.accounts.length} synced • Auto-lock ON`;
    $('add-gmail').value = state.meta.mainGmail || '';
    showView('vault');
    renderAccounts();
  }
}

document.querySelectorAll('.tab').forEach((btn) => {
  btn.onclick = () => {
    otpChannel = btn.dataset.ch;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
    $('login-phone').style.display = otpChannel === 'sms' ? 'block' : 'none';
    $('login-gmail').style.display = otpChannel === 'email' ? 'block' : 'none';
    $('login-err').textContent = '';
  };
});

$('btn-send-otp').onclick = async () => {
  $('login-err').textContent = '';
  const phone = $('login-phone').value.trim();
  const gmail = $('login-gmail').value.trim();
  const pin = $('login-pin').value.trim();
  if (pin.length < 4) { $('login-err').textContent = 'Enter 4-6 digit Master PIN.'; return; }

  $('btn-send-otp').disabled = true;
  $('btn-send-otp').textContent = 'Sending...';
  const res = await sendBg({ type: 'REQUEST_OTP', channel: otpChannel, phoneNumber: phone, mainGmail: gmail, pin });
  $('btn-send-otp').disabled = false;
  $('btn-send-otp').textContent = 'Send OTP';

  if (!res?.ok) {
    $('login-err').textContent = res?.error || 'Could not send OTP.';
    return;
  }
  otpSession = {
    challengeId: res.challenge.challenge_id,
    saltBase64: res.saltBase64,
    mainGmail: res.challenge.main_gmail,
    phoneNumber: phone,
    pin
  };
  $('otp-sent-to').textContent = `OTP sent to ${otpChannel === 'sms' ? res.challenge.masked_phone : res.challenge.main_gmail}`;
  $('step-creds').style.display = 'none';
  $('step-otp').style.display = 'block';
};

$('btn-back-creds').onclick = () => {
  $('step-otp').style.display = 'none';
  $('step-creds').style.display = 'block';
};

$('btn-verify-otp').onclick = async () => {
  $('login-err').textContent = '';
  const otpCode = $('otp-code').value.trim();
  if (otpCode.length !== 6) { $('login-err').textContent = 'Enter 6-digit OTP.'; return; }

  $('btn-verify-otp').disabled = true;
  const res = await sendBg({ type: 'LOGIN_OTP', ...otpSession, otpCode });
  $('btn-verify-otp').disabled = false;
  if (!res?.ok) {
    $('login-err').textContent = res?.error || 'Invalid OTP or PIN.';
    return;
  }
  await refreshUI();
};

async function triggerPinUnlock() {
  $('unlock-err').textContent = '';
  const pin = $('unlock-pin').value.trim();
  if (pin.length < 4) return;
  $('btn-unlock').disabled = true;
  const res = await sendBg({ type: 'UNLOCK_PIN', pin });
  $('btn-unlock').disabled = false;
  if (!res?.ok) {
    $('unlock-err').textContent = res?.error || 'Wrong PIN.';
    $('unlock-pin').value = '';
    return;
  }
  $('unlock-pin').value = '';
  await refreshUI();
}

$('btn-unlock').onclick = triggerPinUnlock;
$('unlock-pin').addEventListener('input', () => {
  if ($('unlock-pin').value.length === 4) triggerPinUnlock();
});

$('btn-lock').onclick = async () => {
  await sendBg({ type: 'LOCK' });
  await refreshUI();
};

$('btn-switch').onclick = async () => {
  await sendBg({ type: 'LOGOUT' });
  await refreshUI();
};

$('btn-sync').onclick = async () => {
  const res = await sendBg({ type: 'SYNC_ACCOUNTS' });
  if (res?.ok) {
    activeState.accounts = res.accounts;
    renderAccounts();
    showToast('Synced from OneVault Cloud!');
  }
};

$('search-input').addEventListener('input', renderAccounts);

$('btn-show-add').onclick = () => { $('add-panel').style.display = 'flex'; };
$('btn-cancel-add').onclick = () => { $('add-panel').style.display = 'none'; };
$('btn-save-new').onclick = async () => {
  const appName = $('add-app').value.trim();
  const category = $('add-cat').value;
  const gmail = $('add-gmail').value.trim();
  const username = $('add-user').value.trim();
  const password = $('add-pass').value;
  if (!appName || !password) { showToast('Enter app name and password.'); return; }

  const res = await sendBg({
    type: 'SAVE_CREDENTIAL',
    payload: { appName, category, gmail, username, password, hostname: currentTab.hostname, url: currentTab.url }
  });
  if (!res?.ok) {
    showToast(res?.error || 'Blocked or failed to save.');
    return;
  }
  $('add-panel').style.display = 'none';
  $('add-app').value = '';
  $('add-user').value = '';
  $('add-pass').value = '';
  await refreshUI();
  showToast(`${appName} saved & encrypted!`);
};

refreshUI();
