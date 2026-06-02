import { pool } from './pgClient.js';

const seed = `
INSERT INTO global_policies (notification_type, channel, region, reason) VALUES
  ('marketing', 'sms', 'EU', 'GDPR restrictions on marketing SMS in EU')
ON CONFLICT (notification_type, channel, region) DO NOTHING;
`;

async function seedDB() {
  console.log('Seeding database...');
  const client = await pool.connect();
  try {
    await client.query(seed);
    console.log('Seeding completed successfully');
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seedDB();
