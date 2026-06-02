import express from 'express';
import rateLimit from 'express-rate-limit';
import preferencesRouter from './routes/preferences.js';
import evaluationRouter from './routes/evaluation.js';
import healthRouter from './routes/health.js';

export function createApp() {
  const app = express();

  const limiter = rateLimit({
    windowMs: 60_000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' },
  });

  const postLimiter = rateLimit({
    windowMs: 60_000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' },
  });

  app.use(limiter);
  app.use(express.json());
  app.use('/users', postLimiter);
  app.use('/evaluate', postLimiter);
  app.use(healthRouter);
  app.use(preferencesRouter);
  app.use(evaluationRouter);

  return app;
}
