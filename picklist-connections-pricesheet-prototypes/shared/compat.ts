// The compatibility rule — the one place it lives. Every prototype and the API use it.
//
// Rule (assumed, see CLAUDE.md "Open questions"):
//   - Lists have an order (sortOrder). A connection goes from a value in an earlier
//     list to a value in a later list; it may skip lists (a -> c).
//   - A pricesheet picks at most one value per list, and may leave lists empty.
//   - Sort the picked values by list order. Every neighbouring pair must be joined by
//     a direct connection. That chain is the valid combination.
//   - Buckets (price / non_price) don't change the rule: both must respect it.
import type { Graph, PicklistValue } from './types.ts';

export interface GraphIndex {
  graph: Graph;
  value: Map<number, PicklistValue>;
  listOrder: Map<number, number>; // attributeDefinitionId -> sortOrder
  out: Map<number, Set<number>>; // valueId -> values it connects to
  inc: Map<number, Set<number>>; // valueId -> values that connect to it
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
  return { graph, value, listOrder, out, inc };
}

const orderOf = (ix: GraphIndex, valueId: number) =>
  ix.listOrder.get(ix.value.get(valueId)!.attributeDefinitionId)!;

export const linked = (ix: GraphIndex, from: number, to: number) => ix.out.get(from)!.has(to);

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
