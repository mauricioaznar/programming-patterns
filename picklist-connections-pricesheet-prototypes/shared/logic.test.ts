// Behaviour spec for compat.ts + views.ts on a tiny hand-made graph. Run: npm test
// Port these cases alongside the code — they pin down the rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breaks, fit, indexGraph, isInherited, linked, orphans, prune, visibleLists } from './compat.ts';
import { EMPTY_DRAFT, lookAhead, nextStep, suggestNext, togglePick, truncateTo } from './views.ts';
import type { Graph } from './types.ts';

// Lists A(1) → B(2) → C(3); D(4) is a sublist of A. Values:
//   A: 1 "val 1"   B: 2 "val xys"   C: 3 "val 34", 4 "val muy"   D: 5 "d-1"
// Connections: 1→2, 2→3, 1→5, 5→2  (nothing reaches 4 = "val muy")
const graph: Graph = {
  lists: [
    { id: 1, name: 'A', kind: 'good', dataType: 'dropdown', sortOrder: 0 },
    { id: 4, name: 'D', kind: 'service', dataType: 'dropdown', sortOrder: 1 },
    { id: 2, name: 'B', kind: 'good', dataType: 'dropdown', sortOrder: 2 },
    { id: 3, name: 'C', kind: 'good', dataType: 'dropdown', sortOrder: 3 },
  ],
  values: [
    { id: 1, attributeDefinitionId: 1, code: 'V1', label: 'val 1', sortOrder: 0, active: true },
    { id: 2, attributeDefinitionId: 2, code: 'VXYS', label: 'val xys', sortOrder: 0, active: true },
    { id: 3, attributeDefinitionId: 3, code: 'V34', label: 'val 34', sortOrder: 0, active: true },
    { id: 4, attributeDefinitionId: 3, code: 'VMUY', label: 'val muy', sortOrder: 1, active: true },
    { id: 5, attributeDefinitionId: 4, code: 'D1', label: 'd-1', sortOrder: 0, active: true },
  ],
  connections: [
    { id: 1, fromValueId: 1, toValueId: 2 },
    { id: 2, fromValueId: 2, toValueId: 3 },
    { id: 3, fromValueId: 1, toValueId: 5 },
    { id: 4, fromValueId: 5, toValueId: 2 },
  ],
  listLinks: [{ parentId: 1, childId: 4, unlocks: true }],
};
const ix = indexGraph(graph);

test('val 1 -> val xys -> val 34 is a valid chain', () => {
  assert.deepEqual(breaks(ix, [3, 1, 2]), []); // order of input doesn't matter
});

test('val muy is incompatible: no connection reaches it', () => {
  assert.equal(fit(ix, [1, 2], 4).ok, false);
  assert.deepEqual(fit(ix, [1, 2], 4).blockedBy, [2]);
  assert.deepEqual(breaks(ix, [1, 2, 4]), [[2, 4]]);
});

test('lists may be skipped only through a direct edge', () => {
  assert.deepEqual(breaks(ix, [1, 3]), [[1, 3]]); // no 1→3 edge
  assert.deepEqual(breaks(ix, [1, 2]), []);
});

test('picking in a list that already has a pick replaces it', () => {
  assert.equal(fit(ix, [1, 2, 3], 4).ok, false); // 4 would replace 3, still no 2→4
});

test('sublist D is hidden until A has a pick', () => {
  assert.equal(visibleLists(ix, {}).has(4), false);
  assert.equal(visibleLists(ix, { 1: 1 }).has(4), true);
});

test('unpicking the parent drops the sublist pick', () => {
  assert.deepEqual(prune(ix, { 4: 5, 2: 2 }), { 2: 2 });
  let d = togglePick(ix, EMPTY_DRAFT, 1);
  d = togglePick(ix, d, 5);
  assert.deepEqual(d.picks, { 1: 1, 4: 5 });
  d = togglePick(ix, d, 1); // unpick A
  assert.deepEqual(d.picks, {});
});

test('a sublist pick without its parent is an orphan', () => {
  assert.deepEqual(orphans(ix, [5, 2]), [5]);
  assert.deepEqual(orphans(ix, [1, 5, 2]), []);
});

test('a sublist pick sits in the chain right after its parent', () => {
  assert.deepEqual(breaks(ix, [1, 5, 2, 3]), []); // 1→5→2→3
});

test('wizard: next step skips hidden sublists; look-ahead counts unlocked ones', () => {
  assert.equal(nextStep(ix, {}, 0), 2); // after A with nothing picked: B (D hidden)
  assert.equal(nextStep(ix, { 1: 1 }, 0), 4); // A picked: D comes next
  // picking val 1 keeps open: D(5) + B(2); C needs a B pick first (neighbour rule)
  assert.equal(lookAhead(ix, EMPTY_DRAFT, 1, 1), 2);
});

test('values inherit list links; specific links stay distinguishable', () => {
  const g = indexGraph({ ...graph, listLinks: [...graph.listLinks, { parentId: 2, childId: 3, unlocks: false }] });
  assert.equal(linked(g, 2, 4), true); // val xys -> val muy, through B -> C
  assert.equal(isInherited(g, 2, 4), true);
  assert.equal(isInherited(g, 2, 3), false); // also linked specifically
  assert.equal(linked(ix, 2, 4), false); // not without the list link
});

test('a plain list link does not hide the child list', () => {
  const g = indexGraph({ ...graph, listLinks: [{ parentId: 1, childId: 4, unlocks: false }] });
  assert.equal(visibleLists(g, {}).has(4), true);
});

test('suggestions depend only on the last pick', () => {
  assert.deepEqual(suggestNext(ix, { 1: 1 }).sort(), [2, 5]);
  assert.deepEqual(suggestNext(ix, { 1: 1, 2: 2 }), [3]);
  assert.deepEqual(suggestNext(ix, { 2: 2 }), [3]); // same last pick, same suggestions
});

test('suggestions leave out locked sublists', () => {
  const z: Graph['lists'][number] = { id: 6, name: 'Z', kind: 'good', dataType: 'dropdown', sortOrder: -1 };
  const g = indexGraph({ ...graph, lists: [z, ...graph.lists],
    values: [...graph.values, { id: 9, attributeDefinitionId: 6, code: 'Z', label: 'z', sortOrder: 0, active: true }],
    connections: [...graph.connections, { id: 9, fromValueId: 9, toValueId: 5 }, { id: 10, fromValueId: 9, toValueId: 1 }] });
  assert.deepEqual(suggestNext(g, { 6: 9 }), [1]); // 5 is in D, locked until A has a pick
});

test('going back drops every later pick', () => {
  const d = { picks: { 1: 1, 4: 5, 2: 2, 3: 3 }, buckets: {} };
  assert.deepEqual(truncateTo(ix, d, 5).picks, { 1: 1, 4: 5 });
});
