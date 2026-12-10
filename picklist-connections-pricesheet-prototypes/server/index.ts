import express from 'express';
import type { PGlite } from '@electric-sql/pglite';
import { openDb } from './db.ts';
import { breaks, indexGraph, orphans } from '../shared/compat.ts';
import type { Graph, NewPricesheet, Pricesheet } from '../shared/types.ts';

const PORT = 5181;
let db: PGlite = await openDb();
const app = express();
app.use(express.json());

async function loadGraph(): Promise<Graph> {
  const lists = await db.query<Graph['lists'][number]>(
    `SELECT id, name, kind, data_type AS "dataType", sort_order AS "sortOrder"
     FROM attribute_definitions ORDER BY sort_order`);
  const values = await db.query<Graph['values'][number]>(
    `SELECT id, attribute_definition_id AS "attributeDefinitionId", code, label,
            sort_order AS "sortOrder", active
     FROM picklist_values ORDER BY attribute_definition_id, sort_order`);
  const connections = await db.query<Graph['connections'][number]>(
    `SELECT id, from_value_id AS "fromValueId", to_value_id AS "toValueId"
     FROM picklist_value_connections ORDER BY id`);
  const listLinks = await db.query<Graph['listLinks'][number]>(
    `SELECT parent_attribute_definition_id AS "parentId", child_attribute_definition_id AS "childId", unlocks
     FROM attribute_definition_connections`);
  return { lists: lists.rows, values: values.rows, connections: connections.rows, listLinks: listLinks.rows };
}

async function loadSheets(): Promise<Pricesheet[]> {
  const sheets = await db.query<Omit<Pricesheet, 'selections'>>(
    `SELECT id, name, price::float AS price, currency,
            to_char(valid_from, 'YYYY-MM-DD') AS "validFrom",
            to_char(valid_to, 'YYYY-MM-DD') AS "validTo"
     FROM pricesheets ORDER BY id DESC`);
  const sels = await db.query<Pricesheet['selections'][number] & { pricesheetId: number }>(
    `SELECT pricesheet_id AS "pricesheetId", attribute_definition_id AS "attributeDefinitionId",
            picklist_value_id AS "picklistValueId", bucket
     FROM pricesheet_selections`);
  return sheets.rows.map((s) => ({
    ...s,
    selections: sels.rows
      .filter((x) => x.pricesheetId === s.id)
      .map(({ pricesheetId: _, ...rest }) => rest),
  }));
}

app.get('/api/graph', async (_req, res) => {
  res.json(await loadGraph());
});

app.get('/api/pricesheets', async (_req, res) => {
  res.json(await loadSheets());
});

app.post('/api/pricesheets', async (req, res) => {
  const body = req.body as NewPricesheet;
  if (!body?.name || !Number.isFinite(body.price) || !body.currency || !body.validFrom || !body.selections?.length) {
    return res.status(400).json({ error: 'name, price, currency, validFrom and at least one selection are required' });
  }
  const ix = indexGraph(await loadGraph());
  const ids = body.selections.map((s) => s.picklistValueId);
  if (ids.some((id) => !ix.value.has(id))) return res.status(400).json({ error: 'unknown picklist value' });
  const lists = ids.map((id) => ix.value.get(id)!.attributeDefinitionId);
  if (new Set(lists).size !== lists.length) return res.status(400).json({ error: 'one value per list' });
  const locked = orphans(ix, ids);
  if (locked.length) return res.status(422).json({ error: 'value picked in a sublist whose parent list has no pick', orphans: locked });
  const bad = breaks(ix, ids);
  if (bad.length) return res.status(422).json({ error: 'selection is not a connected chain', breaks: bad });

  const id = await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id: number }>(
      `INSERT INTO pricesheets (name, price, currency, valid_from, valid_to)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [body.name, body.price, body.currency, body.validFrom, body.validTo || null]);
    for (const s of body.selections) {
      await tx.query(
        `INSERT INTO pricesheet_selections (pricesheet_id, attribute_definition_id, picklist_value_id, bucket)
         VALUES ($1, $2, $3, $4)`,
        [rows[0].id, ix.value.get(s.picklistValueId)!.attributeDefinitionId, s.picklistValueId, s.bucket]);
    }
    return rows[0].id;
  });
  res.status(201).json({ id });
});

app.delete('/api/pricesheets/:id', async (req, res) => {
  await db.query('DELETE FROM pricesheets WHERE id = $1', [Number(req.params.id)]);
  res.status(204).end();
});

/** Everything as one JSON file — the portable export. */
app.get('/api/export', async (_req, res) => {
  res.attachment('picklist-prototypes-export.json');
  res.json({ exportedAt: new Date().toISOString(), ...(await loadGraph()), pricesheets: await loadSheets() });
});

app.post('/api/reseed', async (_req, res) => {
  await db.close();
  db = await openDb({ fresh: true });
  res.status(204).end();
});

app.listen(PORT, () => console.log(`[api] http://localhost:${PORT}`));
