import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/integration.test.ts'],
    exclude: ['node_modules'],
    testTimeout: 15_000,
    env: {
      DB_HOST: process.env.DB_HOST || 'localhost',
      DB_PORT: process.env.DB_PORT || '5433',
      DB_NAME: process.env.DB_NAME || 'notification_prefs_test',
      DB_USER: process.env.DB_USER || 'postgres',
      DB_PASSWORD: process.env.DB_PASSWORD || 'postgres',
    },
  },
});
