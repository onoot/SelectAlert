import { pool } from '../database/pgClient.js';
import type { UserId, NotificationType, Channel, PreferenceEntry, QuietHours } from '../../domain/types.js';

export async function findByUserId(userId: UserId): Promise<PreferenceEntry[]> {
  const result = await pool.query<{
    notification_type: string;
    channel: string;
    enabled: boolean;
  }>(
    'SELECT notification_type, channel, enabled FROM user_preferences WHERE user_id = $1',
    [userId]
  );
  return result.rows.map((r) => ({
    notificationType: r.notification_type as NotificationType,
    channel: r.channel as Channel,
    enabled: r.enabled,
  }));
}

export async function upsert(
  userId: UserId,
  notificationType: NotificationType,
  channel: Channel,
  enabled: boolean
): Promise<void> {
  await pool.query(
    `INSERT INTO user_preferences (user_id, notification_type, channel, enabled, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (user_id, notification_type, channel)
     DO UPDATE SET enabled = $4, updated_at = NOW()`,
    [userId, notificationType, channel, enabled]
  );
}

export async function upsertBatch(
  userId: UserId,
  entries: PreferenceEntry[]
): Promise<void> {
  if (entries.length === 0) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const e of entries) {
      await client.query(
        `INSERT INTO user_preferences (user_id, notification_type, channel, enabled, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id, notification_type, channel)
         DO UPDATE SET enabled = $4, updated_at = NOW()`,
        [userId, e.notificationType, e.channel, e.enabled]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function findQuietHours(userId: UserId): Promise<QuietHours | null> {
  const result = await pool.query<{
    start_time: string;
    end_time: string;
    timezone: string;
  }>('SELECT start_time, end_time, timezone FROM quiet_hours WHERE user_id = $1', [userId]);
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  return {
    start: row.start_time.slice(0, 5),
    end: row.end_time.slice(0, 5),
    timezone: row.timezone,
  };
}

export async function upsertQuietHours(
  userId: UserId,
  quietHours: QuietHours
): Promise<void> {
  await pool.query(
    `INSERT INTO quiet_hours (user_id, start_time, end_time, timezone)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id)
     DO UPDATE SET start_time = $2, end_time = $3, timezone = $4`,
    [userId, quietHours.start, quietHours.end, quietHours.timezone]
  );
}
