import type { EvaluateRequest, EvaluateResponse, PreferenceEntry } from '../domain/types.js';
import * as defaultRepo from '../infrastructure/repositories/defaultPreferenceRepository.js';
import * as userRepo from '../infrastructure/repositories/userPreferenceRepository.js';
import * as policyRepo from '../infrastructure/repositories/globalPolicyRepository.js';
import { logger } from '../infrastructure/logger.js';

function isInQuietHours(
  datetime: string,
  quietHours: { start: string; end: string; timezone: string }
): boolean {
  const dt = new Date(datetime);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: quietHours.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const localTime = formatter.format(dt);

  const [startH, startM] = quietHours.start.split(':').map(Number);
  const [endH, endM] = quietHours.end.split(':').map(Number);
  const [dtH, dtM] = localTime.split(':').map(Number);

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;
  const dtMinutes = dtH * 60 + dtM;

  if (startMinutes <= endMinutes) {
    return dtMinutes >= startMinutes && dtMinutes < endMinutes;
  }
  return dtMinutes >= startMinutes || dtMinutes < endMinutes;
}

export async function evaluate(req: EvaluateRequest): Promise<EvaluateResponse> {
  const { userId, notificationType, channel, region, datetime } = req;

  const globalPolicy = await policyRepo.findMatching(notificationType, channel, region);
  if (globalPolicy) {
    logger.info({ userId, notificationType, channel, region, decision: 'deny', reason: 'blocked_by_global_policy' }, 'Notification denied');
    return { decision: 'deny', reason: 'blocked_by_global_policy' };
  }

  const [defaults, overrides, quietHours] = await Promise.all([
    defaultRepo.findDefaults(),
    userRepo.findByUserId(userId),
    userRepo.findQuietHours(userId),
  ]);

  const overrideMap = new Map(
    overrides.map((o) => [`${o.notificationType}:${o.channel}`, o])
  );

  const allPrefs: PreferenceEntry[] = defaults.map((d) => {
    const key = `${d.notificationType}:${d.channel}`;
    const override = overrideMap.get(key);
    return override ?? d;
  });

  const pref = allPrefs.find(
    (p) => p.notificationType === notificationType && p.channel === channel
  );

  if (!pref || !pref.enabled) {
    logger.info({ userId, notificationType, channel, decision: 'deny', reason: 'disabled_by_user' }, 'Notification denied');
    return { decision: 'deny', reason: 'disabled_by_user' };
  }

  if (quietHours && notificationType === 'marketing' && isInQuietHours(datetime, quietHours)) {
    logger.info({ userId, notificationType, channel, decision: 'deny', reason: 'quiet_hours' }, 'Notification denied');
    return { decision: 'deny', reason: 'quiet_hours' };
  }

  logger.info({ userId, notificationType, channel, decision: 'allow' }, 'Notification allowed');
  return { decision: 'allow', reason: 'allowed' };
}
