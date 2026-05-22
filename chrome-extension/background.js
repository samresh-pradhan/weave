const API_BASE = 'http://localhost:3000'; // Change to https://api.weave.app in production

// ─── Alarm: sync every 3 hours ────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('sync-bookmarks', { periodInMinutes: 180 });
  console.log('[Weave] Extension installed. Sync alarm set.');
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'sync-bookmarks') {
    syncBookmarks();
  }
});

// ─── Listen for new bookmarks in real-time ────────────────────────────────────
chrome.bookmarks.onCreated.addListener(async (id, bookmark) => {
  if (!bookmark.url) return; // folder, skip
  const token = await getToken();
  if (!token) return;

  try {
    await fetch(`${API_BASE}/bookmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        url: bookmark.url,
        title: bookmark.title,
        source_platform: 'chrome',
        saved_at: new Date().toISOString(),
      }),
    });
    console.log('[Weave] New bookmark synced:', bookmark.title);
  } catch (err) {
    console.error('[Weave] Failed to sync new bookmark:', err);
  }
});

// ─── Full sync: read all Chrome bookmarks and batch-upload ────────────────────
async function syncBookmarks() {
  const token = await getToken();
  if (!token) {
    console.log('[Weave] No token — skipping sync');
    return;
  }

  try {
    const tree = await chrome.bookmarks.getTree();
    const bookmarks = flattenBookmarks(tree);

    if (bookmarks.length === 0) return;

    // Batch in chunks of 100
    const chunks = chunkArray(bookmarks, 100);
    for (const chunk of chunks) {
      const resp = await fetch(`${API_BASE}/bookmarks/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bookmarks: chunk }),
      });

      if (!resp.ok) {
        console.error('[Weave] Batch sync error:', resp.status);
        break;
      }

      const data = await resp.json();
      console.log(`[Weave] Synced chunk: ${data.added} new / ${chunk.length} total`);
    }

    await chrome.storage.local.set({ lastSyncedAt: new Date().toISOString() });
    console.log('[Weave] Sync complete');
  } catch (err) {
    console.error('[Weave] Sync failed:', err);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function flattenBookmarks(nodes, results = []) {
  for (const node of nodes) {
    if (node.url) {
      results.push({
        url: node.url,
        title: node.title || node.url,
        saved_at: node.dateAdded ? new Date(node.dateAdded).toISOString() : new Date().toISOString(),
      });
    }
    if (node.children) flattenBookmarks(node.children, results);
  }
  return results;
}

function chunkArray(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}

async function getToken() {
  const result = await chrome.storage.local.get('weave_token');
  return result.weave_token || null;
}

// ─── Message listener (from popup) ───────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'SAVE_TOKEN') {
    chrome.storage.local.set({ weave_token: message.token }).then(() => {
      sendResponse({ success: true });
      syncBookmarks(); // Trigger immediate sync on login
    });
    return true;
  }
  if (message.type === 'SYNC_NOW') {
    syncBookmarks().then(() => sendResponse({ success: true }));
    return true;
  }
  if (message.type === 'LOGOUT') {
    chrome.storage.local.remove('weave_token').then(() => sendResponse({ success: true }));
    return true;
  }
});
