import { query } from '../db/client';
import { enrichmentQueue } from '../workers/enrichment.worker';
import cron from 'node-cron';

// ─── X (Twitter) Sync ─────────────────────────────────────────────────────────

export async function syncXBookmarks(userId: string, accessToken: string) {
  try {
    // Fetch bookmarks from X API v2
    const resp = await fetch(
      'https://api.twitter.com/2/users/me/bookmarks?tweet.fields=text,created_at,author_id,entities&expansions=author_id&user.fields=name,username&max_results=100',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!resp.ok) {
      throw new Error(`X API error: ${resp.status}`);
    }

    const data = await resp.json() as any;
    const tweets = data.data || [];
    const users = data.includes?.users || [];
    const userMap: Record<string, string> = {};
    for (const u of users) userMap[u.id] = u.username;

    let added = 0;
    for (const tweet of tweets) {
      const url = `https://x.com/${userMap[tweet.author_id] || 'i'}/status/${tweet.id}`;
      const existing = await query(
        `SELECT id FROM bookmarks WHERE user_id = $1 AND external_id = $2 AND source_platform = 'x'`,
        [userId, tweet.id]
      );
      if (existing.rows.length > 0) continue;

      const result = await query<{ id: string }>(
        `INSERT INTO bookmarks (user_id, url, title, source_platform, external_id, raw_content, status)
         VALUES ($1, $2, $3, 'x', $4, $5, 'inbox')
         ON CONFLICT (user_id, url, source_platform) DO NOTHING
         RETURNING id`,
        [userId, url, `Tweet by @${userMap[tweet.author_id] || 'unknown'}`, tweet.id, tweet.text]
      );

      if (result.rows[0]) {
        await enrichmentQueue.add('enrich', {
          bookmarkId: result.rows[0].id,
          url,
          userId,
        });
        added++;
      }
    }

    // Update last_synced_at
    await query(
      `UPDATE oauth_tokens SET last_synced_at = NOW() WHERE user_id = $1 AND platform = 'x'`,
      [userId]
    );

    return { added, total: tweets.length };
  } catch (err) {
    console.error('[sync:x] Error:', err);
    throw err;
  }
}

// ─── Google (Chrome) Bookmark Sync ───────────────────────────────────────────
// Chrome local bookmarks are synced via the browser extension.
// This handles Google Bookmarks via the API.

export async function syncGoogleBookmarks(userId: string, accessToken: string) {
  try {
    // Google Bookmarks API (legacy but functional)
    const resp = await fetch(
      'https://www.google.com/bookmarks/bookmarks.html?output=xml',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    // Note: Chrome's local bookmarks come from the extension, not this API.
    // This endpoint is a placeholder — local bookmarks arrive via POST /bookmarks/batch
    console.log(`[sync:google] Status ${resp.status} for user ${userId}`);

    await query(
      `UPDATE oauth_tokens SET last_synced_at = NOW() WHERE user_id = $1 AND platform = 'google'`,
      [userId]
    );

    return { added: 0, total: 0 };
  } catch (err) {
    console.error('[sync:google] Error:', err);
    throw err;
  }
}

// ─── Scheduled Sync (runs every 3 hours) ─────────────────────────────────────

export function startSyncScheduler() {
  cron.schedule('0 */3 * * *', async () => {
    console.log('[sync] Running scheduled sync for all users...');
    try {
      const tokens = await query<{
        user_id: string;
        platform: string;
        access_token: string;
      }>(`SELECT user_id, platform, access_token FROM oauth_tokens WHERE token_expires_at > NOW() OR token_expires_at IS NULL`);

      for (const token of tokens.rows) {
        if (token.platform === 'x') {
          await syncXBookmarks(token.user_id, token.access_token).catch(console.error);
        } else if (token.platform === 'google') {
          await syncGoogleBookmarks(token.user_id, token.access_token).catch(console.error);
        }
      }
    } catch (err) {
      console.error('[sync] Scheduler error:', err);
    }
  });

  console.log('✅ Sync scheduler started (every 3 hours)');
}
