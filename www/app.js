/* =========================================
   NOVA AI v2.0 - CORE ENGINE & HYBRID AI
   ========================================= */

const WORKER_URL = 'https://nova-ai-proxy.procek2010.workers.dev';
const DEVELOPER_EMAIL = 'procek2010@gmail.com';

const STATE = {
  authMode: 'login',
  user: null,
  role: 'member',
  proExpiry: null,
  activeModel: 'Nova Lite',
  animScale: 1,
  customPrompt: '',
  messages: [],
  sessions: [],
  activeSessionId: null,
  isGenerating: false,
  streamTimer: null,
  abortController: null,
  cooldownEnd: 0,
  redeemCodes: new Set(['NOVA-PRO-2026']),
  bannedList: new Set(),
  selectedMsgIndex: null
};

const el = {
  authScreen: document.getElementById('auth-screen'),
  bannedScreen: document.getElementById('banned-screen'),
  appScreen: document.getElementById('app-screen'),
  tabLogin: document.getElementById('tab-login'),
  tabRegister: document.getElementById('tab-register'),
  authForm: document.getElementById('auth-form'),
  groupName: document.getElementById('group-name'),
  authName: document.getElementById('auth-name'),
  authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'),
  authError: document.getElementById('auth-error'),
  btnAuthSubmit: document.getElementById('btn-auth-submit'),
  dynamicIsland: document.getElementById('dynamic-island'),
  islandTrigger: document.getElementById('island-trigger'),
  islandTitle: document.getElementById('island-title'),
  welcomeView: document.getElementById('welcome-view'),
  greetingText: document.getElementById('greeting-text'),
  messagesList: document.getElementById('messages-list'),
  chatContainer: document.getElementById('chat-container'),
  chatInput: document.getElementById('chat-input'),
  btnSendStop: document.getElementById('btn-send-stop'),
  contextMenu: document.getElementById('context-menu'),
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  animSlider: document.getElementById('anim-scale-slider'),
  animLabel: document.getElementById('anim-scale-label'),
  customPromptInput: document.getElementById('custom-prompt-input'),
  cooldownDisplay: document.getElementById('cooldown-display'),
  userName: document.getElementById('user-name'),
  userAvatar: document.getElementById('user-avatar'),
  userRoleBadge: document.getElementById('user-role-badge'),
  devEntry: document.getElementById('dev-entry'),
  historyList: document.getElementById('history-list')
};

function init() {
  updateGreeting();
  loadLocalPrefs();
  bindEvents();
  restoreSavedSession();
  startCooldownTicker();
}

function updateGreeting() {
  const hour = new Date().getHours();
  let greet = 'Selamat malam';
  if (hour >= 4 && hour < 11) greet = 'Selamat pagi';
  else if (hour >= 11 && hour < 15) greet = 'Selamat siang';
  else if (hour >= 15 && hour < 18) greet = 'Selamat sore';
  el.greetingText.textContent = `${greet}, siap berkolaborasi?`;
}

function loadLocalPrefs() {
  const savedScale = localStorage.getItem('nova_anim_scale') || '1';
  STATE.animScale = parseFloat(savedScale);
  document.body.setAttribute('data-anim-scale', savedScale);
  el.animSlider.value = savedScale;
  el.animLabel.textContent = `${STATE.animScale.toFixed(2).replace(/\.00$/, '.0')}x`;

  const savedPrompt = localStorage.getItem('nova_custom_prompt') || '';
  STATE.customPrompt = savedPrompt;
  el.customPromptInput.value = savedPrompt;

  const savedBans = JSON.parse(localStorage.getItem('nova_banned_users') || '[]');
  STATE.bannedList = new Set(savedBans);
}

function resetModelToLite() {
  STATE.activeModel = 'Nova Lite';
  el.islandTitle.textContent = 'Nova Lite';
  document.querySelectorAll('.model-option').forEach(opt => {
    opt.classList.toggle('active', opt.dataset.model === 'Nova Lite');
  });
}

function getStoredAccounts() {
  return JSON.parse(localStorage.getItem('nova_accounts') || '{}');
}

function saveStoredAccounts(accounts) {
  localStorage.setItem('nova_accounts', JSON.stringify(accounts));
}

function showAuthError(msg) {
  el.authError.textContent = msg;
  el.authError.classList.remove('hidden');
}

function clearAuthError() {
  el.authError.classList.add('hidden');
  el.authError.textContent = '';
}

