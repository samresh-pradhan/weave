import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { query } from '../db/client';
import { syncXBookmarks } from '../services/sync';

const router = Router();

// ─── X OAuth 2.0 (PKCE) ──────────────────────────────────────────────────────

// GET /oauth/x/authorize — returns the X auth URL for the client to open
router.get('/x/authorize', requireAuth, (req: AuthRequest, res: Response) => {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.X_CLIENT_ID!,
    redirect_uri: process.env.X_REDIRECT_URI!,
    scope: 'bookmark.read tweet.read users.read offline.access',
    state: req.user!.userId,
    code_challenge: 'challenge', // In production: generate PKCE code challenge
    code_challenge_method: 'plain',
  });
  res.json({ url: `https://twitter.com/i/oauth2/authorize?${params}` });
});

// GET /oauth/x/callback — X redirects here with ?code=...&state=userId
router.get('/x/callback', async (req: AuthRequest, res: Response) => {
  const { code, state: userId } = req.query as { code: string; state: string };
  if (!code || !userId) {
    return res.status(400).json({ error: 'Missing code or state' });
  }

  try {
    // Exchange code for tokens
    const tokenResp = await fetch('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(
          `${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`
        ).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: process.env.X_REDIRECT_URI!,
        code_verifier: 'challenge',
      }),
    });

    if (!tokenResp.ok) throw new Error(`X token exchange failed: ${tokenResp.status}`);
    const tokens = await tokenResp.json() as any;

    // Fetch X user info
    const meResp = await fetch('https://api.twitter.com/2/users/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const meData = await meResp.json() as any;

    // Upsert oauth token
    await query(
      `INSERT INTO oauth_tokens (user_id, platform, access_token, refresh_token, platform_user_id, platform_username)
       VALUES ($1, 'x', $2, $3, $4, $5)
       ON CONFLICT (user_id, platform) DO UPDATE
       SET access_token = $2, refresh_token = $3, platform_user_id = $4, platform_username = $5, updated_at = NOW()`,
      [userId, tokens.access_token, tokens.refresh_token, meData.data?.id, meData.data?.username]
    );

    // Trigger initial sync
    syncXBookmarks(userId, tokens.access_token).catch(console.error);

    // Redirect back to app
    res.redirect(`${process.env.FRONTEND_URL}/connected?platform=x&status=success`);
  } catch (err) {
    console.error('[oauth:x]', err);
    res.redirect(`${process.env.FRONTEND_URL}/connected?platform=x&status=error`);
  }
});

// ─── Google OAuth ─────────────────────────────────────────────────────────────

router.get('/google/authorize', requireAuth, (req: AuthRequest, res: Response) => {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    scope: 'https://www.googleapis.com/auth/bookmarks email profile',
    state: req.user!.userId,
    access_type: 'offline',
    prompt: 'consent',
  });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
});

router.get('/google/callback', async (req: AuthRequest, res: Response) => {
  const { code, state: userId } = req.query as { code: string; state: string };
  if (!code || !userId) return res.status(400).json({ error: 'Missing code or state' });

  try {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResp.ok) throw new Error('Google token exchange failed');
    const tokens = await tokenResp.json() as any;

    // Get user info
    const meResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const me = await meResp.json() as any;

    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

    await query(
      `INSERT INTO oauth_tokens (user_id, platform, access_token, refresh_token, token_expires_at, platform_user_id, platform_username)
       VALUES ($1, 'google', $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, platform) DO UPDATE
       SET access_token = $2, refresh_token = $3, token_expires_at = $4, updated_at = NOW()`,
      [userId, tokens.access_token, tokens.refresh_token, expiresAt, me.id, me.email]
    );

    res.redirect(`${process.env.FRONTEND_URL}/connected?platform=google&status=success`);
  } catch (err) {
    console.error('[oauth:google]', err);
    res.redirect(`${process.env.FRONTEND_URL}/connected?platform=google&status=error`);
  }
});

// GET /oauth/connections — list connected accounts for current user
router.get('/connections', requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await query(
    `SELECT platform, platform_username, last_synced_at, created_at
     FROM oauth_tokens WHERE user_id = $1`,
    [req.user!.userId]
  );
  res.json(result.rows);
});

// DELETE /oauth/:platform — disconnect an account
router.delete('/:platform', requireAuth, async (req: AuthRequest, res: Response) => {
  await query(
    `DELETE FROM oauth_tokens WHERE user_id = $1 AND platform = $2`,
    [req.user!.userId, req.params.platform]
  );
  res.json({ success: true });
});

export default router;
