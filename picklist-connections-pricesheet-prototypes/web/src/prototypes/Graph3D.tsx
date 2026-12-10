// Prototype 5 — 3D graph. Every value is a ball, grouped in one bubble per list.
// Only the LAST pick's onward links are drawn; the other picks just show the chain.
import { useMemo, useState } from 'react';
import { chain, isInherited, linked } from '../../../shared/compat.ts';
import { groupByList, lastPick, suggestNext, truncateTo } from '../../../shared/views.ts';
import { useNames, useStore } from '../store.tsx';
import { Chain } from '../components/Chain.tsx';
import { SavePanel } from '../components/SavePanel.tsx';
import Graph3DCanvas, { type GLink, type Scene } from './Graph3DCanvas.tsx';
import { layout } from './graph3dLayout.ts';
import './graph3d.css';

export default function Graph3D() {
  const { ix, draft, selected, visible, toggle, setDraft } = useStore();
  const { label, list, listOfValue } = useNames();
  const [fitKey, setFitKey] = useState(0);
  const [note, setNote] = useState('');

  const { nodes, groups } = useMemo(() => layout(ix), [ix]);
  const colors = useMemo(() => new Map(ix.graph.lists.map((l, i) =>
    [l.id, `hsl(${Math.round((i * 360) / ix.graph.lists.length)}, 70%, 62%)`])), [ix]);
  const last = lastPick(ix, draft.picks);
  const next = useMemo(() => suggestNext(ix, draft.picks), [ix, draft]);

  const scene = useMemo<Scene>(() => {
    const picked = new Set(selected);
    const nextSet = new Set(next);
    const c = chain(ix, selected);
    const links: GLink[] = [];
    for (let i = 1; i < c.length; i++) {
      links.push({ source: c[i - 1], target: c[i], kind: linked(ix, c[i - 1], c[i]) ? 'chain' : 'broken' });
    }
    if (last !== undefined) {
      for (const v of next) links.push({ source: last, target: v, kind: isInherited(ix, last, v) ? 'list' : 'item' });
    }
    const active = new Set([...next, ...(last === undefined ? [] : [last])].map((v) => ix.value.get(v)!.attributeDefinitionId));
    return {
      bubbles: groups.filter((g) => visible.has(g.listId)).map((g) => ({
        ...g, name: list(g.listId), color: colors.get(g.listId)!, active: active.has(g.listId),
      })),
      nodes: nodes.filter((n) => visible.has(n.listId)),
      links,
      // With nothing picked any value can start: coloured, but unlabelled (too many).
      role: (id) => (last === undefined ? 'start' : id === last ? 'last' : picked.has(id) ? 'pick' : nextSet.has(id) ? 'suggested' : 'idle'),
      color: (l) => colors.get(l)!,
      label,
      list: listOfValue,
    };
  }, [ix, nodes, groups, colors, selected, next, last, visible, label, list, listOfValue]);

  function click(id: number) {
    setNote('');
    if (id === last) toggle(id); // undo the last step
    else if (selected.includes(id)) setDraft(truncateTo(ix, draft, id)); // go back to it
    else if (next.includes(id)) toggle(id);
    else setNote(`${label(id)} isn't linked from ${label(last!)}.`);
  }

  return (
    <div className="g3">
      <div className="g3-stage">
        <Graph3DCanvas scene={scene} fitKey={fitKey} focusKey={last} onClick={click} />
        <div className="g3-over g3-top">
          <Chain empty="Click any ball to start a chain." />
          {note && <div className="g3-note">{note}</div>}
        </div>
        <div className="g3-over g3-legend">
          <span><i style={{ background: '#f0b429' }} /> your chain</span>
          <span><i style={{ background: '#69db7c' }} /> specific link</span>
          <span><i style={{ background: '#4dabf7' }} /> inherited from a list link</span>
          <button onClick={() => setFitKey((k) => k + 1)}>Fit view</button>
        </div>
      </div>

      <aside className="g3-side">
        <h3>{last === undefined ? 'Start anywhere' : <>Next from {label(last)}</>}</h3>
        {last !== undefined && (
          <div className="g3-undo">
            <button onClick={() => click(last)}>Undo last pick</button>
            <span className="muted">or click an earlier ball to go back to it</span>
          </div>
        )}
        {last !== undefined && next.length === 0 && <p className="muted">End of the chain: nothing links on from here.</p>}
        {groupByList(ix, next).map(([l, vs]) => (
          <details key={l} open={last !== undefined}>
            <summary><i style={{ background: colors.get(l) }} /> {list(l)} <span className="muted">({vs.length})</span></summary>
            {vs.map((v) => (
              <button key={v} className={last !== undefined && isInherited(ix, last, v) ? 'inherited' : ''} onClick={() => click(v)}>
                {label(v)}
              </button>
            ))}
          </details>
        ))}
        <h3>Save as pricesheet</h3>
        <SavePanel />
      </aside>
    </div>
  );
}
