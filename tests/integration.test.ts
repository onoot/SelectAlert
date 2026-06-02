import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pool } from '../src/infrastructure/database/pgClient.js';
import * as preferenceService from '../src/application/preferenceService.js';
import * as evaluationService from '../src/application/evaluationService.js';

beforeAll(async () => {
  const migration = `
    CREATE TABLE IF NOT EXISTS notification_types (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS channels (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS regions (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS default_preferences (
      notification_type TEXT NOT NULL REFERENCES notification_types(name),
      channel TEXT NOT NULL REFERENCES channels(name),
      enabled BOOLEAN NOT NULL DEFAULT false,
      PRIMARY KEY (notification_type, channel)
    );
    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT NOT NULL,
      notification_type TEXT NOT NULL REFERENCES notification_types(name),
      channel TEXT NOT NULL REFERENCES channels(name),
      enabled BOOLEAN NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, notification_type, channel)
    );
    CREATE TABLE IF NOT EXISTS quiet_hours (
      user_id TEXT PRIMARY KEY,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      timezone TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS global_policies (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      notification_type TEXT NOT NULL REFERENCES notification_types(name),
      channel TEXT NOT NULL REFERENCES channels(name),
      region TEXT NOT NULL REFERENCES regions(name),
      reason TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (notification_type, channel, region)
    );
    INSERT INTO notification_types (name) VALUES ('transactional'), ('marketing')
      ON CONFLICT (name) DO NOTHING;
    INSERT INTO channels (name) VALUES ('email'), ('sms'), ('push')
      ON CONFLICT (name) DO NOTHING;
    INSERT INTO regions (name) VALUES ('EU'), ('US'), ('ASIA')
      ON CONFLICT (name) DO NOTHING;
    INSERT INTO default_preferences (notification_type, channel, enabled) VALUES
      ('transactional', 'email', true),
      ('transactional', 'sms', false),
      ('transactional', 'push', false),
      ('marketing', 'email', false),
      ('marketing', 'sms', false),
      ('marketing', 'push', false)
      ON CONFLICT (notification_type, channel) DO NOTHING;
    INSERT INTO global_policies (notification_type, channel, region, reason) VALUES
      ('marketing', 'sms', 'EU', 'GDPR restrictions')
      ON CONFLICT (notification_type, channel, region) DO NOTHING;
  `;
  await pool.query(migration);
});

afterAll(async () => {
  await pool.query('DELETE FROM quiet_hours');
  await pool.query('DELETE FROM user_preferences');
  await pool.query('DELETE FROM global_policies');
  await pool.query('DELETE FROM default_preferences');
  await pool.query('DELETE FROM notification_types');
  await pool.query('DELETE FROM channels');
  await pool.query('DELETE FROM regions');
  await pool.end();
});

describe('integration: default preferences', () => {
  it('should return defaults for a new user', async () => {
    const result = await preferenceService.getPreferences('int-user-1');
    const txEmail = result.preferences.find(
      (p) => p.notificationType === 'transactional' && p.channel === 'email'
    );
    expect(txEmail?.enabled).toBe(true);

    const mktEmail = result.preferences.find(
      (p) => p.notificationType === 'marketing' && p.channel === 'email'
    );
    expect(mktEmail?.enabled).toBe(false);
    expect(result.quietHours).toBeNull();
  });
});

describe('integration: changing preferences', () => {
  it('should persist and reflect user preference changes', async () => {
    await preferenceService.setPreference('int-user-2', 'marketing', 'email', true);

    const result = await preferenceService.getPreferences('int-user-2');
    const mktEmail = result.preferences.find(
      (p) => p.notificationType === 'marketing' && p.channel === 'email'
    );
    expect(mktEmail?.enabled).toBe(true);
  });
});

describe('integration: quiet hours', () => {
  it('should deny marketing notification during quiet hours', async () => {
    await preferenceService.setPreference('int-user-3', 'marketing', 'push', true);
    await preferenceService.updatePreferences('int-user-3', [], {
      start: '22:00',
      end: '08:00',
      timezone: 'Europe/Berlin',
    });

    const result = await evaluationService.evaluate({
      userId: 'int-user-3',
      notificationType: 'marketing',
      channel: 'push',
      region: 'US',
      datetime: '2026-05-21T23:30:00Z',
    });

    expect(result.decision).toBe('deny');
    expect(result.reason).toBe('quiet_hours');
  });

  it('should allow transactional during quiet hours', async () => {
    const result = await evaluationService.evaluate({
      userId: 'int-user-3',
      notificationType: 'transactional',
      channel: 'email',
      region: 'US',
      datetime: '2026-05-21T23:30:00Z',
    });

    expect(result.decision).toBe('allow');
  });
});

describe('integration: global policies', () => {
  it('should deny marketing SMS in EU', async () => {
    const result = await evaluationService.evaluate({
      userId: 'int-user-4',
      notificationType: 'marketing',
      channel: 'sms',
      region: 'EU',
      datetime: '2026-05-21T12:00:00Z',
    });

    expect(result.decision).toBe('deny');
    expect(result.reason).toBe('blocked_by_global_policy');
  });

  it('should allow marketing SMS outside EU when enabled', async () => {
    await preferenceService.setPreference('int-user-5', 'marketing', 'sms', true);

    const result = await evaluationService.evaluate({
      userId: 'int-user-5',
      notificationType: 'marketing',
      channel: 'sms',
      region: 'US',
      datetime: '2026-05-21T12:00:00Z',
    });

    expect(result.decision).toBe('allow');
  });
});

describe('integration: idempotency', () => {
  it('should handle repeated preference updates without error', async () => {
    const entry = { notificationType: 'marketing' as const, channel: 'email' as const, enabled: false };

    await preferenceService.updatePreferences('int-user-6', [entry]);
    await preferenceService.updatePreferences('int-user-6', [entry]);

    const result = await preferenceService.getPreferences('int-user-6');
    const pref = result.preferences.find(
      (p) => p.notificationType === 'marketing' && p.channel === 'email'
    );
    expect(pref?.enabled).toBe(false);
  });
});
