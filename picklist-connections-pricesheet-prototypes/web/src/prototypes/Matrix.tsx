// Prototype 4 — matrix. Left: how many connections exist between each pair of lists
// (a heat map; above the diagonal only, since connections go forward). Right: the
// value-by-value grid for the chosen pair. Good for auditing gaps in the data.
import { useMemo, useState } from 'react';
import { useNames, useStore } from '../store.tsx';
import { Chain } from '../components/Chain.tsx';
import './matrix.css';

export function Matrix() {
  const { ix, draft, toggle, fits, selected } = useStore();
  const { list } = useNames();
  const lists = ix.graph.lists;
  const [pair, setPair] = useState<[number, number]>([lists[0].id, lists[1].id]);
  const [hover, setHover] = useState<[number, number] | null>(null);

  const listOf = (v: number) => ix.value.get(v)!.attributeDefinitionId;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of ix.graph.connections) {
      const k = `${listOf(c.fromValueId)}:${listOf(c.toValueId)}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [ix]);
  const max = Math.max(...counts.values());

  const rows = ix.graph.values.filter((v) => v.attributeDefinitionId === pair[0]);
  const cols = ix.graph.values.filter((v) => v.attributeDefinitionId === pair[1]);
  const fitsCls = (v: number) => (selected.length && !fits(v).ok ? 'blocked' : '');

  return (
    <div className="mx">
      <section>
        <h3>Connections between lists</h3>
        <table className="mx-heat">
          <thead>
            <tr><th />{lists.map((l) => <th key={l.id} className="rot"><span>{ix.parents.get(l.id)!.length ? '↳ ' : ''}{l.name}</span></th>)}</tr>
          </thead>
          <tbody>
            {lists.map((r) => (
              <tr key={r.id}>
                <th title={ix.parents.get(r.id)!.length ? `sublist of ${ix.parents.get(r.id)!.map(list).join(', ')}` : ''}>{ix.parents.get(r.id)!.length ? '↳ ' : ''}{r.name}</th>
                {lists.map((c) => {
                  const n = counts.get(`${r.id}:${c.id}`) ?? 0;
                  const forward = r.sortOrder < c.sortOrder;
                  const cur = pair[0] === r.id && pair[1] === c.id;
                  return (
                    <td key={c.id} className={`${forward ? 'fw' : 'na'} ${cur ? 'cur' : ''}`}
                      style={forward ? { background: `color-mix(in srgb, var(--accent) ${Math.round((n / max) * 85)}%, transparent)` } : undefined}
                      onClick={() => forward && setPair([r.id, c.id])} title={forward ? `${r.name} → ${c.name}: ${n}` : ''}>
                      {forward ? n : ''}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Rows connect to columns. Click a cell to open it. Cells far from the diagonal are list-skipping connections.</p>
        <h4 style={{ margin: '10px 0 4px' }}>List dependencies <span className="muted small">(↳ sublist appears once its parent has a pick)</span></h4>
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
          {ix.graph.listLinks.map((k) => (
            <li key={`${k.parentId}:${k.childId}`}>{list(k.parentId)} → {list(k.childId)}</li>
          ))}
        </ul>
        <div className="mx-chain"><Chain /></div>
      </section>

      <section className="mx-detail">
        <h3>{list(pair[0])} → {list(pair[1])}</h3>
        <p className="muted small">Click a row or column header to pick that value. Crossed-out headers no longer fit your selection.</p>
        <div className="mx-scroll" onMouseLeave={() => setHover(null)}>
          <table className="mx-grid">
            <thead>
              <tr>
                <th />
                {cols.map((c) => (
                  <th key={c.id} className={`rot ${draft.picks[pair[1]] === c.id ? 'sel' : ''} ${fitsCls(c.id)} ${hover?.[1] === c.id ? 'hl' : ''}`}
                    onClick={() => toggle(c.id)}><span>{c.label}</span></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th className={`${draft.picks[pair[0]] === r.id ? 'sel' : ''} ${fitsCls(r.id)} ${hover?.[0] === r.id ? 'hl' : ''}`}
                    onClick={() => toggle(r.id)}>{r.label} <span className="muted">{[...ix.out.get(r.id)!].filter((x) => listOf(x) === pair[1]).length}</span></th>
                  {cols.map((c) => {
                    const on = ix.out.get(r.id)!.has(c.id);
                    const both = draft.picks[pair[0]] === r.id && draft.picks[pair[1]] === c.id;
                    return (
                      <td key={c.id} onMouseEnter={() => setHover([r.id, c.id])}
                        className={`${on ? 'on' : ''} ${both ? 'both' : ''} ${hover && (hover[0] === r.id || hover[1] === c.id) ? 'cross' : ''}`}>
                        {on ? '●' : ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
