// Fills an empty database: lists, sublist links, values, random-but-repeatable
// connections, sample sheets.
import type { PGlite, Transaction } from '@electric-sql/pglite';
import { CURRENCIES, FAR_LINK_ODDS, LINK_ODDS, LISTS, SEED_VERSION, SHEET_COUNT, codeOf, rng } from './seedData.ts';

export async function seed(db: PGlite) {
  const rand = rng(42);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const indexOf = new Map(LISTS.map((l, i) => [l.name, i]));
  const parentIdx = LISTS.map((l) => (l.parent ? indexOf.get(l.parent)! : -1));

  // Distance along the main lists. A sublist sits at its root parent's position, so
  // "Fulfillment -> Delivery" and "Pallet Configuration -> Delivery" both count as 1.
  let main = 0;
  const mainPos = LISTS.map((l) => (l.parent ? main : ++main));
  const gap = (i: number, j: number) => Math.max(1, mainPos[j] - mainPos[i]);

  await db.transaction(async (tx) => {
    const listIds: number[] = [];
    const valuesByList: number[][] = [];
    for (const [i, list] of LISTS.entries()) {
      const { rows } = await tx.query<{ id: number }>(
        `INSERT INTO attribute_definitions (name, kind, data_type, sort_order)
         VALUES ($1, $2, 'dropdown', $3) RETURNING id`,
        [list.name, list.kind, i],
      );
      listIds.push(rows[0].id);
      const ids: number[] = [];
      for (const [j, label] of list.values.entries()) {
        const r = await tx.query<{ id: number }>(
          `INSERT INTO picklist_values (attribute_definition_id, code, label, sort_order)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [rows[0].id, codeOf(label), label, j],
        );
        ids.push(r.rows[0].id);
      }
      valuesByList.push(ids);
    }
    for (const [i, p] of parentIdx.entries()) {
      if (p < 0) continue;
      await tx.query(
        `INSERT INTO attribute_definition_connections (parent_attribute_definition_id, child_attribute_definition_id)
         VALUES ($1, $2)`, [listIds[p], listIds[i]]);
    }

    const edges = new Set<string>();
    const link = (a: number, b: number) => edges.add(`${a}:${b}`);
    for (let i = 0; i < LISTS.length; i++) {
      for (let j = i + 1; j < LISTS.length; j++) {
        const odds = LINK_ODDS[gap(i, j)] ?? FAR_LINK_ODDS;
        for (const a of valuesByList[i]) for (const b of valuesByList[j]) if (rand() < odds) link(a, b);
      }
    }
    // No dead ends on the natural next steps: from each list to the next main list and
    // to its own sublists, every value has a way out and every target a way in.
    for (let i = 0; i < LISTS.length; i++) {
      const nextMain = LISTS.findIndex((l, j) => j > i && !l.parent);
      const targets = parentIdx.flatMap((p, j) => (p === i ? [j] : []));
      if (nextMain > 0) targets.push(nextMain);
      for (const j of targets) {
        const [here, next] = [valuesByList[i], valuesByList[j]];
        for (const a of here) if (!next.some((b) => edges.has(`${a}:${b}`))) link(a, pick(next));
        for (const b of next) if (!here.some((a) => edges.has(`${a}:${b}`))) link(pick(here), b);
      }
    }
    for (const e of edges) {
      const [a, b] = e.split(':').map(Number);
      await tx.query(
        'INSERT INTO picklist_value_connections (from_value_id, to_value_id) VALUES ($1, $2)', [a, b]);
    }

    await seedSheets(tx, { listIds, valuesByList, parentIdx, edges, rand });
    await tx.query(
      `INSERT INTO app_meta (key, value) VALUES ('seed_version', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [SEED_VERSION]);
  });
}

interface SheetCtx {
  listIds: number[];
  valuesByList: number[][];
  parentIdx: number[];
  edges: Set<string>;
  rand: () => number;
}

/**
 * Sample sheets: random forward walks along connections, so every one is a valid
 * chain. A step into a sublist is only allowed once its parent list is on the path.
 */
async function seedSheets(tx: Transaction, { listIds, valuesByList, parentIdx, edges, rand }: SheetCtx) {
  const listOfValue = new Map<number, number>();
  valuesByList.forEach((ids, i) => ids.forEach((id) => listOfValue.set(id, i)));
  const out = new Map<number, number[]>();
  for (const e of edges) {
    const [a, b] = e.split(':').map(Number);
    out.set(a, [...(out.get(a) ?? []), b]);
  }

  for (let n = 1; n <= SHEET_COUNT; n++) {
    const startList = Math.floor(rand() * 3);
    let cur = valuesByList[startList][Math.floor(rand() * valuesByList[startList].length)];
    const path = [cur];
    const onPath = new Set([startList]);
    while (rand() > 0.08) {
      const nexts = (out.get(cur) ?? []).filter((v) => {
        const p = parentIdx[listOfValue.get(v)!];
        return p < 0 || onPath.has(p);
      });
      if (!nexts.length) break;
      cur = nexts[Math.floor(rand() * nexts.length)];
      path.push(cur);
      onPath.add(listOfValue.get(cur)!);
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
