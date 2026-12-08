// Prototype 3 — wizard. One list per step; only values that still fit are offered.
// Each option shows how many later-step options it keeps open (a look-ahead).
import { useState } from 'react';
import { fit } from '../../../shared/compat.ts';
import { useNames, useStore } from '../store.tsx';
import { Chain } from '../components/Chain.tsx';
import { SavePanel } from '../components/SavePanel.tsx';
import './wizard.css';

export function Wizard() {
  const { ix, draft, selected, toggle, unpickList, fits } = useStore();
  const { label } = useNames();
  const lists = ix.graph.lists;
  const [step, setStep] = useState(0);
  const [showBlocked, setShowBlocked] = useState(false);
  const review = step === lists.length;
  const list = lists[step];

  /** How many values in later lists would still fit if `candidate` were picked. */
  const lookAhead = (candidate: number) => {
    const others = selected.filter((v) => ix.value.get(v)!.attributeDefinitionId !== list.id);
    const sel = [...others, candidate];
    return lists.slice(step + 1).reduce((n, l) => n + ix.graph.values.filter(
      (v) => v.attributeDefinitionId === l.id && !draft.picks[l.id] && fit(ix, sel, v.id).ok).length, 0);
  };

  const options = review ? [] : ix.graph.values.filter((v) => v.attributeDefinitionId === list.id);
  const open = options.filter((v) => fits(v.id).ok);
  const blocked = options.filter((v) => !fits(v.id).ok);

  return (
    <div className="wiz">
      <ol className="wiz-steps">
        {lists.map((l, i) => (
          <li key={l.id} className={`${i === step ? 'cur' : ''} ${draft.picks[l.id] ? 'done' : ''}`} onClick={() => setStep(i)}>
            <span className="n">{i + 1}</span>
            <span><strong>{l.name}</strong><br /><span className="muted">{draft.picks[l.id] ? label(draft.picks[l.id]) : 'not picked'}</span></span>
          </li>
        ))}
        <li className={review ? 'cur' : ''} onClick={() => setStep(lists.length)}><span className="n">✓</span><strong>Review & save</strong></li>
      </ol>

      <div className="wiz-body">
        <div className="wiz-chain"><Chain empty="Your selection appears here." /></div>
        {review ? (
          <>
            <h2>Review</h2>
            <p className="muted">Click a value to move it between buckets.</p>
            <SavePanel />
          </>
        ) : (
          <>
            <h2>Step {step + 1} of {lists.length}: {list.name} <span className="muted">({list.kind})</span></h2>
            <p className="muted">{open.length} of {options.length} values fit what you picked so far.</p>
            <div className="wiz-opts">
              {open.map((v) => {
                const picked = draft.picks[list.id] === v.id;
                return (
                  <button key={v.id} className={`wiz-opt ${picked ? 'sel' : ''}`} onClick={() => toggle(v.id)}>
                    <strong>{v.label}</strong>
                    <span className="muted">keeps {lookAhead(v.id)} later options open</span>
                  </button>
                );
              })}
            </div>
            {blocked.length > 0 && (
              <button className="link" onClick={() => setShowBlocked((s) => !s)}>
                {showBlocked ? 'Hide' : 'Show'} {blocked.length} values that don't fit
              </button>
            )}
            {showBlocked && (
              <div className="wiz-opts blocked">
                {blocked.map((v) => (
                  <div key={v.id} className="wiz-opt">
                    <strong>{v.label}</strong>
                    <span className="bad">no connection with {fits(v.id).blockedBy.map(label).join(', ')}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="wiz-nav">
              <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Back</button>
              <button onClick={() => { unpickList(list.id); setStep((s) => s + 1); }}>Skip this list</button>
              <button className="primary" onClick={() => setStep((s) => s + 1)} disabled={!draft.picks[list.id]}>Next</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
