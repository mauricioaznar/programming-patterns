// npm run reseed — wipe ./data/pg and seed again. Stop the dev server first.
import { openDb } from './db.ts';

const db = await openDb({ fresh: true });
const { rows } = await db.query<{ t: string; n: number }>(`
  SELECT 'lists' AS t, count(*)::int AS n FROM attribute_definitions UNION ALL
  SELECT 'values', count(*)::int FROM picklist_values UNION ALL
  SELECT 'connections', count(*)::int FROM picklist_value_connections UNION ALL
  SELECT 'pricesheets', count(*)::int FROM pricesheets`);
console.table(rows);
await db.close();
