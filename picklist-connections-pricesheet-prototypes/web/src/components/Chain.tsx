// The current selection as a left-to-right chain; red arrows mark missing connections.
import { chain, linked } from '../../../shared/compat.ts';
import { useNames, useStore } from '../store.tsx';

export function Chain({ empty = 'Nothing picked yet.' }: { empty?: string }) {
  const { ix, selected, draft } = useStore();
  const { label } = useNames();
  const c = chain(ix, selected);
  if (!c.length) return <span className="muted">{empty}</span>;
  return (
    <div className="chain">
      {c.map((v, i) => {
        const listId = ix.value.get(v)!.attributeDefinitionId;
        const ok = i === 0 || linked(ix, c[i - 1], v);
        return (
          <span key={v} style={{ display: 'contents' }}>
            {i > 0 && (
              <span className={`link ${ok ? '' : 'broken'}`} title={ok ? 'connected' : 'no connection'}>
                {ok ? '→' : '✕'}
              </span>
            )}
            <span className={`chip ${draft.buckets[listId] === 'non_price' ? 'np' : ''}`}>{label(v)}</span>
          </span>
        );
      })}
    </div>
  );
}
