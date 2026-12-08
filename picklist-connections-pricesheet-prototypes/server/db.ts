// PGlite = real Postgres compiled to WebAssembly, run inside this Node process.
// No installed server; the whole database lives in ./data/pg (delete it to start over).
import { PGlite } from '@electric-sql/pglite';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './seed.ts';

export const DATA_DIR = fileURLToPath(new URL('../data/pg', import.meta.url));
const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export async function openDb({ fresh = false } = {}) {
  if (fresh) rmSync(DATA_DIR, { recursive: true, force: true });
  mkdirSync(dirname(DATA_DIR), { recursive: true });
  const db = new PGlite(DATA_DIR);
  await db.exec(SCHEMA);
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM attribute_definitions');
  if (rows[0].n === 0) {
    console.log('[db] empty — seeding');
    await seed(db);
  }
  return db;
}
