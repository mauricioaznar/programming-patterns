// Fills an empty database: lists, values, random-but-repeatable connections, sample sheets.
import type { PGlite, Transaction } from '@electric-sql/pglite';
import { CURRENCIES, FAR_LINK_ODDS, LINK_ODDS, LISTS, SHEET_COUNT, codeOf, rng } from './seedData.ts';

type Db = PGlite | Transaction;

export async function seed(db: PGlite) {
  const rand = rng(42);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

  await db.transaction(async (tx) => {
    // valuesByList[i] = ids of picklist values in list i (chain order)
    const valuesByList: number[][] = [];
    for (const [i, list] of LISTS.entries()) {
      const { rows } = await tx.query<{ id: number }>(
        `INSERT INTO attribute_definitions (name, kind, data_type, sort_order)
         VALUES ($1, $2, 'dropdown', $3) RETURNING id`,
        [list.name, list.kind, i],
      );
      const listId = rows[0].id;
      const ids: number[] = [];
      for (const [j, label] of list.values.entries()) {
        const r = await tx.query<{ id: number }>(
          `INSERT INTO picklist_values (attribute_definition_id, code, label, sort_order)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [listId, codeOf(label), label, j],
        );
        ids.push(r.rows[0].id);
      }
      valuesByList.push(ids);
    }

    const edges = new Set<string>();
    const link = (a: number, b: number) => edges.add(`${a}:${b}`);
    for (let i = 0; i < valuesByList.length; i++) {
      for (let j = i + 1; j < valuesByList.length; j++) {
        const odds = LINK_ODDS[j - i] ?? FAR_LINK_ODDS;
        for (const a of valuesByList[i]) for (const b of valuesByList[j]) if (rand() < odds) link(a, b);
      }
    }
    // Guarantee no dead ends between neighbouring lists: every value has at least
    // one way in (from the list before) and one way out (to the list after).
    for (let i = 0; i < valuesByList.length - 1; i++) {
      const [here, next] = [valuesByList[i], valuesByList[i + 1]];
      for (const a of here) if (!next.some((b) => edges.has(`${a}:${b}`))) link(a, pick(next));
      for (const b of next) if (!here.some((a) => edges.has(`${a}:${b}`))) link(pick(here), b);
    }
    for (const e of edges) {
      const [a, b] = e.split(':').map(Number);
      await tx.query(
        'INSERT INTO picklist_value_connections (from_value_id, to_value_id) VALUES ($1, $2)',
        [a, b],
      );
    }

    await seedSheets(tx, valuesByList, edges, rand);
  });
}

/** Sample sheets: random forward walks along connections, so every one is valid. */
async function seedSheets(tx: Db, valuesByList: number[][], edges: Set<string>, rand: () => number) {
  const listOfValue = new Map<number, number>();
  valuesByList.forEach((ids, i) => ids.forEach((id) => listOfValue.set(id, i)));
  const out = new Map<number, number[]>();
  for (const e of edges) {
    const [a, b] = e.split(':').map(Number);
    out.set(a, [...(out.get(a) ?? []), b]);
  }
  const listIds = (await tx.query<{ id: number }>('SELECT id FROM attribute_definitions ORDER BY sort_order')).rows.map((r) => r.id);

  for (let n = 1; n <= SHEET_COUNT; n++) {
    const startList = Math.floor(rand() * 3);
    let cur = valuesByList[startList][Math.floor(rand() * valuesByList[startList].length)];
    const path = [cur];
    while (out.get(cur)?.length && rand() > 0.08) {
      const nexts = out.get(cur)!;
      cur = nexts[Math.floor(rand() * nexts.length)];
      path.push(cur);
    }
    const price = Math.round((50 + rand() * 4950) * 100) / 100;
    const from = new Date(Date.UTC(2026, Math.floor(rand() * 12), 1 + Math.floor(rand() * 27)));
    const to = rand() < 0.3 ? null : new Date(from.getTime() + (90 + rand() * 365) * 864e5);
    const { rows } = await tx.query<{ id: number }>(
      `INSERT INTO pricesheets (name, price, currency, valid_from, valid_to)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [`Sample sheet ${String(n).padStart(2, '0')}`, price, CURRENCIES[n % 3],
        from.toISOString().slice(0, 10), to?.toISOString().slice(0, 10) ?? null],
    );
    for (const v of path) {
      await tx.query(
        `INSERT INTO pricesheet_selections (pricesheet_id, attribute_definition_id, picklist_value_id, bucket)
         VALUES ($1, $2, $3, $4)`,
        [rows[0].id, listIds[listOfValue.get(v)!], v, rand() < 0.6 ? 'price' : 'non_price'],
      );
    }
  }
}
