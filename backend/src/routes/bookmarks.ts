import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { query } from '../db/client';
import { enrichmentQueue } from '../workers/enrichment.worker';
import { generateEmbedding } from '../services/ai';
import { z } from 'zod';

const router = Router();

// POST /bookmarks — add a single bookmark manually
router.post('/', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    url: z.string().url(),
    title: z.string().optional(),
    source_platform: z.enum(['chrome', 'x', 'instagram', 'youtube', 'manual']).default('manual'),
    external_id: z.string().optional(),
    saved_at: z.string().optional(),
  });

  try {
    const data = schema.parse(req.body);
    const userId = req.user!.userId;

    const result = await query<{ id: string }>(
      `INSERT INTO bookmarks (user_id, url, title, source_platform, external_id, saved_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, url, source_platform) DO NOTHING
       RETURNING id`,
      [userId, data.url, data.title, data.source_platform, data.external_id,
       data.saved_at ? new Date(data.saved_at) : new Date()]
    );

    if (!result.rows[0]) {
      return res.status(409).json({ error: 'Bookmark already exists' });
    }

    const bookmarkId = result.rows[0].id;
    await enrichmentQueue.add('enrich', { bookmarkId, url: data.url, userId });

    res.status(201).json({ id: bookmarkId, message: 'Bookmark saved, enrichment queued' });
  } catch (err: any) {
    if (err.name === 'ZodError') return res.status(400).json({ error: err.errors });
    res.status(500).json({ error: 'Failed to save bookmark' });
  }
});

// POST /bookmarks/batch — bulk import from Chrome extension
router.post('/batch', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    bookmarks: z.array(z.object({
      url: z.string().url(),
      title: z.string().optional(),
      saved_at: z.string().optional(),
    })).max(500),
  });

  try {
    const { bookmarks } = schema.parse(req.body);
    const userId = req.user!.userId;
    let added = 0;

    for (const bm of bookmarks) {
      const result = await query<{ id: string }>(
        `INSERT INTO bookmarks (user_id, url, title, source_platform, saved_at)
         VALUES ($1, $2, $3, 'chrome', $4)
         ON CONFLICT (user_id, url, source_platform) DO NOTHING
         RETURNING id`,
        [userId, bm.url, bm.title, bm.saved_at ? new Date(bm.saved_at) : new Date()]
      );

      if (result.rows[0]) {
        await enrichmentQueue.add('enrich', {
          bookmarkId: result.rows[0].id,
          url: bm.url,
          userId,
        }, { delay: added * 200 }); // stagger to avoid rate limits
        added++;
      }
    }

    res.json({ added, total: bookmarks.length });
  } catch (err: any) {
    if (err.name === 'ZodError') return res.status(400).json({ error: err.errors });
    res.status(500).json({ error: 'Batch import failed' });
  }
});

