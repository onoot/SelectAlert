import { pool } from '../database/pgClient.js';
import type { NotificationType, Channel, PreferenceEntry } from '../../domain/types.js';

export async function findDefaults(): Promise<PreferenceEntry[]> {
  const result = await pool.query<{
    notification_type: string;
    channel: string;
    enabled: boolean;
  }>('SELECT notification_type, channel, enabled FROM default_preferences');
  return result.rows.map((r) => ({
    notificationType: r.notification_type as NotificationType,
    channel: r.channel as Channel,
    enabled: r.enabled,
  }));
}
