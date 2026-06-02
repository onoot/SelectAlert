import { pool } from '../database/pgClient.js';
import type { NotificationType, Channel, Region, GlobalPolicy } from '../../domain/types.js';

export async function findMatching(
  notificationType: NotificationType,
  channel: Channel,
  region: Region
): Promise<GlobalPolicy | null> {
  const result = await pool.query<{
    id: string;
    notification_type: string;
    channel: string;
    region: string;
    reason: string;
  }>(
    `SELECT id, notification_type, channel, region, reason
     FROM global_policies
     WHERE notification_type = $1 AND channel = $2 AND region = $3`,
    [notificationType, channel, region]
  );
  if (result.rows.length === 0) return null;
  const r = result.rows[0];
  return {
    id: r.id,
    notificationType: r.notification_type as NotificationType,
    channel: r.channel as Channel,
    region: r.region as Region,
    reason: r.reason,
  };
}
