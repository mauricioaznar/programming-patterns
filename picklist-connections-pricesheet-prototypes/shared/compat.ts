// The compatibility rule — the one place it lives. Every prototype and the API use it.
//
// Rule (assumed, see CLAUDE.md "Open questions"):
//   - Lists have an order (sortOrder). A connection goes from a value in an earlier
//     list to a value in a later list; it may skip lists (a -> c).
//   - A pricesheet picks at most one value per list, and may leave lists empty.
//   - Sort the picked values by list order. Every neighbouring pair must be joined by
//     a direct connection. That chain is the valid combination.
//   - Buckets (price / non_price) don't change the rule: both must respect it.
//   - Two ways to be connected: a specific item link (a Connection), or inherited from
//     a list link (list A -> list B connects every A value to every B value). They add
//     up; a specific link does not narrow an inherited one.
//   - Sublists: a list with parent lists only appears once a value is picked in any of
//     its parents. Unpicking the parent hides the sublist and drops its pick (and so on
//     down nested sublists). Parents always sort before their sublists.
import type { Graph, PicklistValue } from './types.ts';

export interface GraphIndex {
  graph: Graph;
  value: Map<number, PicklistValue>;
  listOrder: Map<number, number>; // attributeDefinitionId -> sortOrder
  itemLinks: Set<string>; // "from:to" pairs linked specifically (the rest of `out` is inherited)
  out: Map<number, Set<number>>; // valueId -> values it connects to
  inc: Map<number, Set<number>>; // valueId -> values that connect to it
  parents: Map<number, number[]>; // listId -> lists that unlock it (empty = always shown)
  children: Map<number, number[]>; // listId -> sublists it unlocks
}

export function indexGraph(graph: Graph): GraphIndex {
  const value = new Map(graph.values.map((v) => [v.id, v]));
  const listOrder = new Map(graph.lists.map((l) => [l.id, l.sortOrder]));
  const out = new Map<number, Set<number>>();
  const inc = new Map<number, Set<number>>();
  for (const v of graph.values) {
    out.set(v.id, new Set());
    inc.set(v.id, new Set());
  }
  for (const c of graph.connections) {
    out.get(c.fromValueId)?.add(c.toValueId);
    inc.get(c.toValueId)?.add(c.fromValueId);
  }
  const itemLinks = new Set(graph.connections.map((c) => `${c.fromValueId}:${c.toValueId}`));
  const idsIn = (listId: number) =>
    graph.values.filter((v) => v.attributeDefinitionId === listId).map((v) => v.id);
  for (const { parentId, childId } of graph.listLinks) {
    const [froms, tos] = [idsIn(parentId), idsIn(childId)];
    for (const a of froms) for (const b of tos) {
      out.get(a)!.add(b);
      inc.get(b)!.add(a);
    }
  }
  const parents = new Map(graph.lists.map((l) => [l.id, [] as number[]]));
  const children = new Map(graph.lists.map((l) => [l.id, [] as number[]]));
  for (const { parentId, childId, unlocks } of graph.listLinks) {
    if (!unlocks) continue;
    parents.get(childId)?.push(parentId);
    children.get(parentId)?.push(childId);
  }
  return { graph, value, listOrder, itemLinks, out, inc, parents, children };
}

type Picks = Record<number, number>; // listId -> valueId

/** Lists shown for these picks: no parents, or at least one parent list has a pick. */
export function visibleLists(ix: GraphIndex, picks: Picks): Set<number> {
  const shown = new Set<number>();
  for (const l of ix.graph.lists) { // sort order, so parents are decided first
    const ps = ix.parents.get(l.id)!;
    if (!ps.length || ps.some((p) => shown.has(p) && picks[p] !== undefined)) shown.add(l.id);
  }
  return shown;
}

/** Drop picks that sit in lists no longer shown (cascades through nested sublists). */
export function prune(ix: GraphIndex, picks: Picks): Picks {
  const shown = visibleLists(ix, picks);
  return Object.fromEntries(Object.entries(picks).filter(([l]) => shown.has(Number(l))));
}

/** Picked values whose sublist is locked (no parent list picked). Empty = fine. */
export function orphans(ix: GraphIndex, selected: number[]): number[] {
  const picks: Picks = Object.fromEntries(selected.map((v) => [ix.value.get(v)!.attributeDefinitionId, v]));
  const shown = visibleLists(ix, picks);
  return selected.filter((v) => !shown.has(ix.value.get(v)!.attributeDefinitionId));
}

const orderOf = (ix: GraphIndex, valueId: number) =>
  ix.listOrder.get(ix.value.get(valueId)!.attributeDefinitionId)!;

export const linked = (ix: GraphIndex, from: number, to: number) => ix.out.get(from)!.has(to);

/** Connected only through a list link, with no specific item link. */
export const isInherited = (ix: GraphIndex, from: number, to: number) =>
  linked(ix, from, to) && !ix.itemLinks.has(`${from}:${to}`);

/** Selected values sorted by list order. */
export function chain(ix: GraphIndex, selected: number[]): number[] {
  return [...selected].sort((a, b) => orderOf(ix, a) - orderOf(ix, b));
}

/** Neighbouring pairs in the chain that have no direct connection. Empty = valid. */
export function breaks(ix: GraphIndex, selected: number[]): [number, number][] {
  const c = chain(ix, selected);
  const bad: [number, number][] = [];
  for (let i = 1; i < c.length; i++) if (!linked(ix, c[i - 1], c[i])) bad.push([c[i - 1], c[i]]);
  return bad;
}

export interface Fit {
  ok: boolean;
  before?: number; // nearest selected value in an earlier list
  after?: number; // nearest selected value in a later list
  blockedBy: number[]; // which of before/after has no connection with the candidate
}

/**
 * Would `candidate` fit into the current selection? A value already picked from the
 * candidate's own list is treated as replaced. Only the two new neighbouring pairs
 * are checked, so existing breaks elsewhere in the chain don't count against it.
 */
export function fit(ix: GraphIndex, selected: number[], candidate: number): Fit {
  const listId = ix.value.get(candidate)!.attributeDefinitionId;
  const others = selected.filter((id) => ix.value.get(id)!.attributeDefinitionId !== listId);
  const c = chain(ix, [...others, candidate]);
  const i = c.indexOf(candidate);
  const before = i > 0 ? c[i - 1] : undefined;
  const after = i < c.length - 1 ? c[i + 1] : undefined;
  const blockedBy: number[] = [];
  if (before !== undefined && !linked(ix, before, candidate)) blockedBy.push(before);
  if (after !== undefined && !linked(ix, candidate, after)) blockedBy.push(after);
  return { ok: blockedBy.length === 0, before, after, blockedBy };
}

/** Every value reachable by following connections forward (or backward) from `start`. */
export function reach(ix: GraphIndex, start: number, dir: 'out' | 'inc'): Set<number> {
  const edges = ix[dir];
  const seen = new Set<number>();
  const stack = [...edges.get(start)!];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...edges.get(id)!);
  }
  return seen;
}
