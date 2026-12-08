// Prototype 1 — traversal. Lists as columns. Hover/click a value to see what connects
// to it (blue, left) and what it connects to (green, right). Picked values filter the rest.
import { useMemo, useState } from 'react';
import { reach } from '../../../shared/compat.ts';
import { useNames, useStore } from '../store.tsx';
import { Chain } from '../components/Chain.tsx';
import { SavePanel } from '../components/SavePanel.tsx';
import { Lines } from './ExplorerLines.tsx';
import { FocusDetail } from './ExplorerDetail.tsx';
import './explorer.css';

export function Explorer() {
  const { ix, draft, toggle, fits, selected, visible } = useStore();
  const { label, list } = useNames();
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [deep, setDeep] = useState(false); // show whole reachable path, not just direct links
  const [hideBlocked, setHideBlocked] = useState(false);
  const [query, setQuery] = useState('');
  const focus = hover ?? pinned;

  const { inc, out } = useMemo(() => {
    if (focus === null) return { inc: new Set<number>(), out: new Set<number>() };
    return deep
      ? { inc: reach(ix, focus, 'inc'), out: reach(ix, focus, 'out') }
      : { inc: ix.inc.get(focus)!, out: ix.out.get(focus)! };
  }, [ix, focus, deep]);

  const q = query.trim().toLowerCase();
  const click = (v: number) => {
    toggle(v);
    setPinned(v);
  };

  return (
    <div className="explorer">
      <div className="ex-main">
        <div className="ex-tools">
          <input placeholder="Filter values…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <label><input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} /> Whole path (transitive)</label>
          <label><input type="checkbox" checked={hideBlocked} onChange={(e) => setHideBlocked(e.target.checked)} /> Hide incompatible</label>
          <span className="legend"><i className="in" /> connects to focus <i className="out" /> focus connects to <i className="sel" /> picked</span>
        </div>
        <div className="ex-chain"><Chain empty="Click values to pick them (one per list)." /></div>
        <div className="ex-cols" onMouseLeave={() => setHover(null)}>
          {ix.graph.lists.filter((l) => visible.has(l.id)).map((l) => {
            const vals = ix.graph.values.filter((v) => v.attributeDefinitionId === l.id);
            const picked = draft.picks[l.id];
            return (
              <section key={l.id} className={`ex-col ${ix.parents.get(l.id)!.length ? 'sub' : ''}`}>
                <header>
                  <strong>{l.name}</strong>
                  <span className={`kind ${l.kind}`}>{l.kind}</span>
                  {ix.parents.get(l.id)!.length > 0 && (
                    <div className="sub-of small">↳ unlocked by {ix.parents.get(l.id)!.map(list).join(' / ')}</div>
                  )}
                  <div className="muted small">{picked ? label(picked) : '—'}</div>
                  {ix.children.get(l.id)!.some((c) => !visible.has(c)) && (
                    <div className="unlocks small" title="pick any value here to show these lists">🔒 pick to unlock {ix.children.get(l.id)!.filter((c) => !visible.has(c)).map(list).join(', ')}</div>
                  )}
                </header>
                {vals.map((v) => {
                  const f = selected.length ? fits(v.id) : null;
                  const blocked = f !== null && !f.ok;
                  if ((hideBlocked && blocked && picked !== v.id) || (q && !v.label.toLowerCase().includes(q))) return null;
                  const cls = [
                    'ex-val',
                    picked === v.id && 'sel',
                    focus === v.id && 'focus',
                    inc.has(v.id) && 'in',
                    out.has(v.id) && 'out',
                    blocked && 'blocked',
                    focus !== null && focus !== v.id && !inc.has(v.id) && !out.has(v.id) && 'faded',
                  ].filter(Boolean).join(' ');
                  return (
                    <button
                      key={v.id}
                      data-vid={v.id}
                      className={cls}
                      onMouseEnter={() => setHover(v.id)}
                      onClick={() => click(v.id)}
                      title={blocked ? `No connection with: ${f!.blockedBy.map(label).join(', ')}` : v.code}
                    >
                      {v.label}
                      <span className="deg">{ix.inc.get(v.id)!.size}·{ix.out.get(v.id)!.size}</span>
                    </button>
                  );
                })}
              </section>
            );
          })}
          <Lines focus={focus} inc={deep ? ix.inc.get(focus ?? -1) : inc} out={deep ? ix.out.get(focus ?? -1) : out} />
        </div>
      </div>
      <aside className="ex-side">
        <FocusDetail focus={focus} onFocus={setPinned} onPick={click} />
        <h3>Save as pricesheet</h3>
        <SavePanel />
      </aside>
    </div>
  );
}
