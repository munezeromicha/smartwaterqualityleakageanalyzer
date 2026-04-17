import 'dotenv/config';
import { clearReadings, closeConnection, testConnection } from './db';

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required (set it in .env).');
  }

  const ok = await testConnection();
  if (!ok) {
    throw new Error('Could not connect to database. Check DATABASE_URL.');
  }

  await clearReadings();
}

void main()
  .catch((error) => {
    console.error('❌ DB clear failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeConnection();
  });

