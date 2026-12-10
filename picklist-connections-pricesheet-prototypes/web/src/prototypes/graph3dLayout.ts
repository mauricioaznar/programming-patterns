// Where every value sits in 3D: one cluster per list. The clusters wind back and
// forth in rows, in list order, so neighbours stay close and none hides another. d3-force-3d packs the values
// inside each cluster. It runs once; after that positions are fixed, so picking
// values never makes the graph jump.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, forceZ } from 'd3-force-3d';
import type { GraphIndex } from '../../../shared/compat.ts';

export interface GNode { id: number; listId: number; fx: number; fy: number; fz: number }
/** The bubble drawn around a list's values. */
export interface GGroup { listId: number; x: number; y: number; z: number; r: number }

const COLS = 5;
const GAP = { x: 290, y: 310, z: 80 };

export function layout(ix: GraphIndex): { nodes: GNode[]; groups: GGroup[] } {
  const lists = ix.graph.lists;
  const rows = Math.ceil(lists.length / COLS);
  const center = new Map(lists.map((l, i) => {
    const row = Math.floor(i / COLS);
    const col = row % 2 ? COLS - 1 - (i % COLS) : i % COLS; // odd rows run right to left
    return [l.id, {
      x: (col - (COLS - 1) / 2) * GAP.x,
      y: ((rows - 1) / 2 - row) * GAP.y,
      z: (i % 2 ? 1 : -1) * GAP.z, // neighbours alternate nearer and further
    }];
  }));
  const of = (n: any) => center.get(n.listId)!;
  const nodes = ix.graph.values.map((v) => ({
    id: v.id, listId: v.attributeDefinitionId, ...center.get(v.attributeDefinitionId)!,
  }));
  const links = [...ix.out].flatMap(([source, tos]) => [...tos].map((target) => ({ source, target })));

  const sim = forceSimulation(nodes, 3)
    .force('x', forceX((n: any) => of(n).x).strength(0.25))
    .force('y', forceY((n: any) => of(n).y).strength(0.25))
    .force('z', forceZ((n: any) => of(n).z).strength(0.25))
    .force('charge', forceManyBody().strength(-300).distanceMax(220))
    .force('collide', forceCollide(46))
    .force('link', forceLink(links).id((n: any) => n.id).strength(0.0005)) // a slight lean towards linked values
    .stop();
  sim.tick(250);

  const groups = lists.map((l) => {
    const mine = nodes.filter((n) => n.listId === l.id);
    const mean = (k: 'x' | 'y' | 'z') => mine.reduce((s, n) => s + n[k], 0) / Math.max(1, mine.length);
    const [x, y, z] = [mean('x'), mean('y'), mean('z')];
    return { listId: l.id, x, y, z, r: Math.max(15, ...mine.map((n) => Math.hypot(n.x - x, n.y - y, n.z - z) + 26)) };
  });
  return { nodes: nodes.map((n) => ({ id: n.id, listId: n.listId, fx: n.x, fy: n.y, fz: n.z })), groups };
}
