import cron from 'node-cron';
import { query } from '../db/client';

/**
 * Auto-archive decay rules:
 *  inbox   → archived  after 6 months with no interaction
 *  library → archived  after 12 months with no interaction
 */
export function startDecayWorker() {
  // Runs daily at 2am
  cron.schedule('0 2 * * *', async () => {
    console.log('[decay] Running auto-archive job...');

    try {
      // Inbox → archived after 6 months
      const inboxResult = await query(
        `UPDATE bookmarks
         SET status = 'archived', archived_at = NOW()
         WHERE status = 'inbox'
           AND (last_accessed_at IS NULL OR last_accessed_at < NOW() - INTERVAL '6 months')
           AND saved_at < NOW() - INTERVAL '6 months'`
      );
      console.log(`[decay] Archived ${inboxResult.rowCount} inbox bookmarks`);

      // Library → archived after 12 months
      const libraryResult = await query(
        `UPDATE bookmarks
         SET status = 'archived', archived_at = NOW()
         WHERE status = 'library'
           AND (last_accessed_at IS NULL OR last_accessed_at < NOW() - INTERVAL '12 months')
           AND saved_at < NOW() - INTERVAL '12 months'`
      );
      console.log(`[decay] Archived ${libraryResult.rowCount} library bookmarks`);
    } catch (err) {
      console.error('[decay] Error in decay job:', err);
    }
  });

  console.log('✅ Decay worker started (runs daily at 2am)');
}
