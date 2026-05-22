import { Worker, Queue, Job } from 'bullmq';
import redis from '../utils/redis';
import { fetchPageContent } from '../services/fetcher';
import { summarise, autoTag, generateEmbedding } from '../services/ai';
import { query } from '../db/client';
import { EnrichmentJobData } from '../types';

export const enrichmentQueue = new Queue<EnrichmentJobData>('enrichment', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  },
});

async function processEnrichment(job: Job<EnrichmentJobData>) {
  const { bookmarkId, url, userId } = job.data;
  console.log(`[enrichment] Processing bookmark ${bookmarkId}`);

  // 1. Fetch content
  await job.updateProgress(10);
  const content = await fetchPageContent(url);

  // Update title and raw content if we got them
  if (content.title && content.title !== url) {
    await query(
      `UPDATE bookmarks SET title = $1, raw_content = $2, image_url = $3, author = $4 WHERE id = $5`,
      [content.title, content.text, content.imageUrl, content.author, bookmarkId]
    );
  }

  // 2. Summarise
  await job.updateProgress(30);
  const summary = await summarise(content.title, content.text);

  // 3. Auto-tag
  await job.updateProgress(50);
  const { tags, entities } = await autoTag(content.title, summary);

  // 4. Generate embedding
  await job.updateProgress(70);
  const embeddingInput = `${content.title} ${summary} ${tags.join(' ')}`;
  const embedding = await generateEmbedding(embeddingInput);
  const embeddingStr = `[${embedding.join(',')}]`;

  // 5. Save enrichment to DB
  await job.updateProgress(85);
  await query(
    `UPDATE bookmarks
     SET summary = $1, tags = $2, key_entities = $3, embedding = $4, enriched_at = NOW()
     WHERE id = $5`,
    [summary, tags, entities, embeddingStr, bookmarkId]
  );

  // 6. Find and save related bookmarks (top 5 by cosine similarity)
  await job.updateProgress(95);
  const relatedResult = await query<{ id: string; similarity: number }>(
    `SELECT id, 1 - (embedding <=> $1::vector) AS similarity
     FROM bookmarks
     WHERE user_id = $2
       AND id != $3
       AND embedding IS NOT NULL
     ORDER BY embedding <=> $1::vector
     LIMIT 5`,
    [embeddingStr, userId, bookmarkId]
  );

  if (relatedResult.rows.length > 0) {
    // Upsert related links
    for (const related of relatedResult.rows) {
      await query(
        `INSERT INTO related_bookmarks (bookmark_id, related_id, similarity_score)
         VALUES ($1, $2, $3)
         ON CONFLICT (bookmark_id, related_id) DO UPDATE SET similarity_score = $3`,
        [bookmarkId, related.id, related.similarity]
      );
    }
  }

  await job.updateProgress(100);
  console.log(`[enrichment] ✅ Done: ${bookmarkId} — tags: ${tags.join(', ')}`);

  return { bookmarkId, tags, summary: summary.substring(0, 100) };
}

export function startEnrichmentWorker() {
  const worker = new Worker<EnrichmentJobData>('enrichment', processEnrichment, {
    connection: redis,
    concurrency: 3,
  });

  worker.on('completed', (job) =>
    console.log(`[worker] Job ${job.id} completed`)
  );
  worker.on('failed', (job, err) =>
    console.error(`[worker] Job ${job?.id} failed:`, err.message)
  );

  console.log('✅ Enrichment worker started (concurrency: 3)');
  return worker;
}
