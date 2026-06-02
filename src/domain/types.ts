export const NOTIFICATION_TYPES = ['transactional', 'marketing'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const CHANNELS = ['email', 'sms', 'push'] as const;
export type Channel = (typeof CHANNELS)[number];

export const REGIONS = ['EU', 'US', 'ASIA'] as const;
export type Region = (typeof REGIONS)[number];

export type UserId = string;

export type Decision = 'allow' | 'deny';

export type QuietHours = {
  start: string;
  end: string;
  timezone: string;
};

export type PreferenceEntry = {
  notificationType: NotificationType;
  channel: Channel;
  enabled: boolean;
};

export type UserPreferences = {
  userId: UserId;
  preferences: PreferenceEntry[];
  quietHours: QuietHours | null;
};

export type GlobalPolicy = {
  id: string;
  notificationType: NotificationType;
  channel: Channel;
  region: Region;
  reason: string;
};

export type EvaluateRequest = {
  userId: UserId;
  notificationType: NotificationType;
  channel: Channel;
  region: Region;
  datetime: string;
};

export type EvaluateResponse = {
  decision: Decision;
  reason: string;
};
