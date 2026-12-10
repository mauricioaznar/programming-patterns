// The WebGL part: a thin React wrapper around 3d-force-graph. It owns no rules; it
// draws the scene it is given and reports clicks and hovers.
import { useEffect, useRef, useState } from 'react';
import ForceGraph3D, { type ForceGraph3DInstance } from '3d-force-graph';
import type { Vector3 } from 'three';
import SpriteText from 'three-spritetext';
import { buildBubbles, disposeBubbles, type Bubble } from './graph3dBubbles.ts';
import type { GNode } from './graph3dLayout.ts';

export type Role = 'pick' | 'last' | 'suggested' | 'start' | 'idle';
export interface GLink { source: number; target: number; kind: 'chain' | 'broken' | 'item' | 'list' }
export interface Scene {
  nodes: GNode[];
  links: GLink[];
  bubbles: Bubble[];
  role: (id: number) => Role;
  color: (listId: number) => string;
  label: (id: number) => string;
  list: (id: number) => string;
}

const LINK_COLOR = { chain: '#f0b429', broken: '#ff6b6b', item: '#69db7c', list: '#4dabf7' };
const SIZE = { last: 14, pick: 8, suggested: 5, start: 5, idle: 1 };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Fly to these nodes, keeping the angle the viewer is looking from. */
function frame(g: ForceGraph3DInstance, nodes: GNode[]) {
  if (!nodes.length) return;
  const mid = (k: 'fx' | 'fy' | 'fz') => {
    const xs = nodes.map((n) => n[k]);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  const [x, y, z] = [mid('fx'), mid('fy'), mid('fz')];
  const radius = Math.max(60, ...nodes.map((n) => Math.hypot(n.fx - x, n.fy - y, n.fz - z)));
  const dir = g.camera().position.clone().sub((g.controls() as { target: Vector3 }).target).normalize();
  const d = (radius * 2.7) / Math.min(1, g.width() / g.height()); // further back when narrow
  g.cameraPosition({ x: x + dir.x * d, y: y + dir.y * d, z: z + dir.z * d }, { x, y, z }, 900);
}

interface Props {
  scene: Scene;
  fitKey: number; // change it to frame the whole scene
  focusKey?: number; // the last pick: when it changes, fly to it
  onClick: (id: number) => void;
}

export default function Graph3DCanvas({ scene, fitKey, focusKey, onClick }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const graph = useRef<ForceGraph3DInstance | null>(null);
  const live = useRef({ scene, onClick }); // what the long-lived callbacks read
  live.current = { scene, onClick };
  const [error, setError] = useState<string | null>(null);

  // Create once; tear down on unmount (WebGL contexts are limited).
  useEffect(() => {
    const el = host.current!;
    let g: ForceGraph3DInstance;
    try {
      g = new ForceGraph3D(el, { controlType: 'orbit' });
    } catch (e) {
      setError(String(e));
      return;
    }
    graph.current = g;
    const s = () => live.current.scene;
    const id = (n: object) => (n as GNode).id;
    g.backgroundColor('#0f1218')
      .showNavInfo(false)
      .enableNodeDrag(false)
      .cooldownTicks(2) // positions are already final
      .nodeOpacity(1)
      .nodeRelSize(6)
      .nodeVal((n) => SIZE[s().role(id(n))])
      .nodeColor((n) => (s().role(id(n)) === 'idle' ? '#4a5363' : s().color((n as GNode).listId)))
      .nodeLabel((n) => `${esc(s().label(id(n)))} <small>· ${esc(s().list(id(n)))}</small>`)
      .nodeThreeObjectExtend(true)
      .nodeThreeObject((n) => {
        const role = s().role(id(n));
        const named = role !== 'idle' && role !== 'start';
        const t = new SpriteText(!named ? '' : s().label(id(n)), 0.017);
        t.color = role === 'suggested' ? '#e6e9ee' : '#f0b429';
        t.backgroundColor = 'rgba(15,18,24,0.7)';
        t.padding = 0.005;
        t.material.sizeAttenuation = false; // same size on screen at any distance
        t.position.set(0, 20, 0);
        t.material.depthWrite = false; // otherwise label boxes cut holes in each other
        t.visible = named;
        return t;
      })
      .linkColor((l) => LINK_COLOR[(l as unknown as GLink).kind])
      .linkOpacity(0.85)
      .linkWidth((l) => ((l as unknown as GLink).kind === 'chain' ? 3 : 1.2))
      .linkDirectionalParticles((l) => (['item', 'list'].includes((l as unknown as GLink).kind) ? 2 : 0))
      .linkDirectionalParticleWidth(3)
      .linkDirectionalParticleSpeed(0.008)
      .onNodeClick((n) => live.current.onClick(id(n)));
    g.cameraPosition({ x: -220, y: 160, z: 900 }); // from an angle, so the depth shows
    const ro = new ResizeObserver(() => g.width(el.clientWidth).height(el.clientHeight));
    ro.observe(el);
    return () => {
      ro.disconnect();
      g._destructor();
      el.replaceChildren();
      graph.current = null;
    };
  }, []);

  useEffect(() => {
    const g = graph.current;
    if (!g) return;
    g.graphData({ nodes: scene.nodes, links: scene.links.map((l) => ({ ...l })) });
    g.refresh(); // re-read colours, sizes and labels
    const bubbles = buildBubbles(scene.bubbles);
    g.scene().add(bubbles);
    return () => disposeBubbles(bubbles);
  }, [scene]);

  useEffect(() => {
    if (graph.current) frame(graph.current, live.current.scene.nodes);
  }, [fitKey]);

  // Whenever the last pick changes, frame it together with what it links to.
  useEffect(() => {
    const near = scene.nodes.filter((n) => ['last', 'suggested', 'start'].includes(scene.role(n.id)));
    if (graph.current) frame(graph.current, near);
  }, [focusKey]);

  if (error) return <div className="g3-canvas g3-error">This browser can't show 3D (WebGL): {error}</div>;
  return <div className="g3-canvas" ref={host} />;
}
