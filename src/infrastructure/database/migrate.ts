import { pool } from './pgClient.js';

const migration = `
CREATE TABLE IF NOT EXISTS notification_types (
  name TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS channels (
  name TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS regions (
  name TEXT PRIMARY KEY
);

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
`;

async function migrate() {
  console.log('Running migration...');
  const client = await pool.connect();
  try {
    await client.query(migration);
    console.log('Migration completed successfully');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
