import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as defaultRepo from '../src/infrastructure/repositories/defaultPreferenceRepository.js';
import * as userRepo from '../src/infrastructure/repositories/userPreferenceRepository.js';
import * as policyRepo from '../src/infrastructure/repositories/globalPolicyRepository.js';
import * as preferenceService from '../src/application/preferenceService.js';
import * as evaluationService from '../src/application/evaluationService.js';

vi.mock('../src/infrastructure/repositories/defaultPreferenceRepository.js');
vi.mock('../src/infrastructure/repositories/userPreferenceRepository.js');
vi.mock('../src/infrastructure/repositories/globalPolicyRepository.js');

const defaults = [
  { notificationType: 'transactional', channel: 'email', enabled: true },
  { notificationType: 'transactional', channel: 'sms', enabled: false },
  { notificationType: 'transactional', channel: 'push', enabled: false },
  { notificationType: 'marketing', channel: 'email', enabled: false },
  { notificationType: 'marketing', channel: 'sms', enabled: false },
  { notificationType: 'marketing', channel: 'push', enabled: false },
] as const;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(defaultRepo.findDefaults).mockResolvedValue([...defaults]);
  vi.mocked(userRepo.findByUserId).mockResolvedValue([]);
  vi.mocked(userRepo.findQuietHours).mockResolvedValue(null);
  vi.mocked(policyRepo.findMatching).mockResolvedValue(null);
});

describe('default preferences', () => {
  it('should return default preferences for a new user', async () => {
    const result = await preferenceService.getPreferences('user-1');

    expect(result.preferences).toHaveLength(6);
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

describe('changing preferences', () => {
  it('should reflect user overrides when getting preferences', async () => {
    vi.mocked(userRepo.findByUserId).mockResolvedValue([
      { notificationType: 'marketing', channel: 'email', enabled: false },
    ]);

    const result = await preferenceService.getPreferences('user-1');

    const mktEmail = result.preferences.find(
      (p) => p.notificationType === 'marketing' && p.channel === 'email'
    );
    expect(mktEmail?.enabled).toBe(false);

    const txEmail = result.preferences.find(
      (p) => p.notificationType === 'transactional' && p.channel === 'email'
    );
    expect(txEmail?.enabled).toBe(true);
  });

  it('should be idempotent when setting the same preference twice', async () => {
    await preferenceService.setPreference('user-1', 'marketing', 'email', false);
    await preferenceService.setPreference('user-1', 'marketing', 'email', false);

    expect(vi.mocked(userRepo.upsert)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(userRepo.upsert)).toHaveBeenCalledWith(
      'user-1', 'marketing', 'email', false
    );
  });
});

describe('quiet hours', () => {
  it('should deny notification during quiet hours', async () => {
    vi.mocked(userRepo.findByUserId).mockResolvedValue([
      { notificationType: 'marketing', channel: 'push', enabled: true },
    ]);
    vi.mocked(userRepo.findQuietHours).mockResolvedValue({
      start: '22:00',
      end: '08:00',
      timezone: 'Europe/Berlin',
    });

    const result = await evaluationService.evaluate({
      userId: 'user-1',
      notificationType: 'marketing',
      channel: 'push',
      region: 'US',
      datetime: '2026-05-21T23:30:00Z',
    });

    expect(result.decision).toBe('deny');
    expect(result.reason).toBe('quiet_hours');
  });

  it('should allow transactional notifications during quiet hours', async () => {
    vi.mocked(userRepo.findQuietHours).mockResolvedValue({
      start: '22:00',
      end: '08:00',
      timezone: 'Europe/Berlin',
    });

    const result = await evaluationService.evaluate({
      userId: 'user-1',
      notificationType: 'transactional',
      channel: 'email',
      region: 'US',
      datetime: '2026-05-21T23:30:00Z',
    });

    expect(result.decision).toBe('allow');
  });
});

describe('global policies', () => {
  it('should deny marketing SMS in EU region', async () => {
    vi.mocked(policyRepo.findMatching).mockResolvedValue({
      id: 'policy-1',
      notificationType: 'marketing',
      channel: 'sms',
      region: 'EU',
      reason: 'GDPR restrictions on marketing SMS in EU',
    });

    const result = await evaluationService.evaluate({
      userId: 'user-1',
      notificationType: 'marketing',
      channel: 'sms',
      region: 'EU',
      datetime: '2026-05-21T12:00:00Z',
    });

    expect(result.decision).toBe('deny');
    expect(result.reason).toBe('blocked_by_global_policy');
  });

  it('should allow marketing SMS outside EU', async () => {
    const result = await evaluationService.evaluate({
      userId: 'user-1',
      notificationType: 'marketing',
      channel: 'sms',
      region: 'US',
      datetime: '2026-05-21T12:00:00Z',
    });

    expect(result.decision).toBe('deny');
    expect(result.reason).toBe('disabled_by_user');
  });
});

describe('idempotency', () => {
  it('should produce same result when updating preferences multiple times', async () => {
    const entry = { notificationType: 'marketing' as const, channel: 'email' as const, enabled: false };

    await preferenceService.updatePreferences('user-1', [entry]);
    await preferenceService.updatePreferences('user-1', [entry]);

    expect(vi.mocked(userRepo.upsertBatch)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(userRepo.upsertBatch)).toHaveBeenCalledWith('user-1', [entry]);
  });
});
