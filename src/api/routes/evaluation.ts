import { Router } from 'express';
import { z } from 'zod';
import * as evaluationService from '../../application/evaluationService.js';
import { logger } from '../../infrastructure/logger.js';

const router = Router();

const evaluateSchema = z.object({
  userId: z.string().min(1),
  notificationType: z.enum(['transactional', 'marketing']),
  channel: z.enum(['email', 'sms', 'push']),
  region: z.enum(['EU', 'US', 'ASIA']),
  datetime: z.string().datetime(),
});

router.post('/evaluate', async (req, res) => {
  const parsed = evaluateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
    return;
  }

  try {
    const result = await evaluationService.evaluate(parsed.data);
    res.json(result);
  } catch (err) {
    logger.error({ err }, 'Failed to evaluate notification');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
