const API_BASE = 'http://localhost:3000';

const statusEl = document.getElementById('status-msg');
const loggedIn = document.getElementById('logged-in');
const loggedOut = document.getElementById('logged-out');
const lastSyncEl = document.getElementById('last-sync');

function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className = `status ${type}`;
}

async function checkLoginState() {
  const result = await chrome.storage.local.get(['weave_token', 'lastSyncedAt']);
  if (result.weave_token) {
    loggedOut.style.display = 'none';
    loggedIn.style.display = 'block';
    setStatus('Connected ✓', 'connected');
    if (result.lastSyncedAt) {
      const d = new Date(result.lastSyncedAt);
      lastSyncEl.textContent = `Last synced: ${d.toLocaleString()}`;
    }
  } else {
    loggedOut.style.display = 'block';
    loggedIn.style.display = 'none';
  }
}

document.getElementById('login-btn').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  if (!email || !password) return setStatus('Please enter email and password', 'error');

  setStatus('Connecting...', '');
  try {
    const resp = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await resp.json();

    if (!resp.ok) {
      return setStatus(data.error || 'Login failed', 'error');
    }

    chrome.runtime.sendMessage({ type: 'SAVE_TOKEN', token: data.token }, () => {
      setStatus('Connected! Syncing bookmarks...', 'connected');
      checkLoginState();
    });
  } catch {
    setStatus('Could not reach Weave server', 'error');
  }
});

document.getElementById('sync-btn')?.addEventListener('click', () => {
  setStatus('Syncing...', '');
  chrome.runtime.sendMessage({ type: 'SYNC_NOW' }, () => {
    setStatus('Sync triggered ✓', 'connected');
  });
});

document.getElementById('logout-btn')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'LOGOUT' }, () => {
    setStatus('Disconnected', '');
    checkLoginState();
  });
});

checkLoginState();
