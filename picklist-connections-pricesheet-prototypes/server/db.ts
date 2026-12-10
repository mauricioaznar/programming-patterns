// PGlite = real Postgres compiled to WebAssembly, run inside this Node process.
// No installed server; the whole database lives in ./data/pg (delete it to start over).
import { PGlite } from '@electric-sql/pglite';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './seed.ts';
import { LIST_LINKS, SEED_VERSION } from './seedData.ts';

export const DATA_DIR = fileURLToPath(new URL('../data/pg', import.meta.url));
const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export async function openDb({ fresh = false } = {}) {
  if (fresh) rmSync(DATA_DIR, { recursive: true, force: true });
  mkdirSync(dirname(DATA_DIR), { recursive: true });
  const db = new PGlite(DATA_DIR);
  await db.exec(SCHEMA);
  const { rows } = await db.query<{ n: number; version: string | null }>(
    `SELECT (SELECT count(*)::int FROM attribute_definitions) AS n,
            (SELECT value FROM app_meta WHERE key = 'seed_version') AS version`);
  if (rows[0].n === 0) {
    console.log('[db] empty — seeding');
    await seed(db);
  } else if (rows[0].version !== SEED_VERSION) {
    // The seed's shape changed (e.g. new tables or lists): start over.
    console.log(`[db] seed version ${rows[0].version ?? 'none'} != ${SEED_VERSION} — wiping and reseeding`);
    await db.close();
    return openDb({ fresh: true });
  }
  // Added after the seed was versioned; safe to repeat, so existing data is kept.
  for (const names of LIST_LINKS) {
    await db.query(
      `INSERT INTO attribute_definition_connections
         (parent_attribute_definition_id, child_attribute_definition_id, unlocks)
       SELECT p.id, c.id, FALSE FROM attribute_definitions p, attribute_definitions c
       WHERE p.name = $1 AND c.name = $2
       ON CONFLICT DO NOTHING`, names);
  }
  return db;
}
