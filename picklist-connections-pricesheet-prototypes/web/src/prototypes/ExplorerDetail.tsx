// Side panel: the focused value's incoming and outgoing connections, grouped by list.
import { useNames, useStore } from '../store.tsx';

interface Props { focus: number | null; onFocus: (v: number) => void; onPick: (v: number) => void }

export function FocusDetail({ focus, onFocus, onPick }: Props) {
  const { ix, draft } = useStore();
  const { label, listOfValue } = useNames();
  if (focus === null) {
    return <p className="muted">Hover a value to trace it. Click to pick it and keep it in focus.</p>;
  }

  const group = (ids: Set<number>) => {
    const byList = new Map<string, number[]>();
    for (const id of ids) {
      const name = listOfValue(id);
      byList.set(name, [...(byList.get(name) ?? []), id]);
    }
    return [...byList.entries()];
  };
  const picked = new Set(Object.values(draft.picks));
  const section = (title: string, ids: Set<number>, cls: string) => (
    <div className={`fd-sec ${cls}`}>
      <h4>{title} <span className="muted">({ids.size})</span></h4>
      {ids.size === 0 && <div className="muted small">none</div>}
      {group(ids).map(([list, vs]) => (
        <div key={list} className="fd-group">
          <div className="muted small">{list}</div>
          {vs.map((v) => (
            <button key={v} className={`fd-item ${picked.has(v) ? 'sel' : ''}`} onClick={() => onFocus(v)} onDoubleClick={() => onPick(v)}>
              {label(v)}
            </button>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="fd">
      <h3>{label(focus)}</h3>
      <div className="muted small">{listOfValue(focus)} · <code>{ix.value.get(focus)!.code}</code></div>
      {section('Connected from', ix.inc.get(focus)!, 'in')}
      {section('Connects to', ix.out.get(focus)!, 'out')}
      <div className="muted small">Click to focus, double-click to pick.</div>
    </div>
  );
}
