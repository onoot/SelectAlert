import { Router } from 'express';
import { z } from 'zod';
import * as preferenceService from '../../application/preferenceService.js';
import { logger } from '../../infrastructure/logger.js';

const router = Router();

const updatePreferenceSchema = z.object({
  preferences: z
    .array(
      z.object({
        notificationType: z.enum(['transactional', 'marketing']),
        channel: z.enum(['email', 'sms', 'push']),
        enabled: z.boolean(),
      })
    )
    .optional(),
  quietHours: z
    .object({
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
      timezone: z.string(),
    })
    .optional(),
});

router.get('/users/:id/preferences', async (req, res) => {
  try {
    const result = await preferenceService.getPreferences(req.params.id);
    res.json(result);
  } catch (err) {
    logger.error({ err, userId: req.params.id }, 'Failed to get preferences');
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/users/:id/preferences', async (req, res) => {
  const parsed = updatePreferenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
    return;
  }

  try {
    await preferenceService.updatePreferences(
      req.params.id,
      parsed.data.preferences ?? [],
      parsed.data.quietHours
    );
    res.json({ status: 'ok' });
  } catch (err) {
    logger.error({ err, userId: req.params.id }, 'Failed to update preferences');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
