(function () {
  if (window.top !== window.self) return;

  const Guard = globalThis.OneVaultBankingGuard;
  if (!Guard || Guard.isBankingSite(location.hostname, location.href, document.title)) {
    return;
  }

  let shadowHost = null;
  let fillPillHost = null;
  let lastPromptSignature = '';
  let cachedCreds = { username: '', password: '' };
  let activePasswordInput = null;
  let stagedUsernameFromStep1 = '';

  const isInsecureHttp = !window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1';

  chrome.runtime.sendMessage({ type: 'GET_STAGED_USERNAME', hostname: location.hostname }, (res) => {
    if (res?.username) stagedUsernameFromStep1 = res.username;
  });

  chrome.runtime.sendMessage(
    { type: 'GET_RECENT_SUBMIT', hostname: location.hostname, url: location.href },
    (res) => {
      if (res?.pending?.password) {
        showSavePrompt(res.pending.username || '', res.pending.password);
      }
    }
  );

  function findBestUsernameField(passInput) {
    const scope = (passInput && (passInput.form || passInput.closest('div, section, main'))) || document;
    const candidates = Array.from(
      scope.querySelectorAll(
        'input[type="email"], input[type="tel"], input[type="text"], input:not([type])'
      )
    ).filter((el) => {
      if (el.offsetParent === null || el.disabled || el.readOnly) return false;
      const hint = `${el.name} ${el.id} ${el.placeholder} ${el.autocomplete}`.toLowerCase();
      return !/search|query|otp|captcha|code/.test(hint);
    });
    return candidates[candidates.length - 1] || candidates[0] || null;
  }

  function snapshotCredentials(passInput) {
    const targetPass = passInput || document.querySelector('input[data-ov-pass="1"], input[type="password"]');
    if (!targetPass || !targetPass.value || targetPass.value.length < 3) return;
    const userInput = findBestUsernameField(targetPass);
    const typedUser = (userInput?.value || '').trim();
    if (typedUser) {
      stagedUsernameFromStep1 = typedUser;
      chrome.runtime.sendMessage({
        type: 'STAGE_USERNAME',
        hostname: location.hostname,
        url: location.href,
        username: typedUser
      });
    }
    cachedCreds = {
      username: typedUser || stagedUsernameFromStep1 || '',
      password: targetPass.value
    };
  }

  function stageSubmitAcrossNavigation(username, password) {
    if (!password || password.length < 3) return;
    chrome.runtime.sendMessage({
      type: 'STAGE_RECENT_SUBMIT',
      payload: {
        hostname: location.hostname,
        url: location.href,
        pageTitle: document.title,
        username,
        password
      }
    });
  }

  function removeSavePrompt() {
    if (shadowHost) {
      shadowHost.remove();
      shadowHost = null;
    }
    chrome.runtime.sendMessage({ type: 'CLEAR_RECENT_SUBMIT' });
  }

  function removeFillPill() {
    if (fillPillHost) {
      fillPillHost.remove();
      fillPillHost = null;
    }
  }

  function setNativeInputValue(input, value) {
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, value);
    else input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function showSavePrompt(username, password) {
    if (Guard.isBankingSite(location.hostname, location.href, document.title)) return;
    if (!password || password.length < 3) return;
    const sig = `${location.hostname}|${username}|${password}`;
    if (sig === lastPromptSignature && shadowHost) return;
    lastPromptSignature = sig;

    if (shadowHost) {
      shadowHost.remove();
      shadowHost = null;
    }
    shadowHost = document.createElement('div');
    shadowHost.id = 'onevault-save-banner-host';
    shadowHost.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;';
    const shadow = shadowHost.attachShadow({ mode: 'open' });

    const hostLabel = location.hostname.replace(/^www\./, '').replace(/^m\./, '');
    const appGuess = hostLabel.split('.')[0] || 'Website';
    const niceName = appGuess.charAt(0).toUpperCase() + appGuess.slice(1);

    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .card {
        width: 318px; background: #0B101D; color: #F3F6FC;
        border: 1px solid rgba(46, 229, 157, 0.55); border-radius: 18px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55); padding: 14px;
      }
      .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
      .brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #2EE59D; }
      .dot { width: 10px; height: 10px; border-radius: 50%; background: #2EE59D; }
      .close { background: none; border: none; color: #94A3B8; cursor: pointer; font-size: 16px; padding: 2px 6px; }
      .site { font-size: 14px; font-weight: 700; color: #F3F6FC; margin-bottom: 2px; }
      .sub { font-size: 12px; color: #94A3B8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-bottom: 10px; }
      .warn { font-size: 11px; color: #FBBF24; margin-bottom: 8px; }
      .btns { display: flex; gap: 8px; }
      .btn-save {
        flex: 1; background: #2EE59D; color: #06291C; border: none; border-radius: 11px;
        padding: 9px 12px; font-size: 12px; font-weight: 800; cursor: pointer;
      }
      .btn-save:hover { background: #24cf8c; }
      .btn-no {
        background: #151E32; color: #94A3B8; border: 1px solid #283655; border-radius: 11px;
        padding: 9px 12px; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      .msg { font-size: 12px; color: #2EE59D; font-weight: 600; margin-top: 8px; display: none; }
    `;

    const card = el('div', 'card');
    const head = el('div', 'head');
    const brand = el('div', 'brand');
    brand.appendChild(el('span', 'dot'));
    brand.appendChild(document.createTextNode('Save to OneVault?'));
    const closeBtn = el('button', 'close', '×');
    closeBtn.onclick = removeSavePrompt;
    head.append(brand, closeBtn);

    const siteDiv = el('div', 'site', `${niceName} (${hostLabel})`);
    const subDiv = el('div', 'sub', `${username || 'Using Primary Vault Gmail'} • ••••••••`);

    card.append(head, siteDiv, subDiv);
    if (isInsecureHttp) {
      card.appendChild(el('div', 'warn', '⚠️ Unencrypted HTTP site — verify before saving'));
    }

    const btns = el('div', 'btns');
    const saveBtn = el('button', 'btn-save', 'Save Password');
    const noBtn = el('button', 'btn-no', 'Not Now');
    noBtn.onclick = removeSavePrompt;

    const statusDiv = el('div', 'msg');
    saveBtn.onclick = () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      chrome.runtime.sendMessage(
        {
          type: 'SAVE_CREDENTIAL',
          payload: {
            appName: niceName,
            hostname: location.hostname,
            url: location.href,
            pageTitle: document.title,
            username,
            password,
            notes: location.hostname
          }
        },
        (resp) => {
          statusDiv.style.display = 'block';
          if (resp?.ok) {
            statusDiv.textContent = resp.alreadySaved
              ? 'Already saved in OneVault!'
              : `Saved ${niceName} to OneVault!`;
            setTimeout(() => {
              if (shadowHost) { shadowHost.remove(); shadowHost = null; }
            }, 1600);
          } else if (resp?.needsUnlock) {
            statusDiv.style.color = '#FBBF24';
            statusDiv.textContent = 'Queued! Click OneVault icon in Chrome bar & enter PIN to finish saving.';
          } else {
            statusDiv.style.color = '#FB7185';
            statusDiv.textContent = resp?.error || 'Could not save right now.';
            saveBtn.disabled = false;
            saveBtn.textContent = 'Retry Save';
          }
        }
      );
    };

    btns.append(saveBtn, noBtn);
    card.append(btns, statusDiv);
    shadow.append(style, card);
    document.documentElement.appendChild(shadowHost);
  }

  function showFillPill(targetInput, passInput) {
    removeFillPill();
    chrome.runtime.sendMessage(
      {
        type: 'GET_PAGE_SUGGESTIONS',
        hostname: location.hostname,
        url: location.href,
        pageTitle: document.title
      },
      (resp) => {
        if (!resp?.ok || resp.blockedBanking || !resp.matches?.length) return;

        const rect = targetInput.getBoundingClientRect();
        fillPillHost = document.createElement('div');
        fillPillHost.style.cssText = `position:fixed;top:${Math.max(8, rect.bottom + 6)}px;left:${Math.max(8, rect.left)}px;z-index:2147483646;`;
        const shadow = fillPillHost.attachShadow({ mode: 'open' });

        const style = document.createElement('style');
        style.textContent = `
          * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
          .box {
            min-width: 240px; max-width: 310px; background: #0B101D; border: 1px solid #283655;
            border-radius: 14px; box-shadow: 0 14px 36px rgba(0,0,0,0.55); padding: 6px;
          }
          .hdr { font-size: 10px; color: #2EE59D; font-weight: 700; padding: 4px 8px; letter-spacing: .04em; }
          .warn { font-size: 10px; color: #FBBF24; padding: 2px 8px; }
          .item {
            width: 100%; display: flex; flex-direction: column; align-items: flex-start;
            background: #151E32; border: 1px solid transparent; border-radius: 10px;
            padding: 8px 10px; margin-top: 4px; cursor: pointer; text-align: left;
          }
          .item:hover { border-color: #2EE59D; }
          .title { color: #F3F6FC; font-size: 12px; font-weight: 700; }
          .sub { color: #94A3B8; font-size: 11px; }
        `;

        const box = el('div', 'box');
        box.appendChild(el('div', 'hdr', 'ONEVAULT AUTO-FILL'));
        if (isInsecureHttp) {
          box.appendChild(el('div', 'warn', '⚠️ Non-HTTPS site — caution advised'));
        }

        for (const m of resp.matches.slice(0, 4)) {
          const btn = el('button', 'item');
          btn.appendChild(el('span', 'title', m.appName));
          btn.appendChild(el('span', 'sub', m.username || m.gmail));
          btn.onmousedown = (e) => {
            e.preventDefault();
            // Request credential ONLY on explicit user click
            chrome.runtime.sendMessage({ type: 'FILL_BY_ID', id: m.id, url: location.href }, (cred) => {
              if (!cred?.ok) return;
              const uField = findBestUsernameField(passInput);
              if (uField) setNativeInputValue(uField, cred.username || cred.gmail);
              setNativeInputValue(passInput, cred.password);
              removeFillPill();
            });
          };
          box.appendChild(btn);
        }

        shadow.append(style, box);
        document.documentElement.appendChild(fillPillHost);
      }
    );
  }

  function wireInputs() {
    const emailFields = document.querySelectorAll(
      'input[type="email"], input[name*="user" i], input[name*="email" i], input[id*="email" i], input[autocomplete="username"]'
    );
    emailFields.forEach((uf) => {
      if (uf.dataset.ovUserWired === '1') return;
      uf.dataset.ovUserWired = '1';
      const saveUserStage = () => {
        const val = (uf.value || '').trim();
        if (val) {
          stagedUsernameFromStep1 = val;
          chrome.runtime.sendMessage({
            type: 'STAGE_USERNAME',
            hostname: location.hostname,
            url: location.href,
            username: val
          });
        }
      };
      uf.addEventListener('blur', saveUserStage);
      uf.addEventListener('change', saveUserStage);
    });

    const passFields = document.querySelectorAll('input[type="password"]');
    passFields.forEach((passInput) => {
      if (passInput.dataset.ovWired === '1') return;
      passInput.dataset.ovWired = '1';
      passInput.dataset.ovPass = '1';

      const userInput = findBestUsernameField(passInput);
      const onFocus = (target) => () => {
        activePasswordInput = passInput;
        showFillPill(target, passInput);
      };

      passInput.addEventListener('focus', onFocus(passInput));
      if (userInput && userInput.dataset.ovWired !== '1') {
        userInput.dataset.ovWired = '1';
        userInput.addEventListener('focus', onFocus(userInput));
      }

      passInput.addEventListener('input', () => snapshotCredentials(passInput));
      passInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          snapshotCredentials(passInput);
          stageSubmitAcrossNavigation(cachedCreds.username, cachedCreds.password);
          showSavePrompt(cachedCreds.username, cachedCreds.password);
        }
      });

      passInput.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement !== passInput && document.activeElement !== userInput) {
            removeFillPill();
          }
        }, 180);
        snapshotCredentials(passInput);
      });

      if (passInput.form && passInput.form.dataset.ovSubmitWired !== '1') {
        passInput.form.dataset.ovSubmitWired = '1';
        passInput.form.addEventListener('submit', () => {
          snapshotCredentials(passInput);
          stageSubmitAcrossNavigation(cachedCreds.username, cachedCreds.password);
          showSavePrompt(cachedCreds.username, cachedCreds.password);
        });
      }
    });
  }

  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target?.closest('button, [role="button"], input[type="submit"]');
      if (!btn) return;
      const txt = `${btn.textContent || ''} ${btn.value || ''}`.toLowerCase();
      if (/sign\s*up|log\s*in|login|register|create|submit|continue|next|save/.test(txt)) {
        snapshotCredentials(activePasswordInput);
        if (cachedCreds.password.length >= 3) {
          stageSubmitAcrossNavigation(cachedCreds.username, cachedCreds.password);
          showSavePrompt(cachedCreds.username, cachedCreds.password);
        }
      }
    },
    true
  );

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (Guard.isBankingSite(location.hostname, location.href, document.title)) {
      sendResponse({ ok: false, blockedBanking: true });
      return;
    }
    if (msg?.type === 'FILL_ACTIVE_TAB') {
      const passInput = document.querySelector('input[data-ov-pass="1"], input[type="password"]');
      if (!passInput) {
        sendResponse({ ok: false, error: 'No password field found on this page.' });
        return;
      }
      const userInput = findBestUsernameField(passInput);
      if (userInput) setNativeInputValue(userInput, msg.username || msg.gmail);
      setNativeInputValue(passInput, msg.password);
      sendResponse({ ok: true });
    }
  });

  wireInputs();
  let scanTimer = null;
  const observer = new MutationObserver(() => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      wireInputs();
    }, 300);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
