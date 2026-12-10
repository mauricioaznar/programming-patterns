// Framework-free logic behind the four prototypes: the draft reducer and every derived
// value a screen shows. Pure functions over a GraphIndex — no React, no DOM, no fetch —
// so they port as-is to any UI (React, Svelte, Angular) or to a backend.
import { chain, fit, prune, reach, visibleLists, type GraphIndex } from './compat.ts';
import type { Bucket, Pricesheet, SheetSelection } from './types.ts';

// ─── Draft (the pricesheet being built) ─────────────────────────────────────────

export interface Draft {
  picks: Record<number, number>; // listId -> valueId (one value per list)
  buckets: Record<number, Bucket>; // listId -> bucket
}
export const EMPTY_DRAFT: Draft = { picks: {}, buckets: {} };

const listOf = (ix: GraphIndex, valueId: number) => ix.value.get(valueId)!.attributeDefinitionId;

/** Click on a value: pick it, replace the pick in its list, or unpick it. New picks
 *  default to the price bucket. Sublist picks that lose their parent are dropped. */
export function togglePick(ix: GraphIndex, d: Draft, valueId: number): Draft {
  const l = listOf(ix, valueId);
  const picks = { ...d.picks };
  if (picks[l] === valueId) delete picks[l];
  else picks[l] = valueId;
  return { picks: prune(ix, picks), buckets: { ...d.buckets, [l]: d.buckets[l] ?? 'price' } };
}

export function unpickList(ix: GraphIndex, d: Draft, listId: number): Draft {
  const picks = { ...d.picks };
  delete picks[listId];
  return { ...d, picks: prune(ix, picks) };
}

export function setBucket(d: Draft, listId: number, bucket: Bucket): Draft {
  return { ...d, buckets: { ...d.buckets, [listId]: bucket } };
}

export const selectedOf = (d: Draft) => Object.values(d.picks);

/** Saved sheet -> draft (to reopen it in any screen). */
export function draftFromSheet(ix: GraphIndex, s: Pricesheet): Draft {
  return {
    picks: prune(ix, Object.fromEntries(s.selections.map((x) => [x.attributeDefinitionId, x.picklistValueId]))),
    buckets: Object.fromEntries(s.selections.map((x) => [x.attributeDefinitionId, x.bucket])),
  };
}

/** Draft -> rows for pricesheet_selections. */
export function selectionsOf(ix: GraphIndex, d: Draft): SheetSelection[] {
  return Object.entries(d.picks).map(([l, v]) => ({
    attributeDefinitionId: Number(l), picklistValueId: v, bucket: d.buckets[Number(l)] ?? 'price',
  }));
}

// ─── Shared helpers ────────────────────────────────────────────────────────────

export const valuesOfList = (ix: GraphIndex, listId: number) =>
  ix.graph.values.filter((v) => v.attributeDefinitionId === listId);

/** Group value ids by their list, in list order. */
export function groupByList(ix: GraphIndex, ids: Iterable<number>): [listId: number, valueIds: number[]][] {
  const by = new Map<number, number[]>();
  for (const id of ids) by.set(listOf(ix, id), [...(by.get(listOf(ix, id)) ?? []), id]);
  return [...by.entries()].sort((a, b) => ix.listOrder.get(a[0])! - ix.listOrder.get(b[0])!);
}

/** How many sublist levels deep a list sits (0 = main list). Follows the first parent. */
export function depth(ix: GraphIndex, listId: number): number {
  const ps = ix.parents.get(listId)!;
  return ps.length ? 1 + depth(ix, ps[0]) : 0;
}

/** Sublists of `listId` not shown yet (for "pick to unlock …" hints). */
export const lockedChildren = (ix: GraphIndex, picks: Draft['picks'], listId: number) => {
  const shown = visibleLists(ix, picks);
  return ix.children.get(listId)!.filter((c) => !shown.has(c));
};

// ─── 1 · Explorer ──────────────────────────────────────────────────────────────

/** What to highlight around the focused value: direct neighbours, or (deep) every
 *  value reachable backwards / forwards along connections. */
export function neighbours(ix: GraphIndex, focus: number, deep: boolean) {
  return deep
    ? { inc: reach(ix, focus, 'inc'), out: reach(ix, focus, 'out') }
    : { inc: ix.inc.get(focus)!, out: ix.out.get(focus)! };
}

// ─── 2 · Loadout (RPG) ─────────────────────────────────────────────────────────

export const RARITY = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type Rarity = (typeof RARITY)[number];

/** Rarity = how hard a value is to combine. Ranked inside each list by connection
 *  count (in + out): the least-connected 10% are legendary, next 20% epic, 25% rare,
 *  25% uncommon, the rest common. Ranking per list keeps every list varied. */
