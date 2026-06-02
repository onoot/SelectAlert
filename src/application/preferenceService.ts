import type { UserId, NotificationType, Channel, PreferenceEntry, QuietHours } from '../domain/types.js';
import * as defaultRepo from '../infrastructure/repositories/defaultPreferenceRepository.js';
import * as userRepo from '../infrastructure/repositories/userPreferenceRepository.js';
import { logger } from '../infrastructure/logger.js';

export async function getPreferences(userId: UserId): Promise<{
  preferences: PreferenceEntry[];
  quietHours: QuietHours | null;
}> {
  const [defaults, overrides, quietHours] = await Promise.all([
    defaultRepo.findDefaults(),
    userRepo.findByUserId(userId),
    userRepo.findQuietHours(userId),
  ]);

  const overrideMap = new Map(
    overrides.map((o) => [`${o.notificationType}:${o.channel}`, o])
  );

  const merged = defaults.map((d) => {
    const key = `${d.notificationType}:${d.channel}`;
    const override = overrideMap.get(key);
    return override ?? d;
  });

  return { preferences: merged, quietHours };
}

export async function updatePreferences(
  userId: UserId,
  entries: PreferenceEntry[],
  quietHours?: QuietHours
): Promise<void> {
  if (entries.length > 0) {
    await userRepo.upsertBatch(userId, entries);
    logger.info({ userId, entries }, 'User preferences updated');
  }
  if (quietHours) {
    await userRepo.upsertQuietHours(userId, quietHours);
    logger.info({ userId, quietHours }, 'Quiet hours updated');
  }
}

export async function setPreference(
  userId: UserId,
  notificationType: NotificationType,
  channel: Channel,
  enabled: boolean
): Promise<void> {
  await userRepo.upsert(userId, notificationType, channel, enabled);
  logger.info({ userId, notificationType, channel, enabled }, 'Preference updated');
}
