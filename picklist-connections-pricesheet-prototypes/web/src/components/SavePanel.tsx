// Bucket the picked values (click a chip to move it) and save the draft as a pricesheet.
import { useState } from 'react';
import { api } from '../api.ts';
import { chain } from '../../../shared/compat.ts';
import { useNames, useStore } from '../store.tsx';
import type { Bucket } from '../../../shared/types.ts';

const today = () => new Date().toISOString().slice(0, 10);

const DEFAULT_TEXT = { price: 'Constrains price', nonPrice: "Doesn't constrain", name: 'Name', price$: 'Price', save: 'Save pricesheet' };

export function SavePanel({ className = '', text = DEFAULT_TEXT }: { className?: string; text?: typeof DEFAULT_TEXT }) {
  const { ix, selected, draft, setBucket, brokenPairs, clear } = useStore();
  const { label } = useNames();
  const [form, setForm] = useState({ name: '', price: '', currency: 'USD', validFrom: today(), validTo: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const c = chain(ix, selected);
  const listOf = (v: number) => ix.value.get(v)!.attributeDefinitionId;
  const bucketOf = (v: number): Bucket => draft.buckets[listOf(v)] ?? 'price';
  const flip = (v: number) => setBucket(listOf(v), bucketOf(v) === 'price' ? 'non_price' : 'price');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const problem =
    !c.length ? 'Pick at least one value.'
    : brokenPairs.length ? `${brokenPairs.length} missing connection(s) in the chain.`
    : !form.name.trim() ? 'Give it a name.'
    : !(Number(form.price) > 0) ? 'Enter a price.'
    : null;

  async function save() {
    try {
      const { id } = await api.saveSheet({
        name: form.name.trim(), price: Number(form.price), currency: form.currency,
        validFrom: form.validFrom, validTo: form.validTo || null,
        selections: c.map((v) => ({ picklistValueId: v, bucket: bucketOf(v) })),
      });
      setMsg({ ok: true, text: `Saved as pricesheet #${id}.` });
      clear();
    } catch (e) {
      setMsg({ ok: false, text: String(e) });
    }
  }

  const bucket = (b: Bucket, title: string) => (
    <div className="bucket">
      <h4>{title}</h4>
      {c.filter((v) => bucketOf(v) === b).map((v) => (
        <span key={v} className={`chip ${b === 'non_price' ? 'np' : ''}`} onClick={() => flip(v)} title="click to move">
          {label(v)}
        </span>
      ))}
    </div>
  );

  return (
    <div className={`save ${className}`}>
      <div className="buckets">
        {bucket('price', text.price)}
        {bucket('non_price', text.nonPrice)}
      </div>
      <div className="fields">
        <label className="wide">{text.name}<input value={form.name} onChange={set('name')} /></label>
        <label>{text.price$}<input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} /></label>
        <label>Currency
          <select value={form.currency} onChange={set('currency')}>
            {['USD', 'MXN', 'EUR'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Valid from<input type="date" value={form.validFrom} onChange={set('validFrom')} /></label>
        <label>Valid to<input type="date" value={form.validTo} onChange={set('validTo')} /></label>
      </div>
      <button className="primary" disabled={!!problem} onClick={save} title={problem ?? ''}>
        {text.save}
      </button>
      {problem && <span className="msg muted">{problem}</span>}
      {msg && <span className={`msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</span>}
    </div>
  );
}
