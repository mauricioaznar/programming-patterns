// Prototype 2 — RPG loadout. Each list is an equipment slot; a pricesheet is a build.
// Items that don't connect to what you already wear are locked. Rarity = how few
// connections an item has (fewer links = harder to fit = rarer).
import { useMemo, useState } from 'react';
import { useNames, useStore } from '../store.tsx';
import { SavePanel } from '../components/SavePanel.tsx';
import { Chain } from '../components/Chain.tsx';
import './loadout.css';

// Flavour per list, by chain position.
const SLOTS = [
  { title: 'Vessel', glyph: '⚱️' }, { title: 'Hide & Ore', glyph: '🪨' }, { title: 'Stature', glyph: '📏' },
  { title: 'Rune Casting', glyph: '🖋️' }, { title: 'Enchantment', glyph: '✨' }, { title: 'Trinket', glyph: '💍' },
  { title: 'Scroll', glyph: '📜' }, { title: 'Caravan', glyph: '🐫' }, { title: 'Mount', glyph: '🐎' },
];
const RARITY = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;

const RPG_TEXT = {
  price: '⚔ Core stats (set the price)', nonPrice: '🎭 Traits (flavour only)',
  name: 'Build name', price$: 'Gold', save: 'Forge build',
};

export function Loadout() {
  const { ix, draft, toggle, fits, selected } = useStore();
  const { label, listOfValue } = useNames();
  const [slot, setSlot] = useState(ix.graph.lists[0].id);
  const [inspect, setInspect] = useState<number | null>(null);

  const rarity = useMemo(() => {
    // Ranked within each list: the least-connected 10% are legendary, then 20% epic, …
    const r = new Map<number, (typeof RARITY)[number]>();
    const deg = (id: number) => ix.inc.get(id)!.size + ix.out.get(id)!.size;
    for (const l of ix.graph.lists) {
      const vs = ix.graph.values.filter((v) => v.attributeDefinitionId === l.id).sort((a, b) => deg(a.id) - deg(b.id));
      vs.forEach((v, i) => {
        const q = i / vs.length;
        r.set(v.id, RARITY[q < 0.1 ? 4 : q < 0.3 ? 3 : q < 0.55 ? 2 : q < 0.8 ? 1 : 0]);
      });
    }
    return r;
  }, [ix]);

  const valuesOf = (listId: number) => ix.graph.values.filter((v) => v.attributeDefinitionId === listId);
  const openCount = (listId: number) => valuesOf(listId).filter((v) => fits(v.id).ok).length;
  const level = selected.length;
  const slotIndex = ix.graph.lists.findIndex((l) => l.id === slot);
  const shown = inspect ?? draft.picks[slot] ?? null;

  return (
    <div className="rpg">
      <section className="rpg-doll">
        <h2>Character</h2>
        <div className="rpg-level">Lv {level} <div className="xp"><div style={{ width: `${(level / ix.graph.lists.length) * 100}%` }} /></div></div>
        {ix.graph.lists.map((l, i) => {
          const eq = draft.picks[l.id];
          const n = openCount(l.id);
          return (
            <button key={l.id} className={`rpg-slot ${slot === l.id ? 'active' : ''} ${eq ? 'filled ' + rarity.get(eq) : ''}`}
              onClick={() => { setSlot(l.id); setInspect(null); }}>
              <span className="glyph">{SLOTS[i]?.glyph ?? '◆'}</span>
              <span className="slot-text">
                <span className="slot-title">{SLOTS[i]?.title ?? l.name} <em>{l.name}</em></span>
                <span className="slot-item">{eq ? label(eq) : 'empty'}</span>
              </span>
              {!eq && <span className={`slot-open ${n === 0 ? 'none' : ''}`} title="items you can still equip here">{n}</span>}
              {eq && draft.buckets[l.id] === 'non_price' && <span className="slot-trait" title="trait">🎭</span>}
            </button>
          );
        })}
      </section>

      <section className="rpg-inv">
        <h2>{SLOTS[slotIndex]?.glyph} {SLOTS[slotIndex]?.title} <small>{ix.graph.lists[slotIndex].name} · {ix.graph.lists[slotIndex].kind}</small></h2>
        <div className="rpg-grid">
          {valuesOf(slot).map((v) => {
            const f = fits(v.id);
            const equipped = draft.picks[slot] === v.id;
            return (
              <button key={v.id}
                className={`rpg-item ${rarity.get(v.id)} ${equipped ? 'equipped' : ''} ${f.ok ? '' : 'locked'}`}
                onClick={() => f.ok || equipped ? toggle(v.id) : setInspect(v.id)}
                onMouseEnter={() => setInspect(v.id)} onMouseLeave={() => setInspect(null)}>
                <span className="glyph">{f.ok || equipped ? SLOTS[slotIndex]?.glyph : '🔒'}</span>
                <span className="name">{v.label}</span>
                <span className="rar">{rarity.get(v.id)}</span>
              </button>
            );
          })}
        </div>
        {shown !== null && <ItemCard id={shown} />}
      </section>

      <section className="rpg-stats">
        <h2>Build</h2>
        <div className="rpg-combo"><Chain empty="Equip items to start a combo." /></div>
        <SavePanel className="rpg-save" text={RPG_TEXT} />
        <p className="hint">Click an equipped item in a bucket to move it between core stats and traits.</p>
      </section>
    </div>
  );

  function ItemCard({ id }: { id: number }) {
    const f = fits(id);
    const v = ix.value.get(id)!;
    const reqs = [...ix.inc.get(id)!].slice(0, 8);
    const unlocks = [...ix.out.get(id)!].slice(0, 8);
    return (
      <div className={`rpg-card ${rarity.get(id)}`}>
        <div className="card-head"><strong>{v.label}</strong> <span className="rar">{rarity.get(id)}</span></div>
        <div className="muted">{listOfValue(id)} · {v.code}</div>
        {!f.ok && <div className="card-lock">🔒 Clashes with your {f.blockedBy.map((b) => `${label(b)} (${listOfValue(b)})`).join(' and ')}</div>}
        <div className="card-cols">
          <div><h5>Pairs after</h5>{reqs.length ? reqs.map((r) => <div key={r}>← {label(r)}</div>) : <div className="muted">nothing</div>}</div>
          <div><h5>Unlocks</h5>{unlocks.length ? unlocks.map((r) => <div key={r}>→ {label(r)}</div>) : <div className="muted">nothing</div>}</div>
        </div>
      </div>
    );
  }
}
