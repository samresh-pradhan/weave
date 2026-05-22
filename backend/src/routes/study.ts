import { Router, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { query } from '../db/client';
import { generateFlashcards, synthesiseTopic } from '../services/ai';
import { z } from 'zod';

const router = Router();

// GET /study/suggestions — topics ready for a study session (8+ bookmarks, not studied in 30 days)
router.get('/suggestions', requireAuth, async (req: AuthRequest, res: Response) => {
  const userId = req.user!.userId;

  const result = await query<{ tag: string; count: string; last_session: Date | null }>(
    `SELECT
       unnest(b.tags) as tag,
       COUNT(*) as count,
       MAX(ss.started_at) as last_session
     FROM bookmarks b
     LEFT JOIN study_sessions ss ON ss.user_id = $1 AND ss.topic = unnest(b.tags)
     WHERE b.user_id = $1 AND b.status IN ('inbox', 'library') AND b.summary IS NOT NULL
     GROUP BY tag
     HAVING COUNT(*) >= 8
       AND (MAX(ss.started_at) IS NULL OR MAX(ss.started_at) < NOW() - INTERVAL '30 days')
     ORDER BY count DESC
     LIMIT 5`,
    [userId]
  );

  res.json(result.rows.map(r => ({
    topic: r.tag,
    bookmark_count: parseInt(r.count),
    last_session: r.last_session,
  })));
});

// POST /study/flashcards — generate ephemeral flashcards for a topic
router.post('/flashcards', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({ topic: z.string().min(1) });
  const { topic } = schema.parse(req.body);
  const userId = req.user!.userId;

  // Fetch up to 12 bookmarks with summaries for this topic
  const bmsResult = await query<{ id: string; title: string; summary: string; url: string }>(
    `SELECT id, title, summary, url
     FROM bookmarks
     WHERE user_id = $1 AND $2 = ANY(tags) AND summary IS NOT NULL
     ORDER BY saved_at DESC
     LIMIT 12`,
    [userId, topic]
  );

  if (bmsResult.rows.length < 3) {
    return res.status(400).json({ error: `Not enough bookmarks on "${topic}" to generate cards` });
  }

  const bookmarkIds = bmsResult.rows.map(b => b.id);
  const flashcards = await generateFlashcards(topic, bmsResult.rows);

  // Log the session (ephemeral — we don't store the cards, just the metadata)
  await query(
    `INSERT INTO study_sessions (user_id, topic, bookmark_ids, cards_generated)
     VALUES ($1, $2, $3, $4)`,
    [userId, topic, bookmarkIds, flashcards.length]
  );

  // Cards are returned to client but NOT persisted
  res.json({ topic, cards: flashcards, bookmark_count: bmsResult.rows.length });
});

// POST /study/synthesise — generate a synthesis note for a topic
router.post('/synthesise', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    topic: z.string().min(1),
    pin: z.boolean().default(false), // if true, save to synthesis_notes
  });
  const { topic, pin } = schema.parse(req.body);
  const userId = req.user!.userId;

  const bmsResult = await query<{ id: string; title: string; summary: string; url: string }>(
    `SELECT id, title, summary, url
     FROM bookmarks
     WHERE user_id = $1 AND $2 = ANY(tags) AND summary IS NOT NULL
     ORDER BY saved_at DESC
     LIMIT 15`,
    [userId, topic]
  );

  if (bmsResult.rows.length < 2) {
    return res.status(400).json({ error: `Not enough bookmarks on "${topic}" to synthesise` });
  }

  const content = await synthesiseTopic(topic, bmsResult.rows);
  const bookmarkIds = bmsResult.rows.map(b => b.id);

  let noteId: string | null = null;
  if (pin) {
    const noteResult = await query<{ id: string }>(
      `INSERT INTO synthesis_notes (user_id, topic, content, source_bookmark_ids)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [userId, topic, content, bookmarkIds]
    );
    noteId = noteResult.rows[0].id;
  }

  res.json({
    topic,
    content,
    source_count: bmsResult.rows.length,
    pinned: pin,
    note_id: noteId,
  });
});

// GET /study/notes — list pinned synthesis notes
router.get('/notes', requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await query(
    `SELECT id, topic, content, source_bookmark_ids, created_at
     FROM synthesis_notes WHERE user_id = $1 ORDER BY created_at DESC`,
    [req.user!.userId]
  );
  res.json(result.rows);
});

// DELETE /study/notes/:id
router.delete('/notes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  await query(`DELETE FROM synthesis_notes WHERE id = $1 AND user_id = $2`, [
    req.params.id,
    req.user!.userId,
  ]);
  res.json({ success: true });
});

export default router;