export function rarityByList(ix: GraphIndex): Map<number, Rarity> {
  const r = new Map<number, Rarity>();
  const deg = (id: number) => ix.inc.get(id)!.size + ix.out.get(id)!.size;
  for (const l of ix.graph.lists) {
    const vs = valuesOfList(ix, l.id).sort((a, b) => deg(a.id) - deg(b.id));
    vs.forEach((v, i) => {
      const q = i / vs.length;
      r.set(v.id, RARITY[q < 0.1 ? 4 : q < 0.3 ? 3 : q < 0.55 ? 2 : q < 0.8 ? 1 : 0]);
    });
  }
  return r;
}

/** Values in a list that still fit the current selection (the slot counter). */
export const openCount = (ix: GraphIndex, selected: number[], listId: number) =>
  valuesOfList(ix, listId).filter((v) => fit(ix, selected, v.id).ok).length;

// ─── 3 · Wizard ────────────────────────────────────────────────────────────────

/** Steps = lists shown right now, in order. */
export const wizardSteps = (ix: GraphIndex, picks: Draft['picks']) => {
  const shown = visibleLists(ix, picks);
  return ix.graph.lists.filter((l) => shown.has(l.id));
};

/** First list after `sortOrder` that is shown for these picks, or 'review'. Used
 *  for Skip, and to move on when the current step's sublist got hidden. */
export function nextStep(ix: GraphIndex, picks: Draft['picks'], sortOrder: number): number | 'review' {
  const shown = visibleLists(ix, picks);
  return ix.graph.lists.find((l) => l.sortOrder > sortOrder && shown.has(l.id))?.id ?? 'review';
}

/** The step to show: the stored one if still visible, else the next visible one. */
export function resolveStep(ix: GraphIndex, picks: Draft['picks'], stepId: number | 'review') {
  if (stepId === 'review' || visibleLists(ix, picks).has(stepId)) return stepId;
  return nextStep(ix, picks, ix.listOrder.get(stepId)!);
}

/** Look-ahead: if `candidate` were picked in `listId`, how many values in later, still
 *  empty lists would fit — counting sublists the pick would unlock. */
export function lookAhead(ix: GraphIndex, d: Draft, listId: number, candidate: number): number {
  const picks = { ...d.picks, [listId]: candidate };
  const sel = Object.values(picks);
  const shown = visibleLists(ix, picks);
  const order = ix.listOrder.get(listId)!;
  return ix.graph.lists
    .filter((l) => l.sortOrder > order && shown.has(l.id) && d.picks[l.id] === undefined)
    .reduce((n, l) => n + valuesOfList(ix, l.id).filter((v) => fit(ix, sel, v.id).ok).length, 0);
}

// ─── 4 · Matrix ────────────────────────────────────────────────────────────────

/** Connections (specific + inherited) per (fromList, toList) pair, keyed "fromListId:toListId". */
export function listPairCounts(ix: GraphIndex): Map<string, number> {
  const m = new Map<string, number>();
  for (const [from, tos] of ix.out) {
    for (const to of tos) {
      const k = `${listOf(ix, from)}:${listOf(ix, to)}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
  }
  return m;
}

/** How many values of `toListId` a value connects to (row totals in the grid). */
export const outDegreeInto = (ix: GraphIndex, valueId: number, toListId: number) =>
  [...ix.out.get(valueId)!].filter((x) => listOf(ix, x) === toListId).length;

// ─── 5 · 3D graph ──────────────────────────────────────────────────────────────

/** The last value of the chain (the pick furthest along the list order). */
export const lastPick = (ix: GraphIndex, picks: Draft['picks']): number | undefined =>
  chain(ix, Object.values(picks)).at(-1);

/** What can be picked next. Depends ONLY on the last pick: the values it connects to
 *  in lists that are shown. Earlier picks don't matter. Nothing picked: any shown value. */
export function suggestNext(ix: GraphIndex, picks: Draft['picks']): number[] {
  const shown = visibleLists(ix, picks);
  const last = lastPick(ix, picks);
  const ids = last === undefined ? ix.graph.values.map((v) => v.id) : [...ix.out.get(last)!];
  return ids.filter((id) => shown.has(listOf(ix, id)) && picks[listOf(ix, id)] === undefined);
}

/** Go back along the chain: drop every pick after `valueId`, making it the last one. */
export function truncateTo(ix: GraphIndex, d: Draft, valueId: number): Draft {
  const order = ix.listOrder.get(listOf(ix, valueId))!;
  const kept = Object.entries(d.picks).filter(([l]) => ix.listOrder.get(Number(l))! <= order);
  return { ...d, picks: prune(ix, Object.fromEntries(kept)) };
}
