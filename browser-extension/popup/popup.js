const Guard = globalThis.OneVaultBankingGuard;

let currentTab = { id: null, url: '', hostname: '', isBanking: false };
let activeState = { accounts: [], meta: {} };
let otpChannel = 'sms';
let otpSession = { challengeId: '', saltBase64: '', mainGmail: '', phoneNumber: '', pin: '' };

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
  container.innerHTML = '';
  if (!sorted.length) {
    container.innerHTML = '<div class="muted" style="padding:14px;text-align:center;">No saved accounts match.</div>';
    return;
  }

  for (const acc of sorted) {
    const isMatch =
      !currentTab.isBanking &&
      keyword.length >= 3 &&
      (acc.appName.toLowerCase().includes(keyword) || (acc.notes || '').toLowerCase().includes(host));

    const div = document.createElement('div');
    div.className = `acc ${isMatch ? 'match' : ''}`;
    div.innerHTML = `
      <div class="acc-info">
        <div class="acc-name">${acc.appName}</div>
        <div class="acc-sub">${acc.username ? acc.username + ' • ' : ''}${acc.gmail}</div>
      </div>
      <div class="acc-btns">
        ${!currentTab.isBanking && currentTab.id ? '<button class="chip-btn fill" data-act="fill">Fill</button>' : ''}
        <button class="chip-btn" data-act="copy">Copy</button>
      </div>
    `;

    const fillBtn = div.querySelector('[data-act="fill"]');
    if (fillBtn) {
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
    }

    div.querySelector('[data-act="copy"]').onclick = async () => {
      await navigator.clipboard.writeText(acc.password);
      showToast(`${acc.appName} password copied!`);
    };

    container.appendChild(div);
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
    $('sub-status').textContent = 'Locked';
    $('lock-gmail').textContent = state.meta.mainGmail;
    if (state.hasPendingSave) {
      $('pending-note').style.display = 'block';
      $('pending-note').textContent = `Enter PIN to save ${state.pendingApp} password`;
    } else {
      $('pending-note').style.display = 'none';
    }
    showView('lock');
  } else {
    $('sub-status').textContent = `${state.accounts.length} synced (Banking hidden)`;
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