function switchAuthMode(mode) {
  STATE.authMode = mode;
  clearAuthError();
  if (mode === 'register') {
    el.tabRegister.classList.add('active');
    el.tabLogin.classList.remove('active');
    el.groupName.classList.remove('hidden');
    el.btnAuthSubmit.textContent = 'Daftar & Masuk';
  } else {
    el.tabLogin.classList.add('active');
    el.tabRegister.classList.remove('active');
    el.groupName.classList.add('hidden');
    el.btnAuthSubmit.textContent = 'Masuk ke Nova AI';
  }
}

function handleAuthSubmit(e) {
  e.preventDefault();
  clearAuthError();

  const email = el.authEmail.value.trim().toLowerCase();
  const password = el.authPassword.value;
  const nameInput = el.authName.value.trim();

  if (!email || !password) {
    showAuthError('Email dan kata sandi wajib diisi.');
    return;
  }

  if (password.length < 4) {
    showAuthError('Kata sandi minimal 4 karakter.');
    return;
  }

  const accounts = getStoredAccounts();

  if (STATE.authMode === 'register') {
    if (!nameInput) {
      showAuthError('Masukkan nama lengkap untuk membuat akun.');
      return;
    }
    if (accounts[email]) {
      showAuthError('Email ini sudah terdaftar. Silakan pindah ke tab Masuk.');
      return;
    }
    accounts[email] = { name: nameInput, email: email, password: password };
    saveStoredAccounts(accounts);
    completeLogin(accounts[email]);
  } else {
    if (accounts[email]) {
      if (accounts[email].password !== password) {
        showAuthError('Kata sandi salah.');
        return;
      }
      completeLogin(accounts[email]);
    } else if (email === DEVELOPER_EMAIL.toLowerCase()) {
      const devAccount = { name: 'Developer Nova', email: email, password: password };
      accounts[email] = devAccount;
      saveStoredAccounts(accounts);
      completeLogin(devAccount);
    } else {
      showAuthError('Akun tidak ditemukan. Silakan klik tab "Buat Akun" terlebih dahulu.');
    }
  }
}

function completeLogin(account) {
  const normalizedEmail = account.email.toLowerCase();

  if (STATE.bannedList.has(normalizedEmail)) {
    el.authScreen.classList.add('hidden');
    el.bannedScreen.classList.remove('hidden');
    return;
  }

  STATE.user = { email: normalizedEmail, name: account.name };
  STATE.role = normalizedEmail === DEVELOPER_EMAIL.toLowerCase() ? 'dev' : 'member';

  if (STATE.role === 'member') {
    resetModelToLite();
  }

  localStorage.setItem('nova_current_user', JSON.stringify(STATE.user));

  el.userName.textContent = STATE.user.name;
  el.userAvatar.textContent = STATE.user.name.charAt(0).toUpperCase();
  updateRoleUI();

  el.authScreen.classList.add('hidden');
  el.bannedScreen.classList.add('hidden');
  el.appScreen.classList.remove('hidden');

  if (STATE.role === 'dev') {
    notifyIsland('✦ Mode Developer Aktif');
  } else {
    notifyIsland('Nova AI Siap');
  }
}

function restoreSavedSession() {
  const savedUser = localStorage.getItem('nova_current_user');
  if (savedUser) {
    try {
      const parsed = JSON.parse(savedUser);
      if (parsed && parsed.email) {
        completeLogin(parsed);
      }
    } catch (_) {}
  }
}

function handleLogout() {
  if (STATE.isGenerating) stopGeneration(false);
  localStorage.removeItem('nova_current_user');
  STATE.user = null;
  STATE.role = 'member';
  resetModelToLite();
  STATE.messages = [];
  STATE.activeSessionId = null;
  el.messagesList.innerHTML = '';
  el.welcomeView.classList.remove('hidden');
  el.authPassword.value = '';
  closeSidebar();
  el.appScreen.classList.add('hidden');
  el.bannedScreen.classList.add('hidden');
  el.authScreen.classList.remove('hidden');
}

function updateRoleUI() {
  el.userRoleBadge.className = `role-badge ${STATE.role}`;
  if (STATE.role === 'dev') {
    el.userRoleBadge.textContent = 'Developer';
    el.devEntry.classList.remove('hidden');
  } else if (STATE.role === 'pro') {
    el.userRoleBadge.textContent = 'Pro (30 Hari)';
    el.devEntry.classList.add('hidden');
  } else {
    el.userRoleBadge.textContent = 'Member';
    el.devEntry.classList.add('hidden');
  }
}