// GET /bookmarks — list bookmarks (paginated, filterable)
router.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  const {
    status = 'inbox',
    page = '1',
    limit = '20',
    tag,
    platform,
  } = req.query as Record<string, string>;

  const offset = (parseInt(page) - 1) * parseInt(limit);
  const userId = req.user!.userId;

  let whereClause = `WHERE user_id = $1 AND status = $2`;
  const params: any[] = [userId, status];
  let paramIdx = 3;

  if (tag) {
    whereClause += ` AND $${paramIdx} = ANY(tags)`;
    params.push(tag);
    paramIdx++;
  }
  if (platform) {
    whereClause += ` AND source_platform = $${paramIdx}`;
    params.push(platform);
    paramIdx++;
  }

  const [bookmarks, countResult] = await Promise.all([
    query(
      `SELECT id, url, title, source_platform, summary, tags, key_entities,
              image_url, author, status, is_read, is_pinned, saved_at, enriched_at
       FROM bookmarks ${whereClause}
       ORDER BY saved_at DESC
       LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
      [...params, parseInt(limit), offset]
    ),
    query(`SELECT COUNT(*) as total FROM bookmarks ${whereClause}`, params),
  ]);

  res.json({
    bookmarks: bookmarks.rows,
    total: parseInt(countResult.rows[0].total),
    page: parseInt(page),
    limit: parseInt(limit),
  });
});

// GET /bookmarks/topics — get topic clusters for Library view
router.get('/topics', requireAuth, async (req: AuthRequest, res: Response) => {
  const userId = req.user!.userId;
  const { status = 'inbox,library' } = req.query as { status?: string };
  const statuses = status.split(',');

  // Unnest tags and group to form topic clusters
  const result = await query<{ tag: string; count: string; last_saved: Date }>(
    `SELECT unnest(tags) as tag, COUNT(*) as count, MAX(saved_at) as last_saved
     FROM bookmarks
     WHERE user_id = $1 AND status = ANY($2::text[])
     GROUP BY tag
     ORDER BY count DESC
     LIMIT 30`,
    [userId, statuses]
  );

  res.json(result.rows.map(r => ({
    tag: r.tag,
    count: parseInt(r.count),
    last_saved: r.last_saved,
  })));
});

// GET /bookmarks/:id — get single bookmark with related
router.get('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const userId = req.user!.userId;

  const [bmResult, relatedResult] = await Promise.all([
    query(
      `UPDATE bookmarks SET last_accessed_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [req.params.id, userId]
    ),
    query(
      `SELECT b.id, b.url, b.title, b.source_platform, b.summary, b.tags,
              b.image_url, b.author, rb.similarity_score
       FROM related_bookmarks rb
       JOIN bookmarks b ON b.id = rb.related_id
       WHERE rb.bookmark_id = $1
       ORDER BY rb.similarity_score DESC
       LIMIT 5`,
      [req.params.id]
    ),
  ]);

  if (!bmResult.rows[0]) return res.status(404).json({ error: 'Not found' });

  res.json({ ...bmResult.rows[0], related: relatedResult.rows });
});

// PATCH /bookmarks/:id — update status, is_read, is_pinned
router.patch('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    status: z.enum(['inbox', 'library', 'archived']).optional(),
    is_read: z.boolean().optional(),
    is_pinned: z.boolean().optional(),
  });
  const updates = schema.parse(req.body);
  const setClauses: string[] = ['updated_at = NOW()'];
  const params: any[] = [];
  let idx = 1;

  for (const [key, val] of Object.entries(updates)) {
    if (val !== undefined) {
      setClauses.push(`${key} = $${idx++}`);
      params.push(val);
    }
  }
  params.push(req.params.id, req.user!.userId);

  const result = await query(
    `UPDATE bookmarks SET ${setClauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING id, status, is_read, is_pinned`,
    params
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
});

// DELETE /bookmarks/:id
router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  await query(`DELETE FROM bookmarks WHERE id = $1 AND user_id = $2`, [
    req.params.id,
    req.user!.userId,
  ]);
  res.json({ success: true });
});

// GET /bookmarks/search?q=...  semantic + keyword search
router.get('/search', requireAuth, async (req: AuthRequest, res: Response) => {
  const { q } = req.query as { q: string };
  if (!q?.trim()) return res.status(400).json({ error: 'Missing query' });

  const userId = req.user!.userId;

  // Generate query embedding for semantic search
  let semanticResults: any[] = [];
  try {
    const embedding = await generateEmbedding(q);
    const embeddingStr = `[${embedding.join(',')}]`;
    const semResult = await query(
      `SELECT id, url, title, source_platform, summary, tags, image_url, saved_at,
              1 - (embedding <=> $1::vector) AS score
       FROM bookmarks
       WHERE user_id = $2 AND embedding IS NOT NULL
       ORDER BY embedding <=> $1::vector
       LIMIT 10`,
      [embeddingStr, userId]
    );
    semanticResults = semResult.rows;
  } catch (err) {
    console.error('Semantic search failed:', err);
  }

  // Keyword fallback (full text search on title + summary + tags)
  const kwResult = await query(
    `SELECT id, url, title, source_platform, summary, tags, image_url, saved_at, 0.5 AS score
     FROM bookmarks
     WHERE user_id = $1
       AND (title ILIKE $2 OR summary ILIKE $2 OR $3 = ANY(tags))
     LIMIT 10`,
    [userId, `%${q}%`, q.toLowerCase()]
  );

  // Merge results, dedupe by id, sort by score
  const seen = new Set<string>();
  const merged = [...semanticResults, ...kwResult.rows]
    .filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return true; })
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);

  res.json(merged);
});

export default router;
