import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function listSqlFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.sql'))
    .map((entry) => path.join(dir, entry.name))
    .sort((a, b) => a.localeCompare(b));
}

async function main(): Promise<void> {
  const connectionString = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Set DATABASE_URL (or MIGRATE_DATABASE_URL for admin migrations) in .env.');
  }

  const pool = new Pool({ connectionString });

  const migrationsDir = path.join(__dirname, 'migrations');
  const files = await listSqlFiles(migrationsDir);
  if (files.length === 0) {
    console.log('No migrations found.');
    return;
  }

  try {
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database connected at:', result.rows[0].now);

    for (const filePath of files) {
      const sql = await fs.readFile(filePath, 'utf8');
      if (!sql.trim()) continue;
      const name = path.basename(filePath);
      console.log(`Applying ${name}...`);
      await pool.query(sql);
    }

    console.log('✅ Migrations applied');
  } finally {
    await pool.end();
  }
}

void main()
  .catch((error) => {
    console.error('❌ Migration failed:', error);
    process.exitCode = 1;
  })
  .finally(() => undefined);