function notifyIsland(tempText, duration = 2200) {
  el.islandTitle.textContent = tempText;
  el.dynamicIsland.setAttribute('data-state', 'thinking');
  setTimeout(() => {
    if (!STATE.isGenerating) {
      el.dynamicIsland.setAttribute('data-state', 'idle');
      el.islandTitle.textContent = STATE.activeModel;
    }
  }, duration);
}

function sendMessage(customText = null) {
  if (STATE.isGenerating) return;

  const text = (customText !== null ? customText : el.chatInput.value).trim();
  if (!text) return;

  if (STATE.role === 'member' && STATE.activeModel !== 'Nova Lite') {
    resetModelToLite();
  }

  if (STATE.role !== 'dev' && Date.now() < STATE.cooldownEnd) {
    notifyIsland('⏳ Sedang Cooldown');
    return;
  }

  el.welcomeView.classList.add('hidden');
  if (customText === null) {
    el.chatInput.value = '';
    el.chatInput.style.height = 'auto';
  }

  STATE.messages.push({ role: 'user', text });
  renderMessages();
  saveCurrentSession(text);

  startAIResponse(text);
}

async function startAIResponse(userPrompt) {
  STATE.isGenerating = true;
  STATE.abortController = new AbortController();

  el.btnSendStop.setAttribute('data-mode', 'stop');
  el.dynamicIsland.setAttribute('data-state', 'thinking');
  el.islandTitle.textContent = `${STATE.activeModel} berpikir...`;

  const aiIndex = STATE.messages.push({ role: 'ai', text: '...', model: STATE.activeModel }) - 1;
  renderMessages();

  try {
    const response = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: STATE.abortController.signal,
      body: JSON.stringify({
        prompt: userPrompt,
        model: STATE.activeModel,
        customPrompt: STATE.customPrompt,
        role: STATE.role
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Server AI sedang sibuk');
    }

    const fullReply = data.reply;
    STATE.messages[aiIndex].text = '';
    let charIdx = 0;

    STATE.streamTimer = setInterval(() => {
      if (charIdx < fullReply.length) {
        STATE.messages[aiIndex].text += fullReply.slice(charIdx, charIdx + 5);
        charIdx += 5;
        updateLastAIBubble(STATE.messages[aiIndex].text);
      } else {
        stopGeneration(true);
      }
    }, 16);

  } catch (err) {
    if (err.name === 'AbortError') {
      STATE.messages[aiIndex].text = '[Permintaan dibatalkan]';
    } else {
      STATE.messages[aiIndex].text = `⚠ Gagal terhubung: ${err.message}`;
    }
    renderMessages();
    stopGeneration(true);
  }
}

function stopGeneration(completed = false) {
  if (STATE.abortController && !completed) {
    STATE.abortController.abort();
  }
  clearInterval(STATE.streamTimer);
  STATE.isGenerating = false;
  el.btnSendStop.setAttribute('data-mode', 'send');
  el.dynamicIsland.setAttribute('data-state', 'idle');
  el.islandTitle.textContent = STATE.activeModel;

  if (!completed && STATE.messages.length > 0) {
    const last = STATE.messages[STATE.messages.length - 1];
    if (last.role === 'ai' && last.text !== '...') {
      last.text += ' [Dihentikan]';
      renderMessages();
    }
  }
}

function renderMessages() {
  el.messagesList.innerHTML = '';
  STATE.messages.forEach((msg, index) => {
    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}`;

    if (msg.role === 'ai') {
      const label = document.createElement('div');
      label.className = 'ai-label';
      label.textContent = `✦ ${msg.model || STATE.activeModel}`;
      row.appendChild(label);
    }

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.text;

    let pressTimer;
    const openMenu = (clientX, clientY) => {
      STATE.selectedMsgIndex = index;
      el.contextMenu.classList.remove('hidden');
      const x = Math.min(window.innerWidth - 250, Math.max(12, clientX - 100));
      const y = Math.min(window.innerHeight - 120, Math.max(60, clientY - 48));
      el.contextMenu.style.left = `${x}px`;
      el.contextMenu.style.top = `${y}px`;
      if (navigator.vibrate) navigator.vibrate(25);
    };

    bubble.addEventListener('touchstart', (e) => {
      const touch = e.touches[0];
      pressTimer = setTimeout(() => openMenu(touch.clientX, touch.clientY), 450);
    }, { passive: true });
    bubble.addEventListener('touchend', () => clearTimeout(pressTimer));
    bubble.addEventListener('touchmove', () => clearTimeout(pressTimer));
    bubble.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openMenu(e.clientX, e.clientY);
    });

    row.appendChild(bubble);
    el.messagesList.appendChild(row);
  });
  el.chatContainer.scrollTop = el.chatContainer.scrollHeight;
}

function updateLastAIBubble(text) {
  const bubbles = el.messagesList.querySelectorAll('.msg-row.ai .msg-bubble');
  if (bubbles.length) {
    bubbles[bubbles.length - 1].textContent = text;
    el.chatContainer.scrollTop = el.chatContainer.scrollHeight;
  }
}

function saveCurrentSession(firstTitle) {
  if (!STATE.activeSessionId) {
    STATE.activeSessionId = Date.now();
    STATE.sessions.unshift({ id: STATE.activeSessionId, title: firstTitle, messages: STATE.messages });
  } else {
    const s = STATE.sessions.find(item => item.id === STATE.activeSessionId);
    if (s) s.messages = STATE.messages;
  }
  renderHistory();
}

function renderHistory() {
  el.historyList.innerHTML = '';
  STATE.sessions.forEach(session => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.textContent = session.title;
    item.onclick = () => {
      STATE.activeSessionId = session.id;
      STATE.messages = [...session.messages];
      el.welcomeView.classList.add('hidden');
      renderMessages();
      closeSidebar();
    };
    el.historyList.appendChild(item);
  });
}

function startCooldownTicker() {
  setInterval(() => {
    if (STATE.role === 'dev') {
      el.cooldownDisplay.textContent = 'Unlimited (Dev)';
      return;
    }
    const diff = STATE.cooldownEnd - Date.now();
    if (diff <= 0) {
      el.cooldownDisplay.textContent = 'Siap Digunakan';
    } else {
      const hrs = String(Math.floor(diff / 3600000)).padStart(2, '0');
      const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
      el.cooldownDisplay.textContent = `⏳ ${hrs}:${mins}:${secs}`;
    }
  }, 1000);
}

function closeSidebar() {
  el.sidebar.classList.remove('open');
  el.sidebarBackdrop.classList.add('hidden');
}

function bindEvents() {
  el.tabLogin.onclick = () => switchAuthMode('login');
  el.tabRegister.onclick = () => switchAuthMode('register');
  el.authForm.onsubmit = handleAuthSubmit;
  document.getElementById('btn-logout').onclick = handleLogout;
  document.getElementById('btn-banned-logout').onclick = handleLogout;

  el.islandTrigger.onclick = () => {
    if (STATE.isGenerating) return;
    const isExpanded = el.dynamicIsland.getAttribute('data-state') === 'expanded';
    el.dynamicIsland.setAttribute('data-state', isExpanded ? 'idle' : 'expanded');
  };

  document.querySelectorAll('.model-option').forEach(opt => {
    opt.onclick = () => {
      const tier = opt.dataset.tier;
      const model = opt.dataset.model;
      if (tier === 'pro' && STATE.role === 'member') {
        el.dynamicIsland.setAttribute('data-state', 'idle');
        document.getElementById('upgrade-modal').classList.remove('hidden');
        return;
      }
      document.querySelectorAll('.model-option').forEach(o => o.classList.remove('active'));
      opt.classList.add('active');
      STATE.activeModel = model;
      el.islandTitle.textContent = model;
      el.dynamicIsland.setAttribute('data-state', 'idle');
    };
  });

  document.querySelectorAll('.q-card').forEach(card => {
    card.onclick = () => sendMessage(card.dataset.prompt);
  });

  el.btnSendStop.onclick = () => {
    if (STATE.isGenerating) stopGeneration(false);
    else sendMessage();
  };

  el.chatInput.addEventListener('input', () => {
    el.chatInput.style.height = 'auto';
    el.chatInput.style.height = `${Math.min(el.chatInput.scrollHeight, 120)}px`;
  });

  el.chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  document.getElementById('btn-new-chat').onclick = () => {
    if (STATE.isGenerating) stopGeneration(false);
    STATE.messages = [];
    STATE.activeSessionId = null;
    el.messagesList.innerHTML = '';
    el.welcomeView.classList.remove('hidden');
  };

  el.contextMenu.querySelectorAll('button').forEach(btn => {
    btn.onclick = () => {
      const idx = STATE.selectedMsgIndex;
      const msg = STATE.messages[idx];
      el.contextMenu.classList.add('hidden');
      if (!msg) return;

      const action = btn.dataset.action;
      if (action === 'copy') {
        navigator.clipboard?.writeText(msg.text);
        notifyIsland('✓ Tersalin');
      } else if (action === 'delete') {
        STATE.messages.splice(idx, 1);
        renderMessages();
        if (STATE.messages.length === 0) el.welcomeView.classList.remove('hidden');
      } else if (action === 'edit') {
        el.chatInput.value = msg.text;
        el.chatInput.focus();
        STATE.messages.splice(idx);
        renderMessages();
      } else if (action === 'regenerate') {
        const targetUserMsg = msg.role === 'user' ? msg.text : STATE.messages[idx - 1]?.text;
        if (targetUserMsg) {
          STATE.messages.splice(msg.role === 'user' ? idx + 1 : idx);
          renderMessages();
          startAIResponse(targetUserMsg);
        }
      }
    };
  });

  document.addEventListener('click', (e) => {
    if (!el.contextMenu.contains(e.target)) el.contextMenu.classList.add('hidden');
    if (!el.dynamicIsland.contains(e.target) && el.dynamicIsland.getAttribute('data-state') === 'expanded') {
      el.dynamicIsland.setAttribute('data-state', 'idle');
    }
  });

  document.getElementById('btn-open-sidebar').onclick = () => {
    el.sidebar.classList.add('open');
    el.sidebarBackdrop.classList.remove('hidden');
  };
  document.getElementById('btn-close-sidebar').onclick = closeSidebar;
  el.sidebarBackdrop.onclick = closeSidebar;

  el.animSlider.oninput = (e) => {
    const val = parseFloat(e.target.value);
    STATE.animScale = val;
    document.body.setAttribute('data-anim-scale', String(val));
    el.animLabel.textContent = `${val.toFixed(2).replace(/\.00$/, '.0')}x`;
    localStorage.setItem('nova_anim_scale', String(val));
  };

  el.customPromptInput.oninput = (e) => {
    STATE.customPrompt = e.target.value;
    localStorage.setItem('nova_custom_prompt', STATE.customPrompt);
  };

  document.getElementById('btn-open-upgrade').onclick = () => {
    closeSidebar();
    document.getElementById('upgrade-modal').classList.remove('hidden');
  };

  document.getElementById('btn-copy-gopay').onclick = () => {
    const num = document.getElementById('gopay-number').textContent;
    navigator.clipboard?.writeText(num);
    notifyIsland('✓ Nomor GoPay Tersalin');
  };

  document.getElementById('btn-redeem-submit').onclick = () => {
    const code = document.getElementById('redeem-code-input').value.trim().toUpperCase();
    if (STATE.redeemCodes.has(code)) {
      STATE.redeemCodes.delete(code);
      STATE.role = 'pro';
      STATE.proExpiry = Date.now() + 30 * 24 * 60 * 60 * 1000;
      updateRoleUI();
      document.getElementById('upgrade-modal').classList.add('hidden');
      notifyIsland('✦ Nova Pro Aktif (30 Hari)');
    } else {
      notifyIsland('✕ Kode Tidak Valid');
    }
  };

  document.getElementById('btn-open-godmode').onclick = () => {
    closeSidebar();
    document.getElementById('godmode-modal').classList.remove('hidden');
  };

  document.getElementById('btn-gen-code').onclick = () => {
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const rand2 = Math.random().toString(36).substring(2, 6).toUpperCase();
    const newCode = `NOVA-${rand}-${rand2}`;
    STATE.redeemCodes.add(newCode);
    document.getElementById('generated-code-output').textContent = newCode;
    navigator.clipboard?.writeText(newCode);
    notifyIsland('✓ Kode Dibuat & Tersalin');
  };

  document.getElementById('btn-toggle-ban').onclick = () => {
    const target = document.getElementById('ban-target-input').value.trim().toLowerCase();
    if (!target) return;
    if (STATE.bannedList.has(target)) {
      STATE.bannedList.delete(target);
      notifyIsland(`✓ Unban: ${target}`);
    } else {
      STATE.bannedList.add(target);
      notifyIsland(`✕ Banned: ${target}`);
    }
    localStorage.setItem('nova_banned_users', JSON.stringify([...STATE.bannedList]));
  };

  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.onclick = () => document.getElementById(btn.dataset.close).classList.add('hidden');
  });
}

init();