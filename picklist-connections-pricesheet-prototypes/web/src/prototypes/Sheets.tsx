// Saved pricesheets. "Open" loads one into the shared draft so any prototype can show it.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.ts';
import { breaks, chain } from '../../../shared/compat.ts';
import { useNames, useStore } from '../store.tsx';
import type { Pricesheet } from '../../../shared/types.ts';

export function Sheets() {
  const { ix, setDraft } = useStore();
  const { label } = useNames();
  const nav = useNavigate();
  const [sheets, setSheets] = useState<Pricesheet[] | null>(null);
  const [to, setTo] = useState('explorer');

  const load = () => api.sheets().then(setSheets);
  useEffect(() => void load(), []);

  const open = (s: Pricesheet) => {
    setDraft({
      picks: Object.fromEntries(s.selections.map((x) => [x.attributeDefinitionId, x.picklistValueId])),
      buckets: Object.fromEntries(s.selections.map((x) => [x.attributeDefinitionId, x.bucket])),
    });
    nav(`/${to}`);
  };
  const remove = async (s: Pricesheet) => {
    if (!confirm(`Delete "${s.name}"?`)) return;
    await api.deleteSheet(s.id);
    await load();
  };

  if (!sheets) return <p>Loading…</p>;
  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      <p className="muted">
        {sheets.length} pricesheets. Gold = constrains price, dashed = doesn't. Open in{' '}
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="explorer">Explorer</option><option value="loadout">Loadout</option>
          <option value="wizard">Wizard</option><option value="matrix">Matrix</option>
        </select>
      </p>
      <table className="sheets">
        <thead><tr><th>#</th><th>Name</th><th>Price</th><th>Valid</th><th>Selection (chain order)</th><th /></tr></thead>
        <tbody>
          {sheets.map((s) => {
            const bucket = new Map(s.selections.map((x) => [x.picklistValueId, x.bucket]));
            const ids = s.selections.map((x) => x.picklistValueId);
            const bad = breaks(ix, ids).length;
            return (
              <tr key={s.id}>
                <td className="muted">{s.id}</td>
                <td>{s.name} {bad > 0 && <span className="bad" title="chain has missing connections">⚠ {bad}</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{s.price.toFixed(2)} {s.currency}</td>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{s.validFrom} → {s.validTo ?? '∞'}</td>
                <td>
                  <div className="chain">
                    {chain(ix, ids).map((v, i) => (
                      <span key={v} style={{ display: 'contents' }}>
                        {i > 0 && <span className="link">→</span>}
                        <span className={`chip ${bucket.get(v) === 'non_price' ? 'np' : ''}`}>{label(v)}</span>
                      </span>
                    ))}
                  </div>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button onClick={() => open(s)}>Open</button> <button onClick={() => remove(s)}>Delete</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <style>{`
        .sheets { width: 100%; border-collapse: collapse; background: var(--panel); }
        .sheets th, .sheets td { border-bottom: 1px solid var(--line); padding: 8px; text-align: left; vertical-align: top; }
      `}</style>
    </div>
  );
}
